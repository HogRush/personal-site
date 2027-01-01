import * as T from '@@ASSET:assets/vendor/three.js@@'
const pi=Math.PI,tau=2*pi,{sin,cos}=Math
let seed=85241
const rand=()=> (seed=16807*seed%2147483647)/2147483647
const wait=()=> new Promise(resolve=>{
 if(globalThis.scheduler?.yield) return globalThis.scheduler.yield().then(resolve,resolve)
 const channel=new MessageChannel()
 channel.port1.onmessage=()=>resolve()
 channel.port2.postMessage(0)
})
function paint(draw,size=1024){
 const a=document.createElement('canvas');a.width=a.height=size
 const c=a.getContext('2d',{willReadFrequently:false});c.translate(size/2,size/2);c.scale(size/1024,size/1024)
 // Keep the original 2D rasterizer. Use the grain pass's finished pixels
 // directly when possible. The dial and sky add details after that pass.
 const pixels=draw(c) || c.getImageData(0,0,size,size)
 const t=new T.Texture(pixels);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;t.needsUpdate=true;return t
}
function line(c,color,w,...points){
 c.beginPath();for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);c.strokeStyle=color;c.lineWidth=w;c.stroke()
}
function circle(c,r,col,w=1){c.beginPath();c.arc(0,0,r,0,tau);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function grain(c,n){
 const {width:w}=c.canvas,f=c.getImageData(0,0,w,w)
 for(let i=0;i<f.data.length;i+=4){let x=(rand()+rand()-1)*n;for(let j=0;j<3;j++)f.data[i+j]+=x}
 return f
}
function weather(c,n){
 for(let i=0;i<n;i++){
 let x=rand()*1024-512,y=rand()*1024-512,r=rand()**4*98+2,g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,rand()<.55?'#2a130c33':'#ffdda929');g.addColorStop(1,'#67390900');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
 }
 for(let i=0;i<3500;i++){let x=rand()*1024-512,y=rand()*1024-512;line(c,rand()<.5?'#ffedcf45':'#1b0f0966',rand()*2,x,y,x+rand()**7*35,y+rand()*6-3)}
}
function chart(c){
 const ink='#38241a',red='#8f2018'
 c.fillStyle='#e2dbbe';c.fillRect(-512,-512,1024,1024)
 for(let i=0;i<32;i++){
 c.save();c.rotate(tau*i/32)
 const main=i%8===0, mid=i%4===0, b=main?54:mid?40:21,len=main?466:mid?439:410
 c.beginPath();c.moveTo(-b,-210);c.lineTo(0,-len);c.lineTo(b,-210);c.fillStyle=main?'#a5865a':'#c7b98e';c.fill();c.strokeStyle=ink;c.lineWidth=3;c.stroke()
 c.beginPath();c.moveTo(-b,-210);c.lineTo(0,-len);c.lineTo(0,-210);c.fillStyle=i===0?red:mid?'#3a2c21':'#786550';c.fill()
 line(c,ink,2,0,-len,0,-474);c.restore()
 }
 for(const [r,w,col] of [[119,128,ink],[207,39,'#8a6935'],[231,6,ink],[245,3,ink],[318,3,ink],[326,2,ink],[395,2,ink],[404,4,red],[451,4,ink],[463,3,ink],[481,24,red],[500,15,ink]])circle(c,r,col,w)
 for(let i=0;i<192;i++){c.rotate(tau/192);line(c,ink,i%6?1.8:4,0,-463,0,i%6?-453:-434);if(i%3===0)line(c,'#f2ce86',4,0,-221,0,-194)}
 c.save();c.translate(0,-365);c.scale(.9,.92)
 const lily=new Path2D('M0 -126 Q-55 -62 -17 -21 L0 35 L17 -21 Q55 -62 0 -126 M-9 22 C-20 -105 -128 -42 -64 3 Q-67 -49 -16 22 M9 22 C20 -105 128 -42 64 3 Q67 -49 16 22 M-33 27 L33 27 L33 38 L-33 38Z M0 71 L-18 42 L18 42Z')
 c.fillStyle=red;c.fill(lily);c.strokeStyle='#57120d';c.lineWidth=3;c.stroke(lily);c.restore()
 for(let i=0;i<32;i++){c.rotate(tau/32);c.fillStyle=ink;c.font='bold 22px Georgia';c.textAlign='center';c.fillText(['I','II','III','IIII','V','VI','VII','VIII'][i%8],0,-255)}
 weather(c,1450);c.putImageData(grain(c,26),0,0)
 const g=c.createRadialGradient(0,0,325,0,0,512);g.addColorStop(0,'#17090000');g.addColorStop(.77,'#35170630');g.addColorStop(1,'#180903db');c.fillStyle=g;c.fillRect(-512,-512,1024,1024)
}
function sky(c){
 let g=c.createRadialGradient(-93,105,0,0,0,512);g.addColorStop(0,'#314370');g.addColorStop(.6,'#172944');g.addColorStop(1,'#020811');c.fillStyle=g;c.fillRect(-512,-512,1024,1024);c.putImageData(grain(c,15),0,0)
 for(let i=0;i<93;i++){let x=rand()*1024-512,y=rand()*1024-512,r=2+rand()**3*8;c.fillStyle='#e8c88a';c.beginPath();c.arc(x,y,r,0,tau);c.fill();if(r>6){line(c,'#ffefb8',3,x-13,y,x+13,y);line(c,'#ffefb8',3,x,y-13,x,y+13)}}
}
// Every surface is deterministic (seeded rand), so paint each texture in the
// original order but yield to the main thread between them. The compass then
// stays clickable while the canvas textures are being drawn.
async function textures(pendant){
 const tex={}
 const aged=(col,metal)=>paint(c=>{c.fillStyle=col;c.fillRect(-512,-512,1024,1024);c.globalAlpha=.52;weather(c,metal<.3?650:2200);return grain(c,metal<.3?18:30)},512)
 tex.ivory=aged('#e3d9bb',.31);await wait()
 tex.iron=aged('#101316',.24);await wait()
 tex.brass=aged('#b27b40',.74);await wait()
 tex.edge=aged('#f3c775',.72);await wait()
 tex.rust=aged('#583828',.5);await wait()
 tex.chart=paint(chart);await wait()
 tex.sky=paint(sky);await wait()
 tex.glass=aged('#131c24',.42);await wait()
 if(!pendant){tex.cord=aged('#492c1b',.02);await wait()}
 return tex
}
export async function model(scene,pendant=false){
 const tex=await textures(pendant)
 const group=(parent,x=0,y=0,z=0)=>{let g=new T.Group;parent.add(g);g.position.set(x,y,z);return g}
 const root=group(scene),lid=group(root,0,1,.08),cap=group(lid,0,-1),rotor=group(root,0,0,-.047)
 const mesh=(p,geo,m,x=0,y=0,z=0)=>{const a=new T.Mesh(geo,m);a.position.set(x,y,z);a.castShadow=a.receiveShadow=true;p.add(a);return a}
 const std=(color,metalness=.1,roughness=.55,extra={})=>new T.MeshStandardMaterial({color,metalness,roughness,...extra})
 const aged=(key,metal,rough,bump)=>std(0xffffff,metal,rough,{map:tex[key],bumpMap:tex[key],bumpScale:bump})
 const ivory=aged('ivory',.31,.47,.009),iron=aged('iron',.24,.6,.017),brass=aged('brass',.74,.34,.013),edge=aged('edge',.72,.25,.006),black=std(0x0f0d0b),rust=aged('rust',.5,.58,.008)
 const cyl=(p,r,h,m,x,y,z,n=64)=>{let a=mesh(p,new T.CylinderGeometry(r,r,h,n),m,x,y,z);a.rotation.x=pi/2;return a}
 const bar=(p,w,h,d,m,x,y,z)=>mesh(p,new T.BoxGeometry(w,h,d),m,x,y,z)
 const ring=(p,r,w,m,x,y,z)=>mesh(p,new T.TorusGeometry(r,w,10,96),m,x,y,z)
 const ball=(p,r,m,x,y,z)=>mesh(p,new T.SphereGeometry(r,48,32),m,x,y,z)
 const oct=(p,h,m,z,s=1,hole=0)=>{
 let shape=new T.Shape
 for(let i=0;i<=8;i++){let a=pi/8+i*pi/4,r=s/cos(pi/8);shape[i?'lineTo':'moveTo'](cos(a)*r,sin(a)*r)}
 if(hole){let q=new T.Path;q.absarc(0,0,hole,0,tau,true);shape.holes.push(q)}
 let geo=new T.ExtrudeGeometry(shape,{depth:h,bevelSegments:3,bevelSize:.009,bevelThickness:.009,curveSegments:72})
 const uv=geo.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,.5+uv.getX(i)*.48,.5+uv.getY(i)*.48)
 return mesh(p,geo,m,0,0,z)}
 function frame(p,z,h){
 oct(p,h,iron,z,1,p===root?.778:0)
 for(let j=0;j<8;j++){
 let f=group(p);f.rotation.z=j*pi/4
 for(let k of [z,z+h])bar(f,.841,.042,.036,ivory,0,.997,k)
 bar(f,.048,.038,h,ivory,.411,.994,z+h/2).rotation.z=-pi/8
 for(let x of [-.37,.37])ball(f,.011,rust,x,1.017,z+.026)
 }}
 frame(root,-.46,.47);oct(root,.043,iron,-.5);cyl(root,.782,.35,black,0,0,-.29)
 ring(root,.809,.032,ivory,0,0,.009);ring(root,.768,.011,brass,0,0,.002)
 for(let j=0;j<4;j++){
 let f=group(root);f.rotation.z=j*pi/2
 for(let k of [-1,1])bar(f,.044,.305,.02,ivory,k*.405,.842,.019)
 }
 const disk=mesh(rotor,new T.CircleGeometry(.76,144),std(0xffffff,.03,.78,{map:tex.chart}));disk.castShadow=false
 ring(rotor,.754,.012,rust,0,0,.004)
 for(let i of [-1,1]){
 let b=group(root);b.rotation.z=i*2.11
 bar(b,.075,.52,.032,brass,0,.478,.032);bar(b,.009,.52,.01,edge,.031,.478,.051)
 }
 cyl(root,.256,.045,brass,0,0,.048);ring(root,.24,.013,edge,0,0,.074)
 for(let i=0;i<48;i++){let a=tau*i/48;bar(root,.009,.037,.007,i%2?edge:rust,.21*sin(a),.21*cos(a),.076).rotation.z=-a}
 ball(root,.18,brass,0,0,.07).scale.z=.74
 let blade=new T.Shape;blade.moveTo(0,.014);blade.lineTo(.737,.014);blade.lineTo(-.146,.335);blade.lineTo(-.16,.055);blade.closePath()
 let fin=mesh(root,new T.ExtrudeGeometry(blade,{depth:.028,bevelSize:.007,bevelThickness:.005,bevelSegments:3}),brass,.014,0,.04);fin.rotation.set(pi/2,0,pi/2,'ZXY')
 // Lid interior and convex star bowl
 frame(cap,0,.151);oct(cap,.041,iron,-.047,.948,.867);oct(cap,.028,iron,.162,.92,.58);
 mesh(cap,new T.CircleGeometry(.57,96),std(0xffffff,.25,.45,{map:tex.sky,side:T.DoubleSide}),0,0,-.019)
 ring(cap,.581,.025,black,0,0,-.015)
 const glass=ball(cap,.564,new T.MeshPhysicalMaterial({color:0x254266,transparent:true,opacity:.16,roughness:.17,metalness:.3,clearcoat:1}),0,0,-.023);glass.scale.z=.11;glass.castShadow=false;glass.receiveShadow=false
 ball(cap,.595,aged('glass',.42,.34,.01),0,0,.19).scale.z=.313;ring(cap,.613,.026,brass,0,0,.187)
 for(let i=0;i<5;i++){let a=cyl(root,.051,.151,i%2?rust:brass,(i-2)*.157,1.013,.064);a.rotation.y=pi/2}
 let latch=group(cap,0,-1.018,.024)
 bar(latch,.31,.043,.116,rust,0,0,.036)
 for(let x of [-.106,.106])ball(latch,.028,edge,x,-.022,.033)
 ring(latch,.071,.023,brass,0,-.025,-.105).rotation.x=pi/2
 for(let i=0;i<8;i++)ball(latch,.022,brass,.09*cos(i*pi/4),-.026,-.105+.09*sin(i*pi/4))
 cyl(root,.033,.117,brass,0,-1.045,-.098).rotation.x=pi/2;ball(root,.044,edge,0,-1.104,-.098)
 if(pendant){
  lid.visible=false
 }else{
 ring(root,.128,.029,brass,1.044,.19,-.23).rotation.y=.9
 const cord=aged('cord',.02,.84,.022)
 mesh(root,new T.TubeGeometry(new T.CatmullRomCurve3([[1.09,.18,-.16],[1.32,.25,-.38],[1.42,.13,-.476],[1.38,-.54,-.476],[1.49,-1.14,-.476],[1.29,-1.22,-.476],[1.2,-.945,-.476],[1.28,-.5,-.476],[1.26,.07,-.44],[1.09,.18,-.32]].map(v=>new T.Vector3(...v))),140,.033,10),cord)
 }
 return {root,lid,rotor,latch}
}
