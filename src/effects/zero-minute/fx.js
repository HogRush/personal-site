/* exported makeZero, frozenPlate */
const tracks={A:[[.12,0],[.164,94],[.20,133],[.231,294],[.265,329],[.298,548],[.332,664],[.365,687],[.398,784],[.46,1050],[1.17,1050],[1.205,864],[1.235,813],[1.268,763],[1.301,712],[1.335,612],[1.368,505],[1.402,492],[1.435,393],[1.469,266],[1.502,164],[1.535,138],[1.569,65],[1.602,0]],B:[[.186,0],[.232,115],[.264,128],[.298,158],[.332,198],[.365,206],[.399,359],[.466,622],[.542,890],[1.146,881],[1.201,686],[1.268,604],[1.301,497],[1.335,359],[1.368,255],[1.402,239],[1.435,132],[1.469,35],[1.5,0]],N:[[.166,0],[.232,64],[.265,104],[.30,237],[.366,320],[.40,601],[.46,961],[1.20,970],[1.268,648],[1.30,573],[1.335,475],[1.368,387],[1.40,369],[1.435,296],[1.469,228],[1.502,150],[1.536,124],[1.57,61],[1.602,0]],Z:[[.043,1.102],[.064,2.42],[.1,2.32],[.131,1.93],[.165,1.72],[.198,1.63],[.231,1.34],[.265,1.24],[.298,1.185],[.332,1.105],[.39,1.071],[.46,1.059],[.72,1.089],[1.06,1.061],[1.26,1.067],[1.378,1.12],[1.5,1.048],[1.60,1.059]],D:[[.15,0],[.208,.13],[.265,.38],[.298,1],[.345,.31],[.39,.94],[.444,.32],[.55,.1],[.81,.125],[1.07,.071],[1.19,.23],[1.27,.52],[1.374,1.08],[1.432,.99],[1.5,.56],[1.56,.17],[1.61,0]],R:[[0,0],[.19,0],[.33,-.026],[.50,.019],[.66,.046],[.88,.012],[1.14,-.022],[1.40,.026],[1.6,0]]};
const fragment=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D plate,sparks;
uniform float t;
uniform vec2 res,scrollMap;
vec2 origin,span;
out vec4 color;
float hashValue(uint h){h=(h^(h>>15))*0x85ebca6bu;h=(h^(h>>13))*0xc2b2ae35u;return float(h>>8)/16777216.;}
float randomPixel(){return hashValue(uint(gl_FragCoord.x)*761u+uint(gl_FragCoord.y)*18931u);}
float noise(float x){x+=2048.;uint k=uint(x);return mix(hashValue(k*977u),hashValue((k+1u)*977u),smoothstep(0.,1.,fract(x)))*2.-1.;}
float sat(float v){return clamp(v,0.,1.);}
float S(float x){x=sat(x);return x*x*(3.-2.*x);}
float sm(float a,float b,float x){return S((x-a)/(b-a));}
float M(float a,float b,float k){return a+(b-a)*k;}
vec3 M(vec3 a,vec3 b,float k){return a+(b-a)*k;}
float sq(float x){return x*x;}
float bell(float x){x*=x;return 1./(1.+x*(1.+.38*x));}
float lum(vec3 v){return .27*v.r+.61*v.g+.12*v.b;}
vec3 darken(vec3 a){
 float l=lum(a);
 return M(vec3(5.,4.,12.),a*vec3(1.04,1.005,1.04),sm(-41.,86.,l)*.24+.78);
}
vec3 held(vec3 v,float mask){
 float l=lum(v),a=sm(10.,238.,l);
 vec3 c=M(vec3(15.,15.,20.),vec3(95.,94.,106.),sm(.005,.61,a));
 c=M(c,vec3(219.,215.,202.),sm(.43,1.08,a));
 c=M(c,v,.130)+vec3(4.,3.,6.)*bell((l-91.)/55.);
 return M(c*.963,v,mask);
}
struct Ramp {vec3 black,deep,mid,ice,high,light,tint;};
Ramp blend(Ramp a,Ramp b,float z){
 return Ramp(M(a.black,b.black,z),M(a.deep,b.deep,z),M(a.mid,b.mid,z),M(a.ice,b.ice,z),M(a.high,b.high,z),M(a.light,b.light,z),M(a.tint,b.tint,z));
}
Ramp colors(float u){
 Ramp az=Ramp(vec3(15.,3.,25.),vec3(46.,12.,65.),vec3(83.,48.,141.),vec3(182.,202.,231.),vec3(246.,209.,247.),vec3(104.,56.,145.),vec3(136.,122.,232.));
 Ramp vi=Ramp(vec3(9.,1.,16.),vec3(49.,5.,52.),vec3(105.,34.,116.),vec3(187.,202.,230.),vec3(244.,210.,230.),vec3(110.,27.,83.),vec3(222.,83.,255.));
 Ramp gr=Ramp(vec3(5.,0.,12.),vec3(18.,40.,9.),vec3(48.,146.,24.),vec3(232.,232.,195.),vec3(255.,220.,218.),vec3(97.,33.,143.),vec3(188.,255.,83.));
 Ramp ye=Ramp(vec3(5.,0.,14.),vec3(48.,47.,8.),vec3(163.,158.,27.),vec3(230.,217.,118.),vec3(255.,225.,219.),vec3(41.,62.,164.),vec3(251.,227.,93.));
 Ramp li=Ramp(vec3(7.,3.,18.),vec3(65.,58.,12.),vec3(154.,171.,19.),vec3(228.,225.,105.),vec3(255.,245.,220.),vec3(150.,30.,114.),vec3(242.,213.,85.));
 return blend(blend(blend(blend(az,vi,sm(.20,.56,u)),gr,sm(.773,.931,u)),ye,sm(.925,1.078,u)),li,sm(1.10,1.28,u));
}
vec3 solarize(vec3 v,Ramp p,float d,float fg,float u,float mask){
 // Separate ink, half-tones and the bright sky. Keep the foreground in positive.
 float l=lum(v),satv=v.r-v.b;
 vec3 a=M(p.black,p.deep,sm(13.,50.,l));
 a=M(a,p.mid,sm(43.,85.,l));
 a=M(a,p.ice,sm(78.,139.,l));
 a=M(a,p.high,sm(133.,184.,l));
 a=M(a,p.light,sm(181.,253.,l)*.82);
 a+=vec3(.17*satv,-.07*satv,.13*(v.b-v.g));
 float z=sm(.79,.942,u);
 vec3 fore=M(M(vec3(10.,3.,18.),M(vec3(42.,30.,87.),vec3(89.,36.,73.),z),sm(19.,99.,l)),M(vec3(255.,215.,151.),vec3(221.,255.,186.),z),sm(80.,218.,l));
 fore+=vec3((v.r-v.g)*.20,.09*(v.g-v.b),.06*(v.b-v.r));
 vec3 b=M(fore,a,sm(15.,72.,l)*.21);
 vec3 ret=M(a,b,fg*.92);
 vec3 center=M(M(p.high,p.light,sm(29.,161.,l)),p.ice,sm(164.,239.,l));
 center+=p.high*(.24*sm(218.,250.,l));
 ret=M(ret,center,sm(140.,104.,d)*.83);
 vec3 paper=M(vec3(34.,5.,51.),M(vec3(241.,136.,64.),vec3(84.,34.,171.),z),sm(28.,93.,l));
 paper=M(paper,M(vec3(255.,246.,180.),vec3(171.,226.,255.),z),sm(95.,147.,l));
 return M(ret,paper,mask);
}
struct Line{float y,width,amp,lean;};
struct Column{Line l[3];};
Column filaments(float X){
 // Hand-timed air currents. They remain spatially fixed throughout the hold.
 float t=X/1280.;
 float a=-56.+108.*t+231.*sm(.36,.96,t)-36.*bell((t-.59)/.084)+14.*sin(t*13.);
 float b=430.+126.*t+19.*sin(8.*t+.6)-36.*bell((t-.45)/.17)+24.*bell((t-.73)/.14);
 float c=773.-119.*sm(.00,.28,t)+29.*sin(t*12.6)-51.*sm(.41,.97,t)+11.*sin(t*6.);
 Column lines;
 for(int i=0;i<3;i++){
  float u=t+float(i)*1.48;
  float wav=4.2*noise(u*13.)+1.8*noise(u*29.)+.55*noise(u*71.);
  float z=.5+.5*sin(u*21.37+3.*sin(u*5.5));
  lines.l[i]=Line(((i==0)?a:(i==1?b:c))+wav,2.45+5.95*z+1.5*noise(17.*u),.66+.29*noise(u*8.)+.15*z,noise(u*7.8));
 }
 return lines;
}
float silk(Column col,float y,float x){
 float v=0.;
 for(int k=0;k<3;k++){
  Line l=col.l[k];float h=y-l.y;
  if(abs(h)>54.)continue;
  float z=h/l.width;float off=sin(x*.017+float(k)*3.)*.28;
  float body=.18*bell(z*.62)+.21*bell(z*.97);
  float fil=.27*bell((z-.51-l.lean*.78)*5.3)+.11*bell((z+.62+off)*6.)+.10*bell((z+.13+l.lean)*7.5);
  v+=l.amp*(body+fil+.074*bell(z*.25));
 }
 return v;
}
struct Pulse{
 // Time in seconds from the original 20.900 s shot. Radii in 1280.-wide scene units.
 float u,zoom,kick,roll,dx,dy,charge,core,glare,gate,reveal,lock,thaw,veil;
 float front,back,inner,distort,radial,hueflash,pre,hit,blur2,releaseR;
 bool engaged;
 Ramp palette;
};
uniform float A,B,N,Z,D,R;
Pulse pulse(float t){Pulse p;
p.u=t-1.90;
  p.front=A;p.back=B;p.inner=N;
  p.charge=sm(-.56,.065,p.u)*sm(.389,.232,p.u);
  p.core=sm(.043,.088,p.u)*sm(.371,.237,p.u);
  p.glare=bell((p.u-.18)/.041)+.46*bell((p.u-.264)/.053);
  p.hit=bell((p.u-.298)/.031)+.49*bell((p.u-.4)/.049)+.39*bell((p.u-1.478)/.053);
  p.kick=p.hit+.65*bell((t-6.32)/.042);
  p.pre=sm(.028,.067,p.u)*sm(.385,.255,p.u);
  p.engaged=(p.u>-.65&&p.u<1.61);
  p.gate=sm(.173,.254,p.u)*sm(1.602,1.555,p.u);
  p.reveal=sm(.266,.404,p.u)*sm(1.602,1.568,p.u);
  p.lock=sm(1.158,1.395,p.u);
  p.thaw=sm(6.,6.43,t);
  p.veil=sm(1.153,1.424,p.u)*(1.-sm(6.,6.335,t));
  p.zoom=p.u<.043?1.004+.098*sm(0.,1.95,t):Z;
  p.zoom+=.017*p.kick-.048*sm(6.28,8.5,t);
  p.roll=R;
  p.dx=p.kick*(5.7*sin(t*98.)+1.8);p.dy=p.kick*(5.*sin(t*135.+1.));
  if(p.u>=1.61&&t<6.){p.dx=p.dy=0.;p.zoom=1.059;}
  p.distort=sm(.15,.36,p.u)*sm(1.595,1.47,p.u);
  p.radial=D;
  p.hueflash=bell((p.u-.458)/.08);
  p.blur2=sm(.455,.626,p.u)*sm(.886,.716,p.u);
  p.releaseR=5.+889.*(.48*p.thaw+.52*p.thaw*p.thaw);
  p.palette=colors(p.u);return p;}
float corona(float x,float y,float d,float ex,float ey,float u){
 // Rising tongues of heat curl around the rim of the clock.
 float h=y/180.;
 float a=sin(13.*ex+5.*ey+u*11.+h*4.)+.52*sin(23.*ey-27.*ex-u*15.+h*9.);
 float z=sin(x*.047+y*.021+u*9.+2.3*a)+.54*sin(x*.087+y*.039+u*19.+1.5*a);
 float rim=123.+11.*a+9.*z+max(0.,-y)*(.29+.22*z);
 float edge=d-rim;
 float light=bell(edge/(8.+4.*a))*.79+bell((edge-13.)/24.f)*.36+bell((edge+9.)/36.)*.24;
 return light*(.79+.29*z)*sm(210.,96.,y);
}
vec3 shell(float delta,float width,float radius,float t,float side,float ray,float strength){
 if(abs(delta)>width*14. || strength<=0.)return vec3(0.,0.,0.);
 float z=delta/width;float cold=.5+.5*side;
 float k=sm(1.09,1.328,t);
 z=M(z,z*(.91+.28*(1.-ray))+.26*side,k);
 vec3 color=M(vec3(147.,171.,255.),vec3(244.,170.,255.),cold);
 float flash=sm(.5,.27,t),hot=bell((t-1.34)/.14);
 float soft=bell(z*.46)*.22+bell((z+1.)*.172)*.078+bell((z+1.39)*.62)*.135;
 float edge=bell(z*1.02)*(.53+.89*flash+.005*hot);
 float diffuse=bell((z+2.4)*.44)*ray*.26;
 float filament=bell((z-.15)*3.5)*.095;
 return (color*(soft+diffuse)+vec3(255.,254.,255.)*(edge+filament))*(strength*sm(0.,75.,radius));
}

vec3 readPlate(float x,float y){vec2 uv=(vec2(x,y)-origin)/span;uv.y=uv.y*scrollMap.x+scrollMap.y;return texture(plate,uv).rgb*255.;}
void main(){
 vec2 uv=vec2(gl_FragCoord.x/res.x,1.-gl_FragCoord.y/res.y);
 float unit=1280./max(res.x,res.y*1.38);
 span=res*unit;origin=(vec2(1280.,720.)-span)*.5;
 vec2 pos=origin+uv*span;
 float cx=640.,cy=origin.y+.36*span.y;
 Pulse p=pulse(t);
 float u=p.u,inv=unit,ca=cos(p.roll),sa=sin(p.roll);
 bool release=t>=6.&&t<=6.43,spawn=p.charge>.014;
 float brightness=sm(1.978,2.08,t)*sm(2.336,2.193,t);
 float Y=pos.y,X=pos.x,x=X-cx-p.dx,y=Y-cy-p.dy;
   float d=sqrt(x*x+y*y+.01),ex=x/d,ey=y/d;
   float r=d/p.zoom,swirl=0.,warp=0.,front=0.,back=0.,inside=0.,neg=0.,ray=0.,wob=0.;
   float blur=0.,soft=0.;
   float fgw=sm(411.,465.,cy+y/p.zoom);
   float rimW=6.5+.0135*p.front;
   if(p.engaged && u>=.1){
    float q=atan(ey,ex);
    wob=sin(9.*q+u*9.)+.62*sin(17.*q-u*8.)+.39*sin(26.*q+u*13.)+.19*sin(47.*q-u*19.);
    ray=.55+.21*sin(109.*q+2.*wob)+.15*sin(281.*q+u*8.)+.25*noise(q*58.+u*.41);
    front=d-p.front+min(p.front*.022,10.2)*wob;
    back=d-p.back+min(p.back*.021,8.3)*(wob*.62+.41*sin(14.*q+u*19.));
    inside=sm(18.,-11.,front)*p.gate;
    neg=sm(45.,-44.,d-p.inner+min(11.,p.inner*.021)*wob)*p.reveal;
    float wa=bell((front+20.)/(rimW*3.8)),wb=bell((back+8.)/44.);
    float intensity=sm(.158,.289,u)*sm(1.595,1.50,u);
    float sign=M(1.,-1.,sm(.94,1.2,u));
    float dist=sm(65.,209.,d)*inside;
    float v=sin(4.*q+u*12.+d*.012)+.55*sin(9.*q-u*7.+d*.035);
    float ripple=sin(d*.033-u*32.+wob*.9)+.44*sin(d*.062-22.*u+v);
    float h=sm(96.,264.,d);
    warp=sign*intensity*sm(0.,120.,d)*(-76.*wa+22.*bell((front-13.)/19.)-37.*wb);
    warp+=p.distort*dist*(-.167*d*sm(791.,418.,d)+h*(10.*ripple+11.*v)+3.*bell((d-115.)/54.)*sin(q*5.+u*20.));
    swirl=dist*p.distort*(h*(5.2*wob+8.*v+5.7*sin(.031*y+u*17.)+2.1*sin(x*.07+y*.013+u*24.))+2.9*ripple);
    // The foreground train lags behind the refraction of the skyline.
    warp*=(1.-.68*fgw)*(.46+.54*sm(95.,244.,d));
    swirl*=1.-.58*fgw;
    blur=p.radial*sm(56.,345.,d)*min(d*.225,123.f)*(.20+.74*max(inside,max(wa,wb)))*(1.-.13*fgw);
    soft=fgw*p.blur2*9.8+(1.-fgw)*sm(.93,1.12,u)*sm(1.48,1.16,u)*5.7;

   }
   if(release){
    float m=(d-p.releaseR)+min(5.,p.releaseR*.013)*(sin(ey*11.+ex*9.+t*23.)+.6*sin(ex*28.-t*18.));
    front=m;back=m+54.;inside=sm(35.,-10.,m);
    warp=sm(0.,84.,d)*(-56.*bell((m+22.)/60.)+19.*bell((m-15.)/20.));
    blur=52.*bell((m+17.)/94.)*sm(30.,219.,d);
   }
   float ax=((r+warp)*ex-swirl*ey),ay=((r+warp)*ey+swirl*ex);
   float xx=cx+ca*ax-sa*ay,yy=cy+sa*ax+ca*ay;
   float mask=0.;
   vec3 orig=readPlate(xx,yy),rgb=orig;
   if(blur+soft>1.4){
    float len=blur,tx=ex*len,ty=ey*len;
    int n=min(41,int(7.+len*.28+soft*1.24));float sum=1.;
    vec3 acc=orig;
    float seed=randomPixel()-.5;
    for(int q=0;q<n;q++){
     float z=((float(q)+.5+seed*.82)/float(n))-.5;
     float du=z,sv=soft>0.03?soft*sin(2.39996*float(q))*sqrt((float(q)+1.)/float(n)):0.;
     float weight=1.01-2.72*z*z;
     acc+=readPlate(xx+tx*du-ey*sv,yy+ty*du+ex*sv)*weight;sum+=weight;
    }
    rgb=M(orig,acc*(1./sum),sm(1.4,10.,blur+soft)*.97);
   }else if(inv>.54){
    float b=.249*inv/p.zoom;
    rgb=(readPlate(xx-b,yy-b)+readPlate(xx+b,yy-b)+readPlate(xx-b,yy+b)+readPlate(xx+b,yy+b))*.25;
   }
   vec3 normal=darken(rgb);float weight=p.lock;
   if(release)weight=1.-inside;
   else if(t>=6.43)weight=0.;
   vec3 col=weight>.0001?M(normal,held(rgb,mask),weight):normal;
   if(p.engaged){
    if(u>=.1){
     float th=sm(74.,254.,d);
     // The first shock leaves a cobalt fringe and a white-blue veil.
     vec3 blue=rgb*vec3(.74,.77,1.16)+vec3(8.,4.,28.);
     float film=sm(0.,24.,p.back)*sm(35.,-24.,back-88.)*sm(.454,.305,u);
     float sh=sm(.103,.215,u)*sm(.434,.366,u);
     float gain=1.-sh*(.15+.19*sm(174.,415.,d));
     col=M(col,blue,inside*sm(.63,.29,u)*.84)*gain;
     col=M(col,vec3(181.,203.,240.),film*sm(23.,104.,d)*(.27+.40*ray)*sm(92.,172.,d));
     if(neg>0.){
      vec3 n=solarize(rgb,p.palette,d,sm(413.,461.,yy),u,mask);
      float tw=sin(.017*d+u*15.+1.3*wob);
      n+=p.palette.tint*((ray-.38)*(.063+.097*p.radial)*th+.029*tw);
      float l=lum(n);
      n=M(n,vec3(l,l,l),.15);
      n=n*(.993+.006*sm(.69,1.,u)-.046*p.radial);
      n=M(n,vec3(21.,22.,54.)+vec3(.72,.84,.88)*l,.56*sm(.50,.383,u));
      n=n*(1.-.139*bell((u-.389)/.048));
      n=M(n,vec3(51.,96.,11.)*(.53+l/282.),sm(.802,.918,u)*sm(1.042,.936,u)*sm(112.,55.,l)*sm(19.,36.,l)*.70);
      n+=vec3(9.,6.,5.)*sm(1.16,1.32,u)*sm(1.52,1.42,u)*sm(102.,197.,l);
      n+=vec3(11.,15.,21.)*sm(.42,.18,u);
      n+=vec3(180.,22.,100.)*(p.hueflash*bell((d-320.)/143.)*(.30+.21*ey));
      col=M(col,n,neg);
     }
     if(p.gate>0.){
      float k=sm(.175,.269,u)*sm(1.6,1.55,u);
      float angle=sin(ey*5.1+ex*8.+u*18.);
      float tangle=.61+.36*angle;
      float guard=1.-.50*sm(91.,235.,lum(col));
      float env=1.-.87*bell((u-.41)/.075);
      col+=shell(front,rimW,p.front,u,ex,ray,k*(.55+.52*tangle)*guard*env);
      col+=shell(back,5.7+p.back*.012,p.back,u,-ex,ray,k*(.26+.68*tangle)*guard*env);
      float tail=sm(1.091,1.28,u)*sm(1.568,1.406,u);
      col+=vec3(219.,201.,255.)*(tail*bell((front+46.)/109.)*(.02+.11*ray));
      col+=vec3(225.,223.,252.)*(bell((back+28.)/73.)*float(inside>.0)*(.04+.114*ray)*k*env);
     }
    }
    if(spawn){
     float z=corona(x/p.zoom,y/p.zoom,r,ex,ey,u);
     float hot=sm(-.31,.07,u)*sm(.36,.265,u);
     float heat=z*(.21*p.charge+hot*.82)+.07*p.charge*bell((r-104.)/73.);
     float halo=sm(.204,.295,u)*sm(.369,.31,u);
     heat+=halo*(.22+.13*ray)*bell((r-120.)/44.);
     col=col*(1.-.32*p.pre*sm(.29,.15,u));
     col=col*(1.-.26*bell((u-.275)/.068)*bell(d/129.));
     col+=vec3(255.,180.,41.)*heat+vec3(99.,136.,114.)*max(0.,heat-.58);
     col+=vec3(204.,172.,60.)*(p.charge*(.096*bell(r/179.)+.16*bell(r/42.)));
     float radius=9.+44.*sm(.12,.197,u);
     float flare=(p.core*bell(d/radius)*.51+brightness*bell(d/(radius*1.41))*.24);
     col+=vec3(179.,229.,179.)*flare+vec3(243.,231.,121.)*(p.glare*.135*bell(d/240.));

     col+=texture(sparks,uv).rgb*255.;
    }
   }
   if(release){
    col+=shell(front,7.+p.thaw*5.,p.releaseR,1.38,ey,.82,.75)*vec3(1.,.89,.57);
    col+=vec3(229.,160.,60.)*(.34*bell(back/31.)+.58*bell((t-6.071)/.066)*bell(d/155.));
   }
   if(p.veil>.001){
    float k=silk(filaments(X),Y,X)*p.veil;
    col+=(vec3(233.,204.,183.)-col*.66)*(k*(1.03-.72*mask));
   }
   float vign=1.016-.57*(sq(X/1280.-.50)+sq(Y/720.-.47));
   if(p.engaged){
    float tr=sm(1.083,1.256,u)*sm(1.523,1.297,u);
    float fade=sm(.175,.225,u)*sm(.45,.30,u);
    float keep=sm(193.,305.,lum(col));
    col=col*(1.-(.207-.093*keep)*tr-.04*fade);
    float shellTime=sm(1.08,1.265,u)*sm(1.555,1.428,u);
    col=M(col,vec3(106.,100.,101.)+(col-vec3(106.,100.,101.))*1.17,shellTime);
    col+=vec3(234.,211.,195.)*(.035*shellTime);
    float floorLight=.145*bell((u-1.437)/.086)*sm(1.598,1.522,u);
    col+=vec3(175.,149.,192.)*(floorLight*sm(174.,43.,lum(col)));
   }

 col*=vign;
 float glow=sm(146.,306.,lum(col))*(.094+.032*p.charge+.008*p.radial);
 col+=col*glow;
 vec3 over=max(col-233.,vec3(0.));
 col=min(col,vec3(233.))+22.*over/(over+22.);
 color=vec4((col+(randomPixel()-.5)*4.1)/255.,1.);
}
`;
function makeZero(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL 2 unavailable');
 const program=gl.createProgram();
 function shader(type,src){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
 }
 shader(gl.VERTEX_SHADER,`#version 300 es
 void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`);
 shader(gl.FRAGMENT_SHADER,fragment);gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const uni=k=>gl.getUniformLocation(program,k);
 const keys=Object.entries(tracks).map(([k,v])=>[uni(k),v]);
 const clock=uni('t'),dots=document.createElement('canvas'),ctx=dots.getContext('2d');
 for(let i=0;i<2;i++){
  gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.uniform1i(uni(i?'sparks':'plate'),i);
 }
 function load(img){
  const scale=Math.min(devicePixelRatio,1536/Math.max(innerWidth,innerHeight));
  canvas.width=dots.width=Math.round(innerWidth*scale);canvas.height=dots.height=Math.round(innerHeight*scale);
  gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(uni('res'),canvas.width,canvas.height);
  gl.activeTexture(gl.TEXTURE0);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  gl.activeTexture(gl.TEXTURE1);
 }
 function hash(h){h=Math.imul(h^(h>>>15),0x85ebca6b);h=Math.imul(h^(h>>>13),0xc2b2ae35);return (h>>>8)/16777216}
 function draw(t){
  const page=document.documentElement.scrollHeight;gl.uniform2f(uni("scrollMap"),innerHeight/page,scrollY/page);
  const u=t-1.9;
  let zoom=1;
  for(const [loc,v] of keys){
   let j=1;while(j<v.length-1&&v[j][0]<u)j++;
   const [x,y]=v[j-1],[a,b]=v[j],val=y+(b-y)*Math.min(1,Math.max(0,(u-x)/(a-x)));
   if(v===tracks.Z)zoom=val;
   gl.uniform1f(loc,val);
  }
  ctx.clearRect(0,0,dots.width,dots.height);
  if(u>-.56&&u<.389){
   const s=Math.max(dots.width,dots.height*1.38)/1280;
   ctx.save();ctx.translate(dots.width/2,dots.height*.36);ctx.scale(s,s);ctx.fillStyle='#ffc94a';
   for(let i=0;i<86;i++){
    const a=hash(i*455+19)*6.283185,z=hash(i*731+29),dt=u+.41+hash(i*443+137)*.42;
    const dist=(108+z*97+dt*28+Math.max(0,Math.min(1,(u-.156)/.194))*(64+z*210))*zoom;
    ctx.globalAlpha=Math.min(1,(.76+.62*Math.sin(dt*19+i))*Math.max(0,(u+.56)/.625));
    ctx.beginPath();ctx.ellipse(Math.cos(a)*dist,Math.sin(a)*dist-(dt*61+dt*dt*40)*z,2+3*z,.74+1.28*z,a,0,7);ctx.fill();
   }ctx.restore();
  }
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,dots);
  gl.uniform1f(clock,t);gl.drawArrays(gl.TRIANGLES,0,3);
 }
 return {load,draw};
}

async function frozenPlate(back,front){
 const w=innerWidth,h=document.documentElement.scrollHeight,y=scrollY,vh=innerHeight,k=Math.min(2,devicePixelRatio,4096/Math.max(w,h));
 const copy=document.documentElement.cloneNode(true);
 // SVG images cannot load external CSS. Keep the cascade in the snapshot
 // before removing links, including icon sizes and snap visibility rules.
 const links=document.querySelectorAll('link[rel~="stylesheet"]');
 copy.querySelectorAll('link[rel~="stylesheet"]').forEach((link,i)=>{
  const sheet=links[i].sheet;
  if(!sheet)throw Error('Snapshot stylesheet unavailable');
  if(sheet.disabled)return;
  const inline=document.createElement('style');
  inline.media=links[i].media;
  inline.textContent=Array.from(sheet.cssRules,rule=>rule.cssText).join('\n');
  link.replaceWith(inline);
 });
 // Embed the decoded branding without fetching assets during the effect.
 for(const selector of ['.brand-mark','.hero-logo']){
  const logo=copy.querySelector(selector),source=document.querySelector(selector);
  if(!logo)continue;
  logo.removeAttribute('srcset');
  if(!source.naturalWidth){logo.style.visibility='hidden';continue}
  const canvas=document.createElement('canvas');
  canvas.width=source.naturalWidth;canvas.height=source.naturalHeight;
  canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
  logo.src=canvas.toDataURL();
 }
 copy.querySelectorAll('script,link,meta,title,[data-infinity],#zero-layer,#zero-shield,noscript').forEach(n=>n.remove());
 const header=copy.querySelector('.site-header');
 const style=document.createElement('style');
 style.textContent='* {animation:none!important;transition:none!important} .reveal,.project-entry.is-pending {opacity:1!important;transform:none!important} html,body {margin:0!important}';
 copy.querySelector('head').append(style);
 copy.style.cssText+=`;display:block;width:${w}px;height:${h}px;overflow:hidden;`;
 copy.querySelector('.hero').style.cssText+=';height:'+document.querySelector('.hero').offsetHeight+'px;min-height:0';
 if(header){header.style.position='relative';header.style.top='0px';}
 const src=new XMLSerializer().serializeToString(copy);
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject width="${w}" height="${h}">${src}</foreignObject></svg>`;
 const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await img.decode();
 const plate=document.createElement('canvas');plate.width=w*k;plate.height=h*k;
 const ctx=plate.getContext('2d');ctx.fillStyle=getComputedStyle(document.body).backgroundColor;ctx.fillRect(0,0,plate.width,plate.height);
 ctx.drawImage(img,0,0,plate.width,plate.height);
 for(const layer of [back,front])ctx.drawImage(layer,0,y*k,plate.width,vh*k);
 return plate;
}
