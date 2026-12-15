import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const compiled = ts.transpileModule(fs.readFileSync('src/utils/androidPiano.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const samples = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [36 + i * 3, 36 + i * 3]));

for (const mode of ['pool', 'go', 'failedLoad', 'failedPlay']) {
  const started = [], stopped = [], active = new Set();
  const pool = {
    load: async uri => {
      if (mode === 'failedLoad') throw Error('decode failed');
      return Number(uri.split('/').pop());
    },
    play(id, gain, rate, loop) {
      if (mode === 'failedPlay') return 0;
      const stream = started.push({ id, rate, loop, gain });
      active.add(stream);
      return stream;
    },
    stop(stream) { active.delete(stream); stopped.push(stream); },
    volume(stream, level) { assert(active.has(stream) && level >= 0 && level <= 1); },
    close() { assert.equal(active.size, 0); },
  };
  const modules = {
    expo: { requireOptionalNativeModule: () => mode === 'go' ? null : pool },
    'expo-asset': { Asset: { fromModule: n => ({ downloadAsync: async () => ({ localUri: 'file:///' + n }) }) } },
    './audio': { ensureToneFile: async hz => 'file:///' + hz },
    './noteUtils': { midiToHz: n => n },
    'expo-audio': {
      createAudioPlayer({ uri }) {
        let callback, stream;
        return {
          addListener(name, fn) { callback = fn; },
          setPlaybackRate(rate) { this.rate = rate; },
          play() {
            assert.equal(this.shouldCorrectPitch, false);
            stream = started.push({ id: Number(uri.split('/').pop()), rate: this.rate, gain: this.volume, loop: this.loop });
            active.add(stream);
            setTimeout(() => callback({ playing: true, isLoaded: true }), 25);
          },
          release() { active.delete(stream); stopped.push(stream); },
        };
      },
    },
  };
  const exports = {};
  new Function('require','exports',compiled)(id=>modules[id], exports);
  const p = new exports.AndroidPiano(samples, () => assert.fail('Unexpected error'));
  await p.prepare(60,12,false);
  p.down(1,60,1);
  p.up(1);
  await wait(120);
  assert.equal(active.size,1,'tap must remain audible');
  await wait(550);
  assert.equal(active.size,0,'released key must fade');
  p.pedal(true);
  for (const n of [60,61,64]) { p.down(n,n,0.9); p.up(n); }
  assert.equal(active.size,3,'shared recording supports adjacent notes');
  assert.equal(started.at(-2).rate,2**(1/12));
  p.down(2,60,0.95);
  assert.equal(active.size,3,'repeat replaces previous strike');
  p.up(2);
  p.pedal(false);
  await wait(670);
  assert.equal(active.size,0);
  for(let base=36;base<=84;base+=12){
    await p.prepare(base,12,false);
    for(let n=base;n<base+12;n++){
      p.down(1,n,1);
      const event=started.at(-1);
      assert(Math.abs(event.id+12*Math.log2(event.rate)-n)<1e-6);
      p.up(1);
    }
  }
  await p.prepare(60,12,true);
  p.down(1,62,0.8);
  assert.equal(started.at(-1).loop,true);
  p.close();
  assert.equal(stopped.length,started.length);
  console.log(mode + ': OK');
}
