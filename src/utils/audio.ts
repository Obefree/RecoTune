/**
 * Subset of expo-av Audio.Sound / Recording used by RecoTune, backed by expo-audio.
 * Why a dedicated module: Studio mix uses ref-based Sound.createAsync / new Recording(),
 * not useAudioPlayer/useAudioRecorder hooks — mapping once avoids rewriting six screens.
 */
import {
  AudioModule,
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  type AudioPlayer,
  type AudioStatus,
  type RecordingOptions,
  type RecordingStatus,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { beatIntervalMs, clampMetronomeBpm } from './metronomeClick';
import { claimCapture, releaseCapture, setMappedAudioModeAsync, applyPlaybackAudioMode, type LegacyAudioMode } from './playbackAudioMode';
import { normalizePlaybackUri } from './playbackUri';

export type AVPlaybackStatus =
  | { isLoaded: false }
  | {
      isLoaded: true;
      isPlaying: boolean;
      positionMillis: number;
      durationMillis?: number;
      didJustFinish?: boolean;
    };

type SoundSource = { uri: string } | string | number;

type SoundInitialStatus = {
  shouldPlay?: boolean;
  positionMillis?: number;
  volume?: number;
  progressUpdateIntervalMillis?: number;
};

type StatusCallback = (status: AVPlaybackStatus) => void;

type NativeRecorder = {
  uri: string | null;
  isRecording: boolean;
  prepareToRecordAsync: (options?: Partial<RecordingOptions>) => Promise<void>;
  record: () => void;
  stop: () => Promise<void | { url?: string | null }>;
  release?: () => void;
  getStatus?: () => { url?: string | null };
  getAvailableInputs: () => { name: string; type: string; uid: string }[] | Promise<{ name: string; type: string; uid: string }[]>;
  getCurrentInput: () => Promise<{ name: string; type: string; uid: string }>;
  setInput: (uid: string) => void | Promise<void>;
  addListener: (event: 'recordingStatusUpdate', listener: (status: RecordingStatus) => void) => { remove: () => void };
};

function recorderUri(rec: NativeRecorder | null, extra?: string | null): string | null {
  if (extra) return extra;
  if (!rec) return null;
  try {
    return rec.uri || rec.getStatus?.().url || null;
  } catch {
    return null;
  }
}

function flattenRecordingOptions(options: RecordingOptions): Partial<RecordingOptions> {
  const common = {
    extension: options.extension,
    sampleRate: options.sampleRate,
    numberOfChannels: options.numberOfChannels,
    bitRate: options.bitRate,
    isMeteringEnabled: options.isMeteringEnabled ?? false,
    directory: options.directory,
  };
  if (Platform.OS === 'ios') return { ...common, ...options.ios };
  if (Platform.OS === 'android') return { ...common, ...options.android };
  return { ...common, ...options.web };
}

function createNativeRecorder(options: RecordingOptions): NativeRecorder {
  const Ctor = (AudioModule as { AudioRecorder?: new (opts: Partial<RecordingOptions>) => NativeRecorder }).AudioRecorder;
  if (typeof Ctor !== 'function') {
    throw new Error('expo-audio AudioRecorder is not available');
  }
  return new Ctor(flattenRecordingOptions(options));
}

function waitUntilLoaded(player: AudioPlayer, timeoutMs = 4000): Promise<void> {
  if (player.isLoaded) return Promise.resolve();
  return new Promise(resolve => {
    let sub: { remove: () => void } | null = null;
    const timer = setTimeout(() => {
      sub?.remove();
      resolve();
    }, timeoutMs);
    sub = player.addListener('playbackStatusUpdate', (st: AudioStatus) => {
      if (!st.isLoaded) return;
      clearTimeout(timer);
      sub?.remove();
      resolve();
    });
  });
}

function releasePlayer(player: AudioPlayer): void {
  const p = player as AudioPlayer & { release?: () => void; remove?: () => void };
  try {
    if (typeof p.release === 'function') p.release();
    else if (typeof p.remove === 'function') p.remove();
  } catch {}
}

function mapPlaybackStatus(st: AudioStatus): AVPlaybackStatus {
  if (!st.isLoaded) return { isLoaded: false };
  return {
    isLoaded: true,
    isPlaying: st.playing,
    positionMillis: Math.round((st.currentTime ?? 0) * 1000),
    durationMillis: Math.round((st.duration ?? 0) * 1000),
    didJustFinish: st.didJustFinish,
  };
}

export namespace Audio {
  export class Sound {
    private player: AudioPlayer;
    private statusSub: { remove: () => void } | null = null;

    constructor(player: AudioPlayer) {
      this.player = player;
    }

    static async createAsync(
      source: SoundSource,
      initialStatus: SoundInitialStatus = {},
      onPlaybackStatusUpdate?: StatusCallback,
    ): Promise<{ sound: Sound }> {
      const uri = typeof source === 'object' && source && 'uri' in source ? source.uri : source;
      const interval = initialStatus.progressUpdateIntervalMillis ?? 100;
      const player = createAudioPlayer(
        typeof uri === 'number' ? uri : { uri: normalizePlaybackUri(String(uri)) },
        { updateInterval: interval },
      );
      const sound = new Sound(player);
      await waitUntilLoaded(player);
      if (initialStatus.volume != null) {
        player.volume = Math.max(0, Math.min(1, initialStatus.volume));
      }
      if (initialStatus.positionMillis && initialStatus.positionMillis > 0) {
        await sound.cueAsync(initialStatus.positionMillis);
      }
      if (onPlaybackStatusUpdate) sound.setOnPlaybackStatusUpdate(onPlaybackStatusUpdate);
      if (initialStatus.shouldPlay) player.play();
      return { sound };
    }

    setOnPlaybackStatusUpdate(cb: StatusCallback | null): void {
      this.statusSub?.remove();
      this.statusSub = null;
      if (!cb) return;
      this.statusSub = this.player.addListener('playbackStatusUpdate', (st: AudioStatus) => {
        cb(mapPlaybackStatus(st));
      });
    }

    async getStatusAsync(): Promise<AVPlaybackStatus> {
      const p = this.player;
      if (!p.isLoaded) return { isLoaded: false };
      return {
        isLoaded: true,
        isPlaying: p.playing,
        positionMillis: Math.round((p.currentTime ?? 0) * 1000),
        durationMillis: Math.round((p.duration ?? 0) * 1000),
      };
    }

    async playAsync(): Promise<void> {
      this.player.play();
    }

    halt(): void {
      try { this.player.pause(); } catch {}
    }

    async pauseAsync(): Promise<void> {
      this.player.pause();
    }

    async stopAsync(): Promise<void> {
      this.player.pause();
      await this.player.seekTo(0);
    }

    async replayAsync(): Promise<void> {
      await this.player.seekTo(0);
      this.player.play();
    }

    /** Pre-roll before a synchronized start. Android seekTo resolves while ExoPlayer is buffering. */
    async cueAsync(positionMillis: number): Promise<void> {
      this.player.pause();
      await this.setPositionAsync(positionMillis);
      await waitUntilLoaded(this.player);
    }

    async setPositionAsync(positionMillis: number): Promise<void> {
      await this.player.seekTo(Math.max(0, positionMillis) / 1000);
    }

    async setVolumeAsync(volume: number): Promise<void> {
      this.player.volume = Math.max(0, Math.min(1, volume));
    }

    async setRateAsync(rate: number, shouldCorrectPitch = true): Promise<void> {
      this.player.playbackRate = rate;
      this.player.shouldCorrectPitch = shouldCorrectPitch;
    }

    async setIsLoopingAsync(loop: boolean): Promise<void> {
      this.player.loop = loop;
    }

    async setStatusAsync(status: {
      shouldPlay?: boolean;
      positionMillis?: number;
      volume?: number;
    }): Promise<void> {
      if (status.volume != null) {
        this.player.volume = Math.max(0, Math.min(1, status.volume));
      }
      if (status.positionMillis != null) {
        await this.player.seekTo(Math.max(0, status.positionMillis) / 1000);
      }
      if (status.shouldPlay === false) this.player.pause();
      else if (status.shouldPlay === true) this.player.play();
    }

    async unloadAsync(): Promise<void> {
      this.statusSub?.remove();
      this.statusSub = null;
      try {
        this.player.pause();
      } catch {}
      releasePlayer(this.player);
    }
  }

  export class Recording {
    private rec: NativeRecorder | null = null;
    private statusSub: { remove: () => void } | null = null;
    /** expo-av kept the file URI after unload; expo-audio clears the native object. */
    private lastUri: string | null = null;

    private rememberUri(extra?: string | null): void {
      const next = recorderUri(this.rec, extra);
      if (next) this.lastUri = next;
    }

    private capturing = false;
    private started = false;
    foregroundOnly = false;
    usedStandardQuality = false;

    private async prepare(options: RecordingOptions, probe = false) {
      this.lastUri = null;
      this.rec = createNativeRecorder(options);
      // AudioManager enumerates inputs without a prepared MediaRecorder on Android.
      if (probe && Platform.OS === 'android') return;
      await this.rec.prepareToRecordAsync();
      this.rememberUri();
    }

    async prepareForInputProbe(options: RecordingOptions) {
      await this.prepare({ ...options, directory: 'cache' }, true);
    }

    private releaseNative() {
      const rec = this.rec;
      this.rec = null;
      this.started = false;
      try { this.statusSub?.remove(); } catch {}
      this.statusSub = null;
      try { rec?.release?.(); } catch {}
    }

    async captureAsync(options: RecordingOptions, config: {
      background?: boolean;
      earpiece?: boolean;
      configureInput?: () => Promise<void>;
      current?: () => boolean;
    } = {}): Promise<boolean> {
      claimCapture(this);
      this.capturing = true;
      const active = () => config.current?.() !== false;
      const background = !!config.background && Constants.executionEnvironment !== 'storeClient';
      const attempts = [{ options, background }];
      if (background && Platform.OS === 'android') attempts.push({ options, background: false });
      if (options.numberOfChannels !== 1 || options.sampleRate !== 44100 || options.bitRate !== 128000 || options.android.audioSource) {
        attempts.push({
          options: { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, sampleRate: 44100, bitRate: 128000 },
          background: false,
        });
      }
      let error: unknown;
      try {
        for (const attempt of attempts) {
          if (!active()) return false;
          this.foregroundOnly = !attempt.background;
          this.usedStandardQuality = attempt.options !== options;
          try {
            await setMappedAudioModeAsync({
              allowsRecording: true,
              allowsBackgroundRecording: attempt.background,
              shouldPlayInBackground: attempt.background,
              shouldRouteThroughEarpiece: config.earpiece ?? false,
            }, this);
            if (!active()) return false;
            await this.prepare({ ...attempt.options, directory: 'document' });
            if (!active()) return false;
            await config.configureInput?.();
            if (!active()) return false;
            const rec = this.rec!;
            rec.record();
            if (!rec.isRecording) throw new Error('Микрофон не начал запись.');
            this.started = true;
            this.rememberUri();
            return true;
          } catch (e) {
            error = e;
            this.releaseNative();
          }
        }
        throw error;
      } finally {
        if (!this.started) {
          this.releaseNative();
          this.releaseSession();
          await applyPlaybackAudioMode();
        }
      }
    }

    private releaseSession() {
      if (!this.capturing) return;
      this.capturing = false;
      releaseCapture(this);
    }

    async stopAndUnloadAsync(): Promise<void> {
      const rec = this.rec;
      if (!rec) return;
      try {
        if (this.started) {
          this.rememberUri();
          const result = await rec.stop();
          // Android can resolve stop() without a URL when MediaRecorder.stop failed.
          if (Platform.OS === 'android' && result && !result.url) {
            throw new Error('Нет аудиоданных. Проверьте микрофон и запишите несколько секунд.');
          }
          this.rememberUri(result?.url);
          if (!this.lastUri) throw new Error('Не удалось получить файл записи.');
        }
      } catch (error) {
        this.lastUri = null;
        throw error;
      } finally {
        this.releaseNative();
        this.releaseSession();
      }
    }

    getURI(): string | null {
      return this.lastUri ?? recorderUri(this.rec);
    }

    async getAvailableInputs(): Promise<{ name: string; type: string; uid: string }[]> {
      if (!this.rec) return [];
      const raw = await this.rec.getAvailableInputs();
      return Array.isArray(raw) ? raw : [];
    }

    async getCurrentInput(): Promise<{ name: string; type: string; uid: string }> {
      if (!this.rec) throw new Error('Recording is not prepared');
      return this.rec.getCurrentInput();
    }

    async setInput(uid: string): Promise<void> {
      if (!this.rec) throw new Error('Recording is not prepared');
      await this.rec.setInput(uid);
    }

    setOnRecordingStatusUpdate(
      cb: ((status: { isDoneRecording: boolean }) => void) | null,
    ): void {
      this.statusSub?.remove();
      this.statusSub = null;
      if (!cb || !this.rec) return;
      this.statusSub = this.rec.addListener('recordingStatusUpdate', (status: RecordingStatus) => {
        if (status.hasError) this.lastUri = null;
        else this.rememberUri(status.url);
        if (status.isFinished) {
          this.releaseNative();
          this.releaseSession();
        }
        cb({ isDoneRecording: status.isFinished });
      });
    }
  }

  export const RecordingOptionsPresets = RecordingPresets;

  export async function requestPermissionsAsync() {
    return requestRecordingPermissionsAsync();
  }

  export async function setAudioModeAsync(mode: LegacyAudioMode): Promise<void> {
    await setMappedAudioModeAsync(mode);
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += alphabet[(triple >> 18) & 63] + alphabet[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? alphabet[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? alphabet[triple & 63] : '=';
  }
  return out;
}

function encodeMonoWav(samples: Int16Array, sampleRate: number): Uint8Array {
  const dataLen = samples.byteLength;
  const buf = new ArrayBuffer(44 + dataLen);
  const v = new DataView(buf);
  const w = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  v.setUint32(4, 36 + dataLen, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, dataLen, true);
  new Uint8Array(buf, 44).set(new Uint8Array(samples.buffer, samples.byteOffset, dataLen));
  return new Uint8Array(buf);
}

const TONE_SR = 22050;
function exactLoopSize(freq: number, sampleRate: number): { n: number; periods: number } {
  const periods = Math.max(12, Math.round(freq * 0.18));
  const n = Math.max(48, Math.round(periods * sampleRate / freq));
  return { n, periods };
}

function normalizePcm(raw: Float32Array, peakTarget: number): Int16Array {
  let peak = 0;
  for (let i = 0; i < raw.length; i++) peak = Math.max(peak, Math.abs(raw[i]));
  const g = peak > 1e-6 ? peakTarget / peak : 0;
  const data = new Int16Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    data[i] = Math.round(Math.max(-1, Math.min(1, raw[i] * g)) * 32767);
  }
  return data;
}

function periodicTone(freq: number, partials: [number, number][], peakTarget: number, sampleRate = TONE_SR): Int16Array {
  const { n, periods } = exactLoopSize(freq, sampleRate);
  const raw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let p = 0; p < partials.length; p++) {
      const [k, a] = partials[p];
      s += a * Math.sin((2 * Math.PI * k * periods * i) / n + k * 0.6);
    }
    raw[i] = s;
  }
  return normalizePcm(raw, peakTarget);
}

function repeatToMinDuration(period: Int16Array, minSeconds: number, sampleRate: number): Int16Array {
  const minN = Math.round(sampleRate * minSeconds);
  if (period.length >= minN) return period;
  const reps = Math.max(2, Math.ceil(minN / period.length));
  const out = new Int16Array(period.length * reps);
  for (let r = 0; r < reps; r++) out.set(period, r * period.length);
  return out;
}

function sineSamples(freq: number, durationMs: number, sampleRate = TONE_SR, seamless = false): Int16Array {
  if (seamless) {
    return repeatToMinDuration(periodicTone(freq, [[1, 1]], 0.34, sampleRate), 0.9, sampleRate);
  }
  const n = Math.max(1, Math.floor(sampleRate * durationMs / 1000));
  const data = new Int16Array(n);
  const attack = Math.max(1, Math.floor(sampleRate * 0.01));
  const release = Math.max(1, Math.floor(sampleRate * 0.04));
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / attack) * Math.min(1, (n - i) / release);
    data[i] = Math.round(Math.sin(2 * Math.PI * freq * (i / sampleRate)) * 0.28 * env * 32767);
  }
  return data;
}

/** One beat: short wood tick + silence. Looped by the player — no JS timer, no overlay. */
function metroLoopSamples(intervalMs: number, sampleRate = 22050): Int16Array {
  const n = Math.max(Math.floor(sampleRate * 0.06), Math.round(sampleRate * intervalMs / 1000));
  const data = new Int16Array(n);
  const clickN = Math.min(n, Math.floor(sampleRate * 0.007));
  for (let i = 0; i < clickN; i++) {
    const t = i / sampleRate;
    const env = Math.exp(-t * 480);
    const noise = ((i * 1103515245 + 12345) >>> 16 & 0xffff) / 65535 - 0.5;
    const s = 0.5 * Math.sin(2 * Math.PI * 890 * t) + 0.28 * Math.sin(2 * Math.PI * 1780 * t) + 0.1 * noise;
    data[i] = Math.round(Math.max(-1, Math.min(1, s * env * 0.62)) * 32767);
  }
  return data;
}

async function writeWavFile(path: string, pcm: Int16Array, sampleRate = 22050): Promise<string> {
  const wav = encodeMonoWav(pcm, sampleRate);
  await FileSystem.writeAsStringAsync(path, bytesToBase64(wav), {
    encoding: FileSystem.EncodingType.Base64,
  });
  return path;
}

let toneSound: Audio.Sound | null = null;
let clickSound: Audio.Sound | null = null;
let metroGen = 0;
let toneGen = 0;
let playbackModeReady = false;
let activeToneKey: string | null = null;
const toneFiles = new Map<string, string>();
const tonePlayers = new Map<string, Audio.Sound>();
const toneLoading = new Map<string, Promise<Audio.Sound>>();

function toneCacheKey(hz: number, loop: boolean): string {
  return `v7-s${loop ? 'L' : ''}-${Math.round(hz)}`;
}

async function ensurePlaybackMode(): Promise<void> {
  if (playbackModeReady) return;
  await applyPlaybackAudioMode();
  playbackModeReady = true;
}

function pauseTone(s: Audio.Sound | null): void {
  if (!s) return;
  s.halt();
  void s.setPositionAsync(0).catch(() => {});
}

function discardSound(s: Audio.Sound | null): void {
  if (!s) return;
  s.halt();
  void s.stopAsync().catch(() => {}).finally(() => { void s.unloadAsync().catch(() => {}); });
}

export async function ensureToneFile(hz: number, loop: boolean): Promise<string> {
  const key = toneCacheKey(hz, loop);
  const hit = toneFiles.get(key);
  if (hit) return hit;
  const path = `${FileSystem.cacheDirectory ?? ''}recotune-tone-${key}.wav`;
  const cached = await FileSystem.getInfoAsync(path);
  if (!cached.exists) {
    const pcm = sineSamples(hz, loop ? 400 : 900, TONE_SR, loop);
    await writeWavFile(path, pcm, TONE_SR);
  }
  toneFiles.set(key, path);
  return path;
}

async function loadTonePlayer(key: string, path: string, volume: number, loop: boolean): Promise<Audio.Sound> {
  const existing = tonePlayers.get(key);
  if (existing) return existing;
  const pending = toneLoading.get(key);
  if (pending) return pending;
  const job = (async () => {
    const { sound } = await Audio.Sound.createAsync(
      { uri: normalizePlaybackUri(path) },
      { shouldPlay: false, volume, progressUpdateIntervalMillis: 1000 },
    );
    if (loop) await sound.setIsLoopingAsync(true);
    tonePlayers.set(key, sound);
    if (tonePlayers.size > 28) {
      const first = tonePlayers.keys().next().value as string | undefined;
      if (first && first !== key && first !== activeToneKey) {
        const old = tonePlayers.get(first) ?? null;
        tonePlayers.delete(first);
        discardSound(old);
      }
    }
    return sound;
  })();
  toneLoading.set(key, job);
  try {
    return await job;
  } finally {
    toneLoading.delete(key);
  }
}

export async function stopReferenceTone(): Promise<void> {
  toneGen += 1;
  activeToneKey = null;
  const s = toneSound;
  toneSound = null;
  pauseTone(s);
}

/** Tuner reference tone. */
export async function playReferenceTone(hz: number, opts?: { loop?: boolean }): Promise<void> {
  if (!(hz > 20 && hz < 4000)) return;
  const loop = !!opts?.loop;
  const key = toneCacheKey(hz, loop);
  if (activeToneKey === key && toneSound) return;
  const gen = ++toneGen;
  activeToneKey = key;
  if (toneSound && tonePlayers.get(key) !== toneSound) pauseTone(toneSound);
  await ensurePlaybackMode();
  if (gen !== toneGen) return;
  const path = await ensureToneFile(hz, loop);
  if (gen !== toneGen) return;
  const sound = await loadTonePlayer(key, path, 0.55, loop);
  if (gen !== toneGen) return;
  if (toneSound && toneSound !== sound) pauseTone(toneSound);
  await sound.setPositionAsync(0);
  if (gen !== toneGen) {
    pauseTone(sound);
    return;
  }
  await sound.playAsync();
  if (gen !== toneGen) {
    pauseTone(sound);
    return;
  }
  toneSound = sound;
}

export function stopMetronomeClick(): void {
  metroGen += 1;
  const s = clickSound;
  clickSound = null;
  discardSound(s);
}

export async function startMetronomeClick(bpm: number): Promise<boolean> {
  const gen = ++metroGen;
  const prev = clickSound;
  clickSound = null;
  discardSound(prev);
  const clamped = clampMetronomeBpm(bpm);
  const interval = beatIntervalMs(clamped);
  await applyPlaybackAudioMode();
  if (gen !== metroGen) return false;
  const path = `${FileSystem.cacheDirectory ?? ''}recotune-metro-${clamped}.wav`;
  const uri = await writeWavFile(path, metroLoopSamples(interval));
  if (gen !== metroGen) return false;
  const { sound } = await Audio.Sound.createAsync(
    { uri: normalizePlaybackUri(uri) },
    { shouldPlay: false, volume: 0.72 },
  );
  if (gen !== metroGen) {
    discardSound(sound);
    return false;
  }
  await sound.setIsLoopingAsync(true);
  await sound.playAsync();
  if (gen !== metroGen) {
    discardSound(sound);
    return false;
  }
  clickSound = sound;
  return true;
}
