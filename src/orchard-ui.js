// Bستان الزيتون prototype. Existing garden JSON remains version 1.
// Only owned active olives are grouped; the historical symbolic garden stays intact.
let orchardKind="olive";
let orchardResetPose=false,orchardNeedsScroll=false,orchardMode="personal",orchardIndex=0,orchardSelected="",orchardScene=null,orchardEpoch=0,orchardPose=null,orchardModule=null,orchardActionUntil=0,orchardRefreshTimer=null;
let orchardQuality=(()=>{try{const q=localStorage.getItem("ghiras-olive-quality");if(["low","medium","high"].includes(q))return q;}catch{}return matchMedia("(max-width: 700px)").matches?"low":"medium"})();
const orchardSamples=[
 {id:"sample-0",species:"olive",level:4,health:100,previewName:"شجرة زيتون مثمرة",status:"healthy"},
 {id:"sample-1",species:"olive",level:4,health:76,previewName:"زيتونة تحتاج إلى العناية",status:"thirsty"},
 {id:"sample-2",species:"olive",level:3,health:100,previewName:"زيتونة نامية",status:"healthy"},
 {id:"sample-3",species:"olive",level:2,health:100,previewName:"غرسة صغيرة",status:"healthy"},
 {id:"sample-4",species:"olive",level:1,health:100,previewName:"برعم زيتون",status:"healthy"},
 {id:"sample-5",species:"olive",level:0,health:100,previewName:"بذرة زيتون",status:"healthy"}
];
function allOrchardPlants(){const g=careState();return g?Life.scenePlants(g,careActivity(),today()):[]}
function orchardOlives(){return allOrchardPlants().filter(p=>p.species==="olive")}
function orchardGroupPlants(){return allOrchardPlants().filter(p=>Annual.orchardGroup(p.species)===orchardKind)}
function orchardPageSize(){return annualRules().orchardSize}
// Photographic species references; actual growth is always the saved stage label.
function plantPhoto(kind){return "./assets/plants/"+(kind==="rare"?"cherry":Life.species[kind]?kind:"olive")+".webp";}
function plantThumbnail(p){return p.species==="olive"? "./assets/orchard/olive-stage-"+Math.max(0,Math.min(4,Number(p.level)||0))+".jpg":plantPhoto(p.species);}
function orchardCatalog(){
 const groups=Annual.groupPlants(allOrchardPlants());
 return `<section class="card"><div class="row wrap"><div><h2>بساتين غِراسي</h2><p class="muted">كل ذكر رحلة نمو، وكل سنة غرسة جديدة.</p></div><button class="primary" onclick="openOrchardPlant('','')">ازرعي غرسة مرتبطة</button></div><div class="orchard-catalog">${Object.entries(Annual.orchardNames).map(([kind,name])=>{const list=groups[kind]||[],attention=list.filter(p=>p.status!=="healthy").length,mature=list.filter(p=>p.completedOn).length;return `<article class="orchard-type-card ${list.length?"":"locked"}"><img loading="lazy" decoding="async" src="${plantPhoto(kind)}" alt="${esc(name)}" width="300" height="300"><div><h3>${name}</h3><p>${list.length?fmt(list.length)+" غرسات • "+fmt(mature)+" معمّرة"+(attention?" • "+fmt(attention)+" تحتاج العناية":""):"يفتح عند أول زراعة"}</p><button onclick="openOrchard('${list.length?"personal":"preview"}','${kind}')" ${kind!=="olive"&&!list.length?"disabled":""}>${list.length?"دخول البستان":kind==="olive"?"معاينة البستان":"غير مفتوح"}</button></div></article>`}).join("")}</div></section>`;
}
function orchardName(p){return p.previewName||p.name||s.items.find(x=>x.id===p.planId)?.text||(p.planId?"ذكر محفوظ / مؤرشف":Life.species[p.species]?.name||"غرسة مستقلة");}
function orchardPlants(){return orchardMode==="preview"?orchardSamples:orchardGroupPlants().slice(orchardIndex*orchardPageSize(),(orchardIndex+1)*orchardPageSize());}
function orchardReset(){
 orchardKind="olive";orchardMode="personal";orchardIndex=0;orchardSelected="";orchardPose=null;orchardNeedsScroll=false;orchardEpoch++; orchardActionUntil=0;clearTimeout(orchardRefreshTimer);if(orchardScene)orchardScene.dispose();orchardScene=null;
}
function orchardEntry(){
 const plants=orchardOlives(),attention=plants.filter(p=>p.status!=="healthy").length;
 return `<section class="card orchard-door"><div class="orchard-door-art"><img src="./assets/orchard/olive-cover.jpg" alt="بستان زيتون ثلاثي الأبعاد" loading="lazy" decoding="async"></div><div><h2>بستان الزيتون</h2><p class="muted">${plants.length ? fmt(plants.length)+" غرسات • "+(attention?fmt(attention)+" تحتاج إلى العناية":"جميع الغرسات بخير") : "يفتح عند زراعة أول زيتونة."}</p><button class="primary" onclick="openOrchard('${plants.length?"personal":"preview"}')">${plants.length?"دخول البستان":"معاينة البستان"}</button><button onclick="openOrchardPlant()">ازرعي زيتونة</button></div></section>`;
}
function openOrchard(mode="personal",kind="olive"){
 orchardKind=kind;orchardMode=mode;orchardSelected="";orchardIndex=0;orchardPose=null;orchardResetPose=true;orchardNeedsScroll=true;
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
function orchardPage(){
 if(orchardKind!=="olive")return otherOrchardPage();
 const all=orchardOlives(),preview=orchardMode==="preview";
 if(!preview&&!all.length)return `<section class="card"><h2>بستان الزيتون لم يُفتح بعد</h2><p>ازرعي أول غرسة زيتون مرتبطة بذكر من قائمتك.</p><button class="primary" onclick="openOrchardPlant()">ازرعي زيتونة</button><button onclick="openOrchard('preview')">معاينة البستان</button><button onclick="go('care')">حديقة العناية</button></section>`;
 const list=orchardPlants();if(!list.some(p=>p.id===orchardSelected))orchardSelected=list[0]?.id||"";
 return `<section class="card orchard-header"><div class="row wrap"><div><h2>بستان الزيتون</h2><p class="muted">${preview?"معاينة تفاعلية لمراحل النمو • بلا تأثير على حسابك":fmt(all.length)+" زيتونات • "+fmt(all.filter(p=>p.status!=="healthy").length)+" تحتاج إلى عناية"}</p></div><button class="ghost" onclick="go('care')">رجوع للحديقة</button></div><div class="row wrap"><button class="${preview?"ghost":"primary"}" onclick="openOrchard('personal')">بستاني</button><button class="${preview?"primary":"ghost"}" onclick="openOrchard('preview')">معاينة النمو</button><button onclick="openOrchardPlant()">زراعة زيتونة</button><label class="orchard-quality">الجودة <select id="orchardQuality" onchange="changeOrchardQuality(this.value)"><option value="low" ${orchardQuality==="low"?"selected":""}>منخفضة</option><option value="medium" ${orchardQuality==="medium"?"selected":""}>متوسطة</option><option value="high" ${orchardQuality==="high"?"selected":""}>عالية</option></select></label></div></section>
 <section class="card orchard-viewport-card"><div class="orchard-viewport"><div id="orchardCanvas" class="orchard-canvas"><p class="orchard-loading">جاري تحميل المجسمات الطبيعية…</p></div><div class="orchard-scene-label">${preview?"معاينة فقط":"بستانك الشخصي"}</div><div class="orchard-guide">اسحبي المشهد لتغيير زاوية النظر • المسِي غرسة لاختيارها</div><div class="orchard-movement" aria-label="أدوات التجول"><button type="button" aria-label="تقدّمي" onclick="orchardWalk('step',1)">↑</button><div><button aria-label="استديري يسارًا" onclick="orchardWalk('turn',-1)">↶</button><button aria-label="ارجعي" onclick="orchardWalk('step',-1)">↓</button><button aria-label="استديري يمينًا" onclick="orchardWalk('turn',1)">↷</button></div></div><div class="orchard-view-tools"><button onclick="orchardWalk('overhead')">نظرة علوية</button><button onclick="orchardWalk('reset')">المدخل</button></div><aside id="orchardDetail" class="orchard-care-panel">${orchardDetail()}</aside></div><div id="orchardLoadStatus" class="muted small-text" role="status">تحميل البستان تدريجيًا…</div><div class="row wrap orchard-plants">${list.map(p=>`<button class="${p.id===orchardSelected?"selected":""}" data-olive-id="${esc(p.id)}" onclick="orchardChoose('${esc(p.id)}',true)"><span>${esc(orchardName(p))}</span><small>${(p.label||Life.stages[p.level])} · ${Math.round(p.health)}%</small></button>`).join("")}</div>${!preview&&all.length>orchardPageSize()?`<div class="row"><button onclick="orchardPlot(-1)" ${orchardIndex===0?"disabled":""}>السابق</button><small>المساحة ${orchardIndex+1} / ${Math.ceil(all.length/orchardPageSize())}</small><button onclick="orchardPlot(1)" ${(orchardIndex+1)*orchardPageSize()>=all.length?"disabled":""}>التالي</button></div>`:""}</section><section class="card orchard-foot"><p>الغرسات مرتبطة بأذكارك الشخصية وليست مقياسًا للأجر. لا تتغير سجلات الذكر عند ذبول غرسة أو خسارتها.</p><button onclick="go('treasures')">مخزن كنوز غِراسي</button><button onclick="go('memories')">حديقة الذكريات</button></section>`;
}
function orchardDetail(){
 const p=orchardPlants().find(p=>p.id===orchardSelected);
 if(!p)return "<p>اختاري غرسة للعناية.</p>";
 const preview=orchardMode==="preview";
 const a=p.completedOn?careActivity():Life.plantActivity(p,careActivity()),hasActivity=!!a[today()];
 const plan=s.items.find(x=>x.id===p.planId);
 const goalDone=!p.completedOn&&p.planId&&plan?total(record(plan.id))>=target(plan):daily(today()).done;
 const rules=Rewards.rulesFor(p),decay=p.annual&&!p.annual.companion?Annual.annualPolicy(p.annual.rules).decay:rules.decay;
 const allow={water:preview||hasActivity&&p.watered!==today(),fertilize:preview||hasActivity&&goalDone&&p.fertilized!==today(),harvest:(preview||hasActivity&&goalDone)&&p.level===4&&(!p.harvested||day(today())-day(p.harvested)>=rules.harvestInterval),rescue:preview||hasActivity&&Life.plantHealth(careState(),p,careActivity(),shift(today(),-1)).inactive>=decay[1]&&p.rescued!==today()};
 return `<div class="orchard-detail-top"><div><b>${esc(orchardName(p))}</b><small>${p.label||Life.stages[p.level]} • ${healthNames[p.status]||"بخير"}</small></div><b>${Math.round(p.health)}%</b></div>${bar(p.health)}
 <div class="orchard-action-grid">${[["water","ري"],["fertilize","تسميد"],["harvest","حصاد"],["rescue","إنقاذ"]].map(([id,name])=>`<button onclick="orchardCareAction('${id}')" ${allow[id]?"":"disabled"}>${name}</button>`).join("")}</div>${!preview&&!p.planId&&p.source!=="reward"?`<button class="ghost" onclick="orchardLink('${esc(p.id)}')">ربط بذكر شخصي</button>`:""}${!preview&&!hasActivity?"<small>سجّلي الذكر المرتبط أولًا لتتاح العناية.</small>":""}${preview?"":`<details class="plant-record"><summary>لوحة الغرسة · ${p.completedOn?"معمّرة":"دورة "+(p.annual?.number||1)}</summary>
 <dl><dt>النبات</dt><dd>${esc(Life.species[p.species].name)}</dd><dt>الذكر</dt><dd>${esc(plan?.text||(p.source==="reward"?"غرسة مكافأة مستقلة":"ذكر محفوظ"))}</dd><dt>مصدر الغرسة</dt><dd>${esc(entitlementLabel[p.source]||(p.source==="reward"?"بذرة مكافأة":"غرسة سابقة"))}</dd><dt>تاريخ الزراعة</dt><dd>${esc(p.planted)}</dd><dt>العمر</dt><dd>${Annual.ageDays(p.planted,today())} يوم</dd><dt>الحصاد</dt><dd>${p.harvestCount||0} مواسم</dd>${p.progress?`<dt>التقدم</dt><dd>${p.progress.earnedDays.toFixed(2)} / ${Annual.annualPolicy(p.annual.rules).duration} يوم إنجاز</dd><dt>أيام الذكر</dt><dd>${fmt(p.progress.days)}</dd><dt>أذكار الدورة</dt><dd>${fmt(p.progress.count)}</dd>`:""}${p.completedOn?`<dt>اكتمال الدورة</dt><dd>${esc(p.completedOn)}</dd>`:""}</dl>${p.progress?bar(p.progress.pct):""}<button onclick="renameOrchardPlant()">تسمية الغرسة</button>${p.completedOn&&plan&&entitlementFor(plan).mode==="renewal"?`<button class="primary" onclick="openOrchardPlant('${esc(p.planId)}','${p.species}')">زراعة دورة جديدة</button>`:""}</details>`}`;
}
function focusOrchardViewport(){if(matchMedia("(max-width: 660px)").matches)document.querySelector(".orchard-viewport")?.scrollIntoView({block:"center",behavior:"instant"});}
function orchardChoose(id,approach=false){if(!orchardPlants().some(p=>p.id===id))return;orchardSelected=id;orchardScene?.select(id,approach);if(approach)focusOrchardViewport();if($("orchardDetail"))$("orchardDetail").innerHTML=orchardDetail();document.querySelectorAll("[data-olive-id]").forEach(b=>b.classList.toggle("selected",b.dataset.oliveId===id));}
function orchardCareAction(kind){
 const p=orchardPlants().find(x=>x.id===orchardSelected);if(!p)return;
 if(orchardMode==="preview"){if(!orchardScene)return toast("تعذّر تشغيل المعاينة ثلاثية الأبعاد.");orchardScene.select(p.id,true);orchardScene.action(kind,p.id);return;}
 const plan=s.items.find(x=>x.id===p.planId),done=!p.completedOn&&p.planId&&plan?total(record(plan.id))>=target(plan):daily(today()).done;
 if(!Life.act(careState(),p.id,kind,careActivity(),today(),done))return toast("أكملي شروط العناية أولًا.");
 orchardActionUntil=Date.now()+2150;orchardScene?.select(p.id,true);orchardScene?.action(kind,p.id);gardenChanged();$("orchardDetail").innerHTML=orchardDetail();
 toast({water:"تم ري الغرسة",fertilize:"تم التسميد",harvest:"تم الحصاد وإضافة البذور",rescue:"تم إنقاذ الغرسة"}[kind]);
 if(kind==="harvest"&&orchardScene){const scene=orchardScene,id=p.id;setTimeout(()=>{if(orchardScene===scene&&orchardSelected===id)void captureOrchardPhoto(scene,[p],"harvest");},1300);}
}
function orchardWalk(cmd,value=1){orchardScene?.walk(cmd,value);}
function orchardPlot(delta){orchardIndex=Math.max(0,Math.min(Math.ceil(orchardGroupPlants().length/orchardPageSize())-1,orchardIndex+delta));orchardSelected="";orchardPose=null;orchardResetPose=true;render();}
function changeOrchardQuality(q){if(!["low","medium","high"].includes(q))return;orchardQuality=q;try{localStorage.setItem("ghiras-olive-quality",q);}catch{}render();}
function unmountOrchard(){
 orchardEpoch++;if(orchardScene){if(!orchardResetPose)orchardPose=orchardScene.pose();orchardScene.dispose();orchardScene=null;}orchardResetPose=false;
}
function requestOrchardRefresh(){
 clearTimeout(orchardRefreshTimer);orchardRefreshTimer=setTimeout(()=>{if(page==="orchard"&&!$("modal").open)render();},Math.max(100,orchardActionUntil-Date.now()));
}
async function mountOrchard(){
 const host=$("orchardCanvas");if(!host||orchardKind!=="olive")return;
 const epoch=++orchardEpoch;const status=$("orchardLoadStatus");const list=orchardPlants();
 try{
  orchardModule??=import(new URL("dist/orchard-scene.js",document.baseURI).href);const module=await orchardModule;
  if(epoch!==orchardEpoch||!host.isConnected)return;
  const scene=await module.createOrchard(host,{quality:orchardQuality,plants:list.map(p=>({...p,displayName:orchardName(p)})),today:today(),night:night(),season:season(),pose:orchardPose,onSelect:id=>orchardChoose(id,false),onReady:()=>{if(epoch===orchardEpoch){status.textContent="البستان جاهز للتجول.";orchardChoose(orchardSelected,false);if(orchardNeedsScroll){orchardNeedsScroll=false;focusOrchardViewport();}}}});
  if(epoch!==orchardEpoch||!host.isConnected){scene.dispose();return;}
  orchardScene=scene;await scene.ready;
  if(epoch===orchardEpoch&&orchardMode==="personal")void captureOrchardPhoto(scene,list);
 }catch{
  if(epoch!==orchardEpoch)return;
  if(orchardScene){orchardScene.dispose();orchardScene=null;}
  host.innerHTML='<div class="orchard-unavailable"><p>تعذّر تشغيل المجسمات على هذا الجهاز. جرّبي جودة منخفضة أو متصفحًا حديثًا.</p><button onclick="changeOrchardQuality(\'low\')">تشغيل منخفض</button><button onclick="go(\'care\')">حديقة العناية السابقة</button></div>';
  status.textContent="العناية السابقة وسجلاتك ما زالت متاحة.";
 }
}
function orchardLinkedThumbnail(planId,plants=allOrchardPlants()){
 const plan=s.items.find(x=>x.id===planId),mode=entitlementFor(plan).mode,list=plants.filter(p=>p.planId===planId),p=list.find(x=>!x.completedOn&&!x.annual?.companion)||list.at(-1);
 if(!p)return mode?`<button class="small ghost" onclick="openOrchardPlant('${esc(planId)}','')">${entitlementLabel[mode]}</button>`:"<small>سبق ربط هذا الذكر بغرسة محفوظة.</small>";
 return `<div class="linked-orchard"><button class="small olive-thumb" onclick="openOwnedOlive('${esc(p.id)}')"><img alt="${esc(Life.species[p.species].name)}" loading="lazy" decoding="async" width="60" height="60" src="${plantThumbnail(p)}"><span>${Life.species[p.species].name} · ${p.label||Life.stages[p.level]}<small>${Annual.orchardNames[Annual.orchardGroup(p.species)]} • ${Annual.ageDays(p.planted,today())} يوم</small>${p.progress?`<small>${p.progress.earnedDays.toFixed(2)} من ${Annual.annualPolicy(p.annual.rules).duration} يوم إنجاز</small>`:""}</span></button>${mode==="renewal"?`<button class="small primary" onclick="openOrchardPlant('${esc(planId)}','${p.species}')">ازرعي دورة جديدة</button>`:""}${list.filter(x=>x.completedOn).length?`<small>${fmt(list.filter(x=>x.completedOn).length)} غرسات معمّرة محفوظة</small>`:""}</div>`;
}
function openPlanOlive(planId){const list=allOrchardPlants().filter(p=>p.planId===planId),p=list.find(x=>!x.completedOn)||list.at(-1);if(p)openOwnedOlive(p.id);}
function openOwnedOlive(id){
 const p=allOrchardPlants().find(x=>x.id===id);if(!p)return;
 orchardKind=Annual.orchardGroup(p.species);const list=orchardGroupPlants(),index=list.findIndex(x=>x.id===id);orchardMode="personal";orchardIndex=Math.floor(index/orchardPageSize());orchardSelected=id;orchardPose=null;orchardResetPose=true;orchardNeedsScroll=true;go("orchard");
}
function renameOrchardPlant(){
 const p=careState()?.plants.find(x=>x.id===orchardSelected);if(!p)return;
 modal(`<form id="plantNameForm"><h2>اسم الغرسة</h2><label>اسم خاص<input name="name" maxlength="60" required value="${esc(p.name||orchardName(p))}"></label><button class="primary">حفظ</button><button type="button" onclick="closeModal()">إلغاء</button></form>`);
 $("plantNameForm").onsubmit=e=>{e.preventDefault();const value=e.target.elements.name.value.trim().slice(0,60);if(!value)return;p.name=value;careState().revision++;gardenChanged();closeModal();render();};
}
// Until each species' GLB is approved, its independent orchard shows a
// functional per-plant record and care panel, never a falsely labeled olive.
function otherOrchardPage(){
 const all=orchardGroupPlants(),list=orchardPlants();
 if(!list.some(p=>p.id===orchardSelected))orchardSelected=list[0]?.id||"";
 return `<section class="card other-orchard-header"><img class="orchard-banner-photo" src="${plantPhoto(orchardKind)}" alt="${esc(Annual.orchardNames[orchardKind])}" width="300" height="300"><div class="row wrap"><h2>${Annual.orchardNames[orchardKind]}</h2><button onclick="go('care')">البساتين</button></div><p>${fmt(all.length)} غرسات • ${fmt(all.filter(p=>p.completedOn).length)} معمّرة • ${fmt(all.filter(p=>p.status!=="healthy").length)} تحتاج العناية</p><p class="muted">هذا البستان يعمل من حيث الزراعة والنمو والعناية والحفظ. مجسماته الواقعية قيد التطوير؛ المعاينة ثلاثية الأبعاد متاحة حاليًا في بستان الزيتون.</p><button class="primary" onclick="openOrchardPlant('','${orchardKind==="rare"?"":orchardKind}')">زراعة غرسة</button></section><section class="card"><div class="orchard-plants row wrap">${list.map(p=>`<button data-olive-id="${esc(p.id)}" class="${orchardSelected===p.id?"selected":""}" onclick="orchardChoose('${esc(p.id)}')"><img class="orchard-plant-photo" src="${plantThumbnail(p)}" alt="" width="60" height="60" loading="lazy">${esc(orchardName(p))}<small>${esc(Life.species[p.species].name)} · ${p.label||Life.stages[p.level]}</small></button>`).join("")}</div><div id="orchardDetail" class="orchard-record-panel">${orchardDetail()}</div><div class="row"><button onclick="orchardPlot(-1)" ${orchardIndex===0?"disabled":""}>السابق</button><small>المساحة ${orchardIndex+1} / ${Math.max(1,Math.ceil(all.length/orchardPageSize()))}</small><button onclick="orchardPlot(1)" ${(orchardIndex+1)*orchardPageSize()>=all.length?"disabled":""}>التالي</button></div></section>`;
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
 const owner=storageKey(),state=s,date=today(),year=date.slice(0,4),month=date.slice(0,7),monthKey=owner+"|month|"+month+"|"+orchardIndex;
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
