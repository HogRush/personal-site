import { createFoleyCache } from './foley-cache.js?v=20261229-bank1';
import { file, clips } from './clips.js';
const root = document.documentElement;
const key = 'hogrush.home.foley';
let enabled = true, ctx, bank, loading, generation = 0, variant = 0;
try { enabled = localStorage.getItem(key) !== 'off'; } catch {}
const playing = new Set();
const recent = new Map();
const trim = { pat:24, grunt:18, hmm:51, sniff:61, rubber:101, twang:57, dirt:70,
  thud:52, cloth:104, wood:51, tap:18, switch:32, page:46, back:45 };
// This same-origin GET has no upload body. Let a late warm-up finish if the
// visitor follows a link, without delaying navigation or issuing a new request.
const cache = createFoleyCache(new Request(new URL(file, import.meta.url), { keepalive: true }));
// The source is a mono 24 kHz MP3. Decode it once at its original rate,
// retaining native-context decoding for browsers without offline decoding.
function prepare(output = ctx) {
  if (!enabled) return;
  if (!loading) {
    let decoder;
    try { decoder = new OfflineAudioContext(1, 1, 24000); } catch { /* native fallback */ }
    if (!decoder && !output) return;
    loading = cache.load(decoder || output)
      .catch(error => {
        const fallback = output || ctx;
        if (!fallback || !decoder || decoder.sampleRate === fallback.sampleRate) throw error;
        return cache.load(fallback);
      })
      .then(buffer => { bank = buffer; return buffer; })
      .catch(() => { loading = null; return null; });
  }
  return loading;
}
export const foley = Object.freeze({
  get enabled() { return enabled; },
  get buffer() { return bank; },
  clips,
  prepare,
});
if (enabled && window.AudioContext) {
  // Warm the foley bank after the page has loaded so it never competes with the hero artwork on slow networks.
  const warm = () => {
    const start = () => { if (!document.hidden) prepare(); };
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1500 });
    else start();
  };
  if (document.readyState === 'complete') warm();
  else addEventListener('load', warm, { once: true });
}
function stop(group) {
  if (!group) { generation++; band=null; lastPull=0; }
  for (const item of playing) {
    if (group && item.group!==group) continue;
    const t=ctx.currentTime;
    const level=item.gain.gain.value;
    item.gain.gain.cancelScheduledValues(t);
    item.gain.gain.setValueAtTime(level,t);
    item.gain.gain.setTargetAtTime(0,t,.006);
    item.source.stop(t+.025);
    playing.delete(item);
  }
}
function unlock() {
  if (!enabled || document.hidden || root.matches('[data-world],[data-jumping],[data-zero]')) return false;
  try {
    ctx ??= new AudioContext({latencyHint:'interactive'});
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    prepare();
    return true;
  } catch { return false; }
}
function render(group,rate,fn,begin=performance.now()) {
  if(!unlock()) return;
  const ticket=generation;
  const play=()=>{
    const elapsed=(performance.now()-begin)/1000;
    if(!bank || !enabled || ticket!==generation || document.hidden || elapsed>(group==='rush'?1:.16)) return;
    const start=ctx.currentTime-elapsed;
    function send(source,time,duration,volume,pan,cutoff,attack,tail,offset=0) {
      const t=Math.max(ctx.currentTime,start+time*rate/1000);
      const gain=ctx.createGain();
      let output=source;
      if(cutoff) {
        const filter=ctx.createBiquadFilter();
        filter.type='lowpass';
        filter.frequency.value=cutoff;
        output.connect(filter);
        output=filter;
      }
      output.connect(gain);
      const vol=gain.gain;
      vol.setValueAtTime(0,t);
      vol.linearRampToValueAtTime(volume,t+attack);
      vol.setValueAtTime(volume,t+duration-tail);
      vol.linearRampToValueAtTime(0,t+duration);
      if(pan && ctx.createStereoPanner) {
        const stereo=ctx.createStereoPanner();
        stereo.pan.value=pan;
        gain.connect(stereo).connect(ctx.destination);
      } else gain.connect(ctx.destination);
      const item={source,gain,group};
      playing.add(item);
      source.onended=()=>playing.delete(item);
      if(source.buffer) source.start(t,offset);
      else source.start(t);
      source.stop(t+duration);
      return {vol,t};
    }
    function sample(name,ms,volume,speed=1,pan=0,cutoff=0,limit=Infinity) {
      const [pos,len]=clips[name], skip=(trim[name]||0)/1000;
      const src=ctx.createBufferSource();
      src.buffer=bank;
      src.playbackRate.value=speed;
      const dur=Math.min(limit,(len-skip)/speed);
      send(src,ms,dur,volume,pan,cutoff,.0015,Math.min(.085,dur*.28),pos+skip);
      return src;
    }
    function tone(ms,hz,end,dur,volume,attack=.006) {
      const src=ctx.createOscillator();
      src.frequency.setValueAtTime(hz,ctx.currentTime+ms/1000);
      src.frequency.exponentialRampToValueAtTime(end,ctx.currentTime+ms/1000+dur);
      send(src,ms,dur,volume,0,0,attack,dur-attack-.001);
    }
    function aftershock(hit,echo) {
      const ring=ctx.createOscillator();
      const startRing=hit+250;
      const {vol,t}=send(ring,startRing,1.13,.0053,0,0,.096,.50);
      ring.frequency.setValueAtTime(2390,t);
      ring.frequency.exponentialRampToValueAtTime(2170,t+1.13);
      // Dip under the fracture, then let the distant ringing recover.
      const fracture=t+(echo.crack-250)/1000;
      vol.setValueAtTime(.0046,fracture-.084);
      vol.linearRampToValueAtTime(.0011,fracture-.008);
      vol.setValueAtTime(.0011,fracture+.066);
      vol.linearRampToValueAtTime(.0036,fracture+.198);
      vol.setValueAtTime(.0036,t+.63);
      sample('glassFlex',hit+echo.tremor,.032,.94,.36,4700,.116);
      fractureSound(sample,hit+echo.crack,1);
    }
    fn(sample,tone,aftershock);
  };
  if(bank) play(); else loading?.then(play);
}
// Keep the initial fracture small. Later clicks extend the split with
// irregularly spaced flakes, leaving the transition soundtrack room.
function fractureSound(s,at,level) {
  const i=level-1;
  const speed=[1.09,1.16,1.02,.93][i];
  const pan=.38;
  s('glassSnap',at,.133,speed,pan,7400);
  s('glassSplit',at+[13,22,9,27][i],.042+i*.008,[1.13,.98,1.08,.91][i],pan,6700,.106+.025*i);
  if(i>0) s('glassFlex',at+53+i*9,.044,.98+i*.08,.36,5600,.116);
  s('glassChip',at+[83,66,108,94][i],.046,[.81,.86,.72,.78][i],.46,7900);
  s('glassDust',at+[159,183,170,212][i],.027,.89-i*.046,.32,7600);
  if(i>=2) s('glassChip',at+(i===2?224:249),.023,.7,.41,6900,.107);
}
document.addEventListener('hogrush:glass-split', event=>{
  // Without the foley bank (or with interactive sound off) leave the event
  // uncancelled so rift.js keeps playing its original glass crack.
  if(root.hasAttribute('data-world') || !enabled || !bank) return;
  event.preventDefault();
  stop('glass');
  render('glass',1,s=>fractureSound(s,0,event.detail.level));
});
export function cue(name,p=0) {
  const now=performance.now();
  if(now-(recent.get(name)??-Infinity)<(name==='nod'?110:55)) return;
  recent.set(name,now);
  if(['nod','pull','sheet','flip','wake','nap'].includes(name)) stop(name);
  if(name==='release'||name==='wake'||name==='nap') stop('nod');
  if(name==='wake') stop('nap');
  render(name,1,(s,tone)=>{
    switch(name) {
      case 'nod': {
        const speed=[1.13,1.06,1.18,1.1][variant++%4];
        s('pat',0,.097,speed,0,1250,.116);
        s('oink',37,.058,.99+(speed-1.1)*.43,0,2600);
        break;
      }
      case 'scuff': s('scuff',0,.066,1.25,0,2650,.18); break;
      case 'short': s('air',0,.073,1.24,0,3150); s('twang',62,.099,1.29,0,2600,.17); break;
      case 'release': s('twang',0,.116,.94+.24*p,0,3100,.24); break;
      case 'wake': s('hmm',0,.18,1.02,0,2800); s('cloth',152,.07,1.42); break;
      case 'nap': s('page',0,.085,1.35); s('cloth',180,.095,.86); s('breath',351,.106,.87,0,2100); break;
      case 'flip': s('page',0,.133,1.48+Math.random()*.08); break;
      case 'sheet': {
        const side=p?1:-1;
        s(p?'page':'back',0,.175,p?.93:1.02,-side*.29);
        s('cloth',81,.056,1.26,side*.12);
        s('pat',p?352:311,.085,1.53,side*.32);
        break;
      }
      case 'switch': s('switch',0,.176,p===247?.81:p===587?1.22:1); s('tap',21,.052,1.12); break;
      case 'menu': s(p?'back':'page',0,.125,p?1.58:1.76); s('tap',p?26:115,.083,p?1.2:.91); break;
      case 'copy': tone(0,523,520,.12,.047); tone(95,784,779,.17,.039); break;
      case 'fail': tone(0,238,195,.17,.063); break;
      case 'card': s('wood',0,.153,.95); s('tap',11,.055,.86); break;
      case 'tap': s('wood',0,.128,1.17,0,5400); break;
    }
  });
}
// Loop the vibrating tail of a real rubber band without its pluck transient.
// Crossfade the seam before pitching it, then mix in the quieter rubber creak.
const loops = new Map();
function loopBuffer(name,offset,length,overlap) {
  if (loops.has(name)) return loops.get(name);
  const hz=bank.sampleRate, start=Math.round((clips[name][0]+offset)*hz);
  const n=Math.round(length*hz), fade=Math.round(overlap*hz);
  const buffer=ctx.createBuffer(1,n,hz);
  const x=bank.getChannelData(0), y=buffer.getChannelData(0);
  let peak=0;
  for(let i=0;i<n;i++) {
    const w=i<fade ? .5-.5*Math.cos(Math.PI*i/fade) : 1;
    y[i]=x[start+i]*w+x[start+n+i]*(1-w);
    peak=Math.max(peak,Math.abs(y[i]));
  }
  for(let i=0;i<n;i++) y[i]/=Math.max(.01,peak);
  loops.set(name,buffer);
  return buffer;
}
let band, lastPull=0;
function layer(buffer,cutoff,rate) {
  const source=ctx.createBufferSource(), gain=ctx.createGain(), filter=ctx.createBiquadFilter();
  source.buffer=buffer;
  source.loop=true;
  source.playbackRate.value=rate;
  filter.frequency.value=cutoff;
  gain.gain.value=0;
  source.connect(filter).connect(gain).connect(ctx.destination);
  const item={source,gain,group:'pull'};
  playing.add(item);
  source.onended=()=>playing.delete(item);
  source.start();
  return item;
}
export function stretchBand(p) {
  if (p<.055) { endPull(); return; }
  if (!enabled || !bank || Math.abs(p-lastPull)<.003 || !unlock()) return;
  const now=ctx.currentTime;
  const pitch=.69+1.26*Math.pow(p,1.3);
  if(!band) {
    stop('nod');
    band=[
      layer(loopBuffer('twang',.088,.103,.028),1800,.68),
      layer(loopBuffer('rubber',.049,.353,.056),3150,.79)
    ];
    cue('scuff',p);
  }
  const movement=Math.min(1,Math.abs(p-lastPull)*12);
  lastPull=p;
  band.forEach(({source,gain},i)=>{
    const speed=source.playbackRate;
    speed.setTargetAtTime(i?.74+.58*p:pitch,now,.052);
    const amp=gain.gain;
    // A held pull should settle to silence, even if the pointer stays down.
    const current=amp.value;
    amp.cancelScheduledValues(now);
    amp.setValueAtTime(current,now);
    amp.linearRampToValueAtTime((i?.082:.04+.044*p)*(.68+.32*movement),now+.033);
    amp.setTargetAtTime(0,now+.066,i?.049:.098);
  });
}
export function endPull() {
  band=null;
  lastPull=0;
  stop('pull');
  stop('scuff');
}

export function score(path,hits,power,rate,night,echo) {
  render('rush',rate,(s,_tone,aftershock)=>{
    const hit=path.impact, launch=path.launch, strength=.8+.2*power;
    s('cloth',66,.132,.85);
    s('wind',232,.151,.82);
    s('dirt',735,.21,.94);
    s('scuff',967,.139,.89);
    s('snort',launch-665,.204,.88,0,3800);
    s('scuff',launch-343,.132,1.03);
    s('dirt',launch-30,.235,.84);
    s('twang',launch,.075,1.38,0,2300,.22);
    s('wind',launch-85,.233,.76,-.21);
    s('wind',hit-413,.158,.92,.32);
    path.steps.forEach(({x,time},i)=>{
      const pan=Math.max(-.44,Math.min(.44,x/innerWidth-.5));
      const speed=[1.32,1.22,1.4][i%3];
      if(time<hit-60) {
        s(i%2?'hoof':'hoof2',time-39,.156*strength,speed,pan,3550,.149);
        s('dirt',time+32,.114,speed,pan,4200,.14);
      }
    });
    let previous=-100;
    hits.forEach((time,i)=>{
      if(time-previous>52 && time<hit-47) {
        previous=time;
        s('wood',time,.166,[1.05,1.33,1.17,1.46,1.22][i%5],0,5800,.119);
      }
      s('tap',time+.92*(1270+i*38),.042,1.1+(i%4)*.09);
    });
    s('thud',hit,.39,.78,.26);
    s('pat',hit+8,.203,.8,.27);
    s('dirt',hit+14,.134,.69,.32);
    s('hoof',hit+379,.083,.87,.21,1190,.148);
    aftershock(hit,echo);
    s('grunt',hit+950,.121,.81,.16,715);
    s('wind',hit+1870,.178,.69,.1);
    s('cloth',hit+2440,.069,1.12,-.1);
    s('dirt',hit+2810,.151,1.05);
    s('pat',hit+2820,.111,.96);
    if(night) s('cloth',hit+3650,.089,1.41);
  },path.started);
}
export function cancelScore() { stop(); }
const button=document.createElement('button');
button.type='button';
button.id='home-sound';
button.className='icon-btn';
button.setAttribute('aria-label','首页互动音效（不含彩蛋原声）');
function sync() {
  button.setAttribute('aria-pressed',String(enabled));
  button.title=(enabled?'关闭':'开启')+'首页互动音效（不含彩蛋原声）';
  button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="'+(enabled?'M16 9q2.5 3 0 6M19 6q5 6 0 12':'M16 10l5 5m0-5-5 5')+'"/></svg>';
}
if (window.AudioContext) {
  sync();
  document.querySelector('.header-actions')?.prepend(button);
  const world = new MutationObserver(()=>{button.hidden=root.hasAttribute('data-world');button.style.display=button.hidden?'none':'';});
  world.observe(root,{attributes:true,attributeFilter:['data-world']});
}
button.onclick=()=>{
  enabled=!enabled;
  try { localStorage.setItem(key,enabled?'on':'off'); } catch {}
  sync();
  if(enabled) cue('switch',587);
  else stop();
};
document.addEventListener('visibilitychange',()=>{ if(document.hidden) stop(); });
window.addEventListener('pagehide', () => stop());
document.addEventListener('pointerdown',e=>{
  if(e.isPrimary && !e.button && e.target.closest('#hero-hog-btn,[data-copy-mail],.hero-title-accent,.header-actions,a[href],.card--live,.ink-name,.ink-return')) unlock();
},true);
document.addEventListener('keydown',e=>{
  if(['Enter',' ','ArrowLeft'].includes(e.key) && e.target.closest?.('button,a,[role=button]')) unlock();
},true);
document.addEventListener('click',e=>{
  const el=e.target.closest('a[href],.card--live,#nav-toggle,#theme-toggle,#flightControl');
  if(!el || el.closest('[aria-disabled=true]') || e.defaultPrevented) return;
  if(el.id==='theme-toggle') {
    if(!el.dataset.crack) cue('switch', {dark:247,light:587,system:392}[el.dataset.mode]);
  } else if(el.id==='nav-toggle') cue('menu',el.getAttribute('aria-expanded')!=='true');
  else if(el.closest('.card--live')) {
    if(!String(window.getSelection())) cue('card');
  } else cue('tap');
});
const toast=new MutationObserver(records=>{
  for(const r of records) {
    const target=r.target.closest?.('.copy-toast') || [...r.addedNodes].find(n=>n.matches?.('.copy-toast'));
    if(target) { toast.disconnect(); cue(target.textContent.includes('已复制')?'copy':'fail'); break; }
  }
});
document.querySelector('[data-copy-mail]')?.addEventListener('click',()=>{
  toast.observe(document.body,{childList:true,subtree:true});
},true);
document.addEventListener('hogrush:sheet',e=>cue('sheet',e.detail));
