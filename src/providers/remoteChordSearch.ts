import { getOfflineCatalogArtists } from '../catalog/offlineCatalog';
import type { SongEntry } from '../data/songDatabase';
import { canonicalizeArtist } from '../utils/artistName';
import { pesniRuArtistTracks, pesniRuSearch } from './pesniRuApi';
import type { ProviderSettings } from './providerSettings';
import { normalizeSearchText, combinedArtistTitle } from '../utils/searchNormalize';
import { scoreSongAgainstQuery } from '../utils/searchScore';
import { isChordFetchProxyReachable } from './chordFetchProxy';
import { buildChordSearchProxyUrl, getEffectiveChordFetchUrl } from './chordFetchUrl';
import { getProviderSettings } from './providerSettings';
import type { ProviderId, SongSearchResult } from './types';

export type RemoteCatalogHit = {
  provider: 'amdm' | 'ultimate_guitar';
  artist: string;
  title: string;
  score: number;
  sourceUrl?: string;
};

export { isRemoteTabSearchId } from '../utils/songContent';

function stableRemoteId(provider: ProviderId, artist: string, title: string): string {
  const key = combinedArtistTitle(artist, title)
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '_')
    .replace(/^_+|_+$/g, '');
  const prefix = provider === 'amdm' ? 'remote_amdm_' : 'remote_ug_';
  return `${prefix}${key || 'hit'}`;
}

export function remoteHitToSearchResult(hit: RemoteCatalogHit, query: string): SongSearchResult {
  const provider: ProviderId = hit.provider;
  const { score: textScore, kind } = scoreSongAgainstQuery(query, hit.title, hit.artist);
  const score = Math.max(hit.score, textScore) + (provider === 'ultimate_guitar' ? 2 : 0);
  const id = stableRemoteId(provider, hit.artist, hit.title);
  return {
    id,
    title: hit.title,
    artist: hit.artist,
    provider,
    score,
    matchKind: kind === 'none' ? 'remote' : kind,
    chords: '',
    attribution: {
      label: provider === 'amdm' ? 'AmDm' : 'Ultimate Guitar',
      url: hit.sourceUrl,
    },
    song: {
      id,
      title: hit.title,
      artist: hit.artist,
      chords: '',
      difficulty: 1,
      genre: provider === 'amdm' ? 'AmDm (поиск)' : 'UG (поиск)',
    },
  };
}

export type RemoteChordSearchProbe = {
  fetchUrl: string;
  searchUrl: string;
  reachable: boolean;
};

/** Probe dev-proxy / Vercel for POST /search (library AmDm/UG hits). */
export async function probeRemoteChordSearch(
  timeoutMs = 2800,
): Promise<RemoteChordSearchProbe> {
  const settings = await getProviderSettings();
  const fetchUrl = getEffectiveChordFetchUrl(settings.chordFetchProxyUrl);
  if (!fetchUrl) {
    return { fetchUrl: '', searchUrl: '', reachable: false };
  }
  const searchUrl = buildChordSearchProxyUrl(fetchUrl);
  const reachable = await isChordFetchProxyReachable(fetchUrl, timeoutMs);
  return { fetchUrl, searchUrl, reachable };
}

type ProxySource = RemoteCatalogHit['provider'];
export type SearchSource = ProxySource | 'pesni_ru';

export function searchSources(settings: ProviderSettings): SearchSource[] {
  return (['pesni_ru', 'amdm', 'ultimate_guitar'] as const).filter(source =>
    (settings.onDemandChordSource === 'auto' || settings.onDemandChordSource === source)
    && (settings.enabled[source] || (source === 'pesni_ru' && settings.onDemandChordSource === source)),
  );
}

const unavailableUntil = new Map<string, number>();
async function proxyHits(q: string, url: string, provider: ProxySource, limit: number, signal: AbortSignal) {
  const key = url + provider;
  if (!url || (unavailableUntil.get(key) ?? 0) > Date.now()) throw new Error('Search unavailable');
  const res = await fetch(buildChordSearchProxyUrl(url), {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ q, limit, providers: [provider] }),
    signal,
  });
  if (!res.ok) {
    // Older servers throw HTTP 500 for UG. Keep AmDm usable during upgrades.
    if (res.status >= 500 || res.status === 429) unavailableUntil.set(key, Date.now() + 60_000);
    throw new Error('Search HTTP ' + res.status);
  }
  const data = (await res.json()) as { results?: RemoteCatalogHit[] };
  if (!Array.isArray(data.results)) throw new Error('Invalid search response');
  return data.results.filter(r => r?.provider === provider && r.title?.trim() && r.artist?.trim()).slice(0, limit);
}

async function pesniHits(q: string, signal: AbortSignal): Promise<SongEntry[]> {
  const { artists, tracks = [] } = await pesniRuSearch(q, { type: 'all', limit: 50, signal });
  const key = normalizeSearchText(q);
  const artist = artists?.find(a => a.slug && normalizeSearchText(canonicalizeArtist(a.name).name) === key);
  if (artist) {
    try {
      tracks.push(...await pesniRuArtistTracks(artist.slug, signal));
    } catch (error) {
      if (signal.aborted || !tracks.length) throw error;
    }
  }
  return tracks.filter(t => t.slug && t.name?.trim() && t.artist?.name?.trim()).map(t => ({
    id: 'remote_pesni_' + t.slug, title: t.name.trim(), artist: canonicalizeArtist(t.artist.name).name,
    chords: '', difficulty: 1, genre: 'Pesni.ru',
  }));
}

// Pesni.ru searches title and artist separately. Reuse an artist listing as
// the query grows, e.g. "Metallica" → "Metallica Nothing Else Matters".
let knownArtists: { name: string; key: string }[] | undefined;
function artistQuery(query: string): string {
  const key = normalizeSearchText(query);
  knownArtists ??= getOfflineCatalogArtists().map(({ name }) => ({ name, key: normalizeSearchText(name) }))
    .filter(a => a.key.length >= 3).sort((a, b) => b.key.length - a.key.length);
  return knownArtists.find(a => key === a.key || key.startsWith(a.key + ' ') || key.endsWith(' ' + a.key))?.name ?? query;
}

const recent = new Map<string, { until: number; songs: SongEntry[] }>();

export async function searchOnlineSource(
  source: SearchSource, query: string, settings: ProviderSettings, signal: AbortSignal,
): Promise<SongEntry[]> {
  const q = source === 'pesni_ru' ? artistQuery(query.trim()) : query.trim();
  if (q.length < 2 || signal.aborted) return [];
  const url = getEffectiveChordFetchUrl(settings.chordFetchProxyUrl, {
    userExplicit: settings.chordFetchProxyUserSet === true,
  });
  const key = [source, url, q.toLowerCase()].join('|');
  const cached = recent.get(key);
  if (cached && cached.until > Date.now()) return cached.songs;

  const songs = source === 'pesni_ru' ? await pesniHits(q, signal)
    : (await proxyHits(q, url, source, 40, signal)).map(hit => ({
      id: stableRemoteId(source, hit.artist, hit.title),
      artist: hit.artist, title: hit.title, chords: '', difficulty: 1 as const,
      genre: source === 'amdm' ? 'AmDm' : 'Ultimate Guitar',
    }));
  if (!signal.aborted) {
    if (recent.size >= 36) recent.delete(recent.keys().next().value!);
    recent.set(key, { songs, until: Date.now() + 5 * 60_000 });
  }
  return songs;
}

/** Provider registry API. Request providers independently, without a health check. */
export async function searchRemoteChordCatalog(
  query: string, options?: { limit?: number },
): Promise<SongSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const settings = await getProviderSettings();
  const url = getEffectiveChordFetchUrl(settings.chordFetchProxyUrl, {
    userExplicit: settings.chordFetchProxyUserSet === true,
  });
  const limit = options?.limit ?? 28;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const chunks = await Promise.all(searchSources(settings).filter((s): s is ProxySource => s !== 'pesni_ru')
      .map(source => proxyHits(q, url, source, limit, controller.signal).catch(() => [])));
    return chunks.flat().map(hit => remoteHitToSearchResult(hit, q))
      .sort((a, b) => b.score - a.score).slice(0, limit);
  } finally {
    clearTimeout(timer);
  }
}
