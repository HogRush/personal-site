import {projectReader} from './thordata-identity.js?v=20261223-visor2'
import * as T from '../assets/thordata-visor/three.js'

const root=document.documentElement
const capture=window.__visorCapture||{}
const prepareScan=capture.prepareScan||(()=>[])
const decodeNode=capture.decodeNode||(()=>{})
const reveal=capture.reveal||(fast=>{if(fast!==undefined)root.dataset.optics='open'})
const scanKey=window.__visorKey||'hogrush.thordata.refine.v2.unlocked'
const layer=document.createElement('canvas')
layer.id='visorFX'
layer.hidden=true
layer.setAttribute('aria-hidden','true')
document.body.append(layer)
const dock=document.getElementById('visorControls')
const trigger=dock&&dock.querySelector('button')
const slot=dock&&dock.closest('.scan-slot')
const firstValue=slot&&slot.querySelector('.cs-stat-num')
function scanUsed(){
 try{if(localStorage.getItem(scanKey)==='1')return true}catch{}
 try{return sessionStorage.getItem(scanKey)==='1'}catch{return false}
}
function markUsed(){
 try{localStorage.setItem(scanKey,'1')}catch{try{sessionStorage.setItem(scanKey,'1')}catch{}}
}
const lifetime=new AbortController()
let ac,bus,raf=0,start=0,fast=false,sfxRun=0,sfxNodes=[]
// Sound clips: CC0 edits credited in assets/thordata-visor/scan-sources.txt.
const sfxFiles={
 scan:new URL('../assets/thordata-visor/readhead.mp3',import.meta.url).href,
 helmet:new URL('../assets/thordata-visor/visor-lock.mp3',import.meta.url).href,
 voice:new URL('../assets/thordata-visor/voice-release.mp3',import.meta.url).href
}
const media=window.__visorMedia
function clipBuffer(name,url){
 if(media&&typeof media.get==='function')return media.get(name)
 let options
 try{if(typeof AbortSignal!=='undefined'&&AbortSignal.timeout)options={signal:AbortSignal.timeout(8000)}}catch{}
 return fetch(url,options).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
}
const sfxRaw=Object.fromEntries(Object.entries(sfxFiles).map(([k,url])=>[k,clipBuffer(k,url)]))
const sfxBuf={}
async function loadClip(key){
 if(sfxBuf[key])return sfxBuf[key]
 const raw=await sfxRaw[key]
 if(!raw||!ac)return null
 return sfxBuf[key]=await ac.decodeAudioData(raw.slice(0))
}
const scanStart=.44,scanDuration=1.85,scanEnd=scanStart+scanDuration
// Raise the sample slightly at a data row, without layering more beeps.
let scanGain,scanUntil=0
function hitSound(){
 if(!scanGain||!ac)return
 const t=ac.currentTime
 if(t>=scanUntil-.095||t<scanGain.busyUntil)return
 scanGain.busyUntil=t+.09
 const g=scanGain.gain
 g.setValueAtTime(.94,t)
 g.linearRampToValueAtTime(1.17,t+.012)
 g.linearRampToValueAtTime(.94,t+.087)
}
function stopAudio(){
 scanGain=null
 sfxRun++
 for(const src of sfxNodes){try{src.stop();src.disconnect()}catch{}}
 sfxNodes=[]
 if(bus){try{bus.disconnect()}catch{};bus=null}
}
function playClip(key,delay,gainValue,runId,baseTime){
 loadClip(key).then(buf=>{
  if(!buf||runId!==sfxRun||!ac||!bus)return
  const src=ac.createBufferSource(),g=ac.createGain()
  src.buffer=buf;g.gain.value=gainValue
  if(key==='helmet')src.playbackRate.value=1.14
  if(key==='scan'){
   scanGain=g
   scanGain.busyUntil=baseTime+scanStart
   scanUntil=baseTime+scanEnd
  }
  src.connect(g).connect(bus)
  const target=baseTime+delay
  const offset=Math.max(0,ac.currentTime-target)
  if(offset>=buf.duration)return
  src.start(Math.max(ac.currentTime,target),offset*src.playbackRate.value)
  sfxNodes.push(src)
  src.onended=()=>{sfxNodes=sfxNodes.filter(n=>n!==src)}
 }).catch(()=>{})
}
function score(){
 try{
  stopAudio()
  if(!ac)ac=window.__visorAudioContext||new AudioContext({latencyHint:'interactive'})
  try{ac.resume()}catch{}
  bus=ac.createGain();bus.gain.value=1;bus.connect(ac.destination)
  const runId=sfxRun,baseTime=ac.currentTime
  playClip('helmet',0,.72,runId,baseTime)
  playClip('voice',fast?.8:scanEnd,.88,runId,baseTime)
  if(!fast)playClip('scan',scanStart,.94,runId,baseTime)
 }catch{}
}
const shell=document.createElement('div')
shell.id='helmet';shell.className='gold'
shell.hidden=true
shell.setAttribute('aria-hidden','true')
document.body.append(shell)
shell.append(layer)
layer.hidden=false
// The optical scan and contour remain usable without a 3D context.
let renderer
try{if(layer.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'high-performance'}))renderer=new T.WebGLRenderer({canvas:layer,alpha:true,antialias:false,powerPreference:'high-performance'})}catch{layer.hidden=true}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,1,8000)
const target=new T.WebGLRenderTarget(1,1,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,depthBuffer:false})
const composite=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,2)
const uniforms={src:{value:target.texture},gain:{value:1},softness:{value:0},time:{value:0}}
composite.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
 uniforms,vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`varying vec2 v;uniform sampler2D src;uniform float gain,time,softness;
 void main(){
 vec2 p=v-.5;vec2 q=.5+p*(1.+.044*dot(p,p));
 vec2 d=p*.00115;
 vec3 a=vec3(texture2D(src,q+d).r,texture2D(src,q).g,texture2D(src,q-d).b);
 a=mix(a,textureLod(src,q,1.7).rgb,softness);
 vec3 glow=textureLod(src,q,2.2).rgb*.41+textureLod(src,q,4.).rgb*.49+textureLod(src,q,6.).rgb*.55;
 vec3 ghost=textureLod(src,q*1.045-.02,2.).bgr*.08;
 vec3 col=(a*1.42+glow+ghost)*gain*(.97+.03*sin(v.y*2600.+time));
 col=1.-exp(-col*1.18);gl_FragColor=vec4(col,max(col.r,max(col.g,col.b)));
 }`
})))
const ice='#a4e9ff',white='#fff8e7',gold='#ffb260',blue='#3489ec',tau=Math.PI*2
const core=new T.Group()
scene.add(core)
let group,active=false,px=0,py=0,mx=0,my=0,W,H,U
const spin=[],nodes=[]
// Rasterize only the fine engraving on each separate curved glass surface.
function glass(w,h,z,draw,bow=0){
 const cv=document.createElement('canvas')
 cv.width=Math.ceil(w*2);cv.height=Math.ceil(h*2)
 const c=cv.getContext('2d');c.scale(2,2);c.translate(w/2,h/2)
 function line(pts,col=ice,l=1,fill){
  c.beginPath();for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
  if(fill){c.closePath();c.fillStyle=fill;c.fill()}
  c.strokeStyle=col;c.lineWidth=l;c.stroke()
 }
 function arc(r,a,b,col,l=1){c.beginPath();c.arc(0,0,r,a,b);c.strokeStyle=col;c.lineWidth=l;c.stroke()}
 function txt(s,x,y,n,col=white){c.fillStyle=col;c.font='600 '+n+'px Menlo,monospace';c.fillText(s,x,y)}
 function light(x,y,r,col){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  for(const [p,a] of [[0,'#ffffff'],[.09,col],[.32,col+'57'],[1,col+'00']])g.addColorStop(p,a)
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
 }
 draw({c,line,arc,txt,light})
 const map=new T.CanvasTexture(cv)
 map.anisotropy=4
 const geo=new T.PlaneGeometry(w,h,bow?40:1,1),pos=geo.attributes.position
 if(bow)for(let i=0;i<pos.count;i++)pos.setZ(i,bow*(pos.getX(i)/w)**2)
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}))
 mesh.position.z=z;group.add(mesh)
 return mesh
}
function mount(parent,x,y,z,rx=0,ry=0,rz=0){
 group=new T.Group();group.position.set(x,y,z);group.rotation.set(rx,ry,rz);parent.add(group);return group
}
function engine(parent,x,y,z,r,rx,ry,warm){
 const hub=mount(parent,x,y,z,rx,ry)
 const col=warm?gold:ice
 for(let i=0;i<7;i++){
  const radius=[1,.96,.83,.78,.62,.48,.31][i]*r
  const ink=i===0||i===5?blue:col
  const ring=glass(radius*2.22,radius*2.22,(i-3)*r*.088,({c,line,arc,txt,light})=>{
   const R=radius
   arc(R,0,tau,ink+'74',1.15);arc(R*.972,0,tau,ink+'39',2)
   const count=i%2?96:48
   for(let j=0;j<count;j++){
    c.save();c.rotate(j*tau/count)
    if(i%2)line([R*.91,0,R*(j%6?.95:1),0],ink+(j%3?'91':'ef'),j%6?1:2)
    else arc(R*.93,.004,tau/count*.84,ink+(j%4?'2a':'87'),R*.068)
    if(i===2&&j%6===0)txt(String(j*75).padStart(4,'0'),R*.81,0,8)
    if(i===3&&j%3===0)line([R*.94,0,R*.77,-6,R*.72,-15],gold+'88',.9)
    c.restore()
   }
   for(let j=0;j<3;j++){
    const a=j*tau/3+i
    arc(R*.997,a,a+.85,ink+'d7',i%2?2:1)
    arc(R*.88,a+.16,a+.67,ink+'68',R*.033)
    if(i===2||i===4)light(R*Math.cos(a),R*Math.sin(a),R*.128,warm?'#ffba74':'#55dfff')
   }
   if(i===6)for(let j=0;j<3;j++){c.rotate(tau/3);line([R*.28,-R*.28,R*.8,-R*.5,R*.91,0,R*.8,R*.5,R*.28,R*.28],white,1.8,ink+'25')}
  })
  spin.push([ring,(i%2?-1:1)*(.065+i*.032),i])
 }
 // Real axial ribs linking the separated concentric rails.
 const v=[]
 for(let j=0;j<64;j++){
  const a=j*tau/64
  for(const [rr,zz,da] of [[.96,-.176,0],[.78,0,.06],[.78,0,.06],[.62,.088,.03]])v.push(rr*r*Math.cos(a+da),rr*r*Math.sin(a+da),zz*r)
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3))
 hub.add(new T.LineSegments(geo,new T.LineBasicMaterial({color:warm?0xff9741:0x46b2ff,transparent:true,opacity:.36,blending:T.AdditiveBlending,depthWrite:false})))
 return hub
}
// Keep the luminous planes separated along the optical axis.
// Each ribbon is a ruled surface between two 3D circles, not a disc.
const turbine=mount(core,0,12,0,.08,-.53)
const rotorTime={value:0},opening={value:1}
const planes=[]
const brass='#ffae61'
function ribbon(r,z,R,Z,count,speed,energy,cool=false){
 const vertices=[],uv=[],tri=[]
 for(let i=0;i<=256;i++){
  const a=i*tau/256,x=Math.cos(a),y=Math.sin(a),j=i*2
  vertices.push(x*r,y*r,z,x*R,y*R,Z)
  uv.push(i/256,0,i/256,1)
  if(i)tri.push(j-2,j-1,j,j,j-1,j+1)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(tri)
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
  uniforms:{clock:rotorTime,deploy:opening,alpha:{value:1},teeth:{value:count},speed:{value:speed},level:{value:energy},cool:{value:+cool}},
  vertexShader:`varying vec2 st;varying vec3 radial,eye;uniform float deploy;
  void main(){
   st=uv;
   vec3 pos=position;pos.z*=deploy;
   vec4 p=modelViewMatrix*vec4(pos,1.);
   radial=normalMatrix*normalize(vec3(pos.xy,0.));
   eye=-p.xyz;
   gl_Position=projectionMatrix*p;
  }`,
  fragmentShader:`varying vec2 st; varying vec3 radial,eye;
  uniform float deploy,clock,alpha,teeth,speed,level,cool;
  void main(){
   float u=st.x*6.283185, v=st.y;
   float phase=(st.x+clock*speed)*teeth;
   float cell=fract(phase);
   float rib=1.-smoothstep(.035,.09,abs(cell-.52));
   float block=smoothstep(.09,.13,cell)*(1.-smoothstep(.67,.72,cell));
   float edge=pow(abs(2.*v-1.),9.);
   float face=mod(floor(phase),5.)<1.?1.:.27;
   float a=u+.075*sin(clock*1.45)+.49*dot(normalize(eye),normalize(radial))+.16*sin(teeth);
   float spec=pow(max(0.,cos(a-1.15)),22.)+.83*pow(max(0.,cos(a+.69)),33.)+.68*pow(max(0.,cos(a-2.28)),38.);
   float rim=pow(1.-abs(dot(normalize(radial),normalize(eye))),3.);
   float lane=.56+.44*smoothstep(-.34,.42,sin(3.*a+teeth+clock*speed*12.));
   // Let the gaps pass all the way through, including the edge highlights.
   float sweep=u+clock*speed*3.0;
   float cut=smoothstep(-.36,.14,sin(sweep*3.+teeth)+.46*cos(sweep*7.));
   float mask=(.96*edge+.16*rib+block*(face*.45+spec*.56))*(.07+.93*cut);
   float shine=(.31+spec*1.68+rim*.22)*mask*level*lane*alpha;
   float front=fract(st.x+.5+.1*sin(teeth));
   float span=deploy*1.14-front;
   shine*=smoothstep(0.,.04,span)*(1.+3.2*exp(-abs(span-.05)*42.));
   vec3 tint=mix(vec3(1.,.39,.105),vec3(1.,.79,.49),min(1.,spec*.78+edge*.3));
   gl_FragColor=vec4(mix(tint,vec3(.08,.45,1.),cool)*shine,1.);
  }`
 })
 const rail=new T.Mesh(geo,mat)
 turbine.add(rail)
 planes.push([rail,z])
}
// No connecting walls. The rear projection is seen through the nearer arcs.
ribbon(263,105,258,105,48,.004,.26)
ribbon(228,-89,224,-89,60,-.008,.18,true)
ribbon(208,-27,192,-27,76,.018,1.56)
ribbon(199,61,188,61,64,-.009,1.15)
ribbon(171,88,168,88,72,-.016,.58)
ribbon(145,22,137,22,112,.024,1.04)
ribbon(120,-9,116,-9,84,-.013,.62)
ribbon(108,45,103,45,94,.009,.72)
ribbon(61,-51,58,-51,54,-.021,.69)
ribbon(119,-155,117,-155,40,.016,.21,true)
group=turbine
for(const [i,r,z,s] of [[0,264,105,.027],[1,208,-27,-.08],[2,199,61,.105],[3,142,22,-.16],[4,108,45,.09],[5,55,-51,-.035]]){
 const m=glass(r*2.25,r*2.25,z,({arc,c,line})=>{
  arc(r,.18,5.97,i===0?'#ed883548':'#ffb97865',1.25)
  for(let j=0;j<3;j++){
   c.rotate(tau/3)
   arc(r-5,.06,1.35,brass+(i===0?'44':'76'),1.1)
   arc(r-9,.32,.81,brass+'58',2)
   if(i===5)line([r*.81,-20,17,-8,17,8,r*.81,20],gold,1.6)
   else line([r-2,0,r-13,0,r-19,7,r-19,23,r-6,32],brass+'9a',1.25)
  }
 })
 planes.push([m,z]);spin.push([m,s,i])
}
const glints=glass(548,548,-27,({light,c,arc})=>{
 for(const a of [-1.17,.73,1.07]){
  c.save();c.rotate(a)
  arc(201,-.13,.18,'#ffc87ea4',4.6)
  c.translate(201,0);c.scale(.76,1.58);light(0,0,26,'#ffb272');c.restore()
 }
})
// Thin, partial arcs give the core a focal plane without filling its aperture.
const corona=glass(320,320,5,({arc,c,line,light})=>{
 arc(121,2.3,5.68,'#ffc480aa',1.6)
 arc(115,3.07,4.84,'#ffbc728f',3)
 arc(101,3.55,5.63,'#ffce94b8',2.2)
 arc(89,3.06,5.51,'#ffd3a583',1.5)
 arc(87,-.38,2.23,'#ffb76a98',1.2)
 arc(96,.5,1.91,'#ffb350b0',2)
 for(let i=0;i<72;i++){
  c.save();c.rotate(3.12+i*.038)
  line([119,0,i%7?125:133,0],'#ffbc7d95',1.2)
  c.restore()
 }
 light(73,-84,18,'#ffbd74')
})
const haloArc=glass(368,368,30,({arc,c,line,light})=>{
 arc(155,-1.57,1.45,'#ffb556a8',2.1)
 arc(159,.11,1.83,'#ffe5aa79',1.6)
 for(let i=0;i<17;i++){
  c.save();c.rotate(-1.31+i*.146)
  line([138,-3,152,-5,161,0,150,6,142,4],'#ffbf83a3',1.4,'#ffb36134')
  c.restore()
 }
 light(148,39,23,'#ffab56')
})
planes.push([corona,5],[haloArc,30])
const satellite=glass(140,140,-91,({arc})=>{
 arc(44,0,tau,'#ffb466d9',2.6);arc(48,1,4,'#ffae6480',1)
})
satellite.position.set(16,-38,-107)
const shade=document.createElement('div')
shade.style.cssText='position:absolute;pointer-events:none;background:radial-gradient(ellipse,#010a1ba8 9%,#030d2199 42%,#02143352 58%,transparent 72%)'
shell.prepend(shade)

// Floating scales, grouped at a few azimuths instead of repeating as spokes.
const filigree=glass(452,452,61,({arc,c,line,light})=>{
 for(const [a,n] of [[1.48,8],[4.42,5],[5.76,2]]){
  c.save();c.rotate(a)
  for(let i=0;i<n;i++){
   c.rotate(.118)
   line([126,-3,154,-13,175,-3,177,7,155,14,132,3],i%2?'#ffa451ad':'#ffd39b98',1.55)
  }
  arc(141,-.64,-.1,'#ffc277ac',2.3)
  light(155,-10,18,'#ffa65a')
  c.restore()
 }
 arc(196,2.1,3.48,'#ffbb75af',2.4)
 arc(184,3.14,4.57,'#ffe3a4aa',1.25)
 for(let j=0;j<41;j++){
  c.save();c.rotate(2.08+j*.064)
  line([186,-2,201,-2,201,2,186,2],'#ffcb8759',.8,'#ffbc7149')
  c.restore()
 }
 light(-166,-102,23,'#ffaf56')
})
const traces=glass(418,418,-27,({arc,c,line,light})=>{
 for(let i=0;i<15;i++){
  c.save();c.rotate(i*.138-1.5)
  line([116,0,153,-7,196,-4],i%3?'#ffc88972':'#ffdcabbb',1.2)
  if(i%4===0)light(153,-7,8,'#ffc896')
  c.restore()
 }
 arc(193,-1.7,.44,'#ffd29fb8',2.3)
 arc(178,-1.07,-.69,'#ffdcafcd',4)
})
planes.push([filigree,61],[traces,-27],[glints,-27],[satellite,-107])
glass(332,332,-139,({c,arc,light})=>{
 c.translate(-14,-27)
 arc(86,-1.9,.75,'#2a9dff32',6)
 arc(109,.4,2.7,'#248bff40',2)
 light(70,38,57,'#016fdb')
 light(118,-15,33,'#007cee')
}).material.opacity=.23

const pad=engine(core,0,-366,0,208,1.08,.11,true)
// Layout in projected lens coordinates. Unproject each sample onto its own
// depth plane, so changing the gaze reveals the separation of the two runs.
const plot=mount(core,0,30,0)
const samples=[
 [-174,-112,65,25],[-67,66,-91,14],[-28,76,-112,13],
 [13,53,-72,16],[46,77,-98,13],[95,84,-76,20],
 [147,80,-61,15],[187,-37,57,27],[66,-65,95,29]
]
const additive={transparent:true,depthWrite:false,blending:T.AdditiveBlending}
const lensTint=document.createElement('div')
lensTint.style.cssText='position:absolute;pointer-events:none;background:radial-gradient(ellipse,#001228c9 8%,#02132a93 39%,#01122a42 54%,transparent 71%)'
shell.prepend(lensTint)
function filament(parent,geo,color,opacity){
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color,opacity,...additive}))
 parent.add(mesh)
 return mesh
}
const paths=[]
const axis=new T.Vector3(0,1,0)
const wire=new T.CylinderGeometry(1,1,1,8,1,true)
for(let i=0;i<samples.length;i++){
 const [,,z,r]=samples[i],hot=i===5,near=z>0
 const node=mount(plot,0,0,z)
 // An octagonal split spectrum: cool glass at the front, amber behind it.
 const bezel=new T.Group()
 node.add(bezel)
 const outline=(outer,inner,depth,color,level)=>{
  const rim=filament(bezel,new T.RingGeometry(inner,outer,8),color,level)
  rim.position.z=depth;rim.scale.y=1.19
 }
 outline(1.09,.83,.17,hot?0xff5104:0xff9330,hot?.56:.46)
 outline(1.06,.84,-.17,hot?0xff7c0c:0x29cdff,.71)
 outline(1,.76,0,hot?0xff8e12:0xffe4aa,hot?.84:.86)
 outline(.82,.75,.05,hot?0xffa33a:0xfff8dc,.62)
 const crystal=new T.Mesh(new T.OctahedronGeometry(1),new T.ShaderMaterial({
  ...additive,side:T.FrontSide,
  uniforms:{alpha:{value:1}},
  vertexShader:`varying vec3 viewPos;
   void main(){vec4 p=modelViewMatrix*vec4(position,1.);viewPos=p.xyz;gl_Position=projectionMatrix*p;}`,
  fragmentShader:`varying vec3 viewPos;
   uniform float alpha;
   void main(){
    vec3 n=normalize(cross(dFdx(viewPos),dFdy(viewPos)));
    float fac=.5+.5*dot(n,normalize(vec3(-.8,.32,.52)));
    gl_FragColor=vec4(mix(vec3(.32,.093,.012),vec3(1.,.89,.46),pow(fac,1.6))*alpha,.85*alpha);
   }`
 }))
 crystal.scale.set(.39,.78,.39);crystal.position.z=.08;node.add(crystal)

 // Use a high-resolution, soft optical footprint even on small nodes.

 const cloud=document.createElement('canvas');cloud.width=cloud.height=192
 const ctx=cloud.getContext('2d'),rad=ctx.createRadialGradient(96,96,0,96,96,96)
 const tint=hot?'#ff7907':'#0088fa'
 for(const [at,alpha] of [[0,'44'],[.2,'93'],[.31,'5c'],[.54,'22'],[1,'00']])rad.addColorStop(at,tint+alpha)
 ctx.fillStyle=rad;ctx.fillRect(0,0,192,192)
 const diameter=hot?5.6:7
 const glow=new T.Mesh(new T.PlaneGeometry(diameter,diameter),new T.MeshBasicMaterial({map:new T.CanvasTexture(cloud),...additive}))
 glow.position.z=-.09;node.add(glow)
 if(near||hot||i===3){
  const tag=glass(72,20,-.13,({txt})=>txt('T.'+String(i+1).padStart(2,'0'),-11,4,9,hot?gold:white))
  tag.scale.setScalar(1/r);tag.position.y=1.72
 }
 nodes.push({node,bezel,crystal,glow,hot,near})
 const front=i>=7
 const link=new T.Group();plot.add(link)
 for(const [width,color,opacity] of [[front?1.04:.74,0xffd68e,front?.86:.66],[front?2.5:1.7,0x409bff,.10]]){
  const tube=filament(link,wire,color,opacity)
  tube.scale.set(width,1,width)
 }
 paths.push(link)
}
// The lower scale and weak reflections sit behind the near line.
const reflection=mount(plot,0,-197,-82,0,0,.125)
glass(538,242,0,({c,line,light,arc})=>{
 for(let j=0;j<4;j++)line([-203,49+j*14,260,49+j*14],j===0?'#639dc280':'#569ccc42',1.2)
 for(let i=0;i<76;i++)line([i*6-198,57,i*6-198,i%5?63:71],ice+'60')
 for(const [x,y,r] of [[-168,-48,23],[-43,-47,8],[35,-53,10],[182,-57,17]]){
  c.save();c.translate(x,y);c.scale(.85,1)
  arc(r,0,tau,'#2684bf52',3);arc(r*.66,1,5,'#53c2eb49',2)
  light(3,0,12,'#0f93fa');c.restore()
 }
 for(const x of [-224,-111,209])light(x,-12,7,gold)
 line([59,72,54,78,59,84],gold+'91',2)
 line([77,72,82,78,77,84],gold+'91',2)
},-75).material.opacity=.55
function layoutPlot(half){
 plot.position.set(half-215,W<700?-half*H/W+624:18,0)
 const distance=camera.position.z/U
 for(const [i,[x,y,z,r]] of samples.entries()){
  const scale=1-z/distance
  const {node}=nodes[i]
  node.position.set(x-(plot.position.x+x)*z/distance,y-(plot.position.y+y)*z/distance,z)
  node.userData.size=r*scale
  node.userData.y=node.position.y
  node.scale.setScalar(r*scale)
 }
 Object.assign(lensTint.style,{width:660*U+'px',height:540*U+'px',
  left:W/2+(plot.position.x-321)*U+'px',top:H/2-(plot.position.y+236)*U+'px'})
 updateLinks()
}
const dir=new T.Vector3()
function updateLinks(){
 for(const [i,link] of paths.entries()){
  const a=nodes[i].node.position,b=nodes[(i+1)%nodes.length].node.position
  dir.subVectors(b,a)
  // Clip the filament at the projected rim, allowing for the foreshortened axis.
  const scale=dir.length()/Math.hypot(dir.x,dir.y)
  const startRadius=nodes[i].node.scale.x*.86*scale
  const endRadius=nodes[(i+1)%nodes.length].node.scale.x*.86*scale
  link.scale.x=link.scale.z=Math.max(1,.78/U)
  link.scale.y=Math.max(.01,dir.length()-startRadius-endRadius)
  dir.normalize()
  link.position.lerpVectors(a,b,.5).addScaledVector(dir,(startRadius-endRadius)/2)
  link.quaternion.setFromUnitVectors(axis,dir)
 }

}
function updatePlot(t){
 plot.rotation.y=mx*.225+.012*Math.sin(t*.7)
 plot.rotation.x=-my*.19
 for(const [i,{node,bezel,glow,crystal,hot,near}] of nodes.entries()){
  node.position.y=node.userData.y+(near?6:10)*Math.sin(t*1.48-i*1.1)+4*Math.sin(t*2.6+i)
  bezel.rotation.y=.16+mx*.18+.045*Math.cos(t*.79+i)
  crystal.rotation.y=t*.55+i
  glow.material.opacity=(hot?.61:near?.39:.23)*(1+.12*Math.sin(2*t+i))
 }
}
const warning=mount(core,0,396,0,0,-.31,.068)
glass(320,140,0,({line,txt})=>{
 line([-150,-53,145,-53,145,18,103,58,5,58,5,0,-150,0],gold,1.5,'#ff361720')
 txt('OPTICS',-133,-26,19,ice);txt('PAGE SCAN',-125,-7,13,white)
 txt('SEO',40,38,30,gold);line([31,-19,31,-39,50,-39,57,-29,100,-29],gold,3)
},-90)
const heading=document.querySelector('#case-title')
const readerID=projectReader(shell,heading,renderer?{T,scene,camera}:null)
// The brand has one readout. Peripheral telemetry no longer duplicates it.
function identify(){
 heading.dataset.identified='true'
 heading.removeAttribute('aria-label')
 hitSound()
}
const foot=mount(core,0,-365,0,0,-.22,-.065)
glass(360,92,0,({line,txt})=>{
 line([-170,30,-141,-25,-83,-25,-70,-40,168,-40,141,32,-170,30],ice,1,'#24558639')
 txt('SYSTEM SCAN',-118,4,19,ice)
 for(let j=0;j<32;j++)line([-120+j*8,16,-116+j*8,16],ice+'66',3)
})
const lip=mount(scene,0,-414,90)
glass(2100,220,0,({c,line,light})=>{
 for(let j=0;j<24;j++){
  const pts=[]
  for(let x=-1050;x<=1050;x+=15)pts.push(x,-47+j*2.3+x*x*.000102)
  line(pts,j===3?white+'c4':ice+'23',j===3?2:1)
 }
 for(const x of [-724,643]){
  c.save();c.translate(x,15);c.scale(5,.36);light(0,0,52,ice);c.restore()
 }
},230)
// Light circulating along the existing 3D links. Keep the visual pulse and
// each node's excitation on the same path, even during camera parallax.
group=plot
const spark=glass(72,72,0,({light})=>light(0,0,35,'#74efff'))

const flightTimes=[0,.77,.96,1.18,1.37,1.6,1.84,2.33,2.88,3.85]
function signal(t){
 const cursor=(t*1.04)%3.85
 const index=flightTimes.findIndex(x=>x>cursor)-1
 const u=(cursor-flightTimes[index])/(flightTimes[index+1]-flightTimes[index])
 const next=(index+1)%nodes.length
 spark.position.lerpVectors(nodes[index].node.position,nodes[next].node.position,u)
 spark.material.opacity=.5+.35*Math.sin(Math.PI*u)
 for(const [i,{bezel,crystal,glow,hot}] of nodes.entries()){
  const arrival=Math.abs(cursor-flightTimes[i])
  const f=Math.exp(-Math.pow(Math.min(arrival,3.85-arrival)/.16,2))
  bezel.scale.setScalar(1+f*.18)
  crystal.scale.y=.78+f*.27
  glow.material.opacity+=f*(hot?.32:.36)
  paths[i].children[0].material.opacity=(i>=7?.76:.52)+(i===index?.24:0)
 }
 return Math.exp(-Math.pow((cursor-1.6)/.29,2))
}
group=turbine
const reader=glass(454,454,32,({arc,light,line,c})=>{
 for(let j=0;j<25;j++){
  c.rotate(.017)
  arc(185,-.018,0,brass+Math.round(6+j*7).toString(16).padStart(2,'0'),4)
 }
 line([146,0,197,0],white,1.2);light(184,0,25,'#ffb667')
})
function track(t){
 const lock=signal(t)
 reader.rotation.z=-t*1.73-.2*Math.sin(2*t)
 reader.material.opacity=.66+.3*lock
 warning.children[0].material.opacity=.78+.18*Math.cos(t*3.4)+.17*lock
 pad.rotation.z=.08*Math.sin(t*1.37)
}

const contour=document.createElement('canvas')
contour.id='visorContour'
contour.setAttribute('aria-hidden','true')
document.body.append(contour)
// Shared travel for the inner seal and the outer plates. The jaw clears
// the cheeks before the brow lifts, leaving the viewing aperture open.
function releasePose(t){
 return {
  unlock:easeFade(t,3.83,.19),
  jaw:easeFade(t,3.96,.34),
  cheeks:easeFade(t,4.015,.35),
  unfold:easeFade(t,4.055,.205),
  lift:easeFade(t,4.195,.405)
 }
}
function createContour(layer){
 const c=layer.getContext('2d')
 let settled=-1
const clamp=x=>Math.max(0,Math.min(1,x)),out=x=>1-(1-clamp(x))**3
function path(points,fill,stroke,width=1,glow=0){
 c.beginPath()
 for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
 if(fill){c.closePath();c.fillStyle=fill;c.fill()}
 if(stroke){
 c.shadowColor='#6abfff';c.shadowBlur=glow;c.strokeStyle=stroke;c.lineWidth=width;c.stroke();c.shadowBlur=0
 }
}
// The optical traces only occupy the periphery. Each half fades independently.
// The brow catches first. The inner plates then fold back into the rim
// as the paired cheek hinges seat against the rising jaw.
function helmetEdge(w,h,t,exit){
 const a=w*.5,u=Math.min(h/810,w/1200),mobile=w<700
 const drop=easeFade(t,0,.215),fold=easeFade(t,.18,.35)*(1-exit.unfold)
 const latch=easeFade(t,.265,.29)
 const strike=Math.exp(-Math.pow((t-.555)/.064,2))
 const settle=1-easeFade(t,.59,.35)
 const release=t>3.83
 const y=mobile?Math.min(31,h*.043):Math.min(96,79*u)
 c.save()
 c.translate(0,y*(-1.72*(1-drop)+.19*(1-fold)+.009*strike-2.49*exit.lift))
 const metal=c.createLinearGradient(0,0,0,y*1.24)
 for(const [p,col] of [[0,'#04070cff'],[.12,'#15161bfa'],[.23,'#332329ed'],[.31,'#211418ee'],[.5,'#0c1017ef'],[.78,'#263040c9'],[1,'#070c15c9']])metal.addColorStop(p,col)
 const rim=[-1,y*1.54,a*.105,y*.66,a*.192,y*.17,a*.62,y*.52,a*.76,y*.77,a*.865,y*.94,a*.93,y*1.24,a+1,y*1.24]
 const edge=c.createLinearGradient(0,0,a,0)
 for(const [p,col] of [[0,'#723a29'],[.15,'#f7cf8a'],[.4,'#876947'],[.63,'#ffdd97'],[.88,'#896341'],[1,'#c59c6c']])edge.addColorStop(p,col)
 // Pivoting inner brow: the two facets share a moving bevel.
 const reach=y*.63*(1-fold),bevel=a*(.61+.16*fold)
 if(reach>.05){
  const lip=[a*.105,y*.66,a*.192,y*.17+reach*.56,bevel,y*.71+reach*.66,
             a*.85,y+reach*.82,a*.94,y*1.24+reach*.93,a+1,y*1.24+reach*.93]
  const steel=c.createLinearGradient(0,y*.3,0,y*2.25)
  for(const [at,col] of [[0,'#111523'],[.36,'#233647'],[.43,'#151c2a'],[.76,'#070c17'],[1,'#46617a']])steel.addColorStop(at,col)
  c.save()
  c.globalAlpha=release?1:.87*(1-fold*fold)*drop
  path([a*.105,0,...lip,a+1,0],steel)
  path(lip,null,'#090c13',2)
  path(lip,null,'#9bdff6ba',1)
  path([a*.192,y*.17,bevel,y*.71+reach*.66,a*.192,y*.17+reach*.56],'#92bcdd20')
  path([bevel,y*.71+reach*.66,a*.69,y*.56,a*.85,y+reach*.82],'#06091188')
  path([a*.85,y+reach*.82,a*.9,y*.91,a*.96,y*1.24+reach*.93],'#97c6ef29')
  c.restore()
 }
 // The lens can be translucent. The released metal must occlude page text.
 if(release){
  c.globalAlpha=exit.unlock
  path([-1,-2*y,...rim,a+1,-2*y],'#080e16')
 }
 c.globalAlpha=(.37+.45*settle+.45*exit.unlock)
 path([-1,-2*y,...rim,a+1,-2*y],metal)
 path(rim,null,edge,Math.max(1,u*2))
 // A narrow reflection travels from the temples into the centre seam.
 if((t>.12&&t<.68)||(t>3.86&&t<4.25)){
  const x=a*(-.1+1.3*(release?easeOutFade(t,3.86,.39):easeFade(t,.12,.56)))
  const glint=c.createLinearGradient(x-a*.21,0,x+a*.21,0)
  for(const [k,color] of [[0,'#68dfff00'],[.36,'#64cfff82'],[.5,'#f2feff'],[.63,'#9beeff99'],[1,'#69dcff00']])glint.addColorStop(k,color)
  c.save()
  c.globalCompositeOperation='lighter'
  if(release)c.globalAlpha=.58
  path(rim,null,glint,2,6)
  c.restore()
 }
 c.translate(0,-6*u);path(rim,null,'#040712',4*u)
 c.translate(0,6*u)
 path([a*.12,0,a*.19,y*.17,a*.57,y*.5,a*.48,0],'#8d322941','#e7ad7066',1)
 path([a*.69,0,a*.74,y*.36,a*.89,y*.59,a*.945,y*.89,a+1,y*.89],null,'#f3c68175',1)
 const eye=[a*.174,y*.29,a*.27,y*.32,a*.649,y*.71,a*.81,y*.97,a*.76,y*1.033,a*.31,y*.595,a*.214,y*.51]
 c.globalAlpha=(.17+.45*settle+.37*strike)*easeOutFade(t,3.85,.29)*easeFade(t,.235,.24)
 c.shadowColor='#70cdff';c.shadowBlur=15
 path(eye,'#6ec8ff86','#b8eeff',1.1)
 c.shadowBlur=5
 path([a*.214,y*.42,a*.288,y*.47,a*.712,y*.9,a*.79,y*.98],null,'#f0fcff',1.2+strike*2.6)
 c.restore()
 // Short, articulated cheek returns, kept out of the reading column.
 c.save()
 const q=Math.min(a*.115,85)
 const chin=Math.min(h*.084,72)
 c.translate(0,chin*(1.55*(1-latch)-.012*strike+2.14*exit.jaw))
 c.globalAlpha=(.52+.38*settle+.48*exit.unlock)
 // Slotted lower rail closes from the outside towards the centre.
 const rail=release?exit.unlock:easeFade(t,.21,.26)*(1-easeFade(t,.45,.22))
 if(rail>0){
  const d=chin*rail
  path([0,h-chin*1.4-d*.54,a*.18,h-chin*.4-d*.74,a*.46,h-d*.42,a*.71,h-d*.36,
    a*.88,h-chin*.57-d*.67,a+1,h-chin*.65-d*.67,a+1,h+2,0,h+2],'#202937','#ae8968',1)
  path([0,h-chin*1.4-d*.54,a*.18,h-chin*.4-d*.74,a*.11,h-chin*.44],'#485665')
 }
 const jaw=[0,h-chin*1.42,a*.11,h-chin*.44,a*.29,h-1,a*.68,h-1,a*.79,h-chin*.32,a*.94,h-chin*.65,a+1,h-chin*.65]
 const enamel=c.createLinearGradient(0,h-chin*.65,0,h)
 enamel.addColorStop(0,'#120e0d');enamel.addColorStop(.55,'#471e15');enamel.addColorStop(1,'#080910')
 path([...jaw,a+1,h+2,0,h+2],enamel)
 path(jaw,null,edge,1.3)
 path([a*.79,h,a*.95,h-chin*.43,a+1,h-chin*.43],null,'#ce9864ab',1.5)
 c.restore()
 c.save()
 // The front edge swings inward, then telescopes under the cheek cover.
 const swing=easeFade(t,.155,.215),seat=easeFade(t,.37,.235)
 const hinge=release?easeFade(t,3.91,.2):swing*(1-seat),reachX=q*.60*hinge
 c.translate(-q*(1.27*exit.cheeks+.78*(1-swing)),h*.055*(1-drop))
 if(hinge>0){
  const x=q*.58+reachX*.92,mid=h*(.57+.05*seat-.05*exit.cheeks)
  const tongue=[0,h*.15,x*.54,h*.28,x,mid,x*.83,h*.709,x*.21,h*.84,0,h*.91]
  const side=c.createLinearGradient(0,0,x,0)
  side.addColorStop(0,'#080c15');side.addColorStop(.72,'#303b4d');side.addColorStop(1,'#121523')
  c.save()
  c.globalAlpha=(release?1:.76)*hinge
  path(tongue,side,'#83c4db',1.2)
  path([0,h*.15,x*.54,h*.28,x,mid,0,h*.43],'#59687b66')
  path([0,h*.43,x,mid,x*.83,h*.709,0,h*.77],'#17364aa8','#cf906447',1)
  path([x*.83,h*.709,x*.21,h*.84,0,h*.77],'#080e18')
  path([x*.56,h*.34,x*.95,mid,x*.79,h*.69],null,'#a2e3ff',1,4)
  c.restore()
 }
 c.globalAlpha=(.64+.31*settle+.31*exit.unlock)
 path([-2,h*.19,q*.31,h*.25,q*.31,h*.54,q*.58,h*.62,q*.51,h*.72,q*.14,h*.81,-2,h*.89],'#11131bd5','#e5b377aa',1)
 path([0,h*.55,q*.45,h*.637,q*.4,h*.704,0,h*.787],'#45253777','#dd8b5966',1)
 for(let i=0;i<4;i++)path([0,h*(.3+i*.018),q*.19,h*(.31+i*.018)],null,'#90d6f9a8',1.5)
 c.restore()
}

function lens(w,h,t){
 const a=w/2,b=h/2,u=Math.min(w/1200,h/760),side=Math.min(w*.055,78)
 const violet='#719fdf',ice='#c9edff'
 const ink=(pts,alpha,width=1,color=violet,glow=0)=>{
 c.save();c.globalAlpha*=alpha;path(pts,null,color,width,glow);c.restore()
 }
 c.save()
 // Clip each bank independently, then run a narrow highlight over its leading edge.
 const sweep=(delay,duration,from,to,lo,hi)=>{
   const k=fast?1:clamp((t-delay)/duration)
   const x=from+(to-from)*(k*(1.7-.7*k))
   c.beginPath();c.rect(-1,lo,x+1,hi-lo);c.clip()
 }
 const pulse=fast?0:Math.exp(-((t-.095)**2)/.005)
 c.globalAlpha*=.88+.12*pulse
 const haze=c.createLinearGradient(0,0,side*1.65,0)
 haze.addColorStop(0,'#8866ff18');haze.addColorStop(.55,'#756afa08');haze.addColorStop(1,'#755aff00')
 c.fillStyle=haze;c.fillRect(0,0,side*1.65,h)
 sweep(0,.205,0,a*.49,h*.08,h*.8)
 const cheek=[-1,b*.86,side*.44,b*1.02,side*.82,b*1.213,side*1.17,b*1.25,a*.34,b*1.326,a*.475,b*1.553]
 ink(cheek,.28+.34*pulse,1.3+pulse,violet,6*pulse)
 c.translate(0,9*u);ink(cheek,.14,.9,ice);c.translate(0,-9*u)
 ink([side*.54,b*1.07,side*.82,b*1.213,side*1.17,b*1.25,a*.24,b*1.29],.34,1.45,ice,5)
 ink([0,b*.65,side*.86,b*.42,side*.86,b*.32,side*1.7,b*.08],.16,1.2)
 ink([0,b*.74,side*.95,b*.48,side*1.1,b*.47],.12,.9)
 c.restore()
 c.save()
 sweep(.045,.255,a*.24,a+1,0,h*.095)
 const brow=[a*.25,-1,a*.37,h*.028,a*.62,h*.031,a*.72,h*.048,a*.81,h*.048,a*.89,h*.084,a,h*.084]
 ink(brow,.29,1.35,ice,3)
 ink([a*.57,0,a*.69,h*.028,a*.805,h*.028,a*.84,h*.043],.17)
 ink([a*.94,h*.04,a*.982,h*.04,a,h*.059],.32,1,ice)
 ink([a*.85,h*.069,a*.89,h*.084,a,h*.084],.23,1.2,violet,4)
 c.restore()
 c.save()
 sweep(.112,.25,a*.13,a+1,h*.74,h)
 for(const [offset,alpha,width] of [[0,.33,1.25],[4,.16,1],[-6,.08,1]]){
 c.save();c.translate(0,offset*u);c.globalAlpha*=alpha
 const arc=c.createLinearGradient(a*.16,0,a*.83,0)
 arc.addColorStop(0,'#8352ff00');arc.addColorStop(.38,violet);arc.addColorStop(.83,ice);arc.addColorStop(1,'#916cff00')
 c.beginPath();c.moveTo(a*.14,h*1.02);c.bezierCurveTo(a*.33,h*.86,a*.52,h*.797,a*.83,h*.76)
 c.strokeStyle=arc;c.lineWidth=width;c.stroke();c.restore()
 }
 ink([a*.92,h*.811,a*.954,h*.787,a,h*.787],.19,.95,ice)
 c.restore()

}

 return function paintContour(t){
  if(fast){layer.hidden=true;return}
  // Compress only the deployment. The seated frame stays still until release.
  if(t<1)t=Math.min(1,t*1.5)
  layer.hidden=false
  // Between the afterimage and the exit lift the V4 drawing is static.
  const hold=t>=5.0?2:t>.98&&t<3.62?1:0
  if(hold&&settled===hold&&layer.width===Math.round(innerWidth*Math.min(devicePixelRatio,2))&&
     layer.height===Math.round(innerHeight*Math.min(devicePixelRatio,2)))return
  settled=hold
 const w=innerWidth,h=innerHeight,d=Math.min(devicePixelRatio,2)
 if(layer.width!==Math.round(w*d)||layer.height!==Math.round(h*d)){layer.width=Math.round(w*d);layer.height=Math.round(h*d)}
 c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h)
 // Brief optical afterimage settles, then lens lines fade gently ahead of helmet lift.
 const flash=fast?0:Math.exp(-((t-.565)**2)/.007)
 const exit=releasePose(t),lensOut=easeOutFade(t,3.72,.39)
 c.globalAlpha=fast?0:Math.min(out(t/.047),lensOut)*(.72+.28*flash)
 for(const s of [1,-1]){
 c.save();c.translate(s===1?0:w,0);c.scale(s,1)
 c.save();c.globalAlpha=out(t/.05);helmetEdge(w,h,t,exit);c.restore()
 if(flash>.005){
   c.save();c.globalAlpha*=flash*.45
   c.translate(0,5*flash);lens(w,h,t-.405);c.restore()
 }
 if(t>.29&&lensOut>.002)lens(w,h,Math.min(Math.max(0,t-.29),.36)*lensOut);c.restore()
 }

 }
}
const paintContour=createContour(contour)
// One clock controls the original V4 lens, the scanner and its odometer.
group=foot
const readout=glass(110,46,1,()=>{})
readout.position.set(88,2,1)
const digits=readout.material.map.image.getContext('2d')
const meter=glass(268,10,2,()=>{})
meter.position.set(7,-16,2)
const bars=meter.material.map.image.getContext('2d')
let lastCharge=-1
function roll(charge){
 if(charge===lastCharge)return
 lastCharge=charge
 bars.clearRect(-134,-5,268,10)
 for(let i=0;i<32*charge/100;i++){
  bars.fillStyle=i>=32*charge/100-1?white:charge===100?gold:ice
  bars.fillRect(-129+i*8,-2,5,4)
 }
 meter.material.map.needsUpdate=true
 const value=Math.floor(charge),fraction=charge-value
 digits.clearRect(-55,-23,110,46)
 digits.save()
 digits.beginPath();digits.rect(-55,-17,110,34);digits.clip()
 digits.font='bold 30px Menlo,monospace'
 digits.fillStyle=charge===100?white:gold
 digits.textAlign='right'
 for(let n=0;n<3;n++){
  const base=10**n,cur=Math.floor(value/base)%10
  const offset=value%base===base-1?fraction:0
  const x=21-19*n
  if(n===0||value>=base)digits.fillText(cur,x,11-34*offset)
  if(offset>0)digits.fillText((cur+1)%10,x,45-34*offset)
 }
 digits.fillText('%',42,11)
 digits.restore()
 readout.material.map.needsUpdate=true
}
// Reuse the gap above the right-hand constellation.
group=plot
const info=glass(322,52,0,()=>{})
info.position.set(-18,162,0)
const ink=info.material.map.image.getContext('2d')
let previous=''
function updateReadout(y){
 const done=targets.filter(o=>o.triggerY<=y).length
 const n=x=>String(x).padStart(2,'0')
 const text=(y===Infinity?'LOCKED':'FIELDS')+'  '+n(done)+' / '+n(targets.length)
 if(text===previous)return
 previous=text
 ink.clearRect(-161,-26,322,52)
 ink.font='600 17px Menlo, monospace';ink.textAlign='center'
 ink.fillStyle=y===Infinity?gold:ice
 ink.fillText(text,0,6)
 ink.fillRect(-89,15,178*done/Math.max(1,targets.length),1.4)
 info.material.map.needsUpdate=true
}
const marks=document.createElement('canvas')
shell.append(marks)
const ctx=marks.getContext('2d')
let targets=[],travel=[],dirty=true
if(document.fonts&&document.fonts.ready&&document.fonts.ready.then)document.fonts.ready.then(()=>{dirty=true})
// Measure actual line boxes, including wrapped CJK text, without changing layout.
let rows=[]
function readRows(){
 rows=[]
 for(const el of document.querySelectorAll('.cs-hero > :not(#case-title), .cs-stat-label, .cs-stat-basis, main h2, main h3, main p:not(.cs-hero p)')){
  const bounds=el.getBoundingClientRect()
  if(bounds.bottom<=0||bounds.top>=H||!bounds.width)continue
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
  const local=[]
  while(walker.nextNode()){
   const node=walker.currentNode
   if(!node.data.trim()||node.parentElement.closest('svg,visor-value,.cs-count'))continue
   const r=document.createRange()
   r.selectNodeContents(node)
   for(const rect of r.getClientRects()){
    if(rect.width<2||rect.bottom<=0||rect.top>H)continue
    const mid=rect.top+rect.height/2
    let row=local.find(l=>Math.abs(l.mid-mid)<6)
    if(!row){
     row={mid,left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,parts:[]}
     local.push(row)
    }
    row.left=Math.min(row.left,rect.left);row.right=Math.max(row.right,rect.right)
    row.parts.push(rect)
   }
  }
  rows.push(...local)
 }
}
function illuminateRows(y){
 for(const row of rows){
  const {left,right,top,bottom,mid,parts}=row
  const d=y-sag((left+right)/2)-mid,h=bottom-top
  if(d<-.5*h-6||d>h*.5+72)continue
  const k=Math.min(1,Math.max(0,.5+d/h))
  const tail=Math.max(0,d-h*.5)/72
  ctx.save()
  ctx.globalAlpha*=Math.min(1,k*3+.08)*(1-tail)**2
  // Localized caustic on each piece of text, with a rapidly decaying afterimage.
  const head=top+k*h
  const band=ctx.createLinearGradient(0,head-Math.min(46,h),0,head+3)
  band.addColorStop(0,'#0aaaff00');band.addColorStop(.8,'#47dbff39');band.addColorStop(1,'#ccfcff70')
  ctx.fillStyle=band
  for(const b of parts)ctx.fillRect(b.left,top,b.width,k*h)
  const x=left+(right-left)*Math.min(1,k*.72+tail*2)
  ctx.fillStyle='#007aa9b0'
  ctx.fillRect(left,bottom+2,Math.max(0,x-left),.85)
  ctx.fillStyle='#04a0d8'
  ctx.fillRect(x-2,bottom+1,4,2)
  if(!tail){
   returnLight(x,head,Math.min(76,(right-left)*.45),.76)
   ctx.fillStyle='#0081b3a8'
   for(let i=left;i<right;i+=5){
    const sample=(.5+.5*Math.cos(i*5.83+mid))**3
    ctx.fillRect(i,head+1,1,1+sample*5)
   }
  }
  ctx.restore()
 }
}
function measure(){
 readerID.measure(W,H,U)
 readRows()
 dirty=false
 targets=prepareScan().filter(o=>o.box.bottom>0&&o.box.top<H)
 for(const obj of targets){
  const b=obj.box
  obj.triggerY=Math.max(0,Math.min(H,b.top+b.height*.5+sag(b.left+b.width*.5)))
 }
 targets.sort((a,b)=>a.triggerY-b.triggerY)
 const ratio=Math.min(devicePixelRatio,2)
 const w=Math.round(W*ratio),h=Math.round(H*ratio)
 if(marks.width!==w||marks.height!==h||marks.dataset.size!==W+'@'+ratio){
  marks.width=w;marks.height=h
  marks.dataset.size=W+'@'+ratio
  makeSheet(ratio)
 }
 ctx.setTransform(ratio,0,0,ratio,0,0)
 // Integrate dwell time around each band of data. A row counts once.
 travel=[0]
 for(let i=1;i<=160;i++){
  const y=i*H/160
  let density=0
  for(const item of targets)density=Math.max(density,Math.exp(-(((y-item.triggerY)/46)**2)))
  travel.push(travel[i-1]+1+1.9*density)
 }

}
addEventListener('scroll',()=>dirty=true,{passive:true,signal:lifetime.signal})
// Project the moving light sheet onto the lens. The same curvature determines
// when each DOM region is reached, including the two outer metric columns.
const bow=()=>Math.min(15,W*.011)
const sag=x=>bow()*((x/W)*2-1)**2
const sheet=document.createElement('canvas')
const light=sheet.getContext('2d')
function makeSheet(d){
 sheet.width=Math.round(W*d);sheet.height=Math.ceil(172*d)
 light.setTransform(d,0,0,d,0,130*d)
 const trace=(dy,width,color)=>{
  light.beginPath();light.moveTo(0,dy-bow())
  light.quadraticCurveTo(W/2,dy+bow(),W,dy-bow())
  light.lineWidth=width;light.strokeStyle=color;light.stroke()
 }
 // Falloff behind the focal plane. Leave the leading face very thin.
 for(let row=-108;row<=24;row+=1){
  const v=Math.exp(-Math.abs(row)/(row>0?4.2:22))
  trace(row,1.45,'rgba(0,154,255,'+(.3*v)+')')
 }
 for(let j=1;j<16;j++)trace(-3*j-.24*j*j,.7,'rgba(131,234,255,'+(.32*(1-j/16)**2)+')')
 for(const [size,color] of [[18,'#008dff1c'],[8,'#0c94ff42'],[3.4,'#28ceffba'],[1.3,'#efffff']])trace(0,size,color)
 for(const s of [1,-1]){
  light.save();light.translate(s===1?0:W,-bow());light.scale(s,1)
  const g=light.createRadialGradient(22,0,0,22,0,44)
  g.addColorStop(0,'#ffffff');g.addColorStop(.14,'#7cecffbd');g.addColorStop(1,'#007bff00')
  light.fillStyle=g;light.fillRect(-22,-44,88,88)
  light.fillStyle='#fff';light.fillRect(8,-1,43,2)
  light.fillStyle='#ffce87'
  for(const k of [-1,1])light.fillRect(18,k*7-1,9,2)
  light.restore()
 }
}
function returnLight(x,y,w,strength){
 ctx.save();ctx.translate(x,y);ctx.scale(w,1)
 const g=ctx.createRadialGradient(0,0,0,0,0,1)
 g.addColorStop(0,'#fff');g.addColorStop(.16,'#c5faffdc');g.addColorStop(.52,'#38ccff77');g.addColorStop(1,'#00a2ff00')
 ctx.globalAlpha*=strength
 ctx.scale(1,13);ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2)
 ctx.restore()
}
function paintBeam(y,p){
 ctx.clearRect(0,0,W,H)
 ctx.save()
 ctx.globalAlpha=Math.min(1,p*16,(1-p)*16)
 illuminateRows(y)
 ctx.drawImage(sheet,0,y-130,W,172)
 // A dim secondary return contracts behind the moving focus.
 ctx.save()
 ctx.globalAlpha*=.24
 ctx.drawImage(sheet,0,y-78-9*Math.sin(p*Math.PI),W,92)
 ctx.restore()
 // Tangential reflection follows the angle of the sweep.
 for(const q of [.12+.68*p,.96-.53*p]){
  const x=q*W
  returnLight(x,y-sag(x),Math.min(115,W*.13),.77)
 }
 for(const {box:b,triggerY} of targets){
  const dy=y-triggerY
  if(dy < -55 || dy>115)continue
  const f=Math.min(1,(dy+55)/41,(115-dy)/87)
  const gap=2.5+6*(1-f)**2,x=b.left-gap,w=b.width+gap*2,h=b.height+gap*2
  ctx.save();ctx.translate(x,b.top-gap)
  ctx.globalAlpha*=f
  const front=h/2+dy
  if(front>0){
   const wash=ctx.createLinearGradient(0,front-45,0,front)
   wash.addColorStop(0,'#20aaff00');wash.addColorStop(1,'#43dfff62')
   ctx.fillStyle=wash;ctx.fillRect(0,0,w,Math.min(h,front))
  }
  ctx.lineWidth=1.15
  ctx.strokeStyle=dy<0?'#177eab':'#c4812c'
  for(const u of [0,w])for(const v of [0,h]){
   ctx.beginPath();ctx.moveTo(u+(u?-1:1)*Math.min(8,w*.22),v);ctx.lineTo(u,v)
   ctx.lineTo(u,v+(v?-1:1)*Math.min(6,h*.3));ctx.stroke()
  }
  if(dy>0){
   const u=Math.min(1,dy/46)
   ctx.fillStyle='#00aeea26'
   ctx.fillRect(0,0,w*(1-u),h)
   ctx.fillStyle='#efab45'
   ctx.fillRect(w*.5*(1-u),h-1,w*u,1.4)
  }
  if(front>=-5&&front<=h+5){
   const k=Math.max(0,Math.min(1,front/h))
   returnLight(w*k,front,Math.min(56,w*.65),1)
   ctx.fillStyle='#f3ffff'
   for(let i=0;i<w;i+=4){
    const len=(2+Math.sin(i*12.8)*1.6)*Math.sin(Math.PI*k)
    ctx.fillRect(i,front-len,1,2*len)
   }
  }
  ctx.restore()
 }
 ctx.restore()
}
function scan(t){
 if(!contour.hidden)paintContour(t)
 const p=fast?1:Math.max(0,Math.min(1,(t-scanStart)/scanDuration))
 if(dirty&&!fast)measure()
 if(p===1){
  if(!fast)readerID.frame(t,H,scanEnd,mx,my,identify)
  if(!fast&&document.documentElement.dataset.optics!=='open')updateReadout(Infinity)
  marks.hidden=true;roll(100);reveal(fast);return
 }
 const time=p*travel[160]
 let i=1
 while(i<160&&travel[i]<time)i++
 const fraction=(i-1+(time-travel[i-1])/(travel[i]-travel[i-1]))/160
 const y=fraction*H
 marks.hidden=p===0
 roll(100*fraction)
 paintBeam(y,p)
 readerID.frame(t,y,scanEnd,mx,my,identify)
 for(const o of targets)if(o.triggerY<=y&&!o.el.dataset.scanned){decodeNode(o.el);hitSound()}
 updateReadout(y)
}
// 标记每帧动态改写透明度的材质，避免与分批淡入重复叠乘
for(const {glow} of nodes)glow.material.userData.dynamic=true
for(const link of paths)link.children[0].material.userData.dynamic=true
warning.children[0].material.userData.dynamic=true
reader.material.userData.dynamic=true
spark.material.userData.dynamic=true
// 面甲先到位，左右两侧 HUD 分批次缓慢淡入（左右对称接近同步）
function easeFade(t,delay,dur){
 const u=Math.max(0,Math.min(1,(t-delay)/dur))
 return u*u*(3-2*u)
}
function applyFade(obj,k){
 obj.traverse(child=>{
  const m=child.material
  if(!m||m.userData.dynamic)return
  if(m.isShaderMaterial&&m.uniforms?.alpha){
   m.uniforms.alpha.value=k
  }else if('opacity' in m){
   if(m.userData.baseOpacity===undefined)m.userData.baseOpacity=m.opacity
   m.opacity=m.userData.baseOpacity*k
  }
 })
}
function easeOutFade(t,delay,dur){return 1-easeFade(t,delay,dur)}
// Keep live motion through the last syllable. Only the release cues slow down.
const releaseStart=scanEnd+1.34,releaseRate=.8
const releaseTime=t=>t<=3.1?t:3.1+Math.max(0,t-releaseStart)*releaseRate
const dismissAt=4.64
function updateHudReveal(t){
 const progress=(at,len)=>easeFade(t,at,len)
 const phase=(at,len,end,dur)=>progress(at,len)*easeOutFade(t,end,dur)
 const rotor=phase(.13,.56,3.72,.52)
 const off=progress(3.72,.52)
 const power=phase(.13,.12,3.89,.48)
 turbine.position.z=-300*(1-rotor)
 turbine.rotation.y-=.7*(1-rotor)
 turbine.rotation.z=1.38*(1-rotor)-2.7*off
 opening.value=rotor
 applyFade(turbine,power)
 for(const [i,[obj,z]] of planes.entries()){
  const k=phase(.13+(i%5)*.052,.43,3.64+(i%5)*.046,.39)
  obj.scale.x=obj.scale.y=.12+.88*k+.045*Math.sin(k*Math.PI)
  obj.position.z+=z*(1-k)*1.35
 }
 shade.style.opacity=String(power)
 lensTint.style.opacity=String(phase(.2,.29,3.74,.4))
 const network=phase(.2,.47,3.7,.47)
 plot.rotation.y+=.54*(1-network)
 plot.position.z=-320*(1-network)
 for(const [i,{node,glow,bezel}] of nodes.entries()){
  const k=phase(.2+i*.075,.24,3.51+(8-i)*.055,.23)
  node.scale.setScalar(node.userData.size*k)
  bezel.rotation.z=(1-k)*1.45
  applyFade(node,Math.min(1,k*4))
  glow.material.opacity*=k*(1+1.5*Math.sin(Math.PI*k))
 }
 updateLinks()
 for(const [i,link] of paths.entries()){
  const k=phase(.29+i*.075,.2,3.39+(8-i)*.055,.24)
  link.translateY((k-1)*link.scale.y*.5)
  link.scale.y*=k
  link.visible=k>.001
 }
 const panel=phase(.15,.32,3.55,.33)
 foot.rotation.y=-.22-1.28*(1-panel)
 foot.position.z=-180*(1-panel)
 foot.scale.x=foot.scale.y*(.1+.9*panel)
 applyFade(foot,Math.min(1,panel*4))
 const rim=phase(.38,.44,3.53,.32)
 lip.scale.y=rim
 applyFade(lip,rim)
 const base=phase(.58,.46,3.44,.36)
 pad.rotation.z+=1.4*(1-base)
 pad.position.z=-340*(1-base)
 applyFade(pad,base)
 const alert=phase(.49,.32,3.36,.26)
 warning.scale.x=warning.scale.y*alert
 warning.children[0].material.opacity*=alert
 const detail=phase(.67,.36,3.32,.34)
 info.visible=!fast&&W>=700&&targets.length>0
 info.material.opacity=.85*phase(.51,.23,3.39,.26)
 applyFade(reflection,detail)
 spark.material.opacity*=detail
 reader.material.opacity*=power
 // Keep the backing seal attached to the metal. Widen the optical field
 // instead of dissolving the whole helmet in place.
 const exit=releasePose(t)
 shell.style.setProperty('--brow-shift',(-44-6*exit.lift)+'%')
 shell.style.setProperty('--jaw-shift',(-44-6*exit.jaw)+'%')
 shell.style.backgroundSize=(100+95*exit.cheeks)+'% '+(100+85*exit.jaw+55*exit.lift)+'%'
 shell.style.opacity=String(easeFade(t,.095,.29)*easeOutFade(t,4.36,.235))
}
// The complete scene is live on frame one. Only the final composite focuses.
const ignitionMs=335
function resize(){
 dirty=true
 W=innerWidth;H=innerHeight
 const s=Math.min(devicePixelRatio,1.55,1900/W)
 renderer?.setSize(W*s,H*s,false);target.setSize(Math.floor(W*s),Math.floor(H*s))
 U=Math.min(H/900,W/1450)
 const half=W/2/U
 scene.scale.setScalar(U)
 camera.aspect=W/H;camera.position.z=Math.max(W*.91,H*1.25)
 camera.fov=Math.atan(H/2/camera.position.z)*360/Math.PI;camera.updateProjectionMatrix()
 const shift=H/2/U-450
 const margin=document.querySelector('h1').getBoundingClientRect().left/U
 turbine.scale.setScalar(W<700?1:Math.max(.67,Math.min(1,margin/350)))
 turbine.position.x=-half+(W<700?139:Math.max(53,Math.min(205,margin-183)))
 pad.position.set(half-152,-327-shift,0)
 warning.position.set(-half+(W<700?467:193),shift+(W<700?200:316),0)
 warning.scale.setScalar(W<700?.92:.72)
 warning.visible=W>=700
 const compact=H<850||W<1190
 foot.scale.setScalar(compact?.81:1)
 // 抬高左下角 SYSTEM SCAN 数字面板位置，避免贴底被裁切
 foot.position.set(-half+(compact?156:207),(compact?-389:-365)-shift,0)
 lip.position.y=(compact?-467:-385)-shift*.90;lip.scale.x=half/870
 pad.scale.setScalar(compact?.64:1)
 if(compact)pad.position.x=half-56
 if(W<700){
  lip.position.y=-456-shift
  foot.scale.setScalar(Math.min(1.9,.45/U))
  foot.position.set(-half+W*.245/U,-shift-450+32/U,0)
  turbine.position.y=half*H/W-H*.43/U
  // Leave the middle of a narrow visor clear for the projecting lens.
  turbine.position.x=-half-111
 }else turbine.position.y=12
 layoutPlot(half)
 const r=turbine.scale.x*U
 Object.assign(shade.style,{width:476*r+'px',height:746*r+'px',left:W/2+turbine.position.x*U-254*r+'px',top:H/2-turbine.position.y*U-373*r+'px'})
}
function nextFrame(now){
 try{render(now)}catch(error){stop();console.warn('面甲已退出',error)}
}
function render(now){
 raf=0
 const timeline=fast?3:Math.max(0,(now-start)/1000)
 if(reverseAt&&timeline>=reverseAt*.72)return stop(false)
 const pose=reverseAt?reverseAt-timeline/.72:manual?3.32+timeline*1.65:releaseTime(timeline)
 const t=(reverseAt?pose:timeline)+motionOffset
 if(manual||reverseAt)paintContour(pose)
 else scan(pose)
 mx+=(px-mx)*.095;my+=(py-my)*.095

 camera.position.x=mx*110*U;camera.position.y=my*70*U
 camera.lookAt(0,0,0)
 for(const [m,s,i] of spin)m.rotation.z=s*t+i*.33
 turbine.rotation.y=-.505+.04*Math.sin(t*.73)+mx*.19
 rotorTime.value=t*1.45
 opening.value=1
 // A shared depth transform keeps the engraved marks on their own light sheet.
 for(const [obj,z] of planes){
  const separation=1+.06*Math.sin(t*.76)+mx*.29
  obj.position.z=(obj.material.isShaderMaterial?0:z)+z*(separation-1)
  obj.position.y=(obj===satellite?-38:0)+z*(my*.18+.035*Math.sin(t*.63))
 }
 corona.rotation.z=.19*Math.sin(t*.61)
 haloArc.rotation.z=-.15*Math.sin(t*.86)
 filigree.rotation.z=.19*Math.sin(t*.92)
 traces.rotation.z=-.06*Math.sin(t*.72)
 glints.rotation.z=.13*Math.sin(t*1.7)+mx*.32
 turbine.rotation.x=.08+my*.18
 updatePlot(t)
 track(t)
 updateHudReveal(pose)
 
 
 uniforms.gain.value=1+.12*Math.exp(-(((t-.15)/.08)**2))
 uniforms.softness.value=.7*Math.max(0,1-1000*t/ignitionMs)**2
 uniforms.time.value=t
 renderer?.setRenderTarget(target);renderer?.render(scene,camera)
 renderer?.setRenderTarget(null);renderer?.render(composite,flat)
 // 自然退场动画完成后自动收起遮罩并释放渲染循环，保留已解锁的全部项目数据供阅读
 if(!fast&&pose>=dismissAt)return stop(!manual)
 if(active&&!fast)raf=requestAnimationFrame(nextFrame)
}
let manual=false,motionOffset=0,reverseAt=0
let claimed=false,finished=false
function retire(){
 if(trigger)trigger.onclick=null
 if(slot&&slot.isConnected&&firstValue)slot.replaceWith(firstValue)
 if(dock)dock.remove()
}
function stop(keepAudio=false){
 if(finished)return
 finished=true
 retire()
 active=false
 cancelAnimationFrame(raf)
 readerID.clear()
 reveal(true)
 lifetime.abort()
 readerID.dispose?.()
 shell.remove()
 contour.remove()
 target.dispose()
 renderer?.dispose()
 if(!keepAudio)stopAudio()
 if(ac){
  const close=()=>{try{Promise.resolve(ac.close()).catch(()=>{})}catch{}}
  if(keepAudio&&sfxNodes.length)setTimeout(close,2600)
  else close()
  if(window.__visorAudioContext===ac)window.__visorAudioContext=null
 }
}
function exitScan(){
  if(fast)return stop(false)
  const elapsed=(performance.now()-start)/1000
  if(reverseAt||manual||releaseTime(elapsed)>=3.32)return
  readerID.clear()
  if(elapsed<.67){
   // Retrace a partial deployment without first completing the HUD.
   stopAudio()
   marks.hidden=true
   reverseAt=Math.max(.001,elapsed)
   start=performance.now()
   return
  }
  stopAudio()
  manual=true
  motionOffset=elapsed
  marks.hidden=true
  start=performance.now()
  return
}
// Commit only after a successful first frame, before releasing the cross-tab lock.
function startScan(){
 if(finished)return
 if(scanUsed())return stop()
 fast=matchMedia('(prefers-reduced-motion: reduce)').matches
 if(fast){markUsed();return stop()}
 if(W!==innerWidth||H!==innerHeight)resize()
 targets=[]
 dirty=true
 shell.style.opacity=''
 readerID.clear()
 measure()
 score();active=true;start=performance.now()
 contour.hidden=false
 shell.hidden=false
 render(start)
 markUsed()
 retire()
}
function claim(){
 if(claimed||finished)return
 claimed=true
 const begin=()=>{try{startScan()}catch(error){stop();console.error(error)}}
 if(navigator.locks)navigator.locks.request(scanKey,begin).catch(()=>{if(!active)begin()})
 else begin()
}
addEventListener('pointermove',e=>{if(active&&!fast){px=e.clientX/W-.5;py=.5-e.clientY/H}},{signal:lifetime.signal})
addEventListener('keydown',e=>{
 if(e.repeat||e.metaKey||e.altKey||e.ctrlKey||e.isComposing||e.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]'))return
 if(e.key==='Escape'&&active)exitScan()
},{signal:lifetime.signal})
addEventListener('resize',()=>{if(active){resize();if(fast)render(start)}},{signal:lifetime.signal})
addEventListener('pagehide',()=>{if(active)stop()},{signal:lifetime.signal})
const sync=()=>{if(!active&&scanUsed())stop()}
addEventListener('storage',sync,{signal:lifetime.signal})
addEventListener('pageshow',sync,{signal:lifetime.signal})
export function startVisor(){
 if(finished)return
 claim()
}
if(scanUsed())stop()
else{
 resize()
 renderer?.setRenderTarget(target);renderer?.render(scene,camera)
 renderer?.setRenderTarget(null);renderer?.render(composite,flat)
}
