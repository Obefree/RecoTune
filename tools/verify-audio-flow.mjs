import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { source } from './test-source.mjs';

const read = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
const { StudioTimeline, trackTiming } = source('../src/utils/studioTimeline.ts');
const { NOTE_NAMES } = source('../src/utils/noteUtils.ts');
const { CHORD_INTERVALS } = source('../src/utils/melodyChords.ts');
const { transcribeFromPitchFrames } = source('../src/utils/melodyTranscription.ts');
const { createPitchFrame } = source('../src/utils/pitchFrame.ts');

// Exercise the actual embedded WebView code on synthetic samples.
const {YIN_DETECTOR_JS: detector, MELODY_PROFILE} = source('../src/utils/yinDetector.ts');
const {SNIPPET_ANALYZER_HTML} = source('../src/recognition/snippetAnalyzerHtml.ts');
const recorded = SNIPPET_ANALYZER_HTML.split('function extractPitchFrames')[1].split('function detectBpm')[0];
const analyze = Function('ENGINE',detector+'\nreturn function extractPitchFrames'+recorded)(MELODY_PROFILE);
const clip = Float32Array.from({length:44100}, (_,i)=>{
  const t=i/44100;
  const hz=t<0.22?440:t<0.34?0:t<0.58?440:t<0.70?0:659.26;
  return 0.3*Math.sin(2*Math.PI*hz*t);
});
const parsed = transcribeFromPitchFrames(analyze(clip,44100).map(createPitchFrame));
assert.deepEqual(parsed.segments.map(s=>s.midi),[69,69,76]);
assert(Math.abs(parsed.segments[1].startMs-340)<45);
assert(Math.abs(parsed.segments[2].startMs-700)<45);
for (const sr of [44100,48000]) {
  const detect = Function('ENGINE',detector + '\nreturn detectPitch;')({minHz:70,maxHz:1200,maxYin:0.26,name:'melody'});
  const sample = hz => Float32Array.from({length:2048},(_,i) => 0.4*Math.sin(2*Math.PI*hz*i/sr));
  const frames = [];
  for(const hz of [82.41,110,220,440,523.25,659.26,880,1100]){
    const pitch = detect(sample(hz), sr);
    assert(pitch && Math.abs(1200*Math.log2(pitch.freq/hz))<3, 'wrong pitch at '+hz);
    for(let i=0;i<4;i++) frames.push(createPitchFrame({t:frames.length*22,frequency:pitch.freq,signal:0.5,yinConfidence:pitch.yin}));
  }
  assert.deepEqual(transcribeFromPitchFrames(frames).segments.map(s=>s.midi),[40,45,57,69,72,76,81,85]);
}

const chordCode = read('screens/ChordsScreen.tsx');
const chordSource = chordCode.slice(chordCode.indexOf('const SIMPLICITY='), chordCode.indexOf('function estimateKey'));
const recognize = Function('NOTE','TEMPLATES',chordSource+'\nreturn (fft)=>detectChord(chroma(fft,48000,8192)).name;')(NOTE_NAMES,CHORD_INTERVALS);
function spectrum(midis) {
  const fft = new Float32Array(4096).fill(-100);
  for (const m of midis) {
    const center = 440*2**((m-69)/12)*8192/48000;
    for(let b=Math.floor(center)-2;b<=Math.ceil(center)+2;b++) fft[b]=Math.max(fft[b],-15-6*(b-center)**2);
  }
  return fft;
}
for(const [midis,symbol] of [[[60,67],'C5'],[[62,69,74],'D5'],[[60,64,67],'C'],[[57,60,64],'Am'],[[62,66,69,72],'D7'],[[69],'?'],[[],'?']]){
  assert.equal(recognize(spectrum(midis)),symbol);
}

assert.deepEqual(trackTiming(50,-180,500),{position:0,delay:130,finished:false,end:680});
assert.equal(trackTiming(200,150,500).position,350);
assert.equal(trackTiming(400,150,500).finished,true);
const sound = () => ({
  starts:0,halt(){},async playAsync(){this.starts++}, async setPositionAsync(ms){this.ms=ms},
  setOnPlaybackStatusUpdate(cb){this.update=cb},
});
const sounds = [sound(),sound()];
let finished = false, total;
const timeline = new StudioTimeline(sounds,[{}, {offsetMs:-180}], [500,900],
  (_,ms)=>{total=ms},()=>{finished=true},e=>{throw e});
timeline.resume();
assert.equal(total,1080);
assert.equal(sounds[1].starts,0);
await timeline.seek(350);
assert.equal(sounds[1].ms,170);
sounds[0].update({isLoaded:true,didJustFinish:true});
assert(!finished);
sounds[1].update({isLoaded:true,didJustFinish:true});
assert(finished);
timeline.dispose();

// Import via in-memory file storage. A failed batch must not overwrite the project list.
const files = new Map([['take.m4a','audio']]);
source.cache[source.resolve('expo-file-system/legacy')] = {exports:{
  documentDirectory:'doc/',makeDirectoryAsync:async()=>{},
  getInfoAsync:async uri=>({exists:files.has(uri),size:files.get(uri)?.length}),
  readAsStringAsync:async uri=>files.get(uri),
  writeAsStringAsync:async (uri,data)=>files.set(uri,data),
  copyAsync:async ({from,to})=>files.set(to,files.get(from)),
  moveAsync:async ({from,to})=>{files.set(to,files.get(from));files.delete(from)},
  deleteAsync:async uri=>files.delete(uri),
}};
const studio = source('../src/utils/studioImport.ts');
const stem = {uri:'take.m4a',label:'Voice'};
await Promise.all([1,2].map(()=>studio.importStemsToStudio([stem],'Voice','new')));
const saved = await studio.loadStudioSessions();
assert.equal(saved.length,2);
assert(saved[0].tracks[0].uri.endsWith('.m4a'));
assert.equal(studio.takeImportedSessionId(),saved[0].id);
await assert.rejects(studio.importStemsToStudio([stem,{uri:'missing.wav'}]));
assert.deepEqual(await studio.loadStudioSessions(),saved);
assert.equal(files.size,4);
const storage = source('../src/utils/melodyStorage.ts');
const transcription = transcribeFromPitchFrames([0,22,44,66].map(t=>createPitchFrame({t,frequency:440,signal:1})));
const song = await storage.saveMelodyFile({name:'Timing',notes:[],transcription});
assert.deepEqual((await storage.loadMelodyFile(song.id)).transcription,transcription);
console.log('verify-audio-flow: OK');
