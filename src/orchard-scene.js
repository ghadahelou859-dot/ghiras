import * as T from "three";
import {createSpeciesPlant,speciesAppearance} from "./orchard-species.js";
import {careCameraFrame} from "./orchard-camera.js";
import {buildWorld,regionAt,walkingStep,regionPose,overviewFrame,detailSet} from "./orchard-world.js";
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
function terrain(scene,quality,night,world) {
 const soil=pbr("soil",[2,2],"#b9a88c",quality),grass=pbr("grass",[1,1],"#9ea77f",quality),stone=pbr("stone",[1,1],"#f0e7d7",quality),wood=pbr("wood",[1,1],"#b4a17c",quality);
 const b=world.bounds,w=b.maxX-b.minX,d=b.maxZ-b.minZ,cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2;
 // Repeated PBR textures use world dimensions, not a stretched island.
 function floor(width,depth,x,z,y,mat,repeat=2){
  const geo=new T.PlaneGeometry(width,depth),uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*width/repeat,uv.getY(i)*depth/repeat);
  const mesh=solid(geo,mat,x,y,z);mesh.rotation.x=-Math.PI/2;mesh.castShadow=false;scene.add(mesh);return mesh;
 }
 floor(w+18,d+18,cx,cz,-.095,grass,3);
 const bedmat=physicsMaterial("#89986a",.97);
 for(const plot of world.plots)floor(plot.width-.28,plot.depth-.3,plot.x,plot.z,-.044,bedmat,3);
 // All existing and future orchard lanes connect to the same stone spine.
 for(const p of world.paths){
  const length=Math.hypot(p.x2-p.x1,p.z2-p.z1),horizontal=p.z1===p.z2;
  floor(horizontal?length+p.width*.72:p.width,horizontal?p.width:length+p.width*.72,(p.x1+p.x2)/2,(p.z1+p.z2)/2,-.018,stone,.85);
 }
 floor(15,12,0,0,-.045,stone,1.2);
 // Dar Ghiras: a Palestinian limestone courtyard house with arches,
 // shutters, terrace/parapet and a sign. A modest original 3D prototype.
 const house=new T.Group();scene.add(house);
 const box=(x,y,z,a,h,c,m=stone)=>{const o=solid(new T.BoxGeometry(a,h,c),m,x,y,z);house.add(o);return o;};
 const dark=physicsMaterial("#453b30",.83),blue=physicsMaterial("#456878",.68),roof=physicsMaterial("#b7aa92",.9);
 box(0,1.63,0,7,3.25,5);box(0,3.33,0,7.35,.2,5.35,roof);
 for(const s of [-1,1]){box(s*3.5,3.58,0,.22,.43,5.25);box(0,3.58,s*2.53,7.25,.43,.22);}
 // A dark arched doorway on the entrance façade, framed in lighter stone.
 const archShape=new T.Shape();archShape.moveTo(-.76,0);archShape.lineTo(.76,0);archShape.lineTo(.76,1.42);archShape.absarc(0,1.42,.76,0,Math.PI,false);archShape.lineTo(-.76,0);
 const door=new T.Mesh(new T.ShapeGeometry(archShape,18),dark);door.position.set(0,.07,2.511);house.add(door);
 const border=new T.Mesh(new T.TorusGeometry(.85,.10,7,24,Math.PI),roof);border.position.set(0,1.49,2.54);house.add(border);
 box(-.86,.78,2.55,.2,1.48,.12,roof);box(.86,.78,2.55,.2,1.48,.12,roof);
 for(const x of [-2.15,2.15]){box(x,1.73,2.53,1.16,1.15,.11,roof);box(x,1.73,2.60,.91,.90,.05,blue);box(x,1.73,2.65,.06,.90,.05,wood);box(x,1.73,2.65,.91,.06,.05,wood);}
 box(0,.10,2.95,2.1,.2,.85,roof);box(0,.04,3.53,2.5,.12,.4,roof);
 const sign=new T.Mesh(new T.PlaneGeometry(2.1,.68),new T.MeshStandardMaterial({map:signText("دار غِراس","مِنَ الذِّكْرِ إِلَى الأَثَرِ"),roughness:.88}));sign.position.set(0,2.78,2.625);house.add(sign);
 // A pair of olive-coloured planters in front of the house, ornament only.
 for(const x of [-3.8,3.8]){
  const pot=solid(new T.CylinderGeometry(.43,.32,.6,16),physicsMaterial("#ba9974",.88),x,.30,3.6);scene.add(pot);
  const shrub=solid(new T.SphereGeometry(.55,12,9),physicsMaterial("#637c50",.95),x,.78,3.6);shrub.scale.set(.72,1,.72);scene.add(shrub);
 }
 // Label each unlocked orchard at its entrance; labels are interactive.
 const gates=[];
 for(const g of world.groups){
  const sx=g.gate.x+g.side*.6,sz=g.z+2.5;
  for(const z of [sz-.78,sz+.78])scene.add(solid(new T.BoxGeometry(.1,1.5,.1),wood,sx,.75,z));
  const board=solid(new T.BoxGeometry(.11,.64,1.95),wood,sx,1.42,sz);scene.add(board);
  const plaque=solid(new T.PlaneGeometry(1.87,.58),new T.MeshStandardMaterial({map:signText(g.name,g.live+" غرسات حية"),roughness:.95,side:T.DoubleSide}),sx-g.side*.061,1.42,sz);plaque.rotation.y=-g.side*Math.PI/2;plaque.userData.orchardKind=g.kind;scene.add(plaque);gates.push(plaque);
  // Lateral stone borders leave both the spine and plot-to-plot roads open.
  for(const plot of g.plots)for(const s of [-1,1]){
   const edge=solid(new T.BoxGeometry(plot.width-.35,.29,.38),stone,plot.x,.145,plot.z+s*(plot.depth/2-.24));scene.add(edge);
  }
 }
 // Sparse grass tufts are budgeted globally; expansion never duplicates a
 // heavy landscape, and all paths and planted slots stay visible from above.
 const count=Math.min(quality==="low"?450:quality==="high"?1700:950,Math.max(90,world.plots.length*65));
 const blade=new T.BufferGeometry();blade.setAttribute("position",new T.Float32BufferAttribute([-.027,0,0,.027,0,0,-.015,.11,.016,.013,.12,.014,.006,.27,.05],3));blade.setIndex([0,1,2,1,3,2,2,3,4]);blade.computeVertexNormals();
 const tufts=new T.InstancedMesh(blade,physicsMaterial("#71874c"),count);tufts.material.side=T.DoubleSide;tufts.receiveShadow=true;const dummy=new T.Object3D();
 for(let i=0;i<count;i++){const plot=world.plots[i%Math.max(1,world.plots.length)];let x,z;if(plot){x=plot.x+(rand()-.5)*(plot.width-1);z=plot.z+(i%2?1:-1)*(5.7+rand()*.7);}else{x=(rand()-.5)*17;z=(i%2?1:-1)*(7+rand()*2);}
  dummy.position.set(x,-.035,z);dummy.rotation.set((rand()-.5)*.3,rand()*Math.PI,.1);dummy.scale.set(.65+rand(),.45+rand()*.7,1);dummy.updateMatrix();tufts.setMatrixAt(i,dummy.matrix);tufts.setColorAt(i,new T.Color().setHSL(.20+rand()*.055,.28,.40+rand()*.2));}scene.add(tufts);
 return {soil,stone,wood,gates};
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
 const quality=config.quality||"medium",world=config.world||buildWorld(config.plants,config.plants);
 const extent=Math.max(world.bounds.maxX-world.bounds.minX,world.bounds.maxZ-world.bounds.minZ);
 const scene=new T.Scene();scene.background=new T.Color(config.night?"#142332":config.season==="winter"?"#c0d0d2":"#b9d6e4");
 scene.fog=new T.FogExp2(scene.background,config.night?.023:.009);
 const skyDome=new T.Mesh(new T.SphereGeometry(Math.max(110,extent*3),24,16),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,toneMapped:false,
 uniforms:{night:{value:config.night?1:0}},
 vertexShader:`varying vec3 world;void main(){world=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
 fragmentShader:`varying vec3 world;uniform float night;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
 void main(){vec3 d=normalize(world);float h=max(0.,d.y);vec3 c=mix(vec3(.83,.87,.85),vec3(.35,.61,.80),pow(h,.48));vec2 u=d.xz/(h+.37)*5.9;float cl=noise(u)*.55+noise(u*1.9)*.3+noise(u*4.0)*.15;float w=smoothstep(.61,.78,cl)*smoothstep(.03,.38,h);c=mix(c,vec3(.95,.95,.92),w*.57);c=mix(c,mix(vec3(.13,.19,.26),vec3(.035,.07,.14),h),night);gl_FragColor=vec4(c,1.);}`
 }));skyDome.frustumCulled=false;scene.add(skyDome);
 const camera=new T.PerspectiveCamera(67,1,.09,Math.max(170,extent*7)),renderer=new T.WebGLRenderer({antialias:quality!=="low",powerPreference:quality==="high"?"high-performance":"low-power",alpha:false});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,quality==="high"?1.75:quality==="medium"?1.35:1));
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=config.night?1.07:1.07;
 renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.shadowMap.type=quality==="high"?T.PCFSoftShadowMap:T.PCFShadowMap;
 const sky=new T.HemisphereLight(config.night?0x9bb6f2:0xeaf2f9,0x8f8061,config.night?1.1:1.55);scene.add(sky);
 const sun=new T.DirectionalLight(config.night?0xaaafdf:0xffe2b5,config.night?.65:2.55);
 sun.position.set(-11,18,9);sun.target.position.set(0,0,-5);sun.castShadow=true;sun.shadow.mapSize.set(quality==="high"?2048:quality==="medium"?1024:512,quality==="high"?2048:quality==="medium"?1024:512);Object.assign(sun.shadow.camera,{left:-13,right:13,top:15,bottom:-16,near:.5,far:55});sun.shadow.normalBias=.045;sun.shadow.bias=-.0001;scene.add(sun,sun.target);
 let dead=false,raf=0,last=0,qualityLimit=quality==="high"?30:quality==="medium"?40:55;
 const materials=terrain(scene,quality,config.night,world);
 const barkMap=texture("bark.jpg",[1.5,2.8]),barkNorm=quality==="low"?null:texture("bark-normal.jpg",[1.5,2.8],true);
 const plants=new Map(),effects=[],loading=new Map();let selected=null,activeEffect=null,lastRegion=null;
 const entries=world.positions.filter(slot=>slot.plant),byId=new Map(entries.map((slot,i)=>[slot.id,{...slot,i,modelSize:slot.plant.species==="olive"?[.16,.4,1.2,2.6,3.8][slot.plant.level||0]:speciesAppearance(slot.plant.species).height*([.04,.18,.4,.73,1][slot.plant.level||0]||.04)}]));
 const patchGeometry=new T.CircleGeometry(1,42);
 const ringMaterial=new T.MeshBasicMaterial({color:"#c9bb91",transparent:true,opacity:.85,side:T.DoubleSide});
 const ring=new T.Mesh(new T.RingGeometry(.97,1.04,48),ringMaterial);ring.rotation.x=-Math.PI/2;ring.position.y=.035;ring.visible=false;scene.add(ring);
 // All plants retain a low-cost, selectable 3D representation in the
 // overview. Only the nearest subset loads actual stage geometry and GLBs.
 const count=entries.length,markerDummy=new T.Object3D(),markerGeo=new T.SphereGeometry(1,8,6);
 const crowns=new T.InstancedMesh(markerGeo,physicsMaterial("#ffffff"),count),trunks=new T.InstancedMesh(new T.CylinderGeometry(.08,.12,1,6),physicsMaterial("#78634a"),count);
 const hits=new T.InstancedMesh(new T.SphereGeometry(1,8,6),new T.MeshBasicMaterial({visible:false}),count);
 crowns.castShadow=true;trunks.castShadow=false;crowns.receiveShadow=true;scene.add(crowns,trunks,hits);
 const soils=new T.InstancedMesh(new T.CircleGeometry(1,16),physicsMaterial("#ffffff"),count);soils.rotation.set(0,0,0);soils.receiveShadow=true;scene.add(soils);
 function marker(entry,visible=true){const p=entry.plant,sz=Math.max(.16,entry.modelSize),wide=p.species==="palm"||p.species==="goldPalm"?.45:.38,r=Math.max(.11,sz*wide);
  markerDummy.position.set(entry.x,Math.max(.08,sz*.68),entry.z);markerDummy.rotation.set(0,0,0);markerDummy.scale.set(visible?r:0,visible?Math.max(.09,sz*.35):0,visible?r:0);markerDummy.updateMatrix();crowns.setMatrixAt(entry.i,markerDummy.matrix);
  const hue=new T.Color(p.color||"#75935d");hue.lerp(new T.Color("#b89c64"),clamp(1-p.health/100,0,1));crowns.setColorAt(entry.i,hue);
  markerDummy.position.set(entry.x,sz*.27,entry.z);markerDummy.scale.set(visible?Math.max(.22,sz*.28):0,visible?sz*.56:0,visible?Math.max(.22,sz*.28):0);markerDummy.updateMatrix();trunks.setMatrixAt(entry.i,markerDummy.matrix);
  crowns.instanceMatrix.needsUpdate=trunks.instanceMatrix.needsUpdate=true;
 }
 for(const entry of byId.values()){
  marker(entry);const sz=Math.max(.16,entry.modelSize),p=entry.plant;
  markerDummy.position.set(entry.x,Math.max(.22,sz*.48),entry.z);markerDummy.rotation.set(0,0,0);markerDummy.scale.set(Math.max(.45,sz*.4),Math.max(.45,sz*.5),Math.max(.45,sz*.4));markerDummy.updateMatrix();hits.setMatrixAt(entry.i,markerDummy.matrix);
  markerDummy.position.set(entry.x,-.015,entry.z);markerDummy.rotation.set(-Math.PI/2,0,0);markerDummy.scale.setScalar(p.level>=2?1.12:.50);markerDummy.updateMatrix();soils.setMatrixAt(entry.i,markerDummy.matrix);soils.setColorAt(entry.i,new T.Color(p.watered===config.today?"#5c4b35":"#b19b7d"));
 }
 hits.computeBoundingSphere();soils.computeBoundingSphere();crowns.computeBoundingSphere();trunks.computeBoundingSphere();
 let wantedDetails=new Set();
 function disposeDetail(m){scene.remove(m.container);m.container.traverse(o=>{if(!o.isMesh)return;if(o.userData.shared){if(o.userData.cloneMat)o.material.dispose();if(o.userData.ownGeometry)o.geometry.dispose();}else{o.geometry.dispose();if(o.material!==materials.wood){o.material.map?.dispose();o.material.dispose();}}});}
 function loadDetailed(entry){
 const p=entry.plant,i=entry.i;
 if(loading.has(p.id)||plants.has(p.id))return loading.get(p.id)||Promise.resolve();
 const task=(async()=>{
  const olive=p.species==="olive";
  const template=olive?await getModel(clamp(Number(p.level)||0,0,4),quality):null;if(dead||!wantedDetails.has(p.id))return;
  const model=olive?null:createSpeciesPlant(p.species,clamp(Number(p.level)||0,0,4),quality);
  const root=olive?template.clone(true):model.root;const {x,z}=entry;const container=new T.Group();root.position.set(x,0,z);root.rotation.y=i*1.43;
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
  const patch=new T.Mesh(patchGeometry,materials.soil.clone());patch.material.map=materials.soil.map;patch.material.color.set(p.watered===config.today?"#5c4b35":"#aa9678");patch.material.normalMap=materials.soil.normalMap;patch.rotation.x=-Math.PI/2;patch.position.set(x,.001,z);patch.scale.setScalar(p.level>=2?1.02:.48);patch.receiveShadow=true;patch.userData.shared=true;patch.userData.cloneMat=true;container.add(patch,root);
  plants.set(p.id,{container,root,patch,foliage,fruits,p,x,z,modelSize,phase:i*1.7});
  // One real wooden identifier next to each tree, with private name drawn
  // locally in the scene (no upload or external font / image request).
  const sx=x+(i%2?-.95:.95), sz=z+.78;
  container.add(solid(new T.BoxGeometry(.055,.65,.055),materials.wood,sx,.325,sz));
  container.add(solid(new RoundedBoxGeometry(.82,.32,.075,2,.02),materials.wood,sx,.67,sz));
  const txt=String(p.displayName||"غرسة").slice(0,24);
  const label=solid(new T.PlaneGeometry(.78,.28),new T.MeshStandardMaterial({map:signText(txt,p.completedOn?"معمّرة":(p.label||"غرسة")),roughness:.9}),sx,.67,sz+.041);label.castShadow=false;container.add(label);scene.add(container);marker(entry,false);
  renderer.shadowMap.needsUpdate=true;config.onDetailed?.(p.id);
 })().catch(()=>{if(!dead)config.onAssetIssue?.(p.id);}).finally(()=>loading.delete(p.id));loading.set(p.id,task);return task;
 }
 function updateDetail(){
  wantedDetails=detailSet(world,pose,quality,selected);
  for(const [id,m] of plants)if(!wantedDetails.has(id)&&id!==activeEffect?.id){disposeDetail(m);plants.delete(id);marker(byId.get(id),true);}
  return Promise.all([...wantedDetails].map(id=>loadDetailed(byId.get(id))));
 }
 let pose=regionPose(world,config.initialKind);
 const restored=config.pose;if(restored){pose={...pose,...restored};}
 function adjust(){ 
  if(pose.overhead){const frame=overviewFrame(world,camera.aspect,camera.fov);camera.up.set(0,0,-1);camera.position.set(frame.x,frame.y,frame.z);camera.lookAt(frame.x,0,frame.z);scene.fog.density=0;renderer.shadowMap.enabled=false;}
  else{camera.up.set(0,1,0);scene.fog.density=config.night?.023:.009;renderer.shadowMap.enabled=true;camera.position.set(pose.x,pose.y??1.65,pose.z);const direction=new T.Vector3(Math.sin(pose.yaw)*Math.cos(pose.pitch),Math.sin(pose.pitch),-Math.cos(pose.yaw)*Math.cos(pose.pitch));camera.lookAt(camera.position.clone().add(direction));}
  const sx=pose.overhead?0:pose.x,sz=pose.overhead?0:pose.z;
  if(Math.hypot(sun.target.position.x-sx,sun.target.position.z-sz)>3){sun.target.position.set(sx,0,sz);sun.position.set(sx-11,18,sz+9);renderer.shadowMap.needsUpdate=true;}
 }
 function resize(){const w=Math.max(280,host.clientWidth||360),h=Math.max(360,host.clientHeight||480);renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w/h<.8?78:67;camera.updateProjectionMatrix();adjust();}
 const canvas=renderer.domElement;canvas.setAttribute("aria-label","مشهد ثلاثي الأبعاد قابل للتجول في "+(config.orchardName||"البستان"));canvas.setAttribute("role","img");canvas.tabIndex=0;
 host.replaceChildren(canvas);const observer=new ResizeObserver(resize);observer.observe(host);resize();adjust();
 // Tap selects a tree; drag looks around without page scrolling.
 const ray=new T.Raycaster(),pointer=new T.Vector2();let drag=null;
 const down=e=>{if(activeEffect)return;if(pose.overhead&&e.pointerType==="mouse"&&e.button!==0)return;drag={x:e.clientX,y:e.clientY,dist:0,id:e.pointerId};canvas.setPointerCapture?.(e.pointerId);};
 const move=e=>{if(activeEffect)return;if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.dist+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;if(!pose.overhead){pose.yaw+=dx*.004;pose.pitch=clamp(pose.pitch+dy*.003,-1.0,.85);adjust();}};
 const groundPlane=new T.Plane(new T.Vector3(0,1,0),0);
 const up=e=>{if(activeEffect){drag=null;return;}if(!drag)return;if(drag.dist<9){const b=canvas.getBoundingClientRect();pointer.set((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1);ray.setFromCamera(pointer,camera);
   const plant=ray.intersectObject(hits,false)[0],gate=ray.intersectObjects(materials.gates,false)[0];
   if(plant&&(!gate||plant.distance<gate.distance)){const entry=entries[plant.instanceId];if(entry)config.onSelect?.(entry.id,pose.overhead);}
   else if(gate)config.onVisit?.(gate.object.userData.orchardKind);
   else if(pose.overhead){const point=ray.ray.intersectPlane(groundPlane,new T.Vector3());if(point){const kind=regionAt(world,point.x,point.z);if(kind)config.onVisit?.(kind);}}
  }drag=null;};
 canvas.addEventListener("pointerdown",down);canvas.addEventListener("pointermove",move);canvas.addEventListener("pointerup",up);canvas.addEventListener("pointercancel",()=>drag=null);
 // Shadows/contact and a short, animated visible care action.
 function notifyRegion(){const region=regionAt(world,pose.x,pose.z);if(region!==lastRegion){lastRegion=region;config.onRegion?.(region);}}
 function choose(id,approach=false){if(activeEffect)return;const m=byId.get(id);selected=m?id:null;ring.visible=!!m&&!pose.overhead;if(!m){updateDetail();return;}ring.position.set(m.x,.035,m.z);ring.scale.setScalar(m.modelSize>1?1.1:.55);
  if(approach){pose.overhead=false;const small=m.modelSize<.7;pose.y=small?.65:1.65;
    pose.x=m.x+(m.kind&&world.groups.find(g=>g.kind===m.kind)?.side<0?1:-1)*(small?.32:m.modelSize>2?2.5:1.25);pose.z=m.z+(small?.90:m.modelSize>2?2.6:2.1);pose.yaw=Math.atan2(m.x-pose.x,-(m.z-pose.z));pose.pitch=small?-.45:m.modelSize>2?.10:-.18;adjust();}
  updateDetail();
 }
 function travel(kind){if(activeEffect)return false;pose=regionPose(world,kind);selected=null;ring.visible=false;adjust();updateDetail();notifyRegion();return true;}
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
  activeEffect={kind,id,group,from,fromQ,to,toQ,glide,runFor,hold,callbacks,elapsed:0,last:performance.now(),moment:false};
  return true;
 }
 function walk(command,value=1){
  if(activeEffect)return;
  if(command==="overhead"){pose.overhead=!pose.overhead;ring.visible=!pose.overhead&&!!selected;adjust();updateDetail();config.onOverview?.(pose.overhead);return;}
  if(command==="reset"){travel(null);config.onOverview?.(false);return;}
  pose.overhead=false;
  if(command==="turn")pose.yaw+=value*.28;
  if(command==="pitch")pose.pitch=clamp(pose.pitch+value*.16,-1,.85);
  if(command==="step"||command==="side")pose=walkingStep(world,pose,value,command==="side");
  adjust();notifyRegion();updateDetail();config.onOverview?.(false);
 }
 canvas.addEventListener("keydown",e=>{const command={ArrowUp:["step",1],w:["step",1],ArrowDown:["step",-1],s:["step",-1],ArrowLeft:["turn",-1],a:["side",-1],ArrowRight:["turn",1],d:["side",1]}[e.key];if(command){e.preventDefault();walk(...command);}});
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
     activeEffect=null;ring.visible=!!plants.get(selected);adjust();notifyRegion();updateDetail();completed=a.callbacks.onComplete;
    }
   }
  }
  renderer.render(scene,camera);
  moment?.();completed?.();
 };
 canvas.addEventListener("webglcontextlost",e=>{if(dead)return;e.preventDefault();const cb=activeEffect?.callbacks?.onComplete;activeEffect=null;cb?.();config.onContextLost?.();},{once:true});
 const api={select:choose,travel,canAct:id=>plants.has(id)&&!pose.overhead,action,walk,snapshot(){
  if(dead)return Promise.resolve(null);
  renderer.render(scene,camera);
  const output=document.createElement("canvas"),width=Math.min(720,canvas.width);
  output.width=width;output.height=Math.max(1,Math.round(width*canvas.height/canvas.width));
  output.getContext("2d").drawImage(canvas,0,0,output.width,output.height);
  return new Promise(resolve=>output.toBlob(resolve,"image/jpeg",.72));
 },pose:()=>({...pose}),dispose(){dead=true;cancelAnimationFrame(raf);observer.disconnect();disposeTree(scene);patchGeometry.dispose();barkMap.dispose();barkNorm?.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();},ready:updateDetail().then(()=>{if(!dead){adjust();config.onReady?.();}})};
 raf=requestAnimationFrame(loop);return api;
}
