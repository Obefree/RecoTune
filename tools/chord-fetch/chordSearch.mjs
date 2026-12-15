/**
 * Live catalog search: AmDm + Ultimate Guitar (dev-proxy POST /search).
 */
import { searchUgByQuery } from './ugFetch.mjs';
import * as cheerio from 'cheerio';
import {
  AMDM_FETCH_UA,
  buildAmdmSearchQueries,
  COVER_PATH_RE,
  COVER_TEXT_RE,
} from './amdmFetch.mjs';
import { searchParsedStore } from './parsedChordStore.mjs';

const MAX_PER_PROVIDER = 40;
const AMDM_SEARCH_ATTEMPTS = 3;

function normalizeMatch(s) {
  return (s ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9а-я]+/g, '')
    .trim();
}

function scoreAgainstQuery(query, artist, title) {
  const q = normalizeMatch(query);
  const a = normalizeMatch(artist);
  const t = normalizeMatch(title);
  let score = 0;
  if (!q) return 0;
  if (t === q) score += 90;
  else if (t.includes(q) || q.includes(t)) score += 50;
  if (a === q) score += 70;
  else if (a.includes(q) || q.includes(a)) score += 40;
  if (a && t && `${a}${t}`.includes(q)) score += 25;
  return score;
}

function slugToLabel(slug) {
  return decodeURIComponent(String(slug ?? ''))
    .replace(/_/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAmdmSongUrl(href) {
  const m = String(href).match(/akkordi\/([^/]+)\/(\d+)\/([^/?#]+)/i);
  if (!m) return null;
  return {
    artistSlug: m[1],
    titleSlug: m[3],
    url: href.split('?')[0].replace(/\/+$/, ''),
  };
}

async function fetchAmdmSearchHtml(q, signal) {
  const searchUrl = `https://amdm.ru/search/?q=${encodeURIComponent(q)}`;
  const res = await fetch(searchUrl, {
    signal,
    headers: { 'User-Agent': AMDM_FETCH_UA, Accept: 'text/html' },
    redirect: 'follow',
  });
  if (!res.ok) return { html: '', searchUrl, ok: false };
  return { html: await res.text(), searchUrl, ok: true };
}

function parseAmdmSearchHtml(html, query) {
  const $ = cheerio.load(html);
  const rows = [];
  const seen = new Set();

  // Real results live in table.items; the rest of the page is a "latest tabs"
  // sidebar that must not leak into search results.
  $('table.items a[href*="/akkordi/"]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    const full = href.startsWith('http') ? href : `https://amdm.ru${href.startsWith('/') ? '' : '/'}${href}`;
    const parsed = parseAmdmSongUrl(full);
    if (!parsed || seen.has(parsed.url)) return;
    seen.add(parsed.url);
    const linkText = $(el).text().replace(/\s+/g, ' ').trim();
    const artistLink = $(el).closest('tr').find('td.artist_name a.artist').first();
    let artist = (artistLink.attr('href') !== href && artistLink.text().replace(/\s+/g, ' ').trim())
      || slugToLabel(parsed.artistSlug);
    let title = slugToLabel(parsed.titleSlug);
    if (linkText.includes(' — ')) {
      const [a, t] = linkText.split(' — ').map(s => s.trim());
      if (a) artist = a;
      if (t) title = t;
    } else if (linkText && linkText.length >= 2 && linkText.length < 120) {
      title = linkText;
    }
    let score = scoreAgainstQuery(query, artist, title) + 10;
    if (COVER_PATH_RE.test(parsed.url)) score -= 80;
    if (linkText && COVER_TEXT_RE.test(linkText)) score -= 70;
    if (score < 8) return;
    rows.push({
      provider: 'amdm',
      artist,
      title,
      sourceUrl: parsed.url,
      score,
    });
  });

  rows.sort((a, b) => b.score - a.score);
  return rows;
}

/** Search amdm.ru HTML index for a free-text query. */
export async function searchAmdmByQuery(query, signal = AbortSignal.timeout(4200)) {
  const q = String(query ?? '').trim();
  if (q.length < 2) return [];

  const phrases = buildAmdmSearchQueries('', q).slice(0, AMDM_SEARCH_ATTEMPTS);
  const merged = [];
  const seen = new Set();

  for (const phrase of phrases) {
    let html;
    try {
      if (signal.aborted) break;
      const fetched = await fetchAmdmSearchHtml(phrase, signal);
      if (!fetched.ok) continue;
      html = fetched.html;
    } catch {
      continue;
    }
    for (const row of parseAmdmSearchHtml(html, q)) {
      const key = `${normalizeMatch(row.artist)}|${normalizeMatch(row.title)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(row);
      if (merged.length >= MAX_PER_PROVIDER) break;
    }
    if (merged.length >= MAX_PER_PROVIDER) break;
  }

  merged.sort((a, b) => b.score - a.score);
  return merged.slice(0, MAX_PER_PROVIDER);
}

function dedupeRemoteResults(rows) {
  const out = [];
  const seen = new Set();
  for (const row of rows) {
    const key = `${normalizeMatch(row.artist)}|${normalizeMatch(row.title)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

/**
 * POST body: { q, providers?: ['amdm','ultimate_guitar'], limit?: number }
 * Response: { results: [{ provider, artist, title, score, sourceUrl? }] }
 */
export async function handleChordSearchRequest(body) {
  const q = String(body.q ?? body.query ?? '').trim();
  if (q.length < 2) {
    return { status: 400, payload: { error: 'Нужен q длиной ≥ 2 символов' } };
  }

  const limit = Math.min(Math.max(Number(body.limit) || 24, 1), 40);
  const want = new Set(
    (Array.isArray(body.providers) ? body.providers : ['amdm', 'ultimate_guitar']).map(p =>
      String(p).trim(),
    ),
  );

  const tasks = [];
  tasks.push(Promise.resolve().then(() => searchParsedStore(q, limit).filter(r => want.has(r.provider))));
  if (want.has('amdm')) {
    tasks.push(
      searchAmdmByQuery(q).then(rows =>
        rows.map(r => ({ ...r, provider: 'amdm' })),
      ),
    );
  }
  if (want.has('ultimate_guitar') || want.has('ug')) {
    tasks.push(searchUgByQuery(q));
  }

  const chunks = await Promise.allSettled(tasks);
  const merged = dedupeRemoteResults(chunks.flatMap(result =>
    result.status === 'fulfilled' ? result.value : [],
  ));
  merged.sort((a, b) => b.score - a.score);

  return {
    status: 200,
    payload: { results: merged.slice(0, limit), query: q },
  };
}
