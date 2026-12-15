import * as FileSystem from 'expo-file-system/legacy';

export const STUDIO_SESSIONS_FILE =
  (FileSystem.documentDirectory ?? '') + 'studio_sessions.json';
export const STUDIO_AUDIO_DIR = (FileSystem.documentDirectory ?? '') + 'studio/';

export interface StudioTrack {
  id: string;
  uri: string;
  label: string;
  color: string;
  offsetMs?: number;
  gain?: number;
}

export interface StudioSession {
  id: string;
  name: string;
  createdAt: number;
  tracks: StudioTrack[];
}

export const MAX_TRACKS = 10;
export const TRACK_COLORS = [
  '#7c4dff', '#00e676', '#ff5252', '#ffeb3b',
  '#40c4ff', '#ff6d00', '#ea80fc', '#69f0ae', '#ff4081', '#b0bec5',
];

export type StudioStemImport = { uri: string; label: string; color?: string };

// Serialize read/modify/write with imports from other tabs.
let pending: Promise<void> = Promise.resolve();
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const result = pending.then(job);
  pending = result.then(() => {}, () => {});
  return result;
}

let importedId: string | null = null;
export function takeImportedSessionId(): string | null {
  const id = importedId;
  importedId = null;
  return id;
}

async function readSessions(): Promise<StudioSession[]> {
  const info = await FileSystem.getInfoAsync(STUDIO_SESSIONS_FILE);
  if (!info.exists) return [];
  const data = JSON.parse(await FileSystem.readAsStringAsync(STUDIO_SESSIONS_FILE));
  if (!Array.isArray(data)) throw new Error('Не удалось прочитать список проектов');
  return data;
}

export function loadStudioSessions() {
  return enqueue(readSessions);
}

async function writeSessions(data: StudioSession[]) {
  const tmp = STUDIO_SESSIONS_FILE + '.tmp';
  await FileSystem.writeAsStringAsync(tmp, JSON.stringify(data));
  await FileSystem.moveAsync({ from: tmp, to: STUDIO_SESSIONS_FILE });
}

export function saveStudioSessions(data: StudioSession[], previousIds: string[]) {
  return enqueue(async () => {
    // A background take may finish while another tab has created a project.
    const known = new Set([...previousIds, ...data.map(s => s.id)]);
    const extra = (await readSessions()).filter(s => !known.has(s.id));
    await writeSessions([...extra, ...data]);
  });
}

/** Never silently append to an unrelated project. Copy the original format. */
export function importStemsToStudio(
  stems: StudioStemImport[],
  sessionName = 'Demucs',
  target: 'named' | 'new' = 'named',
): Promise<{ sessionId: string; trackCount: number }> {
  return enqueue(async () => {
    if (!stems.length) throw new Error('Нет дорожек для импорта');
    const sessions = await readSessions();
    const ts = Date.now();
    const id = ts + '_' + Math.random().toString(36).slice(2, 8);
    let session = target === 'named' ? sessions.find(s => s.name === sessionName) : undefined;
    if (!session) {
      session = { id: 's_' + id, name: sessionName, createdAt: ts, tracks: [] };
      sessions.unshift(session);
    }
    if (session.tracks.length + stems.length > MAX_TRACKS) throw new Error('Максимум 10 дорожек');
    await FileSystem.makeDirectoryAsync(STUDIO_AUDIO_DIR, { intermediates: true });
    const copied: string[] = [];
    try {
      for (const [i, stem] of stems.entries()) {
        const info = await FileSystem.getInfoAsync(stem.uri);
        if (!info.exists || info.isDirectory || info.size === 0) throw new Error('Недоступная запись — ' + stem.label);
        const ext = stem.uri.split(/[?#]/)[0].match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? '.wav';
        const dst = STUDIO_AUDIO_DIR + 'stem_' + id + '_' + i + ext;
        copied.push(dst);
        await FileSystem.copyAsync({ from: stem.uri, to: dst });
        session.tracks.push({
          id: 't_' + id + '_' + i, uri: dst, label: stem.label,
          color: stem.color ?? TRACK_COLORS[session.tracks.length % TRACK_COLORS.length],
          offsetMs: 0, gain: 1,
        });
      }
      await writeSessions(sessions);
    } catch (error) {
      await Promise.all(copied.map(uri => FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {})));
      throw error;
    }
    importedId = session.id;
    return { sessionId: session.id, trackCount: stems.length };
  });
}
