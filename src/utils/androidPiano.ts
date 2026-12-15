import { requireOptionalNativeModule } from 'expo';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Asset } from 'expo-asset';
import { ensureToneFile } from './audio';
import { midiToHz } from './noteUtils';

type Pool = {
  load(uri: string): Promise<number>;
  play(sample: number, gain: number, rate: number, loop: boolean): number;
  volume(stream: number, gain: number): void;
  stop(stream: number): void;
  close(): void;
};
const pool = requireOptionalNativeModule<Pool>('RecoTunePiano');
const rootOf = (note: number) => 3 * Math.round(note / 3);
type Sample = { uri: string; id: number };
type Voice = {
  finger: number | null;
  note: number;
  started: number;
  gain: number;
  stream: number;
  player?: AudioPlayer;
  fade?: ReturnType<typeof setTimeout>;
  expiry?: ReturnType<typeof setTimeout>;
};

/** Android's audio output is independent of the keyboard's WebView and microphone. */
export class AndroidPiano {
  private loaded = new Map<string, Promise<Sample>>();
  private voices = new Set<Voice>();
  private range = new Map<number, Sample>();
  private disposed = false;
  private generation = 0;
  private sustain = false;
  private sine = false;

  constructor(private assets: Record<number, number>, private onError: () => void) {}

  private async sample(root: number, sine: boolean): Promise<Sample> {
    const uri = sine
      ? await ensureToneFile(midiToHz(root), true)
      : (await Asset.fromModule(this.assets[root]).downloadAsync()).localUri;
    if (!uri) throw Error('Missing keyboard audio');
    // Expo Go doesn't include local modules. Use the same native player as the recorder.
    const id = !this.disposed && pool ? await pool.load(uri).catch(() => 0) : 0;
    return { uri, id };
  }

  async prepare(start: number, span: number, sine: boolean) {
    const generation = ++this.generation;
    this.stopAll();
    this.sine = sine;
    this.range.clear();
    const roots = new Set(Array.from({ length: span }, (_, i) => rootOf(start + i)));
    await Promise.all([...roots].map(async root => {
      const key = (sine ? 's' : 'p') + root;
      const task = this.loaded.get(key) ?? this.sample(root, sine);
      this.loaded.set(key, task);
      const sample = await task;
      if (generation === this.generation) this.range.set(root, sample);
    }));
  }

  pedal(on: boolean) {
    this.sustain = on && !this.sine;
    if (!this.sustain) {
      for (const voice of this.voices) if (voice.finger == null) this.release(voice);
    }
  }

  down(finger: number, note: number, velocity: number) {
    const root = rootOf(note);
    const sample = this.range.get(root);
    if (!sample || this.disposed) return;
    const rate = 2 ** ((note - root) / 12);
    const gain = Math.min(1, velocity * (this.sine ? 0.6 : 1));
    for (const old of this.voices) {
      if (old.finger === finger || (old.note === note && old.finger == null)) this.stop(old);
    }
    const limit = pool ? 20 : 10;
    if (this.voices.size >= limit) this.stop(this.voices.values().next().value!);
    const voice: Voice = { finger, note, gain, stream: 0, started: Date.now() };
    this.voices.add(voice);
    try {
      if (sample.id && pool) voice.stream = pool.play(sample.id, gain, rate, this.sine);
      if (!voice.stream) {
        const player = createAudioPlayer({ uri: sample.uri }, { updateInterval: 50 });
        voice.player = player;
        voice.started = 0;
        player.volume = gain;
        player.loop = this.sine;
        player.shouldCorrectPitch = false;
        player.setPlaybackRate(rate);
        player.addListener('playbackStatusUpdate', st => {
          if (!this.voices.has(voice)) return;
          if (st.error || st.didJustFinish) {
            this.stop(voice);
            if (st.error) this.onError();
          } else if (st.playing && st.isLoaded && !voice.started) {
            voice.started = Date.now();
            if (voice.finger == null && !this.sustain) this.release(voice);
          }
        });
        player.play();
      }
      // Fade before the Android short-sample memory limit can cut off a long note.
      if (!this.sine) voice.expiry = setTimeout(() => this.release(voice), voice.stream ? 4600 : 14000);
    } catch {
      this.stop(voice);
      this.onError();
    }
  }

  up(finger: number) {
    for (const voice of this.voices) {
      if (voice.finger !== finger) continue;
      voice.finger = null;
      if (!this.sustain) this.release(voice);
    }
  }

  private release(v: Voice) {
    if (v.fade || !v.started) return;
    // A very quick tap must still include the hammer attack and the body of the note.
    const delay = Math.max(0, v.started + (this.sine ? 75 : 200) - Date.now());
    const fade = (step: number) => {
      if (!this.voices.has(v)) return;
      if (step === 12) return this.stop(v);
      const level = v.gain * (1 - step / 12) ** 2;
      if (v.stream) pool?.volume(v.stream, level);
      else if (v.player) v.player.volume = level;
      v.fade = setTimeout(() => fade(step + 1), this.sine ? 7 : 25);
    };
    v.fade = setTimeout(() => fade(1), delay);
  }

  private stop(v: Voice) {
    if (!this.voices.delete(v)) return;
    clearTimeout(v.fade);
    clearTimeout(v.expiry);
    if (v.stream) pool?.stop(v.stream);
    if (v.player) v.player.release();
  }

  stopAll() {
    for (const voice of this.voices) this.stop(voice);
  }

  close() {
    this.disposed = true;
    ++this.generation;
    this.stopAll();
    this.loaded.clear();
    this.range.clear();
    pool?.close();
  }
}
