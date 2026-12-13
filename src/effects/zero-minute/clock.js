/* exported clockBank */
// CC0 field recordings: Marble Toast / File:Tick2.ogg and Saaabaaato / File:Clock_(tic_tac).ogg (Wikimedia Commons).
// Each file packs five separate half-second samples, with room tails baked in.
const clockBank=(()=>{
 const root=new URL('.',document.currentScript.src),cache=new WeakMap();
 function load(ctx,n=2){
   if(!cache.has(ctx))cache.set(ctx,new Map());
   const sounds=cache.get(ctx);
   if(!sounds.has(n))sounds.set(n,fetch(new URL('clock-'+n+'.mp3',root)).then(r=>{
     if(!r.ok)throw Error('Clock sample unavailable');return r.arrayBuffer();
   }).then(b=>ctx.decodeAudioData(b)).catch(e=>{sounds.delete(n);throw e}));
   return sounds.get(n);
 }
 function play(ctx,buf,start,nodes){
   const gain=ctx.createGain();gain.gain.value=1.85;gain.connect(ctx.destination);
   for(let i=0;i<5;i++){
     const s=ctx.createBufferSource();s.buffer=buf;s.connect(gain);
     s.start(start+i,i*.5,.5);nodes.push(s);
   }
 }
 return {load,play};
})();
