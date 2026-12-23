import assert from 'node:assert/strict';
import * as T from 'three';
import {createSpeciesPlant,supportedSpecies} from '../src/orchard-species.js';
import {careCameraFrame} from '../src/orchard-camera.js';
import {species} from '../src/garden-life.js';
import {orchardNames,orchardGroup} from '../src/annual-growth.js';
import {readFileSync} from 'node:fs';
assert.equal(supportedSpecies.length,15);
assert.deepEqual(new Set(supportedSpecies),new Set(Object.keys(species).filter(k=>k!=='olive')));
assert.equal(new Set(Object.keys(species).map(orchardGroup)).size,Object.keys(orchardNames).length);
for(const key of supportedSpecies){
 let last=0;
 for(let stage=0;stage<=4;stage++){
  for(const quality of ['low','medium','high']){
   const model=createSpeciesPlant(key,stage,quality);assert(model.size>0);assert(model.root.children.length<=3);
   const b=new T.Box3().setFromObject(model.root);assert(!b.isEmpty());assert(Number.isFinite(b.max.y));assert(b.max.y>b.min.y);
   if(stage>=1){assert(model.root.getObjectByName('Leaves')?.isInstancedMesh);assert(model.root.getObjectByName('Bark')?.isInstancedMesh);}
   if(stage===4)assert(model.root.getObjectByName('Fruit')?.isInstancedMesh);
   if(quality==='low'){assert(model.size>last);last=model.size;}
   model.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  }
 }
}
for(const size of [.16,.4,1.2,3.8,4.8])for(const aspect of [320/500,390/540,1.5,2.2])for(const x of [-3.5,3.45])for(const kind of ['water','fertilize','harvest','rescue']){
 const camera=new T.PerspectiveCamera(aspect<.8?78:67,aspect,.09,110);camera.updateProjectionMatrix();
 const frame=careCameraFrame(camera,{x,z:2,modelSize:size},kind);camera.position.copy(frame.position);camera.quaternion.copy(frame.quaternion);camera.updateMatrixWorld(true);
 const targets=[[x,0,2],[x+.67,.9,2+.14],[x+.79,.26,2+.55]];
 if(kind==='harvest'||kind==='rescue')targets.push([x,size,2]);
 for(const point of targets){const ndc=new T.Vector3(...point).project(camera);assert(Math.abs(ndc.x)<1&&Math.abs(ndc.y)<1,`outside frame ${size} ${aspect} ${kind} ${point} ${ndc.toArray()}`);}
}
const ui=readFileSync('src/orchard-ui.js','utf8'),css=readFileSync('src/style.css','utf8'),scene=readFileSync('src/orchard-scene.js','utf8');
assert(!ui.includes('function otherOrchardPage'));
assert(!ui.includes('!host||orchardKind!=="olive"'));
assert.match(ui,/orchardAnimating\|\|!orchardReady/);
assert.match(ui,/Life\.act\(careState\(\),p\.id,kind/);
assert.match(ui,/onComplete:finish/);assert.match(ui,/if\(orchardAnimating\)\{orchardRefreshPending=true/);
assert.match(css,/orchard-viewport\.performing \.orchard-hud/);assert.match(css,/orchard-viewport\.immersive\{position:fixed/);
assert.match(scene,/camera\.quaternion\.copy\(a\.fromQ\)\.slerp/);
console.log('All 16 species / 14 groups, procedural stage meshes, mobile/desktop camera interaction framing, HUD locking, fallback and existing care delegation passed');
