import assert from "node:assert/strict";
import * as T from "three";
import * as L from "../src/garden-life.js";
import * as A from "../src/annual-growth.js";
import {buildWorld, regionAt, regionPose, walkingStep, overviewFrame, detailSet} from "../src/orchard-world.js";

const date="2026-01-01", garden=L.createGarden(date), plans=Array.from({length:18},(_,i)=>({id:"plan-"+i,text:"ذكر "+i}));
const plant=(i,kind)=>assert(L.plant(garden,kind,{},date,"plant-"+i,undefined,plans[i].id,A.defaultAnnual,{plan:plans[i],plans}));
const activity=L.dailyActivity({[date]:{[plans[0].id]:{inside:10,goal:10}}});
const layout=(g)=>buildWorld(g.plants,L.scenePlants(g,activity,date));
const coords=w=>Object.fromEntries(w.positions.map(p=>[p.id,[p.kind,p.slot,p.x,p.z]]));
assert.equal(layout(garden).groups.length,0);
plant(0,"olive");let w=layout(garden),original=coords(w);
assert.equal(w.groups[0].kind,"olive");
assert.equal(regionAt(w,w.positions[0].x,w.positions[0].z),"olive");
plant(1,"lemon");w=layout(garden);
assert.equal(w.groups.length,2);assert.equal(w.groups[1].kind,"lemon");
assert.equal(w.groups[0].z,w.groups[1].z);assert.notEqual(w.groups[0].side,w.groups[1].side);
assert.deepEqual(coords(w)["plant-0"],original["plant-0"]);
let p=regionPose(w,"olive");p={...p,x:-18,z:0,yaw:Math.PI/2};
const visited=new Set();
for(let i=0;i<45;i++){p=walkingStep(w,p,1);visited.add(regionAt(w,p.x,p.z));if(p.x<-6.2&&p.x>-7.3){p={...p,yaw:Math.PI};for(let j=0;j<6;j++)p=walkingStep(w,p,1);p={...p,yaw:Math.PI/2};for(let j=0;j<16;j++)p=walkingStep(w,p,1);p={...p,yaw:0};for(let j=0;j<6;j++)p=walkingStep(w,p,1);p={...p,yaw:Math.PI/2};}}
assert(visited.has("olive")&&visited.has("lemon"),JSON.stringify([...visited]));
const snapshot=coords(w);
for(let i=2;i<=9;i++)plant(i,"olive");
plant(10,"palm");plant(11,"rose");
w=layout(garden);assert.equal(w.groups[0].plots.length,2);
assert.equal(w.groups.length,4);
for(const id in snapshot)assert.deepEqual(coords(w)[id],snapshot[id]);
assert(w.paths.some(p=>p.x1===0&&p.x2===0));
for(const group of w.groups){assert(w.paths.some(p=>p.z1===group.z&&p.z2===group.z&&Math.sign(p.x2)===group.side));}
const ledger=JSON.stringify(garden);
assert.deepEqual(coords(layout(JSON.parse(ledger))),coords(w));assert.equal(JSON.stringify(garden),ledger);
garden.plants[0].lostOn=date;
const afterLoss=layout(garden);assert.deepEqual(coords(afterLoss),coords(w));assert(!afterLoss.slots.get("plant-0").plant);
assert.equal(afterLoss.groups[0].kind,"olive");
const big=Array.from({length:500},(_,i)=>({id:"big-"+i,species:Object.keys(L.species)[i%Object.keys(L.species).length],level:4,health:100}));
const large=buildWorld(big,big);assert.equal(large.positions.length,500);assert.equal(new Set(large.positions.map(p=>p.x+":"+p.z)).size,500);
for(const [q,limit] of [["low",10],["medium",18],["high",26]]){const set=detailSet(large,regionPose(large,"olive"),q,"big-499");assert(set.size<=limit&&set.has("big-499"));assert.equal(detailSet(large,{overhead:true},q).size,0);}
for(const example of [layout(L.createGarden(date)),w,large])for(const aspect of [.45,.7,1,1.8,2.3]){
 const fov=aspect<.8?78:67,c=new T.PerspectiveCamera(fov,aspect,.09,10000),f=overviewFrame(example,aspect,fov);c.up.set(0,0,-1);c.position.set(f.x,f.y,f.z);c.lookAt(f.x,0,f.z);c.updateMatrixWorld(true);
 for(const x of [example.bounds.minX,example.bounds.maxX])for(const z of [example.bounds.minZ,example.bounds.maxZ]){const a=new T.Vector3(x,0,z).project(c);assert(Math.abs(a.x)<1&&Math.abs(a.y)<1);}
}
console.log("Connected world: actual free-plant ledger, adjacent new orchard, walk between orchards, expand existing orchard, stable save/reopen and loss slots, all-world mobile/desktop framing and bounded detail passed");
