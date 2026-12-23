// Versioned, deterministic layout of the existing append-only planting ledger.
// Lost plants reserve their old slot. No new cloud fields or migrations needed.
import {orchardGroup,orchardNames} from "./annual-growth.js";
export const WORLD_LAYOUT_VERSION=1;
export const HOUSE={x:0,z:0,width:7,depth:5,entrance:{x:0,z:6.3}};
const ROW=16,PLOT=18,SLOTS=6;
export function buildWorld(history=[],living=[]){
 const groups=[],byKind=new Map(),slots=new Map(),live=new Map(living.map(p=>[p.id,p]));
 const seen=new Set();
 for(const record of history){
  if(!record||!record.id||seen.has(record.id))continue;
  const kind=orchardGroup(record.species);if(!Object.hasOwn(orchardNames,kind))continue;
  seen.add(record.id);
  let group=byKind.get(kind);
  if(!group){
   const n=groups.length,row=Math.floor(n/2),z=row===0?0:Math.ceil(row/2)*ROW*(row%2?-1:1),side=n%2?1:-1;
   group={kind,name:orchardNames[kind],index:n,side,z,plots:[],slots:[],gate:{x:side*8.4,z},live:0};groups.push(group);byKind.set(kind,group);
  }
  const number=group.slots.length,plotIndex=Math.floor(number/SLOTS),local=number%SLOTS,cx=group.side*(18+plotIndex*PLOT);
  if(!group.plots[plotIndex])group.plots.push({kind,index:plotIndex,x:cx,z:group.z,width:PLOT,depth:ROW-2,slots:[]});
  const plot=group.plots[plotIndex],x=cx+(Math.floor(local/2)-1)*5.15,z=group.z+(local%2?4.35:-4.35);
  const item={id:record.id,kind,species:record.species,slot:number,plot:plotIndex,x,z,plant:live.get(record.id)||null};
  group.slots.push(item);plot.slots.push(item);slots.set(item.id,item);if(item.plant)group.live++;
 }
 const plots=groups.flatMap(g=>g.plots);
 const bounds={minX:Math.min(-9,...plots.map(p=>p.x-p.width/2))-5,maxX:Math.max(9,...plots.map(p=>p.x+p.width/2))+5,minZ:Math.min(-9,...plots.map(p=>p.z-p.depth/2))-5,maxZ:Math.max(9,...plots.map(p=>p.z+p.depth/2))+5};
 // A central limestone spine, with a walkable square around the house, and
 // one continuous lateral path to the end of each orchard's expansion lane.
 const paths=[];
 const add=(x1,z1,x2,z2,width=2.45)=>paths.push({x1,z1,x2,z2,width});
 add(0,bounds.minZ+2,0,-4.5);add(0,4.5,0,bounds.maxZ-2);
 add(-6,-4.5,6,-4.5);add(-6,4.5,6,4.5);add(-6,-4.5,-6,4.5);add(6,-4.5,6,4.5);
 for(const g of groups){const end=g.side*(18+(g.plots.length-1)*PLOT+PLOT/2-1);add(g.z===0?g.side*6:0,g.z,end,g.z);}
 return {version:WORLD_LAYOUT_VERSION,house:HOUSE,groups,plots,slots,positions:[...slots.values()],bounds,paths};
}
export function regionAt(world,x,z){
 const plot=world.plots.find(p=>Math.abs(p.x-x)<=p.width/2&&Math.abs(p.z-z)<=p.depth/2);
 return plot?.kind||null;
}
export function walkingStep(world,pose,value=1,sideways=false){
 const a=pose.yaw+(sideways?Math.PI/2:0),clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
 const x=clamp(pose.x+Math.sin(a)*value*.8,world.bounds.minX+1,world.bounds.maxX-1),z=clamp(pose.z-Math.cos(a)*value*.8,world.bounds.minZ+1,world.bounds.maxZ-1);
 // Door/courtyard can be visited; do not walk through solid house or mature trunks.
 if(Math.abs(x)<HOUSE.width/2+.28&&Math.abs(z)<HOUSE.depth/2+.28)return {...pose};
 if(world.positions.some(p=>p.plant?.level>=2&&Math.hypot(p.x-x,p.z-z)<.65))return {...pose};
 return {...pose,x,z,y:1.65,overhead:false};
}
export function regionPose(world,kind){
 const g=world.groups.find(g=>g.kind===kind);
 if(!g)return {x:HOUSE.entrance.x,z:HOUSE.entrance.z,y:1.65,yaw:0,pitch:.015,overhead:false};
 return {x:g.gate.x,z:g.gate.z,y:1.65,yaw:g.side*Math.PI/2,pitch:0,overhead:false};
}
export function overviewFrame(world,aspect,fov){
 const {bounds:b}=world,x=(b.minX+b.maxX)/2,z=(b.minZ+b.maxZ)/2;
 const halfV=Math.tan(fov*Math.PI/360),halfH=halfV*Math.max(.25,aspect);
 return {x,z,y:Math.max((b.maxX-b.minX)/2/halfH,(b.maxZ-b.minZ)/2/halfV)*1.12+5};
}
export function detailSet(world,pose,quality,selected){
 const cap=quality==="low"?10:quality==="medium"?18:26;
 if(pose.overhead)return new Set();
 const target=world.slots.get(selected),center=target?.plant?target:null;
 const points=world.positions.filter(p=>p.plant).map(p=>({p,d:Math.hypot(p.x-pose.x,p.z-pose.z)})).sort((a,b)=>a.d-b.d||a.p.slot-b.p.slot);
 const out=new Set(center?[center.id]:[]);
 for(const {p,d} of points){if(out.size>=cap)break;if(d<30)out.add(p.id);}
 return out;
}
