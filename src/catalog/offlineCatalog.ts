import type { SongEntry } from '../data/songDatabase';
import { canonicalizeArtist, compareCatalogLabel } from '../utils/artistName';
import { indexSong } from './librarySearch';

export type CatalogArtist = { name: string; count: number; tabCount: number };
export type CatalogSong = {
  id: string;
  title: string;
  artist: string;
  chords: string;
  key?: string;
  bpm?: number;
  difficulty: number;
  genre: string;
  shard: string;
  hasTab: boolean;
};

type CatalogFile = {
  version: number;
  generatedAt: string;
  songCount: number;
  artistCount: number;
  songs: CatalogSong[];
  artists: CatalogArtist[];
};

let cached: { file: CatalogFile; byId: Map<string, CatalogSong> } | null = null;
const shardCache = new Map<string, Record<string, string>>();
let songListCache: SongEntry[] | null = null;
let prepared = false;
let preparePromise: Promise<SongEntry[]> | null = null;

export type CatalogPrepProgress = { done: number; total: number };

function readCatalogFile(): CatalogFile {
  if (cached) return cached.file;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../assets/catalog/index.json') as CatalogFile;
}

function loadCatalog(): { file: CatalogFile; byId: Map<string, CatalogSong> } {
  if (!cached) {
    const file = readCatalogFile();
    cached = { file, byId: new Map(file.songs.map(s => [s.id, s])) };
  }
  return cached;
}

function yieldFrame(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}

export function peekCatalogArtists(): CatalogArtist[] | null {
  return cached?.file.artists ?? null;
}

/** First open: index the bundled catalog in slices so the UI can show percent. Later calls are instant. */
export function prepareOfflineCatalog(
  onProgress?: (progress: CatalogPrepProgress) => void,
): Promise<SongEntry[]> {
  if (songListCache && prepared) {
    onProgress?.({ done: songListCache.length, total: songListCache.length });
    return Promise.resolve(songListCache);
  }
  if (!preparePromise) {
    preparePromise = buildPreparedCatalog(onProgress).catch(err => {
      preparePromise = null;
      throw err;
    });
  }
  return preparePromise;
}

async function buildPreparedCatalog(
  onProgress?: (progress: CatalogPrepProgress) => void,
): Promise<SongEntry[]> {
  await yieldFrame();
  const file = readCatalogFile();
  const src = file.songs;
  const total = src.length;
  onProgress?.({ done: 0, total: Math.max(1, total) });
  await yieldFrame();
  const entries = new Array<SongEntry>(total);
  const byId = new Map<string, CatalogSong>();
  const chunk = 200;
  for (let i = 0; i < total; i += chunk) {
    const end = Math.min(total, i + chunk);
    for (let j = i; j < end; j++) {
      const song = src[j];
      byId.set(song.id, song);
      const entry = catalogSongToEntry(song);
      entries[j] = entry;
      indexSong(entry);
    }
    onProgress?.({ done: end, total });
    await yieldFrame();
  }
  cached = { file, byId };
  songListCache = entries;
  prepared = true;
  onProgress?.({ done: total, total });
  return entries;
}

export function getOfflineCatalogTabCount(): number {
  return loadCatalog().file.songCount;
}

export function getOfflineCatalogArtists(): CatalogArtist[] {
  return loadCatalog().file.artists;
}

export function getCatalogSongMeta(id: string): CatalogSong | undefined {
  return loadCatalog().byId.get(id);
}

export function catalogSongToEntry(song: CatalogSong, lyrics?: string): SongEntry {
  const difficulty = song.difficulty === 1 || song.difficulty === 3 ? song.difficulty : 2;
  return {
    id: song.id,
    title: song.title,
    artist: canonicalizeArtist(song.artist).name,
    chords: song.chords ?? '',
    key: song.key,
    bpm: song.bpm,
    difficulty,
    genre: song.genre,
    lyrics,
    chordProVerified: song.hasTab,
  };
}

/** Browse/search rows — no lyrics blob. */
export function listOfflineCatalogSongs(): SongEntry[] {
  if (!songListCache) {
    songListCache = loadCatalog().file.songs
      .map(s => catalogSongToEntry(s))
      .sort((a, b) => compareCatalogLabel(a.artist, b.artist) || compareCatalogLabel(a.title, b.title));
  }
  return songListCache;
}

export function loadCatalogLyrics(id: string, shard?: string): string | undefined {
  const resolvedShard = shard ?? getCatalogSongMeta(id)?.shard;
  if (!resolvedShard) return undefined;
  let map = shardCache.get(resolvedShard);
  if (!map) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireLyricsShard } = require('./lyricsShardLoaders') as typeof import('./lyricsShardLoaders');
    map = requireLyricsShard(resolvedShard);
    shardCache.set(resolvedShard, map);
  }
  return map[id];
}

/** Open-song route: index lookup + one lyric shard. */
export function loadOfflineCatalogSong(id: string): SongEntry | null {
  const meta = getCatalogSongMeta(id);
  if (!meta) return null;
  const lyrics = loadCatalogLyrics(id, meta.shard);
  return catalogSongToEntry(meta, lyrics);
}
