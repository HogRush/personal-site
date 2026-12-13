// Paint the skyline once per viewport. Fire and airborne debris run on the sky clock.
let scene;
const {sin,cos,abs,min,max,floor}=Math;
const clamp=v=>max(0,min(1,v));
function makeCity(w,h){
 const canvas=document.createElement('canvas'),fires=[];
 canvas.width=w;canvas.height=h;
 const g=canvas.getContext('2d');
 let seed=404;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const grid=Float32Array.from({length:65536},rand);
 function noise(x,y){
  const i=floor(x)+floor(y)*256;
  let a=x-floor(x),b=y-floor(y);
  a*=a*(3-2*a);b*=b*(3-2*b);
  return (grid[i&65535]*(1-a)+grid[i+1&65535]*a)*(1-b)+(grid[i+256&65535]*(1-a)+grid[i+257&65535]*a)*b
 }
 const small=w<h,unit=min(w,h),sx=w*(small?.8:.76),sy=h*.285;
 const clouds=document.createElement('canvas');
 const cw=clouds.width=Math.ceil(w/2),ch=clouds.height=Math.ceil(h/2);
 const cg=clouds.getContext('2d'),sky=cg.createImageData(cw,ch);
 for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
  const u=x/unit,v=y/h,side=abs(x/w-.5)*2;
  let cloud=0;
  for(let f=3;f<=192;f*=2)cloud+=(noise(u*f+v*f*.42,v*f*1.6)-.5)*Math.pow(3/f,.75);
  const d=Math.hypot(x-sx,y-sy)/unit;
  const haze=clamp(.13+v*.9+cloud*.63+side*.12+.45*Math.exp(-d*7));
  const sun=clamp((.053-d)*500)*clamp(.86+cloud*1.5);
  const light=haze*haze,grain=rand()*9,i=(y*cw+x)*2;
  sky.data[i]=18+light*225+sun*165+grain;
  sky.data[i+1]=12+light*light*84+sun*121+grain;
  sky.data[i+2]=17+light*25+sun*60+grain;
  sky.data[i+3]=255
 }
 cg.putImageData(sky,0,0);g.drawImage(clouds,0,0,w,h);
 seed=404;
 function line(x,y,X,Y,c,n=1){
  g.strokeStyle=c;g.lineWidth=n;g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()
 }
 function block(x,y,a,b,c){g.fillStyle=c;g.fillRect(x,y,a,b)}
 // Distant structures recede into smoke.
 for(let j=0;j<3;j++)for(let x=0;x<w;){
  const a=unit*(.012+rand()*.055),y=h*(.62+j*.075-rand()*.22*abs(x/w-.5)*2);
  const c=['#4a20216b','#3217209c','#210e15cb'][j];
  block(x,y,a,h-y,c);
  for(let i=0;i<6;i++)block(x+rand()*a,y-rand()*a*.5,a*.1,a*.6,c);
  for(let i=0;i<12;i++)block(x+rand()*a,y+rand()*h*.15,2,3,'#ff813a55');
  x+=a+rand()*4
 }
 function tower(x,y,a,slant){
  const step=a/5,dy=step*.91;
  g.save();g.translate(x,y);g.transform(1,slant,-slant,1,0,0);
  let roof=rand()*3;
  for(let i=0;i<5;i++){
   roof=max(0,roof+rand()*3-1.45);
   const X=i*step,Y=floor(roof)*dy;
   for(let j=0;j<8;j++){
    let p=X+step*rand(),q=Y-rand()*step;
    line(p,Y,p+rand()*6-3,q,'#1d1013',rand()*2)
   }
   block(X,Y,step*.17,h,'#150f12');
   for(let z=Y;z<h-y+a;z+=dy){
    const broken=rand()<.28&&z<Y+a;
    if(!broken){
     block(X,z,step+.5,dy+.5,rand()<.6?'#211419':'#190f13');
     block(X+step*.14,z,step*.68,dy*.77,'#09090e');
     if(rand()<.17){
      block(X+step*.14,z,step*.68,dy*.77,'#852814');
      if(rand()<.6)fires.push([x+X+step*.5-slant*z,y+z+dy*.78+slant*X,step*.76])
     }
     line(X+step*.43,z,X+step*.43,z+dy,'#1d1317',2)
    }
    line(X,z+dy,X+step+1,z+dy-(broken?rand()*dy*.6:0),'#100b10',step*.22);
    line(X,z+dy*.86,X+step*rand(),z+dy*.86,'#a34426',.8);
    for(let m=0;m<6;m++)block(X+rand()*step,z+dy*.78,rand()*4,rand()*8,'#100c10')
   }
  }
  g.restore()
 }
 const a=min(w*.2,h*.23);
 tower(w-a*1.53,h*.46,a*.75,-.12);
 tower(a*.72,h*.36,a*.66,.09);
 tower(-a*.24,h*.14,a,-.085);
 tower(w-a*.75,h*.23,a,.12);
 // Buckled poles and catenaries
 for(const dir of [-1,1]){
  g.save();if(dir<0){g.translate(w,0);g.scale(-1,1)}
  const x=a*1.31,y=h*(dir>0?.48:.61);
  line(x,y,x-a*.43,h,'#0e0b10',a*.045);
  for(let j=0;j<3;j++){
   const z=y+a*(.08+j*.086);
   line(x-a*.26,z-a*.04,x+a*.18,z+a*.04,'#110c10',a*.026);
   g.beginPath();g.moveTo(-5,z-a*.36);g.quadraticCurveTo(x*.64,z+a*(.66+j*.21),x+a*.15,z+a*.027);
   g.quadraticCurveTo(x+a*.26,z+a*.38,x+a*.43,z+a*(.33+j*.22));
   g.strokeStyle='#100b0e';g.lineWidth=1.5;g.stroke()
  }
  g.restore()
 }
 const windowCount=fires.length;
 for(let x=0;x<w;x+=3){
  const y=h*(.89-.18*abs(x/w-.5)*2-.1*noise(x/65,9)-.035*rand());
  block(x,y,4,h-y,'#100b0f');
  if(rand()<.125 && abs(x/w-.5)>.19)fires.push([x,y+9,unit*(.034+rand()*.087)]);
  for(let i=0;i<6;i++){
   g.save();g.translate(x,y+rand()*(h-y));g.rotate(rand()*2-1);
   const l=rand()*unit*.08;
   block(-l/2,0,l,l*.35,rand()<.5?'#211417':'#09090d');
   block(-l/2,0,l,1,rand()<.2?'#ed5720':'#653121');g.restore()
  }
 }
 // Broken concrete in front of the hot base, independent of the moving flame.
 const rubble=document.createElement('canvas');
 rubble.width=w;rubble.height=h;
 const fg=rubble.getContext('2d');
 for(const [x,y,r] of fires.slice(windowCount)){
  for(let i=0;i<9;i++){
   const l=r*(.045+rand()*.12);
   fg.save();fg.translate(x+(rand()-.5)*r*.87,y+(rand()-.49)*r*.16);
   fg.rotate(rand()*1.5-.75);
   fg.fillStyle=rand()<.5?'#32120eaa':'#61190988';
   fg.fillRect(-l*.5,0,l,l*.48);
   fg.fillStyle=rand()<.5?'#ffbb6699':'#e9471299';
   fg.fillRect(-l*.5,0,l*.77,.85);fg.restore()
  }
 }
 // Six rising columns share a small texture. Hot cores taper into turbulent smoke.
 const sheet=document.createElement('canvas');
 const side=72,cols=6;
 sheet.width=side*cols;sheet.height=108;
 const ctx=sheet.getContext('2d'),frame=ctx.createImageData(sheet.width,sheet.height);
 function burn(t){
  for(let y=0;y<sheet.height;y++)for(let x=0;x<sheet.width;x++){
   const u=x/side,v=1-y/sheet.height,idx=(sheet.width*y+x)*4;
   const flow=v*4-t*1.95;
   const wind=(noise(u*4,flow)-.5)*(.14+v*.83)+v*.15;
   const bend=u+wind+.095*(noise(u*13,flow*2)-.5);
   const turbulence=noise(bend*8,flow)*.52+noise(bend*19,flow*2.3)*.30+
     noise(bend*46,flow*5.6)*.13+noise(u*68,flow*12)*.05;
   const field=turbulence+.29-v*1.33-abs(bend-floor(u)-.5)*1.42;
   const heat=clamp(field*1.5);
   const edge=clamp((.5-abs(u%1-.5))*13)*clamp((1-v)*6)*clamp((v-.085*noise(u*17,31))*16);
   const smoke=clamp((field+v*.88-.02)*2)*clamp(v*4);
   const flame=clamp(field*6);
   frame.data[idx]=39+216*flame;
   frame.data[idx+1]=31+211*heat**1.42;
   frame.data[idx+2]=34-24*flame+142*heat**4;
   frame.data[idx+3]=edge*max(smoke*101,flame*(150+105*heat))
  }
  ctx.putImageData(frame,0,0);
  return sheet
 }
 return {canvas,rubble,fires,burn,side,cols,ash:Array.from({length:Math.ceil(w*.24)},()=>[rand()*w,rand()*h,rand(),rand()*6])}
}

export function drawRuins(g,W,H,t){
 const w=Math.round(W),h=Math.round(H);
 if(!scene||scene.canvas.width!==w||scene.canvas.height!==h)scene=makeCity(w,h);
 const {canvas,rubble,fires,ash,burn,side,cols}=scene,flame=burn(t);
 g.drawImage(canvas,0,0,W,H);
 g.globalCompositeOperation='lighter';
 for(const [x,y,r] of fires){
  const flick=.62+.19*sin(t*5+x)+.13*cos(t*9+y);
  const halo=g.createRadialGradient(x,y,0,x,y,r*1.65);
  halo.addColorStop(0,'#ff5000bb');halo.addColorStop(1,'#fa370000');
  g.globalAlpha=flick*.49;g.fillStyle=halo;g.fillRect(x-r*2,y-r*2,r*4,r*4);
 }
 g.globalCompositeOperation='source-over';g.globalAlpha=1;
 for(const [x,y,r] of fires){
  const height=r*(1.86+.33*sin(x)+.13*sin(t*4+y));
  g.drawImage(flame,abs(floor(x+y))%cols*side,0,side,flame.height,x-r*.64,y-height+r*.065,r*1.28,height)
 }
 g.drawImage(rubble,0,0,W,H);
 const shade=g.createLinearGradient(0,0,W,0);
 for(const [v,c] of [[0,'#10090d16'],[.22,'#10090d44'],[.4,'#10090ddc'],[.6,'#10090ddc'],[.78,'#10090d44'],[1,'#10090d16']])shade.addColorStop(v,c);
 g.fillStyle=shade;g.fillRect(0,0,W,H);
 for(const [u,v,s,p] of ash){
  const y=H-((v+t*(12+s*70))%H),x=(W+u+sin(t+p)*9+t*s*24)%W;
  g.globalAlpha=.46+.42*sin(p+3*t);
  g.strokeStyle=s>.42?'#ff9643':'#cdc0b9';
  g.lineWidth=.5+s;
  g.beginPath();g.moveTo(x,y);g.lineTo(x+sin(t+p)*1.4,y+1+s*s*3);g.stroke()
 }
 g.globalCompositeOperation='lighter';
 for(const [x,y,r] of fires){
  for(let i=0;i<r/7;i++){
   const a=(t*(.36+.12*sin(i+x))+i*.618+abs(sin(x)))%1;
   const px=x+r*(.32*sin(i*y)+a*.25+.09*sin(5*t+i)),py=y-r*a*(.8+.87*abs(cos(i+x)));
   g.globalAlpha=sin(a*3.14)*(.64+.35*cos(t*9+i));
   g.fillStyle=i%3?'#fd6621':'#ffd092';
   g.fillRect(px,py,.85+i%2*.5,1+i%3)
  }
 }
}
