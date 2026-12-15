// Touch handling and the audio clock share a WebView. No bridge round trip on key-down.
export const pianoHtml = String.raw`<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
*{box-sizing:border-box;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
body{margin:0;overflow:hidden;background:#10121a}
#keys{position:absolute;inset:0;display:flex;border-top:4px solid #752840}
button{appearance:none;padding:0;display:flex;align-items:flex-end;justify-content:center;min-width:0;
  height:100%;flex:1;background:linear-gradient(#999b9d,#e0dfd9 12%,#fffef9 82%,#f1efe9);
  border:1px solid #777980;border-top:none;border-bottom:5px solid #b1b1b6;border-radius:0 0 5px 5px;
  padding-bottom:12px;color:#686a75;font:600 12px system-ui}
button.root{color:#222538;font-weight:800}
button.black{position:absolute;top:0;z-index:2;height:62%;border:1px solid #08090e;border-bottom:6px solid #08090e;
  background:linear-gradient(90deg,#363944,#101119 18%,#161821 84%,#41444e);box-shadow:0 3px 4px #0f112566}
.black:after{content:'';position:absolute;inset:auto 2px 2px;height:7%;border-radius:3px;background:linear-gradient(#20222e,#454752)}
button.heard{background:#ffdf89}
button.down{background:linear-gradient(#488e78,#8ae3bd 45%,#c8fae3);color:#104332;border-bottom:2px solid #47967d;padding-bottom:10px}
button.black.down{background:linear-gradient(#14715b,#0cac83);border-bottom-color:#0a4b41;box-shadow:none}
.black.down:after{background:#64fac1}
</style></head>
<body><main id="keys"></main>
<script>
(function(){
  'use strict';
  const send = msg => window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  const keys = document.getElementById('keys');
  const bank = new Map(), pending = new Set(), voices = new Set(), fingers = new Map();
  const names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const root = n => 3 * Math.round(n / 3);
  let ctx, output, decoder, config = {}, required = [];
  function status(){
    send({type:'loaded', count:required.filter(n=>bank.has(n)).length, total:required.length});
  }
  function audio(){
    if(!ctx){
      ctx = new AudioContext({latencyHint:'interactive'});
      output = ctx.createDynamicsCompressor();
      output.threshold.value = -9;
      output.knee.value = 6;
      output.ratio.value = 5;
      output.attack.value = 0.003;
      output.release.value = 0.18;
      output.connect(ctx.destination);
    }
    if(ctx.state !== 'running') ctx.resume().catch(fail);
    return ctx;
  }
  function fail(e){send({type:'error', message:String(e)});}
  window.addEventListener('error', e=>fail(e.message));
  window.addEventListener('unhandledrejection', e=>fail(e.reason));

  // Decode only the current range. Keep the attack and the natural stereo decay.
  window.loadSample = async function(n, base64){
    try {
      if(!required.includes(n)) return;
      if(!decoder) decoder = new OfflineAudioContext(2, 1, 32000);
      const bytes = Uint8Array.from(atob(base64), c=>c.charCodeAt(0));
      const data = await decoder.decodeAudioData(bytes.buffer);
      if(!required.includes(n)) return;
      const samples = data.getChannelData(0);
      const attack = samples.findIndex(x=>Math.abs(x)>0.003);
      let energy = 0;
      const count = Math.min(samples.length, data.sampleRate / 2);
      for(let i=0;i<count;i++) energy += samples[i]*samples[i];
      if(attack<0 || energy===0) throw Error('Empty piano sample');
      bank.set(n, {
        data,
        offset:Math.max(0,attack/data.sampleRate-0.002),
        gain:Math.min(3, Math.pow(0.085/Math.sqrt(energy/count),0.72))
      });
      for(const f of fingers.values()){
        if(!f.voice && root(f.note)===n) f.voice = start(f.note, f.velocity);
      }
    } catch(e){ fail(e); }
    finally { pending.delete(n); status(); }
  };
  function release(v, short){
    if(!v || v.released) return;
    v.released=true;
    const t = ctx.currentTime;
    const at = short ? t : Math.max(t, v.at+(v.piano?0.2:0.075));
    const tail = short ? 0.035 : v.piano ? (v.note<55 ? 0.55 : 0.38) : 0.08;
    v.gain.gain.cancelScheduledValues(at);
    v.gain.gain.setTargetAtTime(0, at, tail/6);
    v.source.stop(at+tail);
  }
  function start(note,velocity){
    const piano = config.timbre === 'piano';
    const sample = bank.get(root(note));
    if(piano && !sample) return null;
    const at = ctx.currentTime;
    const source = piano ? ctx.createBufferSource() : ctx.createOscillator();
    if(piano){
      source.buffer=sample.data;
      source.playbackRate.value = Math.pow(2,(note-root(note))/12);
    }else{
      source.frequency.value = 440*Math.pow(2,(note-69)/12);
    }
    const gain=ctx.createGain();
    gain.gain.setValueAtTime(0,at);
    gain.gain.linearRampToValueAtTime(piano ? sample.gain*velocity : 0.16, at+(piano?0.001:0.006));
    source.connect(gain).connect(output);
    const voice = {source,gain,at,piano,note,released:false,held:true};
    // A repeat has its own attack. Damp the previous string instead of seeking it.
    for(const old of voices) if(old.note===note && !old.held) release(old,true);
    const active = Array.from(voices).filter(v=>!v.released);
    if(active.length>=24) release(active.find(v=>!v.held)||active[0],true);
    voices.add(voice);
    source.onended=()=>{ voices.delete(voice); source.disconnect(); gain.disconnect(); };
    if(piano) source.start(at,sample.offset); else source.start(at);
    return voice;
  }
  function lift(id){
    const f=fingers.get(id);
    if(!f) return;
    fingers.delete(id);
    if(!Array.from(fingers.values()).some(other=>other.key===f.key)) f.key.classList.remove('down');
    if(f.voice){
      f.voice.held=false;
      if(!config.sustain || !f.voice.piano) release(f.voice,false);
    }
    send({type:'up',id});
  }
  function down(id,key,y){
    if(!config.nativeAudio) audio();
    const note=Number(key.dataset.note);
    const velocity=0.76+0.32*Math.max(0,Math.min(1,y/key.offsetHeight));
    key.classList.add('down');
    fingers.set(id,{key,note,velocity,voice:config.nativeAudio ? null : start(note,velocity)});
    send({type:'down',id,note,velocity});
  }
  function stop(){
    for(const id of Array.from(fingers.keys())) lift(id);
    for(const v of voices) release(v,true);
  }
  keys.onpointerdown = e=>{
    const key=e.target.closest('button');
    if(!key) return;
    e.preventDefault();
    keys.setPointerCapture(e.pointerId);
    down(e.pointerId,key,e.clientY);
  };
  keys.onpointermove = e=>{
    if(!keys.hasPointerCapture(e.pointerId)) return;
    const key=document.elementFromPoint(e.clientX,e.clientY)?.closest('button');
    const old=fingers.get(e.pointerId);
    if(key===old?.key) return;
    lift(e.pointerId);
    if(key) down(e.pointerId,key,e.clientY);
  };
  keys.onpointerup = keys.onpointercancel = keys.onlostpointercapture = e=>lift(e.pointerId);
  keys.oncontextmenu = e=>e.preventDefault();
  // Screen readers and keyboard activation emit clicks without a pointer.
  keys.onclick = e=>{
    if(e.detail!==0 || !e.target.dataset.note) return;
    lift(-1); down(-1,e.target,e.target.offsetHeight); setTimeout(()=>lift(-1),200);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden) stop();});
  window.addEventListener('blur',stop);
  window.stopKeys=stop;
  window.highlight = note=>{
    keys.querySelector('.heard')?.classList.remove('heard');
    if(note!=null) document.getElementById('key'+note)?.classList.add('heard');
  };
  window.configure = next=>{
    const changed = config.start!==next.start || config.span!==next.span;
    if(changed || config.timbre!==next.timbre) stop();
    if(!next.sustain) for(const v of voices) if(!v.held) release(v,false);
    config=next;
    if(!next.nativeAudio && !ctx){
      const warm=audio().createBufferSource();
      warm.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
      warm.connect(output);
      warm.onended=()=>warm.disconnect();
      warm.start();
    }
    if(!changed) return;
    keys.replaceChildren();
    const whiteCount=7*next.span/12;
    let whites=0;
    required=[];
    for(let n=next.start;n<next.start+next.span;n++){
      const b=document.createElement('button');
      const name=names[n%12], label=name+(Math.floor(n/12)-1);
      b.setAttribute('aria-label',label);
      b.dataset.note=n;
      b.id='key'+n;
      if(name.includes('#')){
        b.className='black';
        b.style.width=(63/whiteCount)+'%';
        b.style.left=((whites-0.315)*100/whiteCount)+'%';
      }else{
        whites++;
        b.textContent=name==='C'?label:name;
        if(name==='C') b.className='root';
      }
      keys.appendChild(b);
      if(!required.includes(root(n))) required.push(root(n));
    }
    if(config.nativeAudio) return;
    for(const n of bank.keys()) if(!required.includes(n)) bank.delete(n);
    const missing=required.filter(n=>!pending.has(n)&&!bank.has(n));
    missing.forEach(n=>pending.add(n));
    status();
    if(missing.length) send({type:'need',notes:missing});
  };
  send({type:'ready'});
})();
</script></body></html>`;
