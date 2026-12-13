// The lab keeps discovery cues enabled independently of the jump shortcut.
export function discovery(button, reduced, available, redraw) {
 let idle, hover, swap, restore, finish, frame, pointer, near=0;


 const active=()=> !document.hidden && !reduced.matches && available()
   && !document.querySelector('[data-infinity]:not([data-mode=idle]),[data-infinity-finale],.site-nav.is-open');
 const hint=document.createElement('span');
 hint.className='rift-whisper';
 hint.setAttribute('aria-hidden','true');
 const normal='切换深浅模式';
 const artifacts=new Set();
 function clearArtifacts(){
  for(const el of artifacts)el.remove();
  artifacts.clear();
 }
 function transient(el,duration,opacity){
  el.setAttribute('aria-hidden','true');
  el.classList.add('rift-fragment');
  artifacts.add(el);
  document.body.append(el);
  const a=el.animate([{opacity:0},{opacity,offset:.16},{opacity:opacity*.72,offset:.65},{opacity:0}],{duration});
  a.onfinish=()=>{el.remove();artifacts.delete(el)};
 }
 function clearHover(){
  clearTimeout(hover);clearTimeout(swap);clearTimeout(restore);
  hint.remove();
  if(button.hasAttribute('data-whisper')){
   delete button.dataset.whisper;
   button.dispatchEvent(new Event('rift:sync'));
  }
 }
 function setNear(n){
  if(n===near)return;
  near=n;
  if(n)button.dataset.near=n;else delete button.dataset.near;
  redraw();
 }
 function leave(){pointer=null;setNear(0);clearHover()}
 function reset(){
  clearTimeout(idle);clearTimeout(finish);
  delete button.dataset.echo;
  leave();clearArtifacts();
 }
 function schedule(first=false){
  clearTimeout(idle);
  if(reduced.matches||document.hidden||!available())return;
  idle=setTimeout(()=>{
   if(active()&&button.dataset.charge==='0'){
    button.dataset.echo=button.dataset.mode==='dark'?'sun':'moon';
    redraw();
    finish=setTimeout(()=>{delete button.dataset.echo;redraw()},860);
   }
   schedule()
  },first?8000+Math.random()*7000:35000+Math.random()*25000)
 }
 function update(){
  frame=0;
  if(!pointer||!active()||button.dataset.charge!=='0'){setNear(0);return}
  const b=button.getBoundingClientRect();
  const d=Math.hypot(pointer.x-b.x-b.width/2,pointer.y-b.y-b.height/2);
  setNear(d<48?3:d<100?2:d<175?1:0);
 }
 function request(){if(!frame)frame=requestAnimationFrame(update)}
 window.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse'||e.clientY>260){
   if(near)setNear(0);
   pointer=null;return
  }
  pointer={x:e.clientX,y:e.clientY};request()
 },{passive:true});
 window.addEventListener('scroll',()=>{if(pointer)request()},{passive:true});
 document.documentElement.addEventListener('pointerleave',leave);
 window.addEventListener('blur',leave);
 button.addEventListener('pointerleave',clearHover);
 button.addEventListener('pointerenter',e=>{
  if(e.pointerType!=='mouse'||!active()||button.dataset.charge!=='0')return;
  clearHover();
  button.dataset.whisper='';
  button.removeAttribute('title');
  hover=setTimeout(()=>{
   if(!active()||!button.matches(':hover'))return clearHover();
   hint.textContent=normal;
   button.append(hint);
  },560);
  swap=setTimeout(()=>{
   if(!hint.isConnected||!active())return;
   hint.textContent='切换世界线';
   hint.animate([{translate:'-1px',textShadow:'2px 0 #db397f'},{translate:'1px',textShadow:'-1px 0 #11ccde'},{translate:'0'}],{duration:140});
   restore=setTimeout(()=>hint.textContent=normal,420);
  },1500)
 });
 function sync(){reset();schedule(true)}
 reduced.addEventListener('change',sync);
 document.addEventListener('visibilitychange',sync);
 schedule(true);
 function leak(level){
  leave();delete button.dataset.echo;clearArtifacts();
  if(!active())return;
  if(level<3)button.removeAttribute('title');
  if(level===1){
   const b=button.getBoundingClientRect();
   const strip=document.createElement('span');
   strip.className='rift-code';
   strip.textContent='01 ﾘﾌﾄ 01';
   strip.style.left=Math.round(b.left-95)+'px';
   strip.style.top=Math.round(b.top+b.height/2-8)+'px';
   transient(strip,225,.85);
  }else if(level===2){
   const hero=document.querySelector('.hero-logo');
   const rect=hero.getBoundingClientRect();
   const logo=rect.top>70&&rect.bottom<innerHeight?hero:document.querySelector('.brand-mark');
   const b=logo.getBoundingClientRect();
   const pixel=document.createElement('canvas');
   pixel.width=pixel.height=logo===hero?22:12;
   if(!hero.complete||!hero.naturalWidth)return;
   pixel.getContext('2d').drawImage(hero,0,0,pixel.width,pixel.height);
   Object.assign(pixel.style,{left:b.left+3+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px',imageRendering:'pixelated',filter:'saturate(1.45) drop-shadow(-4px 0 #6c50d3)'});
   transient(pixel,260,1);
   logo.animate([{opacity:1},{opacity:.08,offset:.16},{opacity:.1,offset:.7},{opacity:1}],{duration:260});
  }else if(level===3){
   for(const right of [false,true]){
    const panel=document.createElement('canvas');
    panel.width=144;panel.height=100;
    const g=panel.getContext('2d');
    const sky=g.createLinearGradient(0,0,144,90);
    sky.addColorStop(0,'#141052');sky.addColorStop(1,'#bd166e');
    g.fillStyle=sky;g.fillRect(0,0,144,100);
    for(let i=0;i<10;i++){
     const x=i*15,y=12+Math.floor(Math.random()*55);
     g.fillStyle='#0c0926';g.fillRect(x,y,14,100);
     g.fillStyle=i%2?'#f3319a':'#3defff';g.fillRect(x,y,14,1);
     for(let j=y+6;j<100;j+=6)g.fillRect(x+2,j,Math.random()*10,1)
    }
    Object.assign(panel.style,{width:'min(19vw,160px)',height:'auto',[right?'right':'left']:'0',top:right?'56%':'35%',scale:right?'-1 1':'1',maskImage:'linear-gradient(90deg,black,transparent)',clipPath:'polygon(0 0,78% 0,78% 8%,0 8%,0 14%,100% 14%,100% 71%,0 71%,0 78%,62% 78%,62% 83%,0 83%)'});
    transient(panel,300,.76)
   }
  }
 }
 return {reset:sync,leak,get near(){return near}}
}
