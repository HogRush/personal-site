import {armRattle,motion} from './sound.js?v=20261220-compass'
import * as T from '@@ASSET:assets/vendor/three.js@@'
import {studio} from './studio.js?v=20261223-compass2'

export function mount(button){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const scene=new T.Scene(), camera=new T.OrthographicCamera(-1.38,1.38,2.76,-2.76,.1,20)
 camera.position.z=7
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
 renderer.setSize(228,456,false)
 const obj=studio(scene,true)
 obj.lid.visible=true
 obj.rotor.rotation.z=.73
 // Keep the camera scale fixed. Allow room above and below the hinge.
 let opening=0
 const anchor=new T.Vector3()
 const eye=new T.Mesh(new T.TorusGeometry(.095,.035,10,32),new T.MeshStandardMaterial({color:0x986538,metalness:.55}))
 eye.position.set(0,1.05,-.18)
 obj.root.add(eye)

 const cap=obj.lid.children[0]
 const face=obj.rotor.children[0].clone()
 face.position.z=.39
 face.scale.setScalar(.83)
 face.rotation.z=.35
 cap.add(face)
 const gold=new T.MeshStandardMaterial({color:0xd9a052,metalness:.72,roughness:.32})
 const rim=new T.Mesh(new T.TorusGeometry(.636,.034,10,80),gold)
 rim.position.z=.39
 cap.add(rim)
 // Seat the raised dial flush on the cover, including in profile.
 const bezel=new T.Mesh(new T.CylinderGeometry(.635,.67,.172,64),gold)
 bezel.rotation.x=Math.PI/2
 bezel.position.z=.30
 cap.add(bezel)
 const stud=new T.Mesh(new T.SphereGeometry(.14,24,16),gold)
 stud.position.z=.4
 cap.add(stud)
 let yaw=0,pitch=0,swing=0,velocity=0,drag,frame,last
 function tether(){
  anchor.copy(eye.position).applyMatrix4(obj.root.matrixWorld)
  button.attachCord(anchor.x,anchor.y)
 }
 function draw(force=false){
  obj.root.rotation.set(-.14+pitch-.23*opening,.14+yaw-.10*opening,-.025,'YXZ')
  obj.root.position.y=-.87*opening
  button.style.rotate=swing+'rad'
  if(force||draw.yaw!==yaw||draw.pitch!==pitch){
   renderer.render(scene,camera)
   tether()
   draw.yaw=yaw
   draw.pitch=pitch
  }
 }
 draw()
 button.setAttribute('aria-label','随机探索项目，拖动或用方向键旋转罗盘')
 button.title='点击随机探索项目 · 拖动旋转'
 button.querySelector('.still').replaceWith(renderer.domElement)
 function settle(now){
  frame=0
  if(drag)return
  const dt=Math.min(.04,(now-last)/1000)
  last=now
  const before=swing
  velocity-=dt*(92*swing+5.6*velocity)
  swing+=velocity*dt
  if(suppress&&button.ariaBusy!=='true'){
   const speed=Math.min(1,Math.abs(velocity)*.46+Math.hypot(yaw,pitch)*.23)
   if(before*swing<0&&speed>.34)motion(speed*.58,true)
  }
  const decay=Math.exp(-dt*5)
  yaw*=decay
  pitch*=decay
  if(Math.abs(swing)+Math.abs(velocity)+Math.abs(yaw)+Math.abs(pitch)>.002)frame=requestAnimationFrame(settle)
  else swing=velocity=pitch=yaw=0
  draw()
 }
 function release(){
  drag=null
  yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw))
  pitch=Math.atan2(Math.sin(pitch),Math.cos(pitch))
  cancelAnimationFrame(frame)
  if(reduced.matches){swing=velocity=pitch=yaw=0;draw();return}
  last=performance.now()
  frame=requestAnimationFrame(settle)
 }
 let suppress=false
 button.onpointerdown=e=>{
  if(button.ariaBusy==="true"||!e.isPrimary||e.button!==0)return
  button.style.animation="none"
  suppress=false
  armRattle()
  button.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,px:e.clientX,py:e.clientY,time:e.timeStamp,travel:0}
 }
 button.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!suppress&&Math.hypot(dx,dy)<5)return
  const vx=e.clientX-drag.px,vy=e.clientY-drag.py
  const distance=Math.hypot(vx,vy)
  const speed=Math.min(1,distance/Math.max(9,e.timeStamp-drag.time)/1.25)
  const reversed=vx*drag.vx+vy*drag.vy<0
  const turn=reversed&&drag.travel>21&&distance>1.5
  drag.travel+=distance
  if(!suppress||turn||(speed>.26&&drag.travel>146)){
   motion(speed,turn)
   drag.travel=0
  }
  Object.assign(drag,{px:e.clientX,py:e.clientY,time:e.timeStamp,vx,vy})
  suppress=true
  yaw=drag.yaw+dx*.034
  pitch=drag.pitch+dy*.034
  swing=reduced.matches?0:.24*Math.tanh(dx/55)
  velocity=0
  draw()
 }
 button.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  release()
 }
 button.addEventListener('click',e=>{
  if(e.detail&&suppress){e.stopImmediatePropagation();e.preventDefault()}
 },true)
 button.onkeydown=e=>{
  if(button.ariaBusy==='true'||!e.key.startsWith('Arrow'))return
  e.preventDefault()
  cancelAnimationFrame(frame)
  armRattle()
  motion(.4,false)
  yaw+=.45*((e.key==='ArrowRight')-(e.key==='ArrowLeft'))
  pitch+=.45*((e.key==='ArrowDown')-(e.key==='ArrowUp'))
  draw()
 }
 button.onblur=()=>{if(!drag)release()}

 return {obj,release,render(open,angle){
  opening=open
  obj.lid.rotation.x=-1.92*open
  obj.rotor.rotation.z=angle
  draw(true)
 }}
}
