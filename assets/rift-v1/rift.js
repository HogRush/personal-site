'use strict';
import {discovery} from './discovery.js?v=3';
import {drawRuins} from './ruins.js?v=ember2';
const $=id=>document.getElementById(id),root=document.documentElement,sky=$('sky'),stage=$('stage'),film=$('film'),read=$('readout'),earth=$('earth'),back=$('rift-return');
const worlds=[
['home','001','原宇宙'],['crt','2199','终端矩阵','#01100c','#74ffc2','#40ed89'],['win','1998','PC时代','#008080','#101020','#000080'],['neo','2077','霓虹都市','#090823','#ddffff','#29f6ff'],['bit','008','Bit王国','#40308a','#fff','#ffde53'],['void','404','余烬世界','#100c12','#ffddd0','#ff6146'],['ink','INK','水墨山河','#f1eddf','#232428','#9c3020'],['manga','MANGA','漫画世界','#fff','#000','#111']];
let W,H,D,c,k,current=0,mode='',raf,oldOverflow,track;
const {PI,sin,cos,min,max,floor,abs,hypot}=Math,tau=PI*2,cl=x=>max(0,min(1,x)),smooth=x=>cl(x)**2*(3-2*cl(x)),rnd=i=>{let x=sin(i*53.57+9.32)*43758;return x-floor(x)};
function size(){
 W=innerWidth;H=innerHeight;D=min(2,devicePixelRatio,2000/max(W,H));
 [k,c]=[sky,film].map(el=>{el.width=W*D;el.height=H*D;let ctx=el.getContext('2d');ctx.scale(D,D);return ctx});
}
function line(g,x,y,u,v,color,width=1){g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()}
function circle(g,x,y,r,color,width=1,a=0,b=tau){g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.arc(x,y,max(.1,r),a,b);g.stroke()}
function glow(g,x,y,r,color){let grad=g.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,color);grad.addColorStop(1,'transparent');g.fillStyle=grad;g.fillRect(x-r,y-r,2*r,2*r)}
function background(t){
 let id=worlds[current][0],g=k;g.clearRect(0,0,W,H);g.save();
 if(id==='crt'){
 g.font='14px monospace';
 for(let i=0;i<W/19;i++)for(let j=0;j<26;j++){g.fillStyle='rgba(51,255,134,'+(.32-j*.012)+')';g.fillText(String.fromCharCode(0x30a0+floor(rnd(i*67+j+floor(t*3))*86)),i*19,(rnd(i)*H+t*(50+rnd(i)*85))%(H+420)-j*16)}
 for(let y=0;y<H;y+=4)line(g,0,y,W,y,'#67ffa819')
 }else if(id==='neo'){
 glow(g,W*.8,H*.45,H*.7,'#fd00b570');glow(g,W*.1,H*.3,H*.64,'#154afa70');
 for(let i=0;i<90;i++){let x=rnd(i)*W,y=H*(.68-rnd(i+6)*.42*abs(x/W-.5)*2),w=rnd(i+10)*62+12;g.fillStyle='#100c2b';g.fillRect(x,y,w,H-y);line(g,x,y,x+w,y,i%2?'#fc41b8':'#57e2ff');for(let j=0;j<13;j++){g.fillStyle=j%2?'#ff4ca555':'#38dbff55';g.fillRect(x+4,y+8+j*10,w*rnd(j+i)*.68,2)}}
 g.fillStyle='#0b0726';g.fillRect(0,H*.68,W,H*.32);
 for(let i=-24;i<=24;i++)line(g,W/2+i*16,H*.68,W/2+i*115,H,'#6455fd88');
 for(let i=0;i<18;i++){let y=H*(.68+.32*((i+t%1)/18)**3);line(g,0,y,W,y,'#ed49ff77')}
 }else if(id==='ink'){
 g.fillStyle='#b53528cc';g.beginPath();g.arc(W*.78,H*.23,min(W,H)*.068,0,tau);g.fill();
 for(let i=0;i<9;i++){g.fillStyle='rgba(28,48,53,'+(.045+i*.022)+')';g.beginPath();g.moveTo(0,H);for(let x=0;x<=W+2;x+=2){let u=x/W*8+i*11;g.lineTo(x,H*(.64+i*.045-abs(x/W-.5)*(.49+.27*cos(u)+.15*sin(4*u)+.06*sin(12*u))+.012*rnd(x+i)))}g.lineTo(W,H);g.fill()}
 for(let i=0;i<15000;i++){g.fillStyle='#36211116';g.fillRect(rnd(i)*W,rnd(i+22)*H,1,1)}
 }else if(id==='manga'){
 for(let x=0;x<W;x+=7)for(let y=0;y<H;y+=7){g.fillStyle='#aaa';g.fillRect(x,y,2,2)}
 g.translate(W/2,H/2);for(let i=0;i<300;i++){g.rotate(tau/300);g.fillStyle='#0b0b0b';g.beginPath();g.moveTo(W*(.19+rnd(i)*.25),0);g.lineTo(W+H,0);g.lineTo(W+H,rnd(i+1)*36);g.fill()}
 }else if(id==='void'){
 drawRuins(g,W,H,t)
 }else if(id==='bit'){
 for(let i=0;i<380;i++){let x=rnd(i)*W,y=((1+rnd(i+91))*H-t*(8+26*rnd(i)))%H;if(y<0)y+=H;g.fillStyle='#ffe8a599';g.fillRect(floor(x/3)*3,floor(y/3)*3,i%4+1,i%4+1)}
 for(let x=0;x<W;x+=16)for(let j=0;j<3;j++){let y=H-16*floor(3+j+abs(x/W-.5)*10*(1+cos(x/94+j)));g.fillStyle=['#8559ce','#362269','#19133a'][j];g.fillRect(x,y,16,H-y)}

 }else if(id==='win'){
 g.fillStyle='silver';g.fillRect(0,H-32,W,32);g.fillStyle='black';g.font='bold 14px system-ui';g.fillText('▣  开始',14,H-10);g.fillText('09:58',W-64,H-10)
 }
 g.restore()
}
const sparkColors={crt:['#91ffbc','#27da6e'],win:['#1747ed','#fafafa'],neo:['#40efff','#ff479a'],bit:['#ffe45e','#ca8bff'],void:['#ffcd70','#ff4514'],ink:['#253739','#bf432c'],manga:['#111','#9c9c9c']};
function world(n){
 current=n;let [id,,,bg,ink,hot]=worlds[n];
 for(const [i,key] of ['--spark-a','--spark-b'].entries()){
  if(n)root.style.setProperty(key,sparkColors[id][i]);else root.style.removeProperty(key)
 }
 const logo=document.querySelector('.hero-logo');
 if(!logo.dataset.original){logo.dataset.original=logo.src;logo.dataset.sizeset=logo.srcset}
 if(n===4&&logo.complete&&logo.naturalWidth){
  const pix=document.createElement('canvas');pix.width=pix.height=28;pix.getContext('2d').drawImage(logo,0,0,28,28);logo.removeAttribute('srcset');logo.src=pix.toDataURL()
 }else if(n!==4&&logo.src!==logo.dataset.original){logo.src=logo.dataset.original;logo.srcset=logo.dataset.sizeset}
 if(!n)for(const key of ['--paper','--ink','--hot'])root.style.removeProperty(key);
 if(n){root.dataset.world=id;['--paper','--ink','--hot'].forEach((v,i)=>root.style.setProperty(v,[bg,ink,hot][i]))}else delete root.dataset.world;
 background(performance.now()/1000);back.hidden=!!mode||!n
}
setInterval(()=>{if(!document.hidden&&[1,3,4,5].includes(current))background(performance.now()/1000)},66);
const main=document.querySelector('main');
let savedY=0;
const learnedKey='hogRush.rift.themeJumpLearned';
let learned=false;
try{learned=localStorage.getItem(learnedKey)==='1'}catch{}
window.addEventListener('storage',e=>{
 if(e.key===learnedKey||e.key===null){learned=e.newValue==='1';clues.reset()}
});
function rememberJump(){
 learned=true;
 try{localStorage.setItem(learnedKey,'1')}catch{}
}
function stop(reset=true){
 clearNotice();
 discharge();
 cancelAnimationFrame(raf);
 if(track){track.pause();track.currentTime=0}
 const restore=!!mode;if(mode)root.style.overflow=oldOverflow;
 mode='';stage.hidden=true;stage.style.cursor='';earth.className='';earth.style.cssText=read.style.cssText='';earth.innerHTML=read.innerHTML='';

 root.removeAttribute('data-jumping');root.style.removeProperty('--eye');main.style.transform=main.style.filter='';
 if(reset)world(0);if(restore)window.scrollTo({top:savedY,behavior:'instant'});back.hidden=!current;clues.reset()
}
function begin(){
 stop(false);savedY=scrollY;oldOverflow=root.style.overflow;root.style.overflow='hidden';
 mode='jump';stage.hidden=false;back.hidden=true;c.clearRect(0,0,W,H);
 warmTrack();
 track.volume=.62;
}
function warmTrack(){
 if(track)return;
 track=new Audio(new URL('./breach.mp3',import.meta.url).href);
 track.preload='auto'
}
function play(fn){
 // Audio may start late on a cold connection. Never rewind a rendered frame.
 const start=performance.now();
 track.play().then(()=>{
  if(!mode||track.paused)return;
  const elapsed=(performance.now()-start)/1000;
  if(elapsed-track.currentTime>.12 && elapsed<track.duration)track.currentTime=elapsed
 }).catch(()=>{}); // Keep visuals running if audio is unavailable.
 function tick(now){
  if(fn(max(0,now-start)/1000)!==false)raf=requestAnimationFrame(tick)
 }
 raf=requestAnimationFrame(tick)
}
// Cyan, magenta and key plates are deliberately out of register.
const inks=[
 ['#15112e','#4351ff','#ff1559','#ffdf47'],
 ['#06192a','#007a84','#28faae','#eeff51'],
 ['#171148','#143ece','#01d5d5','#ff5157'],
 ['#1a073c','#6b1fff','#fc126f','#1cf9ff'],
 ['#220d45','#7347fc','#ff8c47','#ffe144'],
 ['#190b1b','#8d1043','#ff311c','#ffcb76'],
 ['#152537','#327581','#e95543','#fae7b4'],
 ['#110e16','#dcd9d1','#fffdf0','#ff264c'],
 ['#17132c','#387eff','#fa265a','#ffd950']
];
const paper='#fff4d8',black='#0c0819';
function polygon(pts,fill,stroke,width=1){
 c.beginPath();for(let [x,y] of pts)c.lineTo(x,y);c.closePath();
 if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
function tile(size,draw){
 const a=document.createElement('canvas');a.width=a.height=size;draw(a.getContext('2d'));return c.createPattern(a,'repeat')
}
const logo=new Image();logo.src=document.querySelector('.hero-logo').src;
function plates(){
 const dots=tile(12,g=>{g.fillStyle='#04001988';for(let i of [3,9]){g.beginPath();g.arc(i,i,2.45,0,tau);g.fill()}});
 const hatch=tile(8,g=>{for(let i of [-8,0,8])line(g,i,8,i+8,0,'#0b0429aa',2)});
 const grit=tile(170,g=>{for(let i=0;i<5800;i++){g.fillStyle=i%2?'#fff2bf30':'#0a062b38';g.fillRect(rnd(i)*170,rnd(i+2)*170,1+rnd(i+9)*2,1)}});
 const art=ink=>{
  let a=document.createElement('canvas');a.width=a.height=340;let g=a.getContext('2d');
  if(logo.naturalWidth)g.drawImage(logo,0,0,340,340);
  let img=g.getImageData(0,0,340,340),d=img.data;
  for(let i=0;i<d.length;i+=4){
   let val=d[i]*.3+d[i+1]*.6+d[i+2]*.1;
   const rgb=ink|| (val>176?[255,239,180]:val>139?[255,181,54]:val>104?[255,75,54]:[24,8,36]);
   d[i]=rgb[0];d[i+1]=rgb[1];d[i+2]=rgb[2]
  }g.putImageData(img,0,0);return a
 };
 return {dots,hatch,grit,pig:[art([11,7,28]),art([0,238,255]),art([255,0,95]),art()]}
}
function stamp(tex,x,y,w,a,k=1){
 c.save();c.translate(x,y);c.rotate(a);c.scale(w/340,w/340);
 for(let [i,dx,dy] of [[1,-18*k,-5],[2,16*k,6],[0,0,6],[0,-5,-4],[0,4,-3],[3,0,0]]){
  c.drawImage(tex.pig[i],dx-170,dy-170)
 }c.restore()
}
// A stack of independently inked city blocks on either side of the vanishing point.
function city(tex,colors,t,side,m){
 let [dark,mid,hot,light]=colors;
 c.save();c.scale(side,1);
 for(let row=0;row<2;row++){
  let base=W*.5+m*.05;
  for(let j=-1;j<14;j++){
   let seed=j+row*40+side*5,v=((j/12+t*(.14+row*.09)+1.2)%1.2)-.6;
   let y=H*v,h=H*(.06+rnd(seed+7)*.062),x=max(m*.28,base-m*(.13+rnd(seed+6)*.29-row*.17));
   let face=m*(.022+.054*rnd(seed+32)),d=y*.3;
   polygon([[x,y],[x+face,y+d*.29],[base,y+d],[base,y+h+d],[x+face,y+h+d*.29],[x,y+h]],row?dark:mid,black,2);
   polygon([[x,y],[x+face,y+d*.29],[x+face,y+h+d*.29],[x,y+h]],row?mid:hot,black,2);
   for(let k=0;k<5;k++){
    let top=y+k*h/5;
    line(c,x+4,top,x+face,top+d*.29,black,1);
    if(rnd(k+seed*9)>.32)line(c,x+face+4,top+d*.29,base,top+d,k===2?light:hot,1+rnd(k)*2)
   }
  }
 }
 c.restore()
}
function burst(x,y,r,fill,s,points=16){
 let pts=[];for(let i=0;i<points*2;i++){let a=i*PI/points,b=r*(i%2?.59:.82+rnd(i+s)*.29);pts.push([x+b*cos(a),y+b*sin(a)])}
 polygon(pts,fill,black,3)
}
function aperture(r,angle,torn,seed){
 let pts=[];
 for(let i=0;i<6;i++){
  let a=angle+i*PI/3,b=a+PI/3;
  for(let j=0;j<12;j++){
   let q=j/12,k=r+torn*(rnd(i*29+j+seed)-.5);
   pts.push([k*(cos(a)*(1-q)+cos(b)*q),k*(sin(a)*(1-q)+sin(b)*q)])
  }
 }
 if(current===4 || current===2){
   const step=max(6,Math.round(r/21)),out=[];
   for(const [x,y] of pts){
    const u=Math.round(x/step)*step,v=Math.round(y/step)*step;
    if(out.length)out.push([u,out[out.length-1][1]]);
    out.push([u,v])
   }
   out.push([out[0][0],out[out.length-1][1]]);return out
 }
 return pts
}
function transit(tex,t,n,beat,power){
 let m=min(W,H),R=hypot(W,H),[dark,mid,hot,light]=inks[current],frame=floor(t*12),inkTime=frame/12;
 let a=.16*sin(t*3)+n*.21,dist=m*((W<H?.49:.389)-beat*.084+.022*cos(t*5));
 let cx=W*.5+sin(t*4)*m*.029,cy=H*.48+cos(t*3)*m*.023;
 c.save();c.translate(cx,cy);c.lineJoin='bevel';
 if(current===6){
  c.fillStyle='#ede0bc';c.fillRect(-W,-H,W*2,H*2);
  c.fillStyle='#db3d2e';c.beginPath();c.arc(W*.32,-H*.21,m*.119,0,tau);c.fill();
  for(let i=0;i<9;i++){
   const bank=[[-W,H]];
   for(let j=-150;j<=150;j++){
    let x=j*W/130,s=x/W*13+i*11+t*.7;
    bank.push([x,H*(-.16+i*.069+sin(s)*.097+cos(s*4)*.033+rnd(j+i)*.023)])
   }
   bank.push([W,H]);polygon(bank,i%2?'#13233454':'#2944545c')
  }
  for(let j=0;j<21;j++){
   let a0=rnd(j)*tau-t*.5,r=dist*(.96+rnd(j+4)*.53);
   circle(c,0,0,r,j%6?'#101825bc':'#bc2119',rnd(j+45)*14,a0,a0+rnd(j+128)*1.7)
  }
  for(let i=0;i<360;i++){
   let r=dist*(1+rnd(i+21)**2),u=tau*rnd(i)+t*.15;
   c.fillStyle=i%9?'#0b1d28bb':'#af251a';c.beginPath();c.ellipse(r*cos(u),r*sin(u),.7+5*rnd(i)**5,.8+9*rnd(i+38)**4,u,0,tau);c.fill()
  }
 }else if(current===7){
  c.fillStyle=paper;c.fillRect(-W,-H,W*2,H*2);
  c.fillStyle=tex.dots;c.fillRect(-W,-H,W*2,H*2);
  for(let i=0;i<280;i++){
   let u=tau*rnd(i)+inkTime*.11,r=dist*(.86+rnd(i+1)**2*.76),w=.0005+rnd(i+7)**3*.033;
   polygon([[r*cos(u),r*sin(u)],[R*cos(u-w),R*sin(u-w)],[R*cos(u+w),R*sin(u+w)]],i%21?black:light)
  }
 }else{
 // Offset printed spokes. The camera moves continuously, ink marks update on twos.
 c.fillStyle=dark;c.fillRect(-W,-H,W*2,H*2);
 for(let i=0;i<48;i++){
  let u=tau*i/48+a,b=u+tau/48+.001;
  let tri=[[0,0],[R*cos(u),R*sin(u)],[R*cos(b),R*sin(b)]];
  polygon(tri,[dark,mid,hot,mid,dark,mid][i%6]);
  if(i%3)polygon(tri,i%2?tex.hatch:tex.dots)
 }
 for(let side of [-1,1])city(tex,inks[current],t,side,m);
 for(let j=0;j<6;j++){
  let q=((j/6+t*.62+.025*n)%1),rad=dist*(1+q*q*2.1),tilt=a+q*.53;
  let ring=aperture(rad,tilt,3+j*.2,j+floor(t*6));
  polygon(ring,null,j%2?black:dark,5+q*20);
  polygon(ring,null,[light,hot,paper][j%3],1+q*6)
 }
 for(let i=0;i<135;i++){
  let u=rnd(i+5)*tau+a,q=(rnd(i*5)+t*(.38+.66*rnd(i)))%1;
  let r=dist*(.9+q*q*1.8),l=m*(.04+.47*rnd(i+7)),w=(.001+.007*rnd(i+9));
  polygon([[r*cos(u),r*sin(u)],[(r+l)*cos(u-w),(r+l)*sin(u-w)],[(r+l)*cos(u+w),(r+l)*sin(u+w)]],[black,light,hot,paper][i%4])
 }
 }
 // Broken registration, then a torn window through to the live page.
 let boundary=aperture(dist,a,m*(current===6?.084:.018),frame);
 for(let [x,y,col,w] of [[0,0,black,35],[-9,-3,'#00efff',18],[9,3,'#ff164e',17],[0,0,paper,11],[0,0,black,3]]){
  c.save();c.translate(x,y);polygon(boundary,null,current===6?(x<0?'#962217':x>0?'#1c2834':col):col,w);c.restore()
 }
 c.fillStyle=tex.grit;c.fillRect(-W,-H,W*2,H*2);
 c.globalCompositeOperation='destination-out';polygon(boundary,black);c.globalCompositeOperation='source-over';
 c.restore();
 // Add printed screentone to the actual DOM at the cut.
 c.save();c.globalAlpha=.09+.26*beat;c.fillStyle=tex.dots;c.fillRect(0,0,W,H);c.restore();
 if(W>670&&current!==6){
  let side=n%2?1:-1,x=W*.5+side*W*(.34+.04*beat),y=H*(.52+.11*sin(t*3));
  c.save();c.translate(x,y);c.rotate(.14*side+.07*sin(inkTime*4));c.scale(-side,1);
  burst(0,0,m*.143,light,frame,13);stamp(tex,0,0,m*.189,-.2,1+beat);c.restore()
 }
 if(beat>.15){
  for(let i=0;i<7;i++){
   let y=rnd(frame+i)*H,h=1+rnd(frame*2+i)*H*.025;
   c.drawImage(film,0,y*D,W*D,h*D,(rnd(i)-.5)*beat*W*.28,y,W,h)
  }
 }
 film.style.opacity=power
}

function impact(tex,t,final){
 let m=min(W,H),r=hypot(W,H),f=floor(t*12);
 c.save();c.translate(W/2,H*.48);c.rotate(-.11+.024*sin(f*17));
 c.fillStyle=black;c.fillRect(-r,-r,2*r,2*r);
 for(let j=-1;j<=1;j++){
  c.save();
  let w=W*.35;c.transform(1,0,-.22,1,w*j,0);
  c.fillStyle=['#08dbe3','#ffdc3d','#ff1c58'][j+1];c.fillRect(-w*.48,-H,w*.96,H*2);
  c.beginPath();c.rect(-w*.48,-H,w*.96,H*2);c.clip();
  c.fillStyle=j?tex.hatch:tex.dots;c.fillRect(-w,-H,w*2,H*2);
  c.transform(1,0,.22,1,0,0);
  let y=j*H*.13;
  burst(0,y,m*.36,j?paper:'#ff5226',f,21);
  stamp(tex,0,y,m*(.63+f%3*.035),j*.27,1.3);c.restore()
 }
 c.fillStyle=tex.grit;c.fillRect(-r,-r,r*2,r*2);
 c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
 const fs=min(W*.162,H*.24);
 c.font='italic 1000 '+fs+'px Impact,Arial Black,system-ui';
 const word=final?'RUSH!!':'ZAP!';
 c.lineWidth=fs*.12;c.strokeStyle=black;
 c.strokeText(word,3,m*.23+7);c.fillStyle='#ff0856';c.fillText(word,3,m*.23+7);
 c.strokeText(word,0,m*.23);c.fillStyle=paper;c.fillText(word,0,m*.23);
 c.restore()
}
const notice=$('rift-notice');
function clearNotice(){
 notice.hidden=true;notice.removeAttribute('data-cue');notice.style.cssText='';
}
function showNotice(name){
 if(notice.dataset.cue===name)return;
 notice.hidden=false;notice.dataset.cue=name;notice.style.cssText=''
}
function flightNotice(t,n,beat,cut){
 if(n===0||cut||n>9){clearNotice();return}
 showNotice('transit');
 const kick=reduced.matches?0:beat;
 const shift=kick*(n%2?-1:1);
 notice.style.setProperty('--kick',1+.095*kick);
 notice.style.setProperty('--dx',shift*10+'px');
 notice.style.setProperty('--offset',shift*(2+n*.45)+'px');
 $('flight-count').textContent='0'+n+' / 09'
}
function landNotice(t){
 showNotice('land');
 const age=t-6.76;
 if($('landing-name').textContent!==worlds[current][2]){
  $('landing-id').textContent='EARTH–'+worlds[current][1];
  $('landing-name').textContent=worlds[current][2]
 }
 const fade=smooth(age/.23)*(1-smooth((age-1.78)/.32));
 notice.style.opacity=String(fade);
 notice.style.setProperty('--rise',(reduced.matches?0:(fade-1)*20)+'px')
}

function jump(origin=null){
 begin();
 // The transform origin is relative to main, not to the document.
 const top=main.getBoundingClientRect().top;
 root.style.setProperty('--eye',(H*.5-top)+'px');
 let offset=0,fit=.82;
 const tex=plates(),times=[0,1.1,1.96,2.71,3.36,3.92,4.40,4.80,5.14,5.42,5.98];
 let pool=worlds.map((_,i)=>i).filter(i=>i!==0&&i!==current);
 for(let i=pool.length-1;i>0;i--){let j=floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
 let seq=[current,...pool,...pool];seq[10]=pool.find(i=>i!==seq[9]);
 let last=-1;
 clearNotice();root.setAttribute('data-jumping','');
  play(t=>{
  let n=times.findLastIndex(v=>v<=t),dt=t-times[n],beat=n?Math.exp(-dt*8):0;
  let power=smooth((t-.18)/.86)*(1-smooth((t-6.02)/.8));
  if(n!==last){
   last=n;
   if(n!==0)world(seq[n]);
   // Recenter the visible hero inside the aperture, including short windows.
   main.style.transform='none';
   const box=main.querySelector('.hero-inner').getBoundingClientRect();
   offset=scrollY<80 ? box.top+box.height*.5-H*.5 : 0;
   fit=scrollY<80 ? min(.82,min(H,W)*(W<H?.72:.54)/box.height) : .82;
   let w=worlds[current];
   earth.innerHTML='<em>EARTH–'+w[1]+'</em><b>'+w[2]+'</b>';
   read.textContent=n===10?'落地！':n?'HOG RUSH  /  0'+n:'HOG RUSH  /  00'
  }
  const cut=t>.92&&t<1.1||t>5.57&&t<5.98;
  if(t<6.76)flightNotice(t,n,beat,cut);
  if(t>=6.76)landNotice(t);
  earth.style.opacity=read.style.opacity=cut?'0':String(smooth((t-.72)/.18)*(1-smooth((t-6.64)/.76)));
  if(n<10)read.style.opacity='0';
  if(n===10)earth.style.opacity=read.style.opacity='0';
  earth.style.transform='translateX(-50%) rotate(-6deg) scale('+(1+beat*.16)+')';
  const scale=1-power*(1-fit)+beat*.22;
  const lift=-(offset*scale+H*.02)*power;
  main.style.transform='translateY('+lift+'px) scale('+scale+') rotate('+(sin(t*4)*power*3)+'deg)';
  main.style.filter=beat>.05?'drop-shadow('+beat*11+'px 0 #00ebff) drop-shadow(-'+beat*15+'px 0 #ff005c)':'';
  c.clearRect(0,0,W,H);film.style.opacity=1;
  if(cut)impact(tex,t,t>5);
  else if(power>0)transit(tex,t,n,beat,power);
  if(origin?.x!=null&&!reduced.matches&&t<.32){if(!power)film.style.opacity=1;releaseBolt(t,origin)}
  if(t>8.86){
   if(origin?.x!=null)rememberJump();
   stop(false);

   return false
  }
  })
}


back.onclick=()=>stop();
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape')return;
 if(charge)discharge();else if(mode||current)stop()
});
// Charge 3 is the ready state in both flows. Keep the chosen flow until it ends.
const toggle=$('theme-toggle'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const timelineHint=document.createElement('span');
timelineHint.id='timeline-hint';
timelineHint.textContent='时间线正在崩塌。。。';
timelineHint.setAttribute('aria-hidden','true');
toggle.appendChild(timelineHint);
let charge=0,ctx,source,flashTimer;
const clues=discovery(toggle,reduced,()=>!learned&&!mode&&!current,sparkFrame);
function sizzle(){
 try{
  source?.stop();
  ctx??=new AudioContext();ctx.resume().catch(()=>{});
  const rate=ctx.sampleRate,samples=ctx.createBuffer(1,Math.ceil(rate*.13),rate),out=samples.getChannelData(0);
  // Two short, soft contact transients with no sustained buzz.
  for(const [start,duration,level] of [[0,.065,.072],[.073,.05,.033]]){
   for(let i=0;i<rate*duration;i++){
    const t=i/rate,u=t/duration;
    const env=(1-Math.exp(-t/.002))*Math.exp(-u*5)*(1-u);
    out[Math.floor(start*rate)+i]=level*(.55+.22*charge)*env*(.7*(Math.random()*2-1)+.36*sin(tau*t*(680-190*u)));
   }
  }
  const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=2600;filter.Q.value=.38;
  source=ctx.createBufferSource();source.buffer=samples;source.connect(filter).connect(ctx.destination);
  source.onended=()=>filter.disconnect();source.start()
 }catch{}
}
const sparks=document.createElement('canvas');
sparks.width=sparks.height=136;sparks.setAttribute('aria-hidden','true');toggle.appendChild(sparks);
const g=sparks.getContext('2d');g.scale(2,2);g.translate(34,34);
const slices=document.createElement('span');
slices.className='signal-slices';slices.setAttribute('aria-hidden','true');
toggle.appendChild(slices);
function glitchSlices(f,live){
 if(charge<2||reduced.matches||(!live&&charge===2)){
  slices.hidden=true;return
 }
 const icon=toggle.dataset.mode;
 if(slices.dataset.icon!==icon){
  const svg=toggle.querySelector(':scope > .icon-'+(icon==='system'?'monitor':icon==='dark'?'moon':'sun'));
  slices.replaceChildren(...[0,1,2].map(()=>svg.cloneNode(true)));
  slices.dataset.icon=icon
 }
 slices.hidden=false;
 const strength=charge===3?(live?1:.57):.4;
 for(let j=0;j<3;j++){
  const y=j*29+6+rnd(f*7+j)*14;
  const dx=(j===1?-1:1)*(3+5*rnd(f*13+j))*strength;
  const piece=slices.children[j];
  piece.style.clipPath='inset('+y+'% 0 '+(100-y-9-rnd(f+j)*10)+'% 0)';
  piece.style.transform='translateX('+dx+'px)';
 }
}
function sparkFrame(f=0) {
 clearTimeout(flashTimer);
 g.clearRect(-34,-34,68,68);
 if(document.hidden||reduced.matches){
  toggle.classList.remove('glitch');slices.hidden=true;return
 }
 const dark=root.classList.contains('dark')||['crt','bit','neo','void'].includes(root.dataset.world);
 const [cyan,pink]=sparkColors[root.dataset.world]||[dark?'#40efff':'#0087ac',dark?'#ff479a':'#ca1763'];
 const echo=!!toggle.dataset.echo;
 const near=echo?4:clues.near;
 const phase=f%[24,20,16,15][charge];
 const live=echo||phase<[2+near*2,5,7,9][charge]||(charge>0&&f<9);
 const count=near>=2?(echo?3:2):live?[1,2,2,4][charge]:[1,1,2,3][charge];
 toggle.classList.toggle('glitch',live&&f%4!==3);
 glitchSlices(f,live);
 g.globalAlpha=(live?[.46+near*.13,.85,.96,1]:[.21+near*.17,.48,.63,.86])[charge];
 for(let j=0;j<count;j++){
  const seed=f*37+j*101;
  const angle=(j<2?j*PI:(j-2)*PI+PI/2)+(rnd(Math.floor(f/3)*7+j)-.5)*1.04;
  const reach=[5+near*2.65,13,16,21][charge]*(live?1:.8)*(.74+.32*rnd(seed+16));
  const color=near||charge===3?(j%2?pink:cyan):charge===2&&j===1&&f%3!==1?pink:cyan;
  g.save();g.rotate(angle);g.translate(7,rnd(seed)*5-2.5);
  const points=[[0,0]];
  const steps=[near?6:4,6,6,8][charge];
  for(let i=1;i<=steps;i++){
   let x=i/steps*reach,y=(rnd(seed+i)-.5)*(2+charge*1.2+near*.62)+(i%2?1:-1)*(.5+charge*.44);
   points.push([x,y])
  }
  g.lineJoin='bevel';g.lineCap='round';
  g.beginPath();for(const pt of points)g.lineTo(...pt);
  if(charge>=2){
   const [x,y]=points[3];
   g.moveTo(x,y);g.lineTo(x+2,y-3);g.lineTo(x+4,y-2);g.lineTo(x+reach*.42,y-5-rnd(seed+33)*2)
  }
  g.shadowBlur=[0,1,3,5][charge];g.shadowColor=color;g.strokeStyle=color;
  g.lineWidth=[.75+near*.13,1.15,1.35,1.75][charge];g.stroke();
  if(charge===3){
   g.shadowBlur=0;g.strokeStyle=dark?'#efffff':'#ffeefc';g.lineWidth=.62;g.stroke()
  }
  if(charge>0&&live){
   g.fillStyle=color;g.fillRect(reach*.6,5,charge+1,1);
   if(charge===3)g.fillRect(reach+2,-2,1.6,1.6)
  }
  g.restore()
 }
 if(live&&f%3===0){
  g.fillStyle=pink;g.fillRect(-8,-3,3+charge*1.6,.8);
  g.fillStyle=cyan;g.fillRect(3,3,3+charge*1.5,.8)
 }
 if(charge===3){
  for(let j=0;j<(live?6:3);j++){
   const sign=j%2?-1:1;
   g.fillStyle=sign===1?cyan:pink;
   g.fillRect(sign*(6+rnd(f+j)*12),Math.round(rnd(f*9+j)*22)-11,sign*(3+rnd(j+f)*8),j%3?1:1.5)
  }
 }
 g.globalAlpha=1;
 flashTimer=setTimeout(()=>sparkFrame(f+1),live?[109-near*12,91,76,58][charge]:[196-near*37,145,110,85][charge])
}
function setCharge(level){
 charge=level;
 toggle.dataset.charge=String(level);
 toggle.classList.toggle('charged',level>0);
 toggle.dispatchEvent(new Event('rift:sync'));
 sparkFrame()
}
function discharge(){
 if(!charge)return;
 source?.stop();source=null;
 setCharge(0)
}
toggle.addEventListener('click',e=>{
 if(!mode&&charge<3)return;
 e.stopImmediatePropagation();e.preventDefault();
 if(mode)return;
 const b=toggle.getBoundingClientRect();
 jump({x:b.left+b.width/2,y:b.top+b.height/2})
},true);
toggle.addEventListener('click',()=>{

 const shortcut=learned;
 warmTrack();
 setCharge(!charge&&shortcut?3:charge+1);
 clues.leak(charge);sizzle()
});
document.addEventListener('visibilitychange',()=>sparkFrame());
reduced.addEventListener('change',()=>sparkFrame());
setCharge(0);
function releaseBolt(t,origin){
 const p=smooth(t/.32),x=origin.x+(W*.5-origin.x)*p,y=origin.y+(H*.48-origin.y)*p;
 c.save();c.globalAlpha=.62*sin(PI*p);
 const tail=cl(p-.085);
 line(c,origin.x+(W*.5-origin.x)*tail,origin.y+(H*.48-origin.y)*tail,x,y,'#53d5df',1);
 glow(c,x,y,9,'#70edf6');c.restore()
}
window.addEventListener('resize',()=>{if(innerWidth===W&&abs(innerHeight-H)<2)return;if(mode)stop();size();background(0)});
size();
// A pointer click on an already keyboard-focused button can leave the focus ring latched.
toggle.addEventListener('pointerdown',()=>toggle.classList.add('pointer-focus'));
function keyboardFocus(){toggle.classList.remove('pointer-focus')}
toggle.addEventListener('blur',keyboardFocus);
document.addEventListener('keydown',keyboardFocus,true);
