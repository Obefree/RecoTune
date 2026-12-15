import { normalizePowerChord } from '../utils/chordToken';
import type { SongEntry } from '../data/songDatabase';
import { getBundledMetadataChunk, getBundledMetadataChunkCount } from '../metadata/bundledChunks';
import { normalizeSearchText, searchQueryVariants } from '../utils/searchNormalize';

type Row = { key: string; artist: string; title: string; text: string; extra: string };
const index = new WeakMap<SongEntry, Row>();

export function indexSong(song: SongEntry): Row {
  const cached = index.get(song);
  if (cached) return cached;
  const artist = normalizeSearchText(song.artist);
  const title = normalizeSearchText(song.title);
  const row = {
    key: artist + '|' + title, artist, title, text: artist + ' ' + title,
    extra: song.chords ? normalizeSearchText(song.genre + ' ' + song.chords) : '',
  };
  index.set(song, row);
  return row;
}

let preparing: Promise<SongEntry[]> | undefined;

// Only titles and artist names. Never import all the lyrics or seed SQLite on search.
export function prepareSearchTitles(): Promise<SongEntry[]> {
  if (!preparing) preparing = loadTitles().catch(error => { preparing = undefined; throw error; });
  return preparing;
}

async function loadTitles(): Promise<SongEntry[]> {
  const songs: SongEntry[] = [];
  const keys = new Set<string>();
  for (let i = 0; i < getBundledMetadataChunkCount(); i++) {
    await new Promise(resolve => setTimeout(resolve, 0));
    const tracks = getBundledMetadataChunk(i)?.tracks ?? [];
    for (let j = 0; j < tracks.length; j++) {
      if (j && j % 150 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      const t = tracks[j];
      const song: SongEntry = {
        id: 'meta_' + t.id, title: t.title, artist: t.artistName,
        chords: '', difficulty: 1, genre: 'MusicBrainz',
      };
      const { key } = indexSong(song);
      if (keys.has(key)) continue;
      keys.add(key);
      songs.push(song);
    }
  }
  return songs;
}

export function searchLibrary(
  query: string, local: SongEntry[], online: SongEntry[] = [], titles: SongEntry[] = [],
  include?: (song: SongEntry) => boolean,
): SongEntry[] {
  const variants = [...new Set(searchQueryVariants(normalizePowerChord(query.trim())).map(q => normalizeSearchText(q)).filter(Boolean))]
    .map(q => ({ q, words: q.split(' ') }));
  if (!variants.length) return [];
  const hits = new Map<string, { song: SongEntry; score: number; priority: number }>();
  for (const list of [local, online, titles]) {
    for (let j = 0; j < list.length; j++) {
      const song = list[j];
      const row = indexSong(song);
      let score = 0;
      for (let i = 0; i < variants.length; i++) {
        const { q, words } = variants[i];
        let value = 0;
        if (row.title === q || row.text === q) value = 100;
        else if (row.artist === q) value = 95;
        else if (row.title.startsWith(q) || row.artist.startsWith(q)) value = 80;
        else if (row.text.includes(q)) value = 70;
        else if (words.length > 1 && words.every(w => row.text.includes(w))) value = 65;
        else if (row.extra.includes(q) || (words.length > 1 && words.every(w => row.extra.includes(w)))) value = 25;
        score = Math.max(score, value - i * 18);
      }
      if (!score || (include && !include(song))) continue;
      const priority = song.chordProVerified || song.lyrics ? 5 : song.id.startsWith('custom_') ? 4
        : song.id.startsWith('remote_pesni_') ? 3 : list === online ? 2 : list === titles ? 0 : 1;
      const key = row.key;
      const previous = hits.get(key);
      if (previous && previous.priority >= priority) continue;
      hits.set(key, { song, priority, score: score + priority * 3 });
    }
  }
  return [...hits.values()].sort((a, b) => b.score - a.score).map(hit => hit.song);
}
