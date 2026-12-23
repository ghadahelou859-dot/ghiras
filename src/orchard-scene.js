import * as T from "three";
import {createSpeciesPlant,speciesAppearance} from "./orchard-species.js";
import {careCameraFrame} from "./orchard-camera.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const base = new URL("../assets/orchard/", import.meta.url);
const loader=new GLTFLoader(),texLoader=new T.TextureLoader(),models=new Map();
function asset(name){return new URL(name,base).href;}
const clamp=T.MathUtils.clamp;
const rand=(()=>{let n=8723;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)})();
function getModel(stage,quality){
  const key=stage+"-"+(stage>=3?quality:"medium");
  if(!models.has(key)) models.set(key,loader.loadAsync(asset("olive-"+key+".glb")).then(x=>x.scene).catch(e=>{models.delete(key);throw e;}));
  return models.get(key);
}
function disposeTree(root){
 root.traverse(o=>{if(o.isMesh&&!o.userData.shared){o.geometry?.dispose();if(o.material?.map)o.material.map.dispose();o.material?.dispose();}else if(o.isMesh&&o.userData.cloneMat){o.material?.dispose();if(o.userData.ownGeometry)o.geometry?.dispose();}});
}
const layouts=[[-3.5,2.0],[3.45,.4],[-3.7,-3.25],[3.8,-5.2],[-3.65,-8.4],[3.75,-11.2]];
function physicsMaterial(color,roughness=1){return new T.MeshStandardMaterial({color,roughness,metalness:0});}
function texture(name,repeat,normal=false){
 const t=texLoader.load(asset(name));t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...repeat);if(!normal)t.colorSpace=T.SRGBColorSpace;return t;
}
function pbr(name,repeats,color,quality){
 const m=physicsMaterial(color);m.map=texture(name+".jpg",repeats);
 if(quality!=="low"){m.normalMap=texture(name+"-normal.jpg",repeats,true);m.normalScale.set(.45,.45);}
 return m;
}
function solid(geo,mat,x,y,z){const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.receiveShadow=true;m.castShadow=true;return m;}
function signText(text,sub){
 const c=document.createElement("canvas");c.width=1024;c.height=360;const x=c.getContext("2d");
 x.fillStyle="#6f5032";x.fillRect(0,0,1024,360);
 for(let i=0;i<20;i++){x.fillStyle=i%2?"#765b3d":"#725437";x.fillRect(0,i*18,1024,18);}
 x.strokeStyle="#c8af86";x.lineWidth=9;x.strokeRect(24,24,976,312);
 x.fillStyle="#f6f3eb";x.textAlign="center";x.direction="rtl";x.font="bold 103px Tahoma, Arial";x.fillText(text,512,154,900);x.font="45px Tahoma, Arial";x.fillText(sub,512,252,900);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}
function terrain(scene,quality,night,orchardName) {
 const soil=pbr("soil",[20,22],"#c7bca7",quality),grass=pbr("grass",[20,24],"#d4d0ab",quality),stone=pbr("stone",[1,1],"#f1eee4",quality),wood=pbr("wood",[1,1],"#dfc9a0",quality);
 // Wide rectangular earth, not a floating island. Garden extends toward rolling hills.
 const ground=solid(new T.PlaneGeometry(70,74,1,1),grass,0,-.10,-13);ground.rotation.x=-Math.PI/2;ground.castShadow=false;scene.add(ground);
 const strip=solid(new T.PlaneGeometry(14,27),soil,0,-.055,-5.5);strip.rotation.x=-Math.PI/2;strip.castShadow=false;scene.add(strip);
 const stones=new T.InstancedMesh(new RoundedBoxGeometry(1,1,1,2,.055),stone,180);stones.receiveShadow=true;stones.castShadow=true;let i=0;
 const dummy=new T.Object3D();
 // Hand-laid limestone walkway, irregular staggered paving.
 for(let j=0;j<30;j++)for(let k=0;k<3;k++){
  dummy.position.set((k-1)*.75+(j%2?.04:-.04),-.006,8.3-j*.81);
  dummy.rotation.set(0,(rand()-.5)*.13,0);dummy.scale.set(.715+rand()*.035,.12,.765+rand()*.034);dummy.updateMatrix();stones.setMatrixAt(i,dummy.matrix);
  stones.setColorAt(i++,new T.Color().setHSL(.10,.065,.77+rand()*.17));
 }
 // Low Palestinian dry-stone terrace walls bordering the connected orchard.
 for(let side of [-1,1])for(let j=0;j<15;j++)for(let row=0;row<2;row++){
  dummy.position.set(side*(6.7+.06*rand()),.10+row*.27,4.8-j*1.28+(row%2)*.32);
  dummy.rotation.set((rand()-.5)*.065,(rand()-.5)*.13,(rand()-.5)*.08);dummy.scale.set(.46+rand()*.12,.25,1.17+rand()*.12);dummy.updateMatrix();stones.setMatrixAt(i,dummy.matrix);
  stones.setColorAt(i++,new T.Color().setHSL(.10,.07,.74+rand()*.19));
 }
 stones.count=i;scene.add(stones);
 // Narrow secondary walks leading to the trees; access across plots.
 for(let z of [3,-2,-7,-12]){
  const cross=solid(new T.PlaneGeometry(12.5,.74),pbr("stone",[8,1],"#cbbd9e",quality),0,-.024,z);cross.rotation.x=-Math.PI/2;cross.castShadow=false;scene.add(cross);
 }
 // Subtle terrain beyond the orchard: terraced hills on the horizon.
 const hills=quality==="low"?3:5;
 for(let j=0;j<hills;j++){
  const g=new T.PlaneGeometry(70,24,32,9),p=g.attributes.position;
  for(let n=0;n<p.count;n++){const x=p.getX(n),y=p.getY(n);p.setZ(n,Math.sin(x*.105+(j*.65))*(2.2+j*.42)*(1-Math.abs(y)/12)+Math.sin(x*.21+y*.08)*.47);}
  g.rotateX(-Math.PI/2);g.computeVertexNormals();
  const m=solid(g,physicsMaterial(new T.Color().setHSL(.19,.19,.44+(j*.024))),0,-.9+j*.16,-24-j*8);m.castShadow=false;scene.add(m);
 }
 // Low limestone gateway and a wooden orchard name board beside the path.
 for(let x of [-2.6,2.6]){
  scene.add(solid(new RoundedBoxGeometry(.62,1.13,.69,2,.045),stone,x,.565,5.4));
  scene.add(solid(new RoundedBoxGeometry(.78,.15,.82,2,.035),stone,x,1.18,5.4));
 }
 const signX=-2.35,signZ=5.6;
 for(const x of [signX-.78,signX+.78])scene.add(solid(new T.BoxGeometry(.12,1.75,.14),wood,x,.875,signZ));
 scene.add(solid(new RoundedBoxGeometry(1.95,.70,.12,2,.025),wood,signX,1.58,signZ));
 const sign=solid(new T.PlaneGeometry(1.87,.64),new T.MeshStandardMaterial({map:signText(orchardName||"بستان الزيتون","غِراس • الطبيعة الفلسطينية"),roughness:.94}),signX,1.58,signZ+.065);sign.castShadow=false;scene.add(sign);
 // A bench and a simple wooden water barrel complement the entrance.
 const bench=new T.Group();bench.position.set(-5.1,0,4.9);
 for(let x of [-.64,.64])bench.add(solid(new T.BoxGeometry(.13,.44,.36),wood,x,.22,0));
 for(let i=0;i<4;i++)bench.add(solid(new T.BoxGeometry(1.6,.09,.12),wood,0,.49,(i-1.5)*.14));
 bench.add(solid(new T.BoxGeometry(1.6,.28,.10),wood,0,.79,-.19));scene.add(bench);
 let barrel=solid(new T.CylinderGeometry(.42,.34,.78,16),wood,5.2,.39,4.7);scene.add(barrel);
 for(let y of [.18,.58])scene.add(solid(new T.CylinderGeometry(.429,.429,.065,20),physicsMaterial("#575b52",.66),5.2,y,4.7));
 // Small dry grasses and pebbles along edges; instanced for phone performance.
 const grassCount=quality==="low"?850:quality==="medium"?1800:3000;
 const blade=new T.BufferGeometry();
 // Tapered, kinked blades (not rectangular billboard sticks), clustered low grasses.
 blade.setAttribute("position",new T.Float32BufferAttribute([-.027,0,0,.027,0,0,-.015,.11,.016,.013,.12,.014,.006,.24,.055],3));
 blade.setIndex([0,1,2,1,3,2,2,3,4]);blade.computeVertexNormals();
 const tufts=new T.InstancedMesh(blade,physicsMaterial("#85925d"),grassCount);tufts.material.side=T.DoubleSide;tufts.receiveShadow=true;
 for(let j=0;j<grassCount;j++){let x=(rand()-.5)*13.4,z=8-rand()*27;if(Math.abs(x)<1.35||[-2,3,-7,-12].some(a=>Math.abs(a-z)<.42))x=Math.sign(x||1)*(3+rand()*3.0);
  // Keep the middle rows of bare earth; denser grass along stone edges and walls.
  if(j%3)x=(j%2?1:-1)*(5.4+rand()*1.1);
  dummy.position.set(x,-.025,z);dummy.rotation.set((rand()-.5)*.35,rand()*Math.PI,.15);dummy.scale.set(.55+rand(),.32+rand()*.75,1);dummy.updateMatrix();tufts.setMatrixAt(j,dummy.matrix);tufts.setColorAt(j,new T.Color().setHSL(.17+rand()*.07,.26,.45+rand()*.22));}scene.add(tufts);
 // Limestone scatter with soft irregular silhouettes, not giant props.
 const pebbles=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),physicsMaterial("#aaa18b"),quality==="low"?90:210);
 for(let j=0;j<pebbles.count;j++){let x=(rand()-.5)*12,z=8-rand()*27;if(Math.abs(x)<1.3)x=Math.sign(x||1)*1.7;dummy.position.set(x,-.003,z);dummy.rotation.set(rand(),rand()*Math.PI,rand());dummy.scale.set(.03+rand()*.085,.018+rand()*.035,.04+rand()*.08);dummy.updateMatrix();pebbles.setMatrixAt(j,dummy.matrix);}pebbles.receiveShadow=true;scene.add(pebbles);
 // Distant Mediterranean shrubs and cypress-like vegetation behind the
 // boundary are scenery, not interactive/owned plants. Small instanced silhouettes.
 const bgCount=quality==="low"?44:110;
 const distant=new T.InstancedMesh(new T.SphereGeometry(1,9,6),physicsMaterial("#6b7951"),bgCount);
 for(let j=0;j<bgCount;j++){
   const side=j%2?1:-1, x=side*(8+rand()*20),z=5-rand()*40;
   dummy.position.set(x,.37+rand()*.21,z);dummy.rotation.set(0,rand()*Math.PI,0);
   dummy.scale.set(.32+rand()*.55,.37+rand()*.65,.32+rand()*.75);dummy.updateMatrix();distant.setMatrixAt(j,dummy.matrix);
   distant.setColorAt(j,new T.Color().setHSL(.20+rand()*.035,.24,.42+rand()*.15));
 }scene.add(distant);
 return {soil,stone,wood};
}
function basket(scene,x,y,z){
 const g=new T.Group();g.position.set(x,y,z);
 const m=physicsMaterial("#b08752",.88);
 const rim=solid(new T.TorusGeometry(.32,.04,8,22),m,0,.26,0);rim.rotation.x=Math.PI/2;
 g.add(solid(new T.CylinderGeometry(.30,.20,.24,24,1,true),m,0,.13,0),rim);
 for(let i=0;i<4;i++){const r=solid(new T.TorusGeometry(.23+i*.027,.012,5,22),physicsMaterial("#604b31"),0,.045+i*.05,0);r.rotation.x=Math.PI/2;g.add(r);}
 scene.add(g);return g;
}

export async function createOrchard(host, config) {
 const quality=config.quality||"medium";
 const scene=new T.Scene();scene.background=new T.Color(config.night?"#142332":config.season==="winter"?"#c0d0d2":"#b9d6e4");
 scene.fog=new T.FogExp2(scene.background,config.night?.035:.014);
 const skyDome=new T.Mesh(new T.SphereGeometry(95,24,16),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,toneMapped:false,
 uniforms:{night:{value:config.night?1:0}},
 vertexShader:`varying vec3 world;void main(){world=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
 fragmentShader:`varying vec3 world;uniform float night;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
 void main(){vec3 d=normalize(world);float h=max(0.,d.y);vec3 c=mix(vec3(.83,.87,.85),vec3(.35,.61,.80),pow(h,.48));vec2 u=d.xz/(h+.37)*5.9;float cl=noise(u)*.55+noise(u*1.9)*.3+noise(u*4.0)*.15;float w=smoothstep(.61,.78,cl)*smoothstep(.03,.38,h);c=mix(c,vec3(.95,.95,.92),w*.57);c=mix(c,mix(vec3(.13,.19,.26),vec3(.035,.07,.14),h),night);gl_FragColor=vec4(c,1.);}`
 }));skyDome.frustumCulled=false;scene.add(skyDome);
 const camera=new T.PerspectiveCamera(67,1,.09,110),renderer=new T.WebGLRenderer({antialias:quality!=="low",powerPreference:quality==="high"?"high-performance":"low-power",alpha:false});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,quality==="high"?1.75:quality==="medium"?1.35:1));
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=config.night?1.07:1.07;
 renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.shadowMap.type=quality==="high"?T.PCFSoftShadowMap:T.PCFShadowMap;
 const sky=new T.HemisphereLight(config.night?0x9bb6f2:0xeaf2f9,0x8f8061,config.night?1.1:1.55);scene.add(sky);
 const sun=new T.DirectionalLight(config.night?0xaaafdf:0xffe2b5,config.night?.65:2.55);
 sun.position.set(-11,18,9);sun.target.position.set(0,0,-5);sun.castShadow=true;sun.shadow.mapSize.set(quality==="high"?2048:quality==="medium"?1024:512,quality==="high"?2048:quality==="medium"?1024:512);Object.assign(sun.shadow.camera,{left:-13,right:13,top:15,bottom:-16,near:.5,far:55});sun.shadow.normalBias=.045;sun.shadow.bias=-.0001;scene.add(sun,sun.target);
 let dead=false,raf=0,last=0,qualityLimit=quality==="high"?30:quality==="medium"?40:55;
 const materials=terrain(scene,quality,config.night,config.orchardName);
 const barkMap=texture("bark.jpg",[1.5,2.8]),barkNorm=quality==="low"?null:texture("bark-normal.jpg",[1.5,2.8],true);
 const plants=new Map(),proxies=[],effects=[];let selected=null,activeEffect=null;
 // Ground contact/moisture patches under each individual tree.
 const patchGeometry=new T.CircleGeometry(1,42);
 const ringMaterial=new T.MeshBasicMaterial({color:"#c9bb91",transparent:true,opacity:.85,side:T.DoubleSide});
 const ring=new T.Mesh(new T.RingGeometry(.97,1.04,48),ringMaterial);ring.rotation.x=-Math.PI/2;ring.position.y=.035;ring.visible=false;scene.add(ring);
 // Load only the stages and quality currently on screen, with shared geometries.
 const safePlants=config.plants.slice(0,6);
 const loading=safePlants.map(async(p,i)=>{
  const olive=p.species==="olive";
  const model=olive?null:createSpeciesPlant(p.species,clamp(Number(p.level)||0,0,4),quality);
  const template=olive?await getModel(clamp(Number(p.level)||0,0,4),quality):null;if(dead){if(model)disposeTree(model.root);return;}
  const root=olive?template.clone(true):model.root;const [x,z]=layouts[i];root.position.set(x,0,z);root.rotation.y=i*1.43;
  // Annual stages sharing a geometry still differ visibly in size. An old
  // olive remains in the scene and gradually thickens over subsequent years.
  const stagescale=p.stage===3?.78:p.stage===5?.75:p.stage===6?.90:p.completedOn?1+Math.min(.28,Math.max(0,(p.age||365)-365)/3650):1;
  root.scale.setScalar(stagescale);
  const foliage=[],fruits=[];let modelSize=olive?(p.level===4?3.8:p.level===3?2.6:p.level===2?1.2:p.level===1?.4:.1):model.size;modelSize*=stagescale;
  root.traverse(o=>{if(!o.isMesh)return;if(olive){o.userData.shared=true;o.material=o.material.clone();o.userData.cloneMat=true;}o.castShadow=true;o.receiveShadow=true;
   if(olive&&(o.name==="Bark"||o.material.name==="Bark")){o.material.map=barkMap;o.material.normalMap=barkNorm;o.material.normalScale.set(.85,.85);o.material.roughness=.96;o.material.color.setRGB(1.5,1.5,1.5);}
   if(o.name==="Leaves"||o.material.name==="Leaves"){
    foliage.push(o);const h=clamp((p.health??100)/100,0,1);
    // Muted yellow/brown and a thinner foliage profile with increasing dryness.
    o.material.color.setRGB(1, .64+.36*h, .41+.59*h);
    o.scale.set(1,.92+.08*h,1);
    if(olive&&h<.9&&o.geometry.index){
      const original=o.geometry,index=original.index.array, groups=Math.floor(index.length/18);
      if(groups>4){
        const reordered=new index.constructor(index.length);
        // Coprime permutation clusters the entire leaf (not arbitrary triangles).
        const seq=Array.from({length:groups},(_,j)=>j).sort((a,b)=>((Math.imul(a+1,2654435761)>>>0)-(Math.imul(b+1,2654435761)>>>0)));
        for(let k=0;k<seq.length;k++)reordered.set(index.subarray(seq[k]*18,seq[k]*18+18),k*18);
        if(groups*18<index.length)reordered.set(index.subarray(groups*18),groups*18);
        const geo=new T.BufferGeometry();for(const [k,attr] of Object.entries(original.attributes))geo.setAttribute(k,attr);geo.setIndex(new T.BufferAttribute(reordered,1));geo.boundingBox=original.boundingBox;geo.boundingSphere=original.boundingSphere;
        geo.setDrawRange(0,Math.max(18,Math.floor(groups*(.25+.75*h))*18));o.geometry=geo;o.userData.ownGeometry=true;
      }
    }
   }if(o.name==="Fruit"||o.material.name==="Fruit"){fruits.push(o);if(p.harvested===config.today&&p.level===4)o.visible=false;}
  });
  const patch=new T.Mesh(patchGeometry,materials.soil.clone());patch.material.map=materials.soil.map;patch.material.color.set(p.watered===config.today?"#5c4b35":"#aa9678");patch.material.normalMap=materials.soil.normalMap;patch.rotation.x=-Math.PI/2;patch.position.set(x,.001,z);patch.scale.setScalar(p.level>=2?1.02:.48);patch.receiveShadow=true;patch.userData.shared=true;patch.userData.cloneMat=true;scene.add(patch,root);
  const hit=new T.Mesh(new T.SphereGeometry(Math.max(.43,modelSize*.39),9,7),new T.MeshBasicMaterial({visible:false}));hit.position.set(x,Math.max(.28,modelSize*.47),z);hit.userData.plantId=p.id;scene.add(hit);proxies.push(hit);
  plants.set(p.id,{root,patch,foliage,fruits,p,x,z,modelSize,phase:i*1.7});
  // One real wooden identifier next to each tree, with private name drawn
  // locally in the scene (no upload or external font / image request).
  const sx=x+(i%2?-.95:.95), sz=z+.78;
  scene.add(solid(new T.BoxGeometry(.055,.65,.055),materials.wood,sx,.325,sz));
  scene.add(solid(new RoundedBoxGeometry(.82,.32,.075,2,.02),materials.wood,sx,.67,sz));
  const txt=String(p.displayName||"غرسة").slice(0,24);
  const label=solid(new T.PlaneGeometry(.78,.28),new T.MeshStandardMaterial({map:signText(txt,p.completedOn?"معمّرة":(p.label||"غرسة")),roughness:.9}),sx,.67,sz+.041);label.castShadow=false;scene.add(label);
  renderer.shadowMap.needsUpdate=true;
 });
 let pose={x:0,z:9.3,yaw:0,pitch:.045,overhead:false};
 const restored=config.pose;if(restored){pose={...pose,...restored};}
 function adjust(){ 
  if(pose.overhead){camera.position.set(11,15,12);camera.lookAt(0,.3,-4);}
  else{camera.position.set(pose.x,pose.y??1.65,pose.z);const direction=new T.Vector3(Math.sin(pose.yaw)*Math.cos(pose.pitch),Math.sin(pose.pitch),-Math.cos(pose.yaw)*Math.cos(pose.pitch));camera.lookAt(camera.position.clone().add(direction));}
 }
 function resize(){const w=Math.max(280,host.clientWidth||360),h=Math.max(360,host.clientHeight||480);renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w/h<.8?78:67;camera.updateProjectionMatrix();}
 const canvas=renderer.domElement;canvas.setAttribute("aria-label","مشهد ثلاثي الأبعاد قابل للتجول في "+(config.orchardName||"البستان"));canvas.setAttribute("role","img");
 host.replaceChildren(canvas);const observer=new ResizeObserver(resize);observer.observe(host);resize();adjust();
 // Tap selects a tree; drag looks around without page scrolling.
 const ray=new T.Raycaster(),pointer=new T.Vector2();let drag=null;
 const down=e=>{if(activeEffect)return;if(pose.overhead&&e.pointerType==="mouse"&&e.button!==0)return;drag={x:e.clientX,y:e.clientY,dist:0,id:e.pointerId};canvas.setPointerCapture?.(e.pointerId);};
 const move=e=>{if(activeEffect)return;if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.dist+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;if(!pose.overhead){pose.yaw+=dx*.004;pose.pitch=clamp(pose.pitch+dy*.003,-1.0,.85);adjust();}};
 const up=e=>{if(activeEffect){drag=null;return;}if(!drag)return;if(drag.dist<9){const b=canvas.getBoundingClientRect();pointer.set((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(proxies,false)[0];if(hit)config.onSelect(hit.object.userData.plantId);}drag=null;};
 canvas.addEventListener("pointerdown",down);canvas.addEventListener("pointermove",move);canvas.addEventListener("pointerup",up);canvas.addEventListener("pointercancel",()=>drag=null);
 // Shadows/contact and a short, animated visible care action.
 function choose(id,approach=false){if(activeEffect)return;const m=plants.get(id);selected=id;ring.visible=!!m;if(!m)return;ring.position.set(m.x,.035,m.z);ring.scale.setScalar(m.modelSize>1?1.1:.55);
  if(approach){pose.overhead=false;const small=m.modelSize<.7;pose.y=small?.63:1.65;
    pose.x=clamp(m.x+(m.x<0?1:-1)*(small?.32:m.modelSize>2?3.0:1.25),-5.8,5.8);pose.z=clamp(m.z+(small?.85:m.modelSize>2?2.6:2.1),-14,9);pose.yaw=Math.atan2(m.x-pose.x,-(m.z-pose.z));pose.pitch=small?-.45:m.modelSize>2?.10:-.18;adjust();}}
 function action(kind,id,callbacks={}){const m=plants.get(id);if(!m||activeEffect||!["water","fertilize","harvest","rescue"].includes(kind))return false;
  // Camera aims at the *interaction*, not the original overview. A single
  // quaternion interpolation handles walking and overhead viewpoints.
  const frame=careCameraFrame(camera,m,kind),to=frame.position,toQ=frame.quaternion;
  const from=camera.position.clone(),fromQ=camera.quaternion.clone();
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const glide=reduced?0:720,runFor=1850,hold=450;
  drag=null;ring.visible=false;

  for(const e of effects.splice(0)){scene.remove(e.group);disposeTree(e.group);}
  let group=new T.Group();group.position.set(m.x,0,m.z);scene.add(group);group.visible=false;
  if(kind==="water"||kind==="fertilize"){
    if(kind==="water"){
      const can=new T.Group();can.position.set(.67,.9,.14);can.rotation.z=-.50;
      const metal=physicsMaterial("#6f9693",.45);
      can.add(solid(new T.CylinderGeometry(.135,.15,.27,18),metal,0,0,0));
      const handle=solid(new T.TorusGeometry(.145,.022,8,18),metal,.065,.055,0);can.add(handle);
      const spout=solid(new T.CylinderGeometry(.025,.047,.27,10),metal,-.16,-.03,0);spout.rotation.z=Math.PI/2;can.add(spout);group.add(can);
    }else {
      const scoop=solid(new T.BoxGeometry(.25,.065,.14),physicsMaterial("#84654d",.85),.38,1.13,.03);scoop.rotation.z=-.28;group.add(scoop);
    }
    const geo=new T.SphereGeometry(kind==="water"?.031:.024,6,5),mat=physicsMaterial(kind==="water"?"#82c0d4":"#69553c",kind==="water"?.12:.92);
    const particles=new T.InstancedMesh(geo,mat,70);particles.castShadow=false;group.add(particles);const dummy=new T.Object3D();
    effects.push({group,run(t){for(let i=0;i<70;i++){let ph=(t*1.8+i*.073)%1;dummy.position.set((1-ph)*.42+Math.sin(i*1.9)*ph*.43,1.18*(1-ph)+.08,Math.cos(i*2.11)*ph*.35);dummy.scale.setScalar(.65+(i%4)*.13);dummy.updateMatrix();particles.setMatrixAt(i,dummy.matrix);}particles.instanceMatrix.needsUpdate=true; if(kind==="water")m.patch.material.color.lerp(new T.Color("#57472e"),.035);}});
  }else if(kind==="harvest"){
    const b=basket(group,.79,0,.55),fruits=new T.InstancedMesh(new T.SphereGeometry(m.p.species==="olive"?.04:.065,8,6),physicsMaterial(m.p.species==="olive"?"#4c501d":speciesAppearance(m.p.species).fruit,.35),24),d=new T.Object3D();group.add(fruits);
    effects.push({group,run(t){for(let i=0;i<24;i++){let p=clamp(t*1.8-i*.014,0,1);d.position.set(.79*p+Math.sin(i)*.20,Math.max(.14,m.modelSize*.7*(1-p)),.55*p+Math.cos(i)*.17);d.scale.set(.8,1.3,.8);d.updateMatrix();fruits.setMatrixAt(i,d.matrix);}fruits.instanceMatrix.needsUpdate=true;if(t>.6)m.fruits.forEach(f=>f.visible=false);b.visible=true;}});
  }else if(kind==="rescue"){
    const initial=m.foliage.map(o=>o.material.color.clone());
    effects.push({group,run(t){m.foliage.forEach((o,i)=>{o.material.color.copy(initial[i]).lerp(new T.Color(1,1,1),t);if(o.userData.ownGeometry){const n=o.geometry.index.count;o.geometry.setDrawRange(0,Math.min(n,Math.floor(n*(.25+.75*(m.p.health/100+(1-m.p.health/100)*t))/18)*18));}});}});
  }
  activeEffect={kind,group,from,fromQ,to,toQ,glide,runFor,hold,callbacks,elapsed:0,last:performance.now(),moment:false};
  return true;
 }
 function walk(command,value=1){
  if(activeEffect)return;
  if(command==="overhead"){pose.overhead=!pose.overhead;adjust();return;}
  if(command==="reset"){pose={x:0,z:9.3,yaw:0,pitch:.045,overhead:false};adjust();return;}
  pose.overhead=false;
  if(command==="step"||command==="side")pose.y=1.65;
  if(command==="turn")pose.yaw+=value*.28;
  if(command==="pitch")pose.pitch=clamp(pose.pitch+value*.16,-1,.85);
  if(command==="step"||command==="side"){
    const a=pose.yaw+(command==="side"?Math.PI/2:0);
    const x=clamp(pose.x+Math.sin(a)*value*.65,-6.0,6.0),z=clamp(pose.z-Math.cos(a)*value*.65,-15.7,9.6);
    if(![...plants.values()].some(p=>p.modelSize>1&&Math.hypot(p.x-x,p.z-z)<.75)){pose.x=x;pose.z=z;}
  }adjust();
 }
 const loop=(now)=>{
  if(dead)return;raf=requestAnimationFrame(loop);
  if(document.hidden){if(activeEffect)activeEffect.last=now;return;}if(now-last<qualityLimit)return;last=now;
  // Slow wind, reduced via OS preference; separate from plant growth.
  if(!matchMedia("(prefers-reduced-motion: reduce)").matches&&quality!=="low")for(const p of plants.values())for(const leaf of p.foliage){leaf.rotation.z=.006*Math.sin(now*.001+p.phase);leaf.rotation.x=.003*Math.cos(now*.0012+p.phase);}
  let completed=null,moment=null;
  if(activeEffect){
   const a=activeEffect;
   // Do not skip the interaction when the tab was backgrounded or the GPU slow.
   a.elapsed+=Math.min(100,Math.max(0,now-a.last));a.last=now;
   const u=a.glide?clamp(a.elapsed/a.glide,0,1):1,k=u*u*(3-2*u);
   camera.position.lerpVectors(a.from,a.to,k);camera.quaternion.copy(a.fromQ).slerp(a.toQ,k);
   if(u>=1){a.group.visible=true;const t=clamp((a.elapsed-a.glide)/a.runFor,0,1);for(const e of effects)e.run(t);
    if(t>=.80&&!a.moment){a.moment=true;moment=a.callbacks.onMoment;}
    if(a.elapsed>=a.glide+a.runFor+a.hold){
     for(const e of effects.splice(0)){scene.remove(e.group);disposeTree(e.group);}
     const direction=camera.getWorldDirection(new T.Vector3());
     pose={x:camera.position.x,y:camera.position.y,z:camera.position.z,yaw:Math.atan2(direction.x,-direction.z),pitch:Math.asin(clamp(direction.y,-1,1)),overhead:false};
     activeEffect=null;ring.visible=!!plants.get(selected);completed=a.callbacks.onComplete;
    }
   }
  }
  renderer.render(scene,camera);
  moment?.();completed?.();
 };
 canvas.addEventListener("webglcontextlost",e=>{if(dead)return;e.preventDefault();const cb=activeEffect?.callbacks?.onComplete;activeEffect=null;cb?.();config.onContextLost?.();},{once:true});
 const api={select:choose,action,walk,snapshot(){
  if(dead)return Promise.resolve(null);
  renderer.render(scene,camera);
  const output=document.createElement("canvas"),width=Math.min(720,canvas.width);
  output.width=width;output.height=Math.max(1,Math.round(width*canvas.height/canvas.width));
  output.getContext("2d").drawImage(canvas,0,0,output.width,output.height);
  return new Promise(resolve=>output.toBlob(resolve,"image/jpeg",.72));
 },pose:()=>({...pose}),dispose(){dead=true;cancelAnimationFrame(raf);observer.disconnect();disposeTree(scene);barkMap.dispose();barkNorm?.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();},ready:Promise.all(loading).then(()=>{if(!dead){adjust();config.onReady?.();}})};
 raf=requestAnimationFrame(loop);return api;
}
