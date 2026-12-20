let ac,out,noise
export function audio(on){
 if(!ac&&on){
 ac=new AudioContext();out=ac.createGain();out.connect(ac.destination)
 noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate)
 const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 }
 if(ac){ac.resume();out.gain.setTargetAtTime(on?.78:0,ac.currentTime,.008)}
}
function note(freq,amp,len,delay=0,q=0,end=freq){
 const t=ac.currentTime+delay,g=ac.createGain(),s=q?ac.createBufferSource():ac.createOscillator()
 let f=s
 if(q){s.buffer=noise;s.loop=true;f=ac.createBiquadFilter();f.type='bandpass';f.Q.value=q;s.connect(f)}
 f.frequency.setValueAtTime(freq,t);f.frequency.exponentialRampToValueAtTime(end,t+len)
 g.gain.setValueAtTime(.00001,t);g.gain.linearRampToValueAtTime(amp,t+.002);g.gain.exponentialRampToValueAtTime(.00001,t+len)
 f.connect(g);g.connect(out);s.start(t);s.stop(t+len+.01)
}
export function fx(type,v=1){
 if(!ac)return
 const hit=(f,a,d)=>{note(f,a,.135,d,0,f*.81);note(2.17*f,a*.35,.09,d);note(f*5,a*1.6,.11,d,1)}
 const ping=(f,a,d)=>{note(f,a,.19,d);note(f*1.59,a*.33,.22,d);note(f*2.31,a*.22,.1,d)}
 if(type==='snap'){hit(403,.11,0);ping(2310,.054,.002);hit(620,.1,.054);ping(1545,.073,.051)}
 if(type==='hinge'){for(let i=0;i<13;i++)note(760+i*45,.064,.103,.025*i,5,600+i*38);note(320,.17,.43,0,1,1440)}
 if(type==='stop'){hit(258,.19,0);ping(1220,.032,.01);hit(316,.05,.043)}
 if(type==='close'){hit(142,.43,0);hit(315,.19,.017);ping(1780,.08,.025);hit(670,.11,.087)}
 if(type==='tick'){let f=530+Math.random()*165;note(f*3,.145*v,.048,0,1.7);note(f,.032*v,.054);note(f*4.12,.013*v,.052)}
 if(type==='spin'){note(1450,.23,.95,0,1,355);note(370,.14,1.32,0,2,128)}
}

// A loose brass loop and a stiffer case share a short excitation.
// Synthesize free decays at the output sample rate, never crop a playing hit.
let bank, lastImpact=-1
function contact(variant){
 const rate=ac.sampleRate
 const buf=ac.createBuffer(1,Math.ceil(rate*.184),rate)
 const y=buf.getChannelData(0)
 const hard=variant/7
 // The loop rings narrowly, the casing contact is broadband.
 const modes=[[1610,.095,.006,125],[2707,.12,.006,170],
  [4498,.74-.33*hard,.013,42],[4540,.28,.009,127],
  [5600,.26,.008,330],[5950,.31,.01,180],
  [7610,.16+.42*hard,.008,570],[8250,.26*hard,.007,440]]
 for(const [hz,amp,tau,width] of modes){
  const w=2*Math.PI*(hz+width*(Math.random()-.5))/rate
  const r=Math.exp(-Math.PI*width/rate)
  const c=2*r*Math.cos(w),d=r*r
  const a=amp*Math.sqrt(1-d)*Math.sin(w)*(.7+Math.random()*.55)
  let p=0,q=0
  for(let i=0;i<rate*.108;i++){
   const z=c*p-d*q+(Math.random()-.5)
   q=p;p=z
   y[i]+=a*z*Math.exp(-i/(rate*tau))
  }
 }
 let peak=0
 for(let i=0;i<y.length;i++){
  const t=i/rate
  y[i]+=(Math.random()-.5)*.12*Math.exp(-t/.0027)
  y[i]*=Math.min(1,t/.00038)
  peak=Math.max(peak,Math.abs(y[i]))
 }
 for(let i=0;i<y.length;i++)y[i]/=peak
 return buf
}
export function armRattle(){
 try{
  audio(true)
  bank??=Array.from({length:8},(_,i)=>contact(i))
 }catch(error){console.warn(error)}
}
function tap(t,level,hard){
 const src=ac.createBufferSource(),g=ac.createGain()
 src.buffer=bank[Math.floor(Math.random()*4)+(hard?4:0)]
 src.playbackRate.value=.989+.017*Math.random()
 g.gain.value=level
 src.connect(g).connect(out)
 src.start(t)
}
export function motion(speed,turn=false){
 if(!bank)return
 const t=ac.currentTime
 if(t-lastImpact<(turn ? .155 : .29))return
 lastImpact=t
 const energy=(.095+.27*Math.min(1,speed))*(.82+Math.random()*.32)
 const load=turn||speed>.55
 const gap=.036+Math.random()*.059
 tap(t,energy*(load ? .76 : .52),true)
 if(load||Math.random()<.65)tap(t+.012+Math.random()*.011,energy*.22,false)
 if(load||speed>.18){
  tap(t+gap,energy*(load ? .68+Math.random()*.36 : .29),false)
  if(speed>.6)tap(t+gap+.036+.055*Math.random(),energy*.26,true)
 }
}
