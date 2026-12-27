// Draw progressive fracture faces in document space,
// with the same seeds and reveal distances as the original three planes.
const {sin, cos, hypot, min, max, abs, PI} = Math;
const shift = ([x,y], [u,v], d) => [x+u*d,y+v*d];
const at = (p,angle,d) => shift(p,[cos(angle),sin(angle)],d);
const lerp = ([x,y],[u,v],t) => [x+(u-x)*t,y+(v-y)*t];
const normal = (p,q) => {
  const dx=q[0]-p[0], dy=q[1]-p[1], len=hypot(dx,dy)||1;
  return [-dy/len,dx/len];
};
const xy = ([x,y]) => x.toFixed(2)+' '+y.toFixed(2);

// Group the facets by pigment to avoid a separate DOM node per chip.
const tones = {
  shade: ['#15162318','#00000742'],
  bounce: ['#fff9df27','#d2deff19'],
  bevel: ['#26313d50','#05080ed1'],
  cut: ['#181825cb','#030306ed'],
  recess: ['#10131a93','#090a11b0'],
  frost: ['#fcfcf8a6','#d3dce7a8'],
  smoke: ['#7c87983d','#9babc553'],
  glint: ['#fffdf3ee','#fffbeacf'],
  warm: ['#fdd29f9a','#ffcda375'],
  gleam: ['#fffffff9','#fffffff2'],
};
function batch(svgEl,dark){
  const paths = new Map();
  function add(key,coords,width=0){
    const k=key+':'+width;
    if(!paths.has(k)) paths.set(k,[]);
    paths.get(k).push('M'+coords.map(xy).join('L')+(width?'':'Z'));
  }
  function finish(){
    const group=svgEl('g');
    for(const [id,pair] of Object.entries(tones)){
      const color=pair[Number(dark)];
      for(const [key,items] of paths){
        const [kind,w]=key.split(':');
        if(kind!==id) continue;
        const style=+w?{fill:'none',stroke:color,'stroke-width':w,'stroke-linejoin':'bevel'}:{fill:color};
        group.append(svgEl('path',{d:items.join(''),...style}));
      }
    }
    return group;
  }
  return {add,finish};
}

// Blind microcracks taper to a sharp point instead of a rounded stroke cap.
function splinter(add,rand,start,theta,len,width){
  let p=start, a=theta;
  const steps=3+Math.floor(rand()*4);
  for(let k=0;k<steps;k++){
    a+=(rand()-.5)*.53;
    const q=at(p,a,len/steps*(.64+rand()*.72));
    const n=normal(p,q),w=width*(1-k/steps);
    add('recess',[p,shift(p,n,-w),shift(q,n,-max(0,w-width/steps)),q]);
    add(k===0?'glint':'frost',[p,shift(p,n,w*.74),q]);
    if(k===1 && rand()<.46) add('bevel',[q,shift(q,n,.58),at(q,a-.38,len*.46)]);
    p=q;
  }
}

// Irregular conchoidal flakes at a junction. One face catches the key light,
// its opposite edge reveals the deeper, unlit side of the fracture.
function chip(add,rand,p,a,size){
  const u=at(p,a+.19,size),v=at(p,a+1.42,size*.39);
  const w=at(p,a+2.83,size*.75),z=at(p,a-1.43,size*.63);
  const mid=lerp(p,z,.36);
  add('shade',[u,v,w,at(z,a+1.1,size*1.4)]);
  add('cut',[u,v,w,z]);
  add('smoke',[z,mid,w]);
  add('glint',[w,v,mid]);
  add('frost',[mid,v,u]);
  add('gleam',[z,lerp(z,mid,.48),u]);
  for(let k=0;k<4;k++){
    const angle=a+rand()*PI*2;
    const tip=at(p,angle,size*(.62+rand()*.85));
    add(k%2?'frost':'bevel',[tip,at(tip,a+1.5,size*.28),at(tip,angle,size*(.26+rand()*.54))]);
  }
}

// The centerline seed is independent of stress. Only the exposed width,
// bevel depth and secondary damage increase with each impact.
const stress = [null,
  {width:.54,depth:.57,flakes:0,forks:.22},
  {width:.68,depth:.71,flakes:.34,forks:.48},
  {width:.84,depth:.86,flakes:.67,forks:.76},
  {width:1,depth:1,flakes:1,forks:1},
];
function material(f,joins,svgEl,dark,random,scale,level){
  const load=stress[level];
  const {add,finish}=batch(svgEl,dark);
  const sampleRand=random(f.seed+8271), widthRand=random(f.seed+5203);
  const major=f.tier===1, factor=scale*(major?1:.55);
  const samples=[];
  const limit=f.svg.revealedLen;
  const anchors=joins.filter(j=>j.y>=f.minY-12 && j.y<=f.maxY+12);
  // Pin the tips and connections, but let each long smooth arc break into
  // angular cleavage planes. Seeded samples stay fixed during scrolling.
  for(let i=1;i<f.pts.length && f.cum[i-1]<limit;i++){
    const a=f.pts[i-1], b=f.pts[i], segment=f.cum[i]-f.cum[i-1];
    const n=normal(a,b), count=max(1,Math.round(segment/10));
    for(let k=0;k<count;k++){
      const t=(k+(k?sampleRand()*.54-.27:0))/count;
      const s=f.cum[i-1]+segment*t;
      if(s>=limit)break;
      const pos=lerp(a,b,t);
      const pinned=anchors.some(j=>abs(j.x-pos[0])<12 && abs(j.y-pos[1])<12);
      const bend=sin(s*.051+f.seed)+.58*sin(s*.11+f.seed*.1);
      const jitter=(sampleRand()-.5)*1.85 + bend*1.44;
      samples.push({p:shift(pos,n,pinned||!s?0:jitter*factor),s});
    }
    if(f.cum[i]>=limit-.01) {
      samples.push({p:lerp(a,b,min(1,(limit-f.cum[i-1])/(segment||1))),s:limit});
      break;
    }
  }
  if(samples.length<2) return finish();
  const last=samples.length-1;
  for(let i=0;i<=last;i++){
    const q=samples[i], s=q.s;
    q.n=normal(samples[max(i-1,0)].p,samples[min(last,i+1)].p);
    const taper=1-.5*s/f.len;
    const pressure=.84+.27*sin(s*.044+f.seed)+.16*cos(s*.151)+widthRand()*.31;
    q.width=factor*load.width*pressure*taper*(i===last ? .14 : 1);
    q.depth=q.width*load.depth*(2.1+widthRand()*2.15);
    q.face=d=>shift(q.p,q.n,d*q.width);
    q.rear=shift(q.p,q.n,f.tiltSign*q.depth);
  }
  // Reaching more of the page cannot change highlights on existing segments.
  add('recess',samples.map(sample=>sample.p),major ? .45 : .33);
  for(let i=0;i<last;i++){
    const rand=random(f.seed*10007+i*1237);
    const a=samples[i], b=samples[i+1], t=f.tiltSign;
    const n=normal(a.p,b.p);
    const lit=(n[0]*.48+n[1]*.88)*t;
    const direction=Math.atan2(-n[0],n[1]);
    const reflection=lit*.59+.47*sin(a.s*.067+f.seed)+.42*(rand()-.5);
    const edge=reflection>.25?'glint':reflection>-.24?'frost':'smoke';
    // Offset cast shadow, inner fracture, two bevels and a specular rim.
    add('shade',[a.face(-t*.36),a.face(-t*3.9),b.face(-t*2.75),b.p]);
    add('bevel',[a.p,a.rear,b.rear,b.p]);
    add('cut',[a.face(-t*.48),a.face(t*.72),b.face(t*.72),b.face(-t*.48)]);
    add('recess',[a.rear,b.rear],major ? .47 : .29);
    add(edge,[a.face(t*.56),a.rear,b.face(t*(.64+rand()*.4))]);
    add(reflection>.37?'frost':'smoke',[a.rear,b.rear,b.face(t*.6)]);
    add('glint',[a.face(-t*.48),a.face(-t*1.04),b.face(-t*1.04),b.face(-t*.48)]);
    if(rand()<.36){
      const tip=lerp(a.rear,b.rear,.18+rand()*.79);
      const inner=lerp(a.rear,a.p,.28+rand()*.64);
      add(rand()<.2?'warm':'gleam',[a.rear,tip,lerp(inner,b.p,rand()*.33)]);
    }
    // Thin reflected sheets fall away from the highest stress ridges.
    if(major && i+2<=last && reflection>.12 && rand()<.4){
      const c=samples[i+2];
      add('bounce',[a.rear, b.rear, c.rear, b.face(t*(5+rand()*5))]);
      add('frost',[a.rear,b.rear,c.rear],.38);
    }
    if(major && rand()<.24){
      const spread=4+rand()*13;
      add(reflection>0?'bounce':'shade',[a.rear,b.rear,at(b.rear,direction+t*.37,spread)]);
    }
    if(major && rand()<.14*load.forks){
      const angle=direction+(rand()<.5?1:-1)*(.31+rand()*.64);
      splinter(add,rand,a.p,angle,(10+rand()*30)*scale*load.width,.7*scale*load.width);
      if(rand()<.52*load.flakes)chip(add,rand,a.p,direction,(1.3+rand()*1.6)*scale);
    }
  }
  for(const j of joins){
    if(j.parent!==f || j.distAlong>limit+.1)continue;
    const r=random(f.seed+Math.floor(j.distAlong)+399);
    const p=[j.x,j.y], size=j.size*scale*load.width;
    for(let i=0;i<level-1;i++){
      const theta=j.ang+(i-1)*2.09+(r()-.5)*1.23;
      splinter(add,r,p,theta,(8+r()*27)*scale,.68*scale);
      if(i===0)chip(add,r,at(p,theta,size*1.09),theta,size*.48);
    }
    chip(add,r,p,j.ang,size*1.24);
  }
  return finish();
}

export function updateGlass(plane,fractures,joins,svgEl,random,dark,width,level){
  const scale=min(1,max(.68,width/990));
  for(const f of fractures){
    const state=f.svg;
    if(state.peakLength===state.revealedLen && state.reliefLevel===level)continue;
    const opening=state.reliefLevel!==undefined && state.reliefLevel!==level;
    state.reliefLevel=level;
    state.peakLength=state.revealedLen;
    if(state.revealedLen<1){
      state.relief?.remove();
      state.relief=null;
      continue;
    }
    const group=material(f,joins,svgEl,dark,random,scale,level);
    if(opening && level>1){
      const from=state.relief ? .68 : 0;
      group.animate([{opacity:from},{opacity:1}],{duration:260,easing:'ease-out'});
    }
    if(state.relief)state.relief.replaceWith(group);
    else plane.append(group);
    state.relief=group;
  }
}

// Two independent impact patterns in coordinates local to the navigation pane.
// Each path starts on the rim or on an existing junction. The last number is
// the width at the root, in viewBox units.
const leftPane=[
  [2,[[57,-2],[63,10],[81,15],[85,22],[103,28],[119,44],[151,53],[169,71]],1.15],
  [2,[[103,28],[119,24],[139,12],[175,-2]],.76],
  [3,[[103,28],[86,34],[70,49],[43,56],[21,71]],1.05],
  [3,[[81,15],[55,22],[46,20],[19,27],[7,26]],.54],
  [3,[[103,28],[147,37],[163,47],[202,51],[229,66]],.82],
  [4,[[86,34],[57,36],[39,44],[26,42]],.46],
  [4,[[119,44],[112,56],[115,71]],.54],
  [4,[[147,37],[173,32],[179,24],[209,18]],.48],
  [4,[[103,28],[101,16],[88,-2]],.65],
  [4,[[85,22],[96,12],[119,24],[125,36],[111,40],[86,34],[85,22]],.45]
];
const rightPane=[
  [1,[[184,-2],[169,9],[152,12],[139,25],[127,28]],.77],
  [2,[[127,28],[113,44],[111,53],[94,71]],1.12],
  [2,[[127,28],[145,36],[161,49],[184,53],[199,71]],.68],
  [3,[[127,28],[108,21],[82,21],[62,12],[45,-2]],1.04],
  [3,[[113,44],[94,48],[79,44],[62,52],[32,57]],.58],
  [3,[[139,25],[166,31],[184,25],[208,28],[232,15]],.75],
  [4,[[127,28],[123,14],[130,-2]],.62],
  [4,[[127,28],[97,30],[73,39],[36,36],[9,45]],.66],
  [4,[[145,36],[147,48],[142,71]],.5],
  [4,[[108,21],[117,13],[134,17],[145,36],[130,42],[117,38],[108,21]],.58],
  [4,[[161,49],[177,44],[195,46],[211,42]],.46]
];
function headerPattern(rays,side,svgEl,random,dark){
  const pane=svgEl('svg',{class:'rift-pane rift-pane-'+side,viewBox:'0 0 240 68',
    preserveAspectRatio:'none','aria-hidden':'true',focusable:'false'});
  const layers=[null,...[1,2,3,4].map(i=>svgEl('g',{'data-impact':i}))];
  const seed=side==='left'?2519:4801;
  rays.forEach(([level,points,w],i)=>{
    const rand=random(seed+i*113);
    const {add,finish}=batch(svgEl,dark);
    const spine=[points[0]];
    for(let k=1;k<points.length;k++){
      const a=points[k-1],b=points[k],n=normal(a,b);
      const count=Math.ceil(hypot(b[0]-a[0],b[1]-a[1])/8);
      for(let j=1;j<count;j++)spine.push(shift(lerp(a,b,(j+.39*(rand()-.5))/count),n,(rand()-.5)*2.1));
      spine.push(b);
    }
    const tilt=i%2?1:-1;
    const edges=spine.map((p,k)=>{
      const n=normal(spine[max(0,k-1)],spine[min(k+1,spine.length-1)]);
      const width=w*(.87+rand()*.74)*(1-.66*k/(spine.length-1));
      return {p,inner:shift(p,n,-tilt*width*.67),lip:shift(p,n,tilt*width*.55),
        rear:shift(p,n,tilt*width*(1.55+rand()*2.2)),shadow:shift(p,n,-tilt*width*3)};
    });
    add('recess',spine,.34);
    for(let k=1;k<edges.length;k++){
      const a=edges[k-1],b=edges[k];
      add('shade',[a.p,a.shadow,b.inner,b.p]);
      add('bevel',[a.p,a.rear,b.rear,b.p]);
      add('cut',[a.inner,b.inner,b.lip,a.lip]);
      add('glint',[a.lip,b.lip,b.rear]);
      if(w>.65 && k%3===1){
        add('gleam',[a.inner,lerp(a.inner,b.inner,.86),lerp(a.inner,a.shadow,.35)]);
        add('recess',[a.rear,b.rear],.37);
      }
      add(rand()<.52?'smoke':'frost',[a.lip,a.rear,b.rear]);
      if(rand()<.26)add('gleam',[a.rear,lerp(a.rear,b.rear,.68),a.p]);
      if(k>1 && w>.6 && rand()<.14){
        const angle=Math.atan2(b.p[1]-a.p[1],b.p[0]-a.p[0]);
        splinter(add,rand,a.p,angle+tilt*(.44+rand()*.46),6+rand()*14,.56);
      }
    }
    layers[level].append(finish());
  });
  const rand=random(seed);
  const {add,finish}=batch(svgEl,dark);
  const center=side==='left'?[103,28]:[127,28];
  const angle=side==='left' ? .43 : 2.32;
  chip(add,rand,center,angle,6.6);
  for(const [turn,distance] of [[.8,8],[-1.38,12],[2.33,6]]){
    const tip=at(center,angle+turn,distance);
    chip(add,rand,tip,angle-turn,1.7);
    add('bounce',[center,tip,at(tip,angle+turn+.55,14)]);
  }
  for(let i=0;i<6;i++)splinter(add,rand,center,i*PI/3+rand()*.4,7+rand()*15,.5);
  layers[3].append(finish());
  pane.append(...layers.slice(1));
  return pane;
}
export function prepareHeader(header,svgEl,random,dark){
  const host=header?.querySelector('[data-inf-nav-part="surface"]');
  if(!host || host.dataset.glassDark===String(dark))return;
  host.querySelectorAll('.rift-pane').forEach(el=>el.remove());
  host.append(headerPattern(leftPane,'left',svgEl,random,dark),
              headerPattern(rightPane,'right',svgEl,random,dark));
  host.dataset.glassDark=String(dark);
}
