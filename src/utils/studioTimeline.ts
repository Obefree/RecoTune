import type { Audio } from './audio';
import type { StudioTrack } from './studioImport';

export function trackTiming(ms: number, offset: number, duration: number) {
  const local = ms + offset;
  return {
    position: Math.min(duration, Math.max(0, local)),
    delay: Math.max(0, -local),
    finished: local >= duration,
    end: Math.max(0, duration - offset),
  };
}

// A single session clock. Repositioning one track never seeks the backing track.
export class StudioTimeline {
  private timers = new Map<number, ReturnType<typeof setTimeout>>();
  private versions: number[] = [];
  private running = false;
  private disposed = false;
  private anchor = 0;
  private position = 0;
  private ended = new Set<number>();
  private offsets: number[];

  constructor(
    private sounds: Audio.Sound[],
    tracks: StudioTrack[],
    private durations: number[],
    private progress: (ms: number, duration: number) => void,
    private done: () => void,
    private fail: (error: unknown) => void,
  ) {
    this.offsets = tracks.map(t => t.offsetMs ?? 0);
    sounds.forEach((sound, i) => sound.setOnPlaybackStatusUpdate(st => {
      if (!this.running || !st.isLoaded || this.timers.has(i)) return;
      if (st.didJustFinish) {
        this.ended.add(i);
        if (this.ended.size === sounds.length) this.done();
      } else if (st.isPlaying && i === this.offsets.findIndex((_, j) => !this.ended.has(j) && !this.timers.has(j))) {
        this.position = Math.max(0, st.positionMillis - this.offsets[i]);
        this.anchor = performance.now();
        this.report();
      }
    }));
  }

  private now() {
    return this.position + (this.running ? performance.now() - this.anchor : 0);
  }

  private report() {
    const end = Math.max(0, ...this.durations.map((d, i) => d - this.offsets[i]));
    this.progress(Math.min(this.now(), end), end);
  }

  private cancel(i: number) {
    clearTimeout(this.timers.get(i));
    this.timers.delete(i);
    this.versions[i] = (this.versions[i] ?? 0) + 1;
  }

  private launch(i: number, ms: number) {
    this.cancel(i);
    const timing = trackTiming(ms, this.offsets[i], this.durations[i]);
    if (timing.finished) {
      this.ended.add(i);
      if (this.ended.size === this.sounds.length) this.done();
      return;
    }
    this.ended.delete(i);
    const play = () => {
      this.timers.delete(i);
      if (this.running) void this.sounds[i].playAsync().catch(this.fail);
    };
    if (timing.delay) this.timers.set(i, setTimeout(play, timing.delay));
    else play();
  }

  get playing() { return this.running; }

  resume() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.anchor = performance.now();
    this.ended.clear();
    this.report();
    const start = this.position;
    this.sounds.forEach((_, i) => this.launch(i, start));
  }

  pause() {
    this.position = this.now();
    this.running = false;
    this.sounds.forEach((sound, i) => {
      this.cancel(i);
      sound.halt();
    });
  }

  dispose() {
    this.disposed = true;
    this.pause();
    this.sounds.forEach(sound => sound.setOnPlaybackStatusUpdate(null));
  }

  async seek(ms: number) {
    const resume = this.running;
    this.pause();
    this.position = Math.max(0, ms);
    this.report();
    try {
      await Promise.all(this.sounds.map((sound, i) =>
        sound.setPositionAsync(trackTiming(this.position, this.offsets[i], this.durations[i]).position)));
      if (resume) this.resume();
    } catch (error) { if (!this.disposed) this.fail(error); }
  }

  adjust(tracks: StudioTrack[], id?: string) {
    const now = this.now();
    tracks.forEach((track, i) => {
      const offset = track.offsetMs ?? 0;
      if ((id && track.id !== id) || offset === this.offsets[i]) return;
      this.offsets[i] = offset;
      this.cancel(i);
      this.ended.delete(i);
      const version = this.versions[i];
      const sound = this.sounds[i];
      const timing = trackTiming(now, offset, this.durations[i]);
      if (timing.delay || timing.finished) sound.halt();
      void sound.setPositionAsync(timing.position).then(() => {
        if (this.running && this.versions[i] === version) this.launch(i, this.now());
      }).catch(error => { if (!this.disposed) this.fail(error); });
    });
    this.report();
  }
}
