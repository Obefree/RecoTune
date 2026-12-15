// Exercise the real session adapter against deterministic native recorder responses.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const modes = [];
const instances = [];
const constants = { executionEnvironment: 'storeClient' };
const standard = { extension: '.m4a', numberOfChannels: 1, bitRate: 128000, sampleRate: 44100,
  android: { audioEncoder: 'aac', outputFormat: 'mpeg4' } };
let fail = '';
class Recorder {
  constructor(options) {
    this.options = options;
    this.uri = 'file:///Audio/' + instances.length + '.m4a';
    instances.push(this);
  }
  async prepareToRecordAsync() {
    this.prepared = true;
    if (fail === 'background' && modes.at(-1).allowsBackgroundRecording) throw Error('service');
    if (fail === 'stereo' && this.options.numberOfChannels === 2) throw Error('channels');
  }
  record() { assert(this.prepared); this.isRecording = fail !== 'start'; }
  async stop() {
    if (fail === 'stop') throw Error('native stop');
    if (fail === 'empty') return { durationMillis: 0 };
    return { url: this.uri };
  }
  release() { this.released = true; this.uri = ''; }
  addListener(_, listener) { this.notify = listener; return { remove() {} }; }
}
const modules = {
  'react-native': { Platform: { OS: 'android' } },
  'expo-audio': {
    setAudioModeAsync: async mode => modes.push(mode),
    RecordingPresets: { HIGH_QUALITY: standard }, AudioModule: { AudioRecorder: Recorder },
  },
  'expo-constants': { default: constants },
};
function load(name) {
  const code = ts.transpileModule(readFileSync('src/utils/' + name + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: false },
  }).outputText;
  const exports = {};
  new Function('require', 'exports', code)(id => modules[id] ?? {}, exports);
  return exports;
}
const mode = modules['./playbackAudioMode'] = load('playbackAudioMode');
const { Audio } = load('audio');
const rec = new Audio.Recording();
await rec.prepareForInputProbe(standard);
assert(!instances.at(-1).prepared);
await rec.stopAndUnloadAsync();
assert(await rec.captureAsync(standard, { background: true }));
assert(!modes.at(-1).allowsBackgroundRecording);
assert.equal(instances.at(-1).options.outputFormat, 'mpeg4');
const uri = rec.getURI();
await assert.rejects(new Audio.Recording().captureAsync(standard), /занят/);
await mode.applyPlaybackAudioMode();
assert(modes.at(-1).allowsRecording);
await rec.stopAndUnloadAsync();
assert.equal(rec.getURI(), uri);
assert(uri.endsWith('.m4a'));
constants.executionEnvironment = 'standalone';
fail = 'background';
assert(await rec.captureAsync(standard, { background: true }));
assert(modes.at(-2).allowsBackgroundRecording && !modes.at(-1).allowsBackgroundRecording);
assert(rec.foregroundOnly);
await rec.stopAndUnloadAsync();
fail = 'stereo';
await rec.captureAsync({ ...standard, numberOfChannels: 2 });
assert(rec.usedStandardQuality);
assert.equal(instances.at(-1).options.numberOfChannels, 1);
await rec.stopAndUnloadAsync();
fail = 'start';
await assert.rejects(rec.captureAsync(standard), /не начал/);
assert(!mode.captureInProgress());
let current = true;
assert.equal(await rec.captureAsync(standard, { current: () => current, configureInput: async () => { current = false; } }), false);
assert(!mode.captureInProgress());
for (fail of ['empty', 'stop']) {
  await rec.captureAsync(standard, { background: true });
  assert(modes.at(-1).allowsBackgroundRecording);
  await assert.rejects(rec.stopAndUnloadAsync());
  assert.equal(rec.getURI(), null);
  assert(!mode.captureInProgress());
}
fail = '';
await rec.captureAsync(standard);
rec.setOnRecordingStatusUpdate(() => {});
instances.at(-1).notify({ isFinished: true, hasError: true });
assert(!mode.captureInProgress());
assert(instances.every(r => r.released));
// Android resolves seek before STATE_READY. Play-all must wait for the second ready event.
const player = {
  isLoaded: true, pause() {}, duration: 10, currentTime: 0,
  async seekTo(seconds) { this.currentTime = seconds; this.isLoaded = false; },
  addListener(_, listener) {
    setImmediate(() => { this.isLoaded = true; listener({ isLoaded: true }); });
    return { remove() {} };
  },
};
const sound = new Audio.Sound(player);
await sound.cueAsync(150);
assert.equal((await sound.getStatusAsync()).positionMillis, 150);
console.log('Recording session, fallback, cancellation, stop, URI, interruption and playback cue checks passed');

// Position callbacks must not rebuild the notification or republish the controls.
let buttons = 0;
const titles = [], updates = [];
modules['react-native'].NativeModules = { MusicControlManager: {} };
modules['react-native-music-control'] = {
  Command: {},
  default: {
    enableBackgroundMode() {}, on() {}, resetNowPlaying() {}, stopControl() {},
    enableControl() { buttons++; },
    setNowPlaying({ title }) { titles.push(title); },
    updatePlayback({ elapsedTime }) { updates.push(elapsedTime); },
  },
};
const remote = load('mediaRemoteControls');
remote.registerMediaRemote('rec', 'list', {});
const registered = buttons;
assert(registered > 0);
const playing = { title: 'take', isPlaying: true, durationSec: 8, elapsedSec: 0 };
for (let i = 0; i <= 20; i++) remote.publishNowPlaying('rec', { ...playing, elapsedSec: i / 10 });
assert.equal(buttons, registered);
assert.deepEqual(titles, ['take']);
assert.deepEqual(updates, [0, 1, 2]);
remote.publishNowPlaying('rec', { ...playing, elapsedSec: 2.2, isPlaying: false });
remote.publishNowPlaying('rec', { ...playing, elapsedSec: 0.1, isPlaying: false });
assert.deepEqual(updates, [0, 1, 2, 2.2, 0.1]);
remote.registerMediaRemote('studio', 'single', {});
remote.publishNowPlaying('rec', { ...playing, title: 'stale' });
remote.publishNowPlaying('studio', playing);
remote.unregisterMediaRemote('studio');
remote.publishNowPlaying('studio', { ...playing, title: 'stale' });
assert.deepEqual(titles, ['take', 'take']);
console.log('Playback notification checks passed');
