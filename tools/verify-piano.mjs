// Run with Playwright and its Chromium headless shell installed.
import { source } from './test-source.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { chromium } = source(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 384, height: 230 }, hasTouch: true });
  const { pianoHtml } = source('../src/utils/pianoHtml.ts');
  const meta=fs.readFileSync("src/components/PianoKeyboard.tsx","utf8");
  const bank=new Map(Array.from(meta.matchAll(/(\d+): require\('..\/..\/assets\/piano\/(\w+.mp3)'\)/g), m=>[+m[1],fs.readFileSync('assets/piano/'+m[2],'base64')]));
  assert.equal(bank.size,21);
  await page.evaluate(()=>{
   window.messages=[];
   window.ReactNativeWebView={postMessage:s=>window.messages.push(JSON.parse(s))};
   const connect=AudioNode.prototype.connect;
   window.played=[];
   AudioNode.prototype.connect=function(destination,...args){
     if(destination instanceof AudioDestinationNode){
      window.analyser=this.context.createAnalyser();
      connect.call(this,window.analyser);
     }
     return connect.call(this,destination,...args);
   };
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
     window.played.push(this.playbackRate.value);
     return start.apply(this,args);
   };
  });
  await page.setContent(pianoHtml);
  const configure=async(start,span=24,sustain=false,timbre='piano')=>{
   const need=await page.evaluate(c=>{window.messages=[];window.configure(c);return window.messages.find(m=>m.type==='need')?.notes??[]},{start,span,sustain,timbre});
   for(const n of need) await page.evaluate(([n,b])=>window.loadSample(n,b),[n,bank.get(n)]);
   const messages=await page.evaluate(()=>window.messages);
   assert(!messages.some(m=>m.type==='error'),JSON.stringify(messages));
  };
  const output=async()=>await page.evaluate(()=>{
   const a=new Float32Array(window.analyser.fftSize);window.analyser.getFloatTimeDomainData(a);
   return Math.max(...a.map(Math.abs));
  });
  const cdp=await page.context().newCDPSession(page);
  const touch=async(type,positions)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:positions.map(([x,y],id)=>({x,y,id}))});
  await configure(48);
  await page.waitForFunction(()=>window.analyser.context.currentTime>0,undefined,{timeout:3500});
  await page.evaluate(()=>{window.chordTime=window.analyser.context.currentTime;});
  await touch('touchStart',[[205,190],[260,190],[315,190]]);
  await page.waitForFunction(()=>window.analyser.context.currentTime>window.chordTime+0.12);
  const peak=await output();
  console.log('chord peak',peak,await page.evaluate(()=>window.messages.filter(m=>m.type==='down'||m.type==='up')));
  assert(peak>0.01);
  assert.deepEqual(await page.evaluate(()=>window.messages.filter(m=>m.type==='down').map(m=>m.note)),[60,64,67]);
  assert.equal(await page.locator('.down').count(),3);
  await touch('touchEnd',[]);
  await page.waitForTimeout(670);
  assert.equal(await page.locator('.down').count(),0);
  assert((await output())<0.0001);
  await configure(48,24,true);
  await page.touchscreen.tap(220,42);
  await page.waitForTimeout(650);
  assert((await output())>0.001);
  await configure(48);
  await page.waitForTimeout(480);
  assert((await output())<0.0001);
  await touch('touchStart',[[10,193]]);
  await touch('touchMove',[[42,193]]);
  await touch('touchMove',[[73,193]]);
  await touch('touchCancel',[]);
  assert.equal(await page.locator('.down').count(),0);
  assert.deepEqual(await page.evaluate(()=>window.messages.filter(m=>m.type==='down').map(m=>m.note)),[48,50,52]);
  console.log('slide',await page.evaluate(()=>window.messages.filter(m=>m.type==='down').map(m=>m.note)));
  for(let n=36;n<=84;n+=12){
   await configure(n,12);
   for(let k=n;k<n+12;k++){
     const box=await page.locator('#key'+k).boundingBox();
     const before=await page.evaluate(()=>window.played.length);
     await page.touchscreen.tap(box.x+box.width/2,box.y+box.height*.84);
     const plays=await page.evaluate(()=>window.played);
     assert.equal(plays.length,before+1);
     assert(Math.abs(plays.at(-1)-Math.pow(2,(k-Math.round(k/3)*3)/12))<1e-6);
   }
  }
  await page.evaluate(()=>{
    window.messages=[];
    window.configure({start:60,span:12,timbre:'piano',nativeAudio:true,sustain:false});
  });
  const before=await page.evaluate(()=>window.played.length);
  await page.touchscreen.tap(26,190);
  const native=await page.evaluate(()=>({events:window.messages, count:window.played.length}));
  assert.deepEqual(native.events.map(m=>m.type),['down','up']);
  assert(native.events[0].note===60 && native.events[0].velocity>0);
  assert.equal(native.count,before,'no duplicate Web Audio on Android');
  console.log('60 keys, chord, sustain, slide, release, Android touch events OK');
} finally {
  await browser.close();
}
