import {readFileSync, existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const css=readFileSync('src/style.css','utf8'), app=readFileSync('src/app.js','utf8'), worker=readFileSync('sw.js','utf8'), html=readFileSync('index.html','utf8'), content=readFileSync('src/content.js','utf8'), orchard=readFileSync('src/orchard-ui.js','utf8');
const species=['olive','palm','orange','lemon','pomegranate','fig','grape','almond','apple','rose','jasmine','lavender','seasonal','blueRose','cherry','goldPalm'];
for(const file of ['assets/identity/terrace-day.webp',...species.map(k=>'assets/plants/'+k+'.webp')]){
 assert(existsSync(file),file);
 const bytes=readFileSync(file); assert.equal(bytes.toString('ascii',0,4),'RIFF'); assert.equal(bytes.toString('ascii',8,12),'WEBP'); assert(bytes.length<250000,file);
 assert(existsSync('www/'+file),file+' distributed');
}
for(const k of species) assert(worker.includes('"'+k+'"'),k+' worker cached');
assert.match(css,/body::before\s*\{[\s\S]*?position:fixed/);
assert.match(css,/body\[data-world="orchard"\]::before\s*\{display:none\}/);
assert.match(css,/@media\(max-width:760px\)[\s\S]*?\.nav\s*\{[\s\S]*?position:fixed;bottom:0/);
assert.match(css,/safe-area-inset-bottom/);
assert.match(html,/viewport-fit=cover/);
for(const key of ['world','weather','season','light','page'])assert(app.includes('dataset.'+key));
assert.match(app,/ازرع يومك بذكر الله/);
assert.match(orchard,/assets\/plants\//);
assert.match(content,/rpc\("ghiras_totals"\)/);
assert.doesNotMatch(app,/785420/);
console.log('Approved background, 16 optimized species, build/offline assets, responsive nav, 3D exclusion and live-total integration passed');
