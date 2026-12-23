// One connected Dar Ghiras world; original garden JSON and dhikr ledgers stay intact.
let orchardKind="home";
const World=Ghiras.world;
let orchardOverview=false,orchardApproachOnMount=false;
let orchardResetPose=false,orchardNeedsScroll=false,orchardMode="personal",orchardIndex=0,orchardSelected="",orchardScene=null,orchardEpoch=0,orchardPose=null,orchardModule=null,orchardActionUntil=0,orchardRefreshTimer=null,orchardAnimating=false,orchardImmersive=false,orchardRefreshPending=false,orchardReady=false;
let orchardQuality=(()=>{try{const q=localStorage.getItem("ghiras-olive-quality");if(["low","medium","high"].includes(q))return q;}catch{}return matchMedia("(max-width: 700px)").matches?"low":"medium"})();
const orchardSamples=[
 {id:"sample-0",species:"olive",level:4,health:100,previewName:"شجرة زيتون مثمرة",status:"healthy"},
 {id:"sample-1",species:"olive",level:4,health:76,previewName:"زيتونة تحتاج إلى العناية",status:"thirsty"},
 {id:"sample-2",species:"olive",level:3,health:100,previewName:"زيتونة نامية",status:"healthy"},
 {id:"sample-3",species:"olive",level:2,health:100,previewName:"غرسة صغيرة",status:"healthy"},
 {id:"sample-4",species:"olive",level:1,health:100,previewName:"برعم زيتون",status:"healthy"},
 {id:"sample-5",species:"olive",level:0,health:100,previewName:"بذرة زيتون",status:"healthy"}
];
let orchardLiveCache=null;
function allOrchardPlants(){const g=careState();if(!g)return [];if(page==="orchard"&&orchardLiveCache?.g===g&&orchardLiveCache.rev===g.revision&&orchardLiveCache.date===today())return orchardLiveCache.list;const list=Life.scenePlants(g,careActivity(),today());if(page==="orchard")orchardLiveCache={g,rev:g.revision,date:today(),list};return list;}
function orchardOlives(){return allOrchardPlants().filter(p=>p.species==="olive")}
function orchardWorld(){
 const live=orchardMode==="preview"?orchardSamples:allOrchardPlants();
 const history=orchardMode==="preview"?orchardSamples:(careState()?.plants||[]);
 return World.buildWorld(history,live);
}
function orchardGroupPlants(){return orchardPlants().filter(p=>Annual.orchardGroup(p.species)===orchardKind)}
function orchardListPlants(){return orchardGroupPlants().slice(orchardIndex*orchardPageSize(),(orchardIndex+1)*orchardPageSize());}
function ownedOrchardKinds(){return new Set((careState()?.plants||[]).map(p=>Annual.orchardGroup(p.species)));}
function orchardPageSize(){return annualRules().orchardSize}
// Photographic species references; actual growth is always the saved stage label.
function plantPhoto(kind){return "./assets/plants/"+(kind==="rare"?"cherry":Life.species[kind]?kind:"olive")+".webp";}
function plantThumbnail(p){return p.species==="olive"? "./assets/orchard/olive-stage-"+Math.max(0,Math.min(4,Number(p.level)||0))+".jpg":plantPhoto(p.species);}
function orchardCatalog(){
 const groups=Annual.groupPlants(allOrchardPlants()),opened=ownedOrchardKinds();
 return `<section class="card"><div class="row wrap"><div><h2>بساتين غِراسي</h2><p class="muted">كل ذكر رحلة نمو، وكل سنة غرسة جديدة.</p></div><div class="row wrap"><button class="primary" onclick="openOrchard('personal','home')">دخول عالم غِراس</button><button onclick="openOrchardPlant('','')">ازرعي غرسة مرتبطة</button></div></div><div class="orchard-catalog">${Object.entries(Annual.orchardNames).map(([kind,name])=>{const list=groups[kind]||[],attention=list.filter(p=>p.status!=="healthy").length,mature=list.filter(p=>p.completedOn).length;return `<article class="orchard-type-card ${opened.has(kind)?"":"locked"}"><img loading="lazy" decoding="async" src="${plantPhoto(kind)}" alt="${esc(name)}" width="300" height="300"><div><h3>${name}</h3><p>${opened.has(kind)?fmt(list.length)+" غرسات • "+fmt(mature)+" معمّرة"+(attention?" • "+fmt(attention)+" تحتاج العناية":""):"يفتح عند أول زراعة"}</p><button onclick="openOrchard('${opened.has(kind)?"personal":"preview"}','${kind}')" ${kind!=="olive"&&!opened.has(kind)?"disabled":""}>${opened.has(kind)?"دخول البستان":kind==="olive"?"معاينة البستان":"غير مفتوح"}</button></div></article>`}).join("")}</div></section>`;
}
function orchardName(p){return p.previewName||p.name||s.items.find(x=>x.id===p.planId)?.text||(p.planId?"ذكر محفوظ / مؤرشف":Life.species[p.species]?.name||"غرسة مستقلة");}
function orchardPlants(){return orchardMode==="preview"?orchardSamples:allOrchardPlants();}
function orchardReset(){
 orchardLiveCache=null; orchardKind="home";orchardOverview=false;orchardApproachOnMount=false;orchardMode="personal";orchardIndex=0;orchardSelected="";orchardPose=null;orchardNeedsScroll=false;orchardEpoch++; orchardActionUntil=0;orchardAnimating=false;orchardImmersive=false;orchardRefreshPending=false;orchardReady=false;document.body.classList.remove("orchard-immersive");clearTimeout(orchardRefreshTimer);if(orchardScene)orchardScene.dispose();orchardScene=null;
}
function orchardEntry(){
 const g=careState(),count=ownedOrchardKinds().size;
 return `<section class="card orchard-door"><div class="orchard-door-art"><img src="./assets/orchard/olive-cover.jpg" alt="بساتين غِراس" loading="lazy" decoding="async"></div><div><h2>دار غِراس</h2><p class="muted">${count?fmt(count)+" بساتين مفتوحة • عالمك المتصل":"دارك تنتظر أول غرسة."}</p><button class="primary" onclick="openOrchard('personal','home')">دخول عالم غِراس</button><button onclick="openOrchard('preview','olive')">معاينة بستان الزيتون</button><button onclick="openOrchardPlant()">ازرعي غرسة</button></div></section>`;
}
function openOrchard(mode="personal",kind="home"){
 if(orchardAnimating)return;
 if(page==="orchard"&&orchardMode===mode&&orchardScene&&orchardReady){orchardVisit(kind);return;}
 orchardImmersive=false;orchardOverview=false;orchardApproachOnMount=false;orchardMode=mode;
 orchardKind=mode==="preview"?"olive":kind;orchardSelected="";orchardIndex=0;orchardPose=null;orchardResetPose=true;orchardNeedsScroll=true;
 if(orchardKind!=="home")orchardSelected=orchardGroupPlants()[0]?.id||"";
 go("orchard");
}
const entitlementFor=(plan)=>Identity.plantEntitlement(careState(),plan,s.items);
const entitlementLabel={basic:"غرسة أساسية مجانية",renewal:"تجديد سنوي مجاني",replacement:"غرسة بديلة من المخزن"};
function freeLinkSummary(){
 const n=active().filter(x=>entitlementFor(x).mode==="basic").length;
 return n?`<div class="row wrap"><small>لديك ${fmt(n)} غرسات أساسية مجانية لم ترتبط بعد.</small><button class="small primary" onclick="openOrchardPlant('','')">ربط أذكاري بغرسات مجانية</button></div>`:"";
}
function openOrchardPlant(preselected="",kind="olive"){
 if(account&&(!s.gardenRemoteReady||s.gardenConflict)){sync();return toast("انتظري مزامنة الحديقة قبل الزراعة.");}
 const list=active().filter(x=>entitlementFor(x).mode);
 if(preselected&&!list.some(x=>x.id===preselected))return toast("هذا الذكر مرتبط بغرسة بالفعل. لا يتكرر الحق المجاني.");
 modal(`<form id="olivePlantForm"><h2>اختيار غرسة</h2><p>لكل ذكر شخصي غرسة أساسية مجانية من اختيارك، مستقلة عن بذور المكافآت.</p><label>الذكر المرتبط<select name="plan" required><option value="">اختاري ذكرًا شخصيًا</option>${list.map(x=>`<option value="${esc(x.id)}" ${x.id===preselected?"selected":""}>${esc(x.text)} · ${entitlementLabel[entitlementFor(x).mode]}</option>`).join("")}</select></label><label>نوع الغرسة<select name="kind" required></select></label><p id="plantMode" class="muted"></p><button type="submit" class="primary" disabled>ازرعي في البستان المناسب</button><button type="button" onclick="closeModal()">إلغاء</button><p role="status" id="plantStatus"></p></form>`);
 const f=$("olivePlantForm");
 function fill(){
  const plan=active().find(x=>x.id===f.elements.plan.value), mode=entitlementFor(plan).mode;
  const chosen=f.elements.kind.value||kind,g=careState();
  const available=Object.entries(Life.species).filter(([k])=>mode==="replacement"?g?.seeds[k]>0:!Rewards.rareSpecies.includes(k));
  f.elements.kind.innerHTML=available.map(([k,v])=>`<option value="${k}" ${chosen===k?"selected":""}>${v.name} · ${Annual.orchardNames[Annual.orchardGroup(k)]}</option>`).join("");
  $("plantMode").textContent=mode?entitlementLabel[mode]+(mode==="replacement"?" — تحتاجين بذرة إضافية بعد فقد الغرسة.":" — لن تُخصم أي بذرة من مخزنك."):"اختاري ذكرًا له حق متاح.";
  f.querySelector("button[type=submit]").disabled=!mode||!available.length;
 }
 f.elements.plan.onchange=fill;fill();
 f.onsubmit=e=>{
  e.preventDefault();const id=f.elements.plan.value,chosen=f.elements.kind.value,plan=active().find(x=>x.id===id);
  if(!plan||!Life.species[chosen])return $("plantStatus").textContent="اختاري ذكرًا ونباتًا من القائمة.";
  const created=!careState(),garden=careState()||Life.createGarden(today(),rewardPolicy()),newId=uid();
  if(!Life.plant(garden,chosen,careActivity(),today(),newId,rewardPolicy(),id,annualRules(),{plan,plans:s.items}))return $("plantStatus").textContent="الغرسة غير متاحة؛ تحققي من الاستحقاق والبذور.";
  if(created)s.gardenCare=garden;
  gardenChanged();closeModal();openOwnedOlive(newId);toast("زُرعت غرسة في "+Annual.orchardNames[Annual.orchardGroup(chosen)]);
 };
}
function orchardLink(id){
 const p=allOrchardPlants().find(x=>x.id===id);if(!p||p.planId||p.source==="reward")return;
 if(account&&(!s.gardenRemoteReady||s.gardenConflict))return toast("انتظري مزامنة الحديقة.");
 modal(`<form id="oliveLinkForm"><h2>ربط غرسة موجودة بذكر</h2><p>يبقى نمو الغرسة السابق محفوظًا. الربط يحتسب كالغرسة الأساسية للذكر ويبدأ غدًا.</p><label>الذكر<select required name="plan"><option value="">اختاري ذكرًا</option>${active().filter(x=>entitlementFor(x).mode==="basic").map(x=>`<option value="${esc(x.id)}">${esc(x.text)}</option>`).join("")}</select></label><button type="submit" class="primary">حفظ الربط</button><button type="button" onclick="closeModal()">إلغاء</button></form>`);
 $("oliveLinkForm").onsubmit=e=>{e.preventDefault();const plan=active().find(x=>x.id===e.target.plan.value);if(plan&&Life.linkPlant(careState(),id,plan.id,today(),{plan,plans:s.items})){gardenChanged();closeModal();render();toast("تم حفظ الربط، ويبدأ أثره غدًا.");}else toast("لا يوجد استحقاق متاح لهذا الذكر.");};
}
// One HUD for every orchard, with only the selected plant summary in the scene.
const orchardIcons={
 water:'<path d="M12 3C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-12Z"/><path d="M8 16c0 2 1 3 3 3"/>',
 fertilize:'<path d="M5 20h14M12 20v-8m0 2C6 14 4 10 4 5c6 0 8 4 8 8m0-4c0-4 3-6 8-6 0 5-3 8-8 8"/><path d="M5 17h2m10 0h2"/>',
 harvest:'<path d="M4 10h16l-2 10H6L4 10ZM8 10l4-6 4 6M9 13l1 4m5-4-1 4"/>',
 rescue:'<path d="M12 21S3 15 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12Z"/><path d="M9 12h6m-3-3v6"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/>',
 eye:'<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
 eyeOff:'<path d="m3 3 18 18M10 6c.6-.1 1.3-.2 2-.2 6 0 10 6.2 10 6.2a16 16 0 0 1-3.1 3.4M6 7.5A16 16 0 0 0 2 12s4 6 10 6c1.5 0 2.8-.4 4-1"/>',
};
function orchardIcon(kind){return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${orchardIcons[kind]}</svg>`;}
const orchardActions=[["water","ري"],["fertilize","تسميد"],["harvest","حصاد"],["rescue","إنقاذ"]];
function worldNavigation(){
 const world=orchardWorld();
 return `<div class="world-nav" aria-label="الانتقال داخل عالم غِراس"><button type="button" class="${orchardKind==="home"?"selected":""}" onclick="orchardVisit('home')">دار غِراس</button>${world.groups.map(g=>`<button type="button" data-world-kind="${g.kind}" class="${orchardKind===g.kind?"selected":""}" onclick="orchardVisit('${g.kind}')">${esc(g.name)} <small>${fmt(g.live)}</small></button>`).join("")}</div>`;
}
function worldPlantList(){
 const all=orchardGroupPlants(),list=orchardListPlants();
 if(orchardKind==="home")return '<p class="muted world-empty">اختاري بستانًا من الممرات أو القائمة، أو ازرعي غرسة جديدة.</p>';
 if(!all.length)return '<p class="muted world-empty">مساحة هذا البستان محفوظة. ازرعي غرسة جديدة عندما ترغبين.</p>';
 return `<div class="orchard-plants row wrap">${list.map(p=>`<button data-olive-id="${esc(p.id)}" class="${orchardSelected===p.id?"selected":""}" onclick="orchardChoose('${esc(p.id)}',true)"><img class="orchard-plant-photo" src="${plantThumbnail(p)}" alt="" width="60" height="60" loading="lazy"><span>${esc(orchardName(p))}</span><small>${p.label||Life.stages[p.level]} · ${Math.round(p.health)}%</small></button>`).join("")}</div>
 ${all.length>orchardPageSize()?`<div class="row world-pages"><button onclick="orchardPlot(-1)" ${orchardIndex===0?"disabled":""}>السابق</button><small>الغرسات ${orchardIndex+1} / ${Math.ceil(all.length/orchardPageSize())}</small><button onclick="orchardPlot(1)" ${(orchardIndex+1)*orchardPageSize()>=all.length?"disabled":""}>التالي</button></div>`:""}`;
}
function orchardPage(){
 const world=orchardWorld(),preview=orchardMode==="preview";
 if(orchardKind!=="home"&&!world.groups.some(g=>g.kind===orchardKind))orchardKind="home";
 if(!orchardPlants().some(p=>p.id===orchardSelected))orchardSelected="";
 const name=Annual.orchardNames[orchardKind]||"دار غِراس";
 return `<section class="card orchard-header"><div class="row wrap"><div><h2>عالم غِراس</h2><p class="muted">${preview?"معاينة لا تغيّر بياناتك":fmt(world.groups.length)+" بساتين متصلة • "+fmt(orchardPlants().length)+" غرسات حية"}</p></div><button class="ghost" onclick="go('care')">رجوع للبساتين</button></div><div class="row wrap"><button class="${preview?"ghost":"primary"}" onclick="openOrchard('personal','home')">عالمي</button><button class="${preview?"primary":"ghost"}" onclick="openOrchard('preview','olive')">معاينة النمو</button><button onclick="openOrchardPlant('','${orchardKind==="rare"||orchardKind==="home"?"":orchardKind}')">زراعة غرسة</button><label class="orchard-quality">الجودة <select id="orchardQuality" onchange="changeOrchardQuality(this.value)"><option value="low" ${orchardQuality==="low"?"selected":""}>منخفضة</option><option value="medium" ${orchardQuality==="medium"?"selected":""}>متوسطة</option><option value="high" ${orchardQuality==="high"?"selected":""}>عالية</option></select></label></div><div id="worldNav">${worldNavigation()}</div></section>
 <section class="card orchard-viewport-card"><div id="orchardViewport" class="orchard-viewport${orchardImmersive?" immersive":""}"><div id="orchardCanvas" class="orchard-canvas"><p class="orchard-loading">جاري تحميل العالم…</p></div>
 <div class="orchard-hud" id="orchardHUD"><div id="worldRegion" class="world-region">${esc(name)}</div><div id="orchardDetail" class="orchard-overlay">${orchardDetail()}</div>
 <div class="orchard-movement" aria-label="أدوات التجول"><button type="button" aria-label="تقدّمي" onclick="orchardWalk('step',1)">↑</button><div><button aria-label="استديري يسارًا" onclick="orchardWalk('turn',-1)">↶</button><button aria-label="ارجعي" onclick="orchardWalk('step',-1)">↓</button><button aria-label="استديري يمينًا" onclick="orchardWalk('turn',1)">↷</button></div></div>
 <div class="orchard-view-tools"><button id="worldOverviewBtn" onclick="orchardWalk('overhead')">${orchardOverview?"التجول":"إطلالة العالم"}</button><button onclick="orchardVisit('home')">الدار</button><button class="orchard-hide-hud" onclick="toggleOrchardImmersive()" aria-label="إخفاء الواجهة">${orchardIcon("eyeOff")}</button></div></div>
 <button class="orchard-restore-hud" id="orchardRestore" onclick="toggleOrchardImmersive()" aria-label="إظهار الواجهة" title="إظهار الواجهة" ${orchardImmersive?"":"hidden"}>${orchardIcon("eye")}</button></div>
 <div id="orchardLoadStatus" class="muted small-text" role="status">تحميل العالم تدريجيًا…</div><div id="worldPlants">${worldPlantList()}</div></section>
 <section class="card orchard-foot"><p>تجوّلي عبر الممرات الحجرية أو اختاري بستانًا من الإطلالة العلوية. الغرسات مرتبطة بأذكارك الشخصية وليست مقياسًا للأجر.</p><button onclick="go('treasures')">مخزن كنوز غِراسي</button><button onclick="go('memories')">حديقة الذكريات</button></section>`;
}
function updateWorldHUD(){
 if($("worldNav"))$("worldNav").innerHTML=worldNavigation();
 if($("worldPlants"))$("worldPlants").innerHTML=worldPlantList();
 if($("worldRegion"))$("worldRegion").textContent=orchardOverview?"إطلالة العالم":Annual.orchardNames[orchardKind]||"دار غِراس";
 if($("worldOverviewBtn"))$("worldOverviewBtn").textContent=orchardOverview?"التجول":"إطلالة العالم";
 if($("orchardDetail"))$("orchardDetail").innerHTML=orchardDetail();
}
function orchardVisit(kind){
 if(orchardAnimating||!orchardReady)return;
 if(kind!=="home"&&!orchardWorld().groups.some(g=>g.kind===kind))return;
 orchardKind=kind;orchardIndex=0;orchardSelected="";orchardOverview=false;
 orchardScene?.travel(kind==="home"?null:kind);
 const first=orchardGroupPlants()[0];if(first){orchardSelected=first.id;orchardScene?.select(first.id,false);}
 updateWorldHUD();focusOrchardViewport();
 
}
function orchardEntered(kind){
 if(!kind||kind===orchardKind||orchardAnimating)return;
 orchardKind=kind;orchardIndex=0;orchardSelected="";orchardScene?.select(null,false);updateWorldHUD();
}
function orchardCareState(p){
 const preview=orchardMode==="preview", a=p.completedOn?careActivity():Life.plantActivity(p,careActivity()),hasActivity=!!a[today()];
 const plan=s.items.find(x=>x.id===p.planId),goalDone=!p.completedOn&&p.planId&&plan?total(record(plan.id))>=target(plan):daily(today()).done;
 const rules=Rewards.rulesFor(p),decay=p.annual&&!p.annual.companion?Annual.annualPolicy(p.annual.rules).decay:rules.decay;
 const allow={water:preview||hasActivity&&p.watered!==today(),fertilize:preview||hasActivity&&goalDone&&p.fertilized!==today(),harvest:(preview||hasActivity&&goalDone)&&p.level===4&&p.harvested!==today()&&(!p.harvested||day(today())-day(p.harvested)>=rules.harvestInterval),rescue:preview||hasActivity&&Life.plantHealth(careState(),p,careActivity(),shift(today(),-1)).inactive>=decay[1]&&p.rescued!==today()};
 return {preview,hasActivity,plan,goalDone,allow};
}
function orchardDetail(){
 const p=orchardPlants().find(p=>p.id===orchardSelected);if(!p)return "";
 const {allow,preview}=orchardCareState(p),health=Math.round(p.health);
 return `<div class="orchard-summary"><span class="orchard-summary-name">${esc(p.previewName||p.name||Life.species[p.species].name)}</span><span class="orchard-health" aria-label="صحة الغرسة ${health}%">${health}%</span><button type="button" class="orchard-info" onclick="openOrchardInfo()" aria-label="معلومات الغرسة">${orchardIcon("info")}</button></div>
 <div class="orchard-action-rail" aria-label="العناية بالغرسة">${orchardActions.map(([id,name])=>`<button class="orchard-action" type="button" aria-label="${name}" title="${name}" onclick="orchardCareAction('${id}')" ${allow[id]&&orchardReady&&!orchardOverview&&orchardScene?.canAct?.(p.id)?"":"disabled"}>${orchardIcon(id)}<span>${name}</span></button>`).join("")}</div>`;
}
function openOrchardInfo(){
 if(orchardAnimating)return;
 const p=orchardPlants().find(p=>p.id===orchardSelected);if(!p)return;
 const {preview,hasActivity,plan}=orchardCareState(p);
 modal(`<div class="row"><h2>معلومات الغرسة</h2><button aria-label="إغلاق المعلومات" onclick="closeModal()">×</button></div><div class="orchard-detail-top"><div><b>${esc(orchardName(p))}</b><small>${p.label||Life.stages[p.level]} • ${healthNames[p.status]||"بخير"}</small></div><b>${Math.round(p.health)}%</b></div>${bar(p.health)}
 <div class="plant-record"><dl><dt>النبات</dt><dd>${esc(Life.species[p.species].name)}</dd>${preview?"":`<dt>الذكر</dt><dd>${esc(plan?.text||(p.source==="reward"?"غرسة مكافأة مستقلة":"ذكر محفوظ"))}</dd><dt>مصدر الغرسة</dt><dd>${esc(entitlementLabel[p.source]||(p.source==="reward"?"بذرة مكافأة":"غرسة سابقة"))}</dd><dt>تاريخ الزراعة</dt><dd>${esc(p.planted)}</dd><dt>العمر</dt><dd>${Annual.ageDays(p.planted,today())} يوم</dd><dt>الحصاد</dt><dd>${p.harvestCount||0} مواسم</dd>${p.progress?`<dt>التقدم</dt><dd>${p.progress.earnedDays.toFixed(2)} / ${Annual.annualPolicy(p.annual.rules).duration} يوم إنجاز</dd><dt>أيام الذكر</dt><dd>${fmt(p.progress.days)}</dd><dt>أذكار الدورة</dt><dd>${fmt(p.progress.count)}</dd>`:""}${p.completedOn?`<dt>اكتمال الدورة</dt><dd>${esc(p.completedOn)}</dd>`:""}`}</dl>${p.progress?bar(p.progress.pct):""}</div>
 ${preview?"<p class='muted'>معاينة لا تغيّر بياناتك.</p>":`${!hasActivity?"<p class='muted'>سجّلي الذكر المرتبط أولًا لتتاح العناية.</p>":""}${!p.planId&&p.source!=="reward"?`<button onclick="orchardLink('${esc(p.id)}')">ربط بذكر شخصي</button>`:""}<button onclick="renameOrchardPlant()">تسمية الغرسة</button>${p.completedOn&&plan&&entitlementFor(plan).mode==="renewal"?`<button class="primary" onclick="openOrchardPlant('${esc(p.planId)}','${p.species}')">زراعة دورة جديدة</button>`:""}`}`);
}
function toggleOrchardImmersive(force){
 const viewport=$("orchardViewport");if(!viewport||orchardAnimating)return;
 orchardImmersive=typeof force==="boolean"?force:!orchardImmersive;
 viewport.classList.toggle("immersive",orchardImmersive);
 document.body.classList.toggle("orchard-immersive",orchardImmersive);
 $("orchardHUD").inert=orchardImmersive;$("orchardRestore").hidden=!orchardImmersive;
 if(orchardImmersive)$("orchardRestore").focus({preventScroll:true});else viewport.querySelector(".orchard-hide-hud")?.focus({preventScroll:true});
}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&orchardImmersive&&!$("modal").open)toggleOrchardImmersive(false);});
function focusOrchardViewport(){if(matchMedia("(max-width: 660px)").matches)document.querySelector(".orchard-viewport")?.scrollIntoView({block:"center",behavior:"instant"});}
function orchardChoose(id,approach=false){
 if(orchardAnimating)return;const p=orchardPlants().find(p=>p.id===id);if(!p)return;
 const kind=Annual.orchardGroup(p.species);orchardKind=kind;orchardSelected=id;
 orchardIndex=Math.floor(orchardGroupPlants().findIndex(x=>x.id===id)/orchardPageSize());
 if(approach)orchardOverview=false;
 orchardScene?.select(id,approach);if(approach)focusOrchardViewport();updateWorldHUD();
}
function orchardCareAction(kind){
 if(orchardAnimating||!orchardReady||!orchardScene)return;
 const p=orchardPlants().find(x=>x.id===orchardSelected);if(!p||!orchardCareState(p).allow[kind]||!orchardScene.canAct?.(p.id)||orchardOverview)return;
 const preview=orchardMode==="preview",scene=orchardScene,state=s,epoch=orchardEpoch;
 const plan=s.items.find(x=>x.id===p.planId),done=!p.completedOn&&p.planId&&plan?total(record(plan.id))>=target(plan):daily(today()).done;
 if(!preview&&account&&(!s.gardenRemoteReady||s.gardenConflict))return toast("انتظري مزامنة الحديقة قبل العناية.");
 if(!preview&&!Life.act(careState(),p.id,kind,careActivity(),today(),done))return toast("أكملي شروط العناية أولًا.");
 if(!preview)gardenChanged();
 focusOrchardViewport();orchardAnimating=true;orchardActionUntil=Date.now()+3200;
 const viewport=$("orchardViewport"),hud=$("orchardHUD");
 viewport.classList.add("performing");hud.inert=true;viewport.setAttribute("aria-busy","true");document.activeElement?.blur();
 // Do not remount the world until the actual rendered animation has ended.
 const finish=()=>{
  if(epoch!==orchardEpoch||state!==s||scene!==orchardScene)return;
  orchardAnimating=false;orchardActionUntil=0;viewport.classList.remove("performing");hud.inert=orchardImmersive;viewport.removeAttribute("aria-busy");
  if($("orchardDetail"))$("orchardDetail").innerHTML=orchardDetail();
  if(!preview)toast({water:"تم ري الغرسة",fertilize:"تم التسميد",harvest:"تم الحصاد وإضافة البذور",rescue:"تم إنقاذ الغرسة"}[kind]);
  if(orchardRefreshPending){orchardRefreshPending=false;requestOrchardRefresh();}
 };
 try{
  const started=scene.action(kind,p.id,{onComplete:finish,onMoment:()=>{if(kind==="harvest"&&!preview&&scene===orchardScene&&state===s)void captureOrchardPhoto(scene,[p],"harvest");}});
  if(!started)finish();
 }catch{finish();}
}
function orchardWalk(cmd,value=1){if(!orchardAnimating)orchardScene?.walk(cmd,value);}
function orchardPlot(delta){if(orchardAnimating)return;orchardIndex=Math.max(0,Math.min(Math.ceil(orchardGroupPlants().length/orchardPageSize())-1,orchardIndex+delta));orchardSelected="";orchardScene?.select(null,false);updateWorldHUD();}
function changeOrchardQuality(q){if(orchardAnimating){if($("orchardQuality"))$("orchardQuality").value=orchardQuality;return;}if(!["low","medium","high"].includes(q))return;orchardQuality=q;try{localStorage.setItem("ghiras-olive-quality",q);}catch{}render();}
function unmountOrchard(){
 orchardLiveCache=null;orchardEpoch++;orchardReady=false;orchardAnimating=false;orchardActionUntil=0;orchardRefreshPending=false;clearTimeout(orchardRefreshTimer);if(page!=="orchard")orchardImmersive=false;document.body.classList.toggle("orchard-immersive",page==="orchard"&&orchardImmersive);if(orchardScene){if(!orchardResetPose)orchardPose=orchardScene.pose();orchardScene.dispose();orchardScene=null;}orchardResetPose=false;
}
function requestOrchardRefresh(){
 if(orchardAnimating){orchardRefreshPending=true;return;}clearTimeout(orchardRefreshTimer);orchardRefreshTimer=setTimeout(()=>{if(page==="orchard"&&!$("modal").open){if(orchardAnimating)orchardRefreshPending=true;else render();}},100);
}
// When a browser cannot initialize WebGL, keep plant care available through
// a clearly labeled photographic fallback. No simulated snapshot enters memories.
function worldMapMarkup(world){
 const b=world.bounds,w=b.maxX-b.minX,d=b.maxZ-b.minZ,px=x=>((x-b.minX)/w*100),pz=z=>((z-b.minZ)/d*100);
 const pos=(x,z)=>`left:${px(x)}%;top:${pz(z)}%`;
 const rect=(x,z,a,c)=>`${pos(x,z)};width:${a/w*100}%;height:${c/d*100}%`;
 return `<div class="world-map" style="aspect-ratio:${w}/${d}" aria-label="خريطة مواقع عالم غِراس المحفوظة">
 ${world.plots.map(p=>`<span class="world-map-plot" style="${rect(p.x,p.z,p.width-.3,p.depth-.4)}"></span>`).join("")}
 ${world.paths.map(p=>`<span class="world-map-path" style="${rect((p.x1+p.x2)/2,(p.z1+p.z2)/2,Math.abs(p.x2-p.x1)+p.width,Math.abs(p.z2-p.z1)+p.width)}"></span>`).join("")}
 ${world.positions.filter(p=>p.plant).map(p=>`<button class="world-map-tree" data-world-plant="${esc(p.id)}" data-x="${p.x}" data-z="${p.z}" style="${pos(p.x,p.z)};--tree:${esc(p.plant.color||"#69905d")}" aria-label="${esc(orchardName(p.plant))}" onclick="orchardChoose('${esc(p.id)}',true)"></button>`).join("")}
 <button class="world-map-house" style="${pos(0,0)}" onclick="orchardVisit('home')">دار غِراس</button>
 ${world.groups.map(g=>`<button class="world-map-label" data-map-kind="${g.kind}" data-x="${g.gate.x}" data-z="${g.gate.z}" style="${pos(g.plots[0].x,g.z-6)}" onclick="orchardVisit('${g.kind}')">${esc(g.name)}</button>`).join("")}
 </div>`;
}
function mountOrchardFallback(host,world,status){
 if(orchardScene){orchardScene.dispose();orchardScene=null;}
 orchardReady=true;host.innerHTML=`<div class="orchard-fallback world-fallback"><div id="worldFallbackMap" class="world-map-wrap">${worldMapMarkup(world)}</div><img hidden alt="" class="orchard-fallback-photo"><div class="orchard-fallback-effect" aria-hidden="true"></div><button hidden class="world-back-map" type="button" onclick="orchardWalk('overhead')">خريطة العالم</button></div>`;
 const view=host.firstElementChild,img=view.querySelector("img"),fx=view.querySelector(".orchard-fallback-effect"),map=view.querySelector(".world-map-wrap"),back=view.querySelector(".world-back-map");let timer=0,busy=false,disposed=false,current=null,mapOpen=true;
 function showMap(on){mapOpen=on||!current;map.hidden=!mapOpen;img.hidden=mapOpen;back.hidden=mapOpen;orchardOverview=mapOpen;updateWorldHUD();}
 const select=(id,approach=false)=>{current=world.slots.get(id)?.plant||null;if(disposed)return;if(current){img.src=plantThumbnail(current);img.alt=Life.species[current.species].name+" — صورة مرجعية";if(approach||!mapOpen)showMap(false);}else showMap(true);};
 const api={select,travel(kind){current=null;showMap(true);},walk(cmd){if(cmd==="overhead")showMap(!mapOpen);},canAct:id=>!mapOpen&&current?.id===id,snapshot:()=>Promise.resolve(null),pose:()=>null,action(kind,id,callbacks={}){
  if(busy||disposed||!api.canAct(id))return false;busy=true;view.dataset.effect=kind;fx.replaceChildren();for(let n=0;n<18;n++){const dot=document.createElement("i");dot.style.setProperty("--i",n);dot.style.setProperty("--spread",((n*37)%100)+"%");fx.append(dot);}
  timer=setTimeout(()=>{if(disposed)return;busy=false;delete view.dataset.effect;fx.replaceChildren();callbacks.onComplete?.();},2350);return true;
 },dispose(){disposed=true;clearTimeout(timer);host.replaceChildren();}};
 orchardScene=api;select(orchardSelected,orchardKind!=="home");if(!current)showMap(true);else updateWorldHUD();
 status.textContent="خريطة تفاعلية بديلة • WebGL غير متاح في هذا المتصفح؛ مواقع الغرسات والعناية محفوظة.";
 const viewport=$("orchardViewport");viewport.classList.add("fallback-view","world-fallback-active");viewport.querySelectorAll(".orchard-movement button").forEach(b=>b.disabled=true);
 if(orchardNeedsScroll){orchardNeedsScroll=false;focusOrchardViewport();}
}
async function mountOrchard(){
 const host=$("orchardCanvas");if(!host)return;
 if(orchardImmersive)$("orchardHUD").inert=true;const epoch=++orchardEpoch,status=$("orchardLoadStatus"),raw=orchardWorld();
 // Preserve saved slots; pass rendered plant metadata without mutating ledger.
 const world=World.buildWorld(raw.positions.map(p=>({id:p.id,species:p.species})),orchardPlants().map(p=>({...p,displayName:orchardName(p)})));
 try{
  orchardModule??=import(new URL("dist/orchard-scene.js",document.baseURI).href);const module=await orchardModule;if(epoch!==orchardEpoch||!host.isConnected)return;
  const scene=await module.createOrchard(host,{quality:orchardQuality,orchardName:"عالم غِراس",world,initialKind:orchardKind==="home"?null:orchardKind,today:today(),night:night(),season:season(),pose:orchardPose,onSelect:(id,approach)=>orchardChoose(id,approach),onVisit:kind=>orchardVisit(kind),onRegion:orchardEntered,onOverview:on=>{if(orchardOverview!==on){orchardOverview=on;updateWorldHUD();}},onDetailed:id=>{if(epoch===orchardEpoch&&id===orchardSelected&&$("orchardDetail"))$("orchardDetail").innerHTML=orchardDetail();},onAssetIssue:()=>{if(epoch===orchardEpoch)status.textContent="بعض التفاصيل لم تُحمّل بعد؛ جرّبي الجودة المنخفضة."},onContextLost:()=>{if(epoch!==orchardEpoch)return;orchardAnimating=false;mountOrchardFallback(host,world,status);}});
  if(epoch!==orchardEpoch||!host.isConnected){scene.dispose();return;}
  orchardScene=scene;await scene.ready;if(epoch!==orchardEpoch||!host.isConnected)return;
  orchardReady=true;status.textContent="عالم غِراس جاهز للتجول.";
  if(orchardSelected)scene.select(orchardSelected,orchardApproachOnMount);
  orchardApproachOnMount=false;updateWorldHUD();if(orchardNeedsScroll){orchardNeedsScroll=false;focusOrchardViewport();}
  if(orchardMode==="personal"&&orchardSelected&&!orchardOverview){const p=orchardPlants().find(p=>p.id===orchardSelected);if(p)void captureOrchardPhoto(scene,[p]);}
 }catch{if(epoch===orchardEpoch)mountOrchardFallback(host,world,status);}
}
function orchardLinkedThumbnail(planId,plants=allOrchardPlants()){
 const plan=s.items.find(x=>x.id===planId),mode=entitlementFor(plan).mode,list=plants.filter(p=>p.planId===planId),p=list.find(x=>!x.completedOn&&!x.annual?.companion)||list.at(-1);
 if(!p)return mode?`<button class="small ghost" onclick="openOrchardPlant('${esc(planId)}','')">${entitlementLabel[mode]}</button>`:"<small>سبق ربط هذا الذكر بغرسة محفوظة.</small>";
 return `<div class="linked-orchard"><button class="small olive-thumb" onclick="openOwnedOlive('${esc(p.id)}')"><img alt="${esc(Life.species[p.species].name)}" loading="lazy" decoding="async" width="60" height="60" src="${plantThumbnail(p)}"><span>${Life.species[p.species].name} · ${p.label||Life.stages[p.level]}<small>${Annual.orchardNames[Annual.orchardGroup(p.species)]} • ${Annual.ageDays(p.planted,today())} يوم</small>${p.progress?`<small>${p.progress.earnedDays.toFixed(2)} من ${Annual.annualPolicy(p.annual.rules).duration} يوم إنجاز</small>`:""}</span></button>${mode==="renewal"?`<button class="small primary" onclick="openOrchardPlant('${esc(planId)}','${p.species}')">ازرعي دورة جديدة</button>`:""}${list.filter(x=>x.completedOn).length?`<small>${fmt(list.filter(x=>x.completedOn).length)} غرسات معمّرة محفوظة</small>`:""}</div>`;
}
function openPlanOlive(planId){const list=allOrchardPlants().filter(p=>p.planId===planId),p=list.find(x=>!x.completedOn)||list.at(-1);if(p)openOwnedOlive(p.id);}
function openOwnedOlive(id){
 if(orchardAnimating)return;const p=allOrchardPlants().find(x=>x.id===id);if(!p)return;
 orchardImmersive=false;orchardOverview=false;orchardKind=Annual.orchardGroup(p.species);orchardMode="personal";orchardIndex=Math.floor(orchardGroupPlants().findIndex(x=>x.id===id)/orchardPageSize());orchardSelected=id;orchardPose=null;orchardApproachOnMount=true;orchardResetPose=true;orchardNeedsScroll=true;go("orchard");
}
function renameOrchardPlant(){
 const p=careState()?.plants.find(x=>x.id===orchardSelected);if(!p)return;
 modal(`<form id="plantNameForm"><h2>اسم الغرسة</h2><label>اسم خاص<input name="name" maxlength="60" required value="${esc(p.name||orchardName(p))}"></label><button class="primary">حفظ</button><button type="button" onclick="closeModal()">إلغاء</button></form>`);
 $("plantNameForm").onsubmit=e=>{e.preventDefault();const value=e.target.elements.name.value.trim().slice(0,60);if(!value)return;p.name=value;careState().revision++;gardenChanged();closeModal();render();};
}
// Actual WebGL photographs, not stock images or simulated old dates.
// Keep JPEGs outside the account JSON and private to this device / profile.
const orchardPhotoUrls=new Set();
function openPhotoDB(){return new Promise((resolve,reject)=>{
 const req=indexedDB.open("ghiras-orchard-photos",1);
 req.onupgradeneeded=()=>{const store=req.result.createObjectStore("photos",{keyPath:"id"});store.createIndex("ownerYear","ownerYear");};
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
});}
function photoRequest(req){return new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);});}
async function captureOrchardPhoto(scene,plants,event="visit"){
 if(!scene||!plants.length||orchardMode!=="personal")return;
 const owner=storageKey(),state=s,date=today(),year=date.slice(0,4),month=date.slice(0,7),monthKey=owner+"|month|"+month+"|"+(orchardKind==="olive"?"":orchardKind+"|")+orchardIndex;
 const milestones=plants.filter(p=>p.annual&&!p.annual.companion).map(p=>({id:owner+"|plant|"+p.id+"|"+(event==="harvest"?"first-harvest":"stage-"+p.stage),label:event==="harvest"?"أول حصاد":p.label||"مرحلة نمو"}));
 const keys=[{id:monthKey,label:"زيارة البستان"},...milestones];
 let database;
 try{
  database=await openPhotoDB();const lookup=database.transaction("photos").objectStore("photos");
  const exists=await Promise.all(keys.map(k=>photoRequest(lookup.getKey(k.id))));
  const missing=keys.filter((_,i)=>!exists[i]);if(!missing.length||state!==s||orchardScene!==scene)return;
  const image=await scene.snapshot();if(!image||state!==s||orchardScene!==scene)return;
  // One JPEG per visited space/date, with combined milestone tags.
  const tx=database.transaction("photos","readwrite"),store=tx.objectStore("photos");
  for(const k of missing)store.put({...k,date,ownerYear:owner+"|"+year,photo:image});
  await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onerror=fail;tx.onabort=fail;});
 }catch{}finally{database?.close();}
}
async function renderOrchardPhotos(){
 for(const url of orchardPhotoUrls)URL.revokeObjectURL(url);orchardPhotoUrls.clear();
 const host=$("orchardPhotoAlbum");if(!host)return;
 const owner=storageKey(),year=(albumKey||today()).slice(0,4),period=albumKey;let database;
 try{
  database=await openPhotoDB();const all=await photoRequest(database.transaction("photos").objectStore("photos").index("ownerYear").getAll(owner+"|"+year));
  if(!host.isConnected||owner!==storageKey())return;
  const seen=new Set(),rows=all.filter(p=>gardenAlbum==="year"||p.date.startsWith(period)).sort((a,b)=>a.date.localeCompare(b.date)).filter(p=>{const key=p.date+"|"+p.photo.size;if(seen.has(key))return false;seen.add(key);return true;});
  if(!rows.length){host.textContent="لم تُلتقط صور فعلية لهذه الفترة بعد. زوري بستانك لالتقاط أول صورة.";return;}
  host.innerHTML='<div class="memory-grid"></div>';const grid=host.firstElementChild;
  for(const p of rows.slice(-24)){const url=URL.createObjectURL(p.photo);orchardPhotoUrls.add(url);const el=document.createElement("article"),img=document.createElement("img"),label=document.createElement("p"),button=document.createElement("button");img.src=url;img.alt="لقطة فعلية للبستان";img.loading="lazy";img.style.cssText="width:100%;border-radius:10px;aspect-ratio:4/3;object-fit:cover";label.textContent=p.date+" · "+p.label;button.textContent="حفظ الصورة";button.onclick=()=>download(p.photo,"ghiras-orchard-"+p.date+".jpg");el.append(img,label,button);grid.append(el);}
 }catch{if(host.isConnected)host.textContent="تعذّر الوصول إلى الصور المحلية في هذا المتصفح.";}finally{database?.close();}
}
