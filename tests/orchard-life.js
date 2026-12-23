import assert from "node:assert/strict";
import * as L from "../src/garden-life.js";
const start="2026-12-01";
const g=L.createGarden(start);g.seeds.olive=4;
const records={
 [start]:{a:{inside:3,manual:2},b:{inside:7,manual:0}},
 "2026-12-02":{a:{inside:9,manual:21}},
 "2026-12-03":{a:{inside:40,manual:0}},
 "2026-12-04":{b:{inside:1,manual:0}},
 "2026-12-06":{a:{inside:100,manual:0}},
};
const all=L.dailyActivity(records,{"2026-12-04":{qty:500,manual:100}});
const atPlant=L.dailyActivity({[start]:records[start]});
assert(L.plant(g,"olive",atPlant,start,"olive-a",undefined,"a"));
assert(L.plant(g,"olive",atPlant,start,"olive-b",undefined,"b"));
assert(L.plant(g,"olive",atPlant,start,"legacy"));
const [a,b,legacy]=g.plants;
assert.equal(a.baseline,5);assert.equal(b.baseline,7);
assert.equal(L.plantHealth(g,a,all,"2026-12-06").growth,170);
assert.equal(L.plantHealth(g,b,all,"2026-12-06").growth,1);
assert.equal(L.plantHealth(g,a,all,"2026-12-06").inactive,0);
assert.equal(L.plantHealth(g,b,all,"2026-12-06").inactive,2);
assert(!L.act(g,b.id,"water",all,"2026-12-06",false));
assert(L.act(g,a.id,"water",all,"2026-12-06",false));
assert(!L.act(g,a.id,"water",all,"2026-12-06",false));
const before=L.plantHealth(g,legacy,all,"2026-12-06");
assert(L.linkPlant(g,legacy.id,"b","2026-12-06"));
assert.equal(legacy.linkedFrom,"2026-12-07");
assert.deepEqual(L.plantHealth(g,legacy,all,"2026-12-06"),before);
assert(!L.linkPlant(g,legacy.id,"a","2026-12-06"));
const saved=JSON.parse(JSON.stringify(g));
assert.deepEqual(saved.plants,g.plants);
const immutable=JSON.stringify(records);
L.reconcile(g,all,"2027-02-01");
assert.equal(JSON.stringify(records),immutable);
assert.equal(g.plants.length,3);
assert.equal(L.activePlants(g).length,0);
console.log("Orchard: two independent linked olives, legacy link preserves historical growth, care, loss and ledger isolation passed");
