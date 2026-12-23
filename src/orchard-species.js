// Lightweight original botanical meshes for orchards awaiting approved GLBs.
// No external asset requests. Each species has its own habit, growth scale,
// leaf geometry and harvest colour. Instancing limits draw calls on phones.
import * as T from "three";
const species={
 palm:{habit:"palm",height:4.5,leaf:0x597c43,fruit:0xb68743},goldPalm:{habit:"palm",height:4.2,leaf:0xa3a455,fruit:0xd4ae53},
 lemon:{habit:"tree",height:2.8,spread:1.1,leaf:0x517942,fruit:0xf4cb53},orange:{habit:"tree",height:3,spread:1.12,leaf:0x416f3e,fruit:0xeaa23d},
 pomegranate:{habit:"tree",height:2.7,spread:1.06,leaf:0x65814a,fruit:0xbb3f36},fig:{habit:"tree",height:2.9,spread:1.22,leaf:0x66844d,fruit:0x8c526f,broad:true},
 apple:{habit:"tree",height:3.15,spread:1.17,leaf:0x638947,fruit:0xb54640},almond:{habit:"tree",height:3.5,spread:1.05,leaf:0x829763,fruit:0xecc7cf,bloom:true},
 cherry:{habit:"tree",height:3.3,spread:1.16,leaf:0x73904d,fruit:0xd695aa,bloom:true},grape:{habit:"vine",height:2,spread:1.05,leaf:0x6d8a4c,fruit:0x765578,broad:true},
 jasmine:{habit:"shrub",height:1.25,spread:.7,leaf:0x527a44,fruit:0xfff5d5,bloom:true},rose:{habit:"shrub",height:1.05,spread:.6,leaf:0x507e4b,fruit:0xc95d75,bloom:true},
 blueRose:{habit:"shrub",height:1.05,spread:.6,leaf:0x517d53,fruit:0x7291cd,bloom:true},lavender:{habit:"herb",height:.85,spread:.42,leaf:0x85926f,fruit:0x9c83c1,bloom:true},
 seasonal:{habit:"herb",height:.85,spread:.38,leaf:0x6c9250,fruit:0xebae75,bloom:true},
};
export const supportedSpecies=Object.freeze(Object.keys(species));
export function speciesAppearance(kind){return species[kind]||species.lemon;}
const mat=(color,name)=>new T.MeshStandardMaterial({color,name,roughness:.83,side:T.DoubleSide});
function rng(seed){let n=seed;return()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)}
const v=(x,y,z)=>new T.Vector3(x,y,z);
function twig(root,a,b,r){const d=b.clone().sub(a),q=new T.Quaternion().setFromUnitVectors(v(0,1,0),d.clone().normalize());const e=new T.Euler().setFromQuaternion(q);(root.userData.twigs??=[]).push({pos:a.clone().addScaledVector(d,.5),rot:[e.x,e.y,e.z],scale:[r,d.length(),r]});}
function instances(root,geo,material,items,name){if(!items.length){geo.dispose();material.dispose();return;}const m=new T.InstancedMesh(geo,material,items.length),dummy=new T.Object3D();items.forEach((o,i)=>{dummy.position.copy(o.pos);dummy.rotation.set(...o.rot);dummy.scale.set(...o.scale);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);if(o.color)m.setColorAt(i,o.color);});m.name=name;m.instanceMatrix.needsUpdate=true;root.add(m);return m;}
function leafGeometry(){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute([0,-.5,0,-.5,-.12,0,0,-.08,.12,.5,-.12,0,-.35,.28,0,0,.5,0,.35,.28,0],3));g.setIndex([0,1,2,0,2,3,1,4,2,2,4,5,2,5,6,2,6,3]);g.computeVertexNormals();return g;}
export function createSpeciesPlant(kind,level,quality){
 const profile=speciesAppearance(kind),root=new T.Group();const random=rng([...kind].reduce((a,c)=>a+c.charCodeAt(0),31)+level*41);
 if(level===0){const seed=new T.Mesh(new T.SphereGeometry(.085,10,7),mat(0x8a643b,"Seed"));seed.scale.set(.8,.5,1.2);seed.position.y=.038;root.add(seed);return {root,size:.16};}
 const progress=[0,.18,.40,.73,1][level],height=profile.height*progress;
 const bark=mat(profile.habit==="palm"?0x887358:profile.habit==="tree"?0x80684f:0x637d43,"Bark");
 const leaves=[],fruits=[],leafColor=new T.Color(profile.leaf),fruitColor=new T.Color(profile.fruit);
 const addLeaf=(pos,len,width,rot)=>leaves.push({pos,rot,scale:[width,len,1],color:leafColor.clone().multiplyScalar(.78+random()*.38)});
 const addFruit=(pos,size)=>fruits.push({pos,rot:[random()*2,random()*6,random()],scale:[size,size*(profile.bloom?.55:1.2),size],color:fruitColor.clone().multiplyScalar(.87+random()*.22)});
 const turn=Math.PI*2,detail=quality==="low"?1:quality==="high"?2:1.5;
 if(profile.habit==="palm"){
  const trunkTop=height*.72;
  let last=v(0,0,0);for(let i=1;i<=7;i++){const q=i/7,next=v(.075*progress*Math.sin(q*1.5),trunkTop*q,0);twig(root,last,next,Math.max(.025,.16*progress*(1-q*.35)));last=next;}
  for(let j=0;j<Math.round(9*detail);j++){let a=j*2.399,span=height*.42,peak=height*.26;
   let old=last;for(let k=1;k<=6;k++){const t=k/6,p=v(last.x+Math.cos(a)*span*t,trunkTop+Math.sin(t*Math.PI)*peak-height*.08*t,Math.sin(a)*span*t);
    twig(root,old,p,Math.max(.006,.022*progress*(1-t*.7)));old=p;
    for(let side of [-1,1])addLeaf(p.clone().add(v(Math.cos(a+side*1.57)*span*.12,0,Math.sin(a+side*1.57)*span*.12)),span*.32*(1-t*.55),span*.052,[Math.PI*.43,a+side*1.57,side*.9]);
   }
  }
  if(level===4)for(let i=0;i<28;i++){let a=i*2.399;addFruit(v(.22*Math.cos(a),trunkTop-.1-random()*.25,.22*Math.sin(a)),.065);}
 }else if(profile.habit==="tree"||profile.habit==="vine"){
  const spread=profile.spread*progress,trunk=height*.49,crown=v(0,trunk,0);
  twig(root,v(0,0,0),crown,Math.max(.022,.17*progress));
  if(profile.habit==="vine"&&level>=2){for(const x of [-spread,spread])twig(root,v(x,0,0),v(x,height*.84,0),.045);twig(root,v(-spread,height*.84,0),v(spread,height*.84,0),.037);}
  for(let j=0;j<Math.round(9*detail);j++){
   const a=j*2.399,r=spread*(.55+random()*.36),top=v(Math.cos(a)*r,height*(.62+random()*.29),Math.sin(a)*r);
   const b=v(Math.cos(a)*r*.45,trunk+.22*height,Math.sin(a)*r*.45);twig(root,crown,b,Math.max(.012,.058*progress));twig(root,b,top,.035*progress);
   for(let k=0;k<Math.round(31*detail);k++){
    const angle=random()*turn,rad=spread*(.07+random()*.34);const p=top.clone().add(v(Math.cos(angle)*rad,(random()-.46)*height*.23,Math.sin(angle)*rad));
    const len=height*(profile.broad?.14:.105)*(.8+random()*.55);
    addLeaf(p,len,len*(profile.broad?.76:.48),[random()*2-1,random()*turn,random()*turn]);
   }
   if(level===4&&j%2===0)for(let k=0;k<(profile.bloom?5:3);k++){const t=top.clone().add(v((random()-.5)*spread*.38,-random()*height*.14,(random()-.5)*spread*.38));addFruit(t,profile.bloom?.092:kind==="grape"?.064:kind==="pomegranate"?.13:.105);}
  }
 }else{
  const spread=profile.spread*progress,stems=Math.round((profile.habit==="herb"?20:13)*detail);
  for(let j=0;j<stems;j++){
   const a=j*2.399,r=spread*(.3+random()*.7),end=v(Math.cos(a)*r,height*(.65+random()*.35),Math.sin(a)*r);
   const stemStart=v(Math.cos(a)*r*.15,0,Math.sin(a)*r*.15);twig(root,stemStart,end,Math.max(.004,.014*progress));
   for(let k=1;k<7;k++){const t=k/7,pos=stemStart.clone().lerp(end,t);for(let side of [-1,1]){const len=height*(profile.habit==="herb"?.18:.23);addLeaf(pos.clone().add(v(side*len*.26,0,0)),len,len*(profile.habit==="herb"?.23:.49),[.6,a+side*.9,side*.7]);}}
   if(level===4){if(kind==="lavender"){for(let k=0;k<5;k++){let p=end.clone();p.y-=k*.034;addFruit(p,.035);}}
    else{const size=kind==="rose"||kind==="blueRose"?.066:.045;for(let k=0;k<5;k++){let angle=k*turn/5;addFruit(end.clone().add(v(Math.cos(angle)*size*.75,.015,Math.sin(angle)*size*.75)),size);}}}
  }
 }
 instances(root,new T.CylinderGeometry(.55,1,1,7),bark,root.userData.twigs||[],"Bark");delete root.userData.twigs;
 instances(root,leafGeometry(),mat(0xffffff,"Leaves"),leaves,"Leaves");
 if(fruits.length)instances(root,new T.SphereGeometry(1,quality==="low"?7:10,6),mat(0xffffff,"Fruit"),fruits,"Fruit");
 return {root,size:height*(profile.habit==="palm"?1.02:1.06)};
}
