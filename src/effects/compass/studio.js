import * as T from '@@ASSET:assets/vendor/three.js@@'
import {model} from './model-20270101.js?v=20270101-texture2'
export async function studio(scene,pendant=false){
 const env=document.createElement('canvas');env.width=1024;env.height=512
 const c=env.getContext('2d');c.fillStyle='#272222';c.fillRect(0,0,1024,512)
 for(let [x,y,w,h,col] of [[70,46,160,134,'#ffe0ad'],[300,0,60,230,'#e1f5ff'],[435,83,35,198,'#ffdda6'],[619,196,136,165,'#8faebe'],[754,17,203,106,'#fff2dd'],[950,205,63,180,'#fff3cb']]){c.fillStyle=col;c.fillRect(x,y,w,h)}
 const t=new T.CanvasTexture(env);t.colorSpace=T.SRGBColorSpace;t.mapping=T.EquirectangularReflectionMapping;scene.environment=t
 scene.add(new T.HemisphereLight(0xfff1de,0x889399,1.22))
 function sun(x,y,z,col,str){let l=new T.DirectionalLight(col,str);l.position.set(x,y,z);scene.add(l);return l}
 let key=sun(-3,4,3,0xffebbf,2.55);key.castShadow=true;key.shadow.mapSize.set(768,768);Object.assign(key.shadow.camera,{left:-2.6,right:2.6,top:3.8,bottom:-2.6,near:.1,far:13});key.shadow.normalBias=.005;key.shadow.bias=-.00022
 sun(3,1,-2,0xbcdfff,3.1);sun(2,-2,3,0xffddae,.63)
 return model(scene,pendant)
}
