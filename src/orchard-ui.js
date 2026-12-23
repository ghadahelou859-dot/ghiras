// Bستان الزيتون prototype. Existing garden JSON remains version 1.
// Only owned active olives are grouped; the historical symbolic garden stays intact.
let orchardKind="olive";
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
 orchardKind="olive";orchardMode="personal";orchardIndex=0;orchardSelected="";orchardPose=null;orchardNeedsScroll=false;orchardEpoch++; orchardActionUntil=0;orchardAnimating=false;orchardImmersive=false;orchardRefreshPending=false;orchardReady=false;document.body.classList.remove("orchard-immersive");clearTimeout(orchardRefreshTimer);if(orchardScene)orchardScene.dispose();orchardScene=null;
}
function orchardEntry(){
 const plants=orchardOlives(),attention=plants.filter(p=>p.status!=="healthy").length;
 return `<section class="card orchard-door"><div class="orchard-door-art"><img src="./assets/orchard/olive-cover.jpg" alt="بستان زيتون ثلاثي الأبعاد" loading="lazy" decoding="async"></div><div><h2>بستان الزيتون</h2><p class="muted">${plants.length ? fmt(plants.length)+" غرسات • "+(attention?fmt(attention)+" تحتاج إلى العناية":"جميع الغرسات بخير") : "يفتح عند زراعة أول زيتونة."}</p><button class="primary" onclick="openOrchard('${plants.length?"personal":"preview"}')">${plants.length?"دخول البستان":"معاينة البستان"}</button><button onclick="openOrchardPlant()">ازرعي زيتونة</button></div></section>`;
}
function openOrchard(mode="personal",kind="olive"){
 if(orchardAnimating)return; orchardImmersive=false;orchardKind=kind;orchardMode=mode;orchardSelected="";orchardIndex=0;orchardPose=null;orchardResetPose=true;orchardNeedsScroll=true;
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
function orchardPage(){
 const all=orchardGroupPlants(),preview=orchardMode==="preview",name=Annual.orchardNames[orchardKind]||"البستان";
 if(!preview&&!all.length)return `<section class="card"><h2>${name} لم يُفتح بعد</h2><p>ازرعي أول غرسة مرتبطة بذكر من قائمتك.</p><button class="primary" onclick="openOrchardPlant('','${orchardKind==="rare"?"":orchardKind}')">زراعة غرسة</button>${orchardKind==="olive"?`<button onclick="openOrchard('preview')">معاينة البستان</button>`:""}<button onclick="go('care')">البساتين</button></section>`;
 const list=orchardPlants();if(!list.some(p=>p.id===orchardSelected))orchardSelected=list[0]?.id||"";
 const plantLabel=orchardKind==="olive"?"زراعة زيتونة":"زراعة غرسة";
 return `<section class="card orchard-header"><div class="row wrap"><div><h2>${name}</h2><p class="muted">${preview?"معاينة تفاعلية لمراحل النمو • بلا تأثير على حسابك":fmt(all.length)+" غرسات • "+fmt(all.filter(p=>p.status!=="healthy").length)+" تحتاج إلى عناية"}</p></div><button class="ghost" onclick="go('care')">رجوع للبساتين</button></div><div class="row wrap">${orchardKind==="olive"?`<button class="${preview?"ghost":"primary"}" onclick="openOrchard('personal')">بستاني</button><button class="${preview?"primary":"ghost"}" onclick="openOrchard('preview')">معاينة النمو</button>`:""}<button onclick="openOrchardPlant('','${orchardKind==="rare"?"":orchardKind}')">${plantLabel}</button><label class="orchard-quality">الجودة <select id="orchardQuality" onchange="changeOrchardQuality(this.value)"><option value="low" ${orchardQuality==="low"?"selected":""}>منخفضة</option><option value="medium" ${orchardQuality==="medium"?"selected":""}>متوسطة</option><option value="high" ${orchardQuality==="high"?"selected":""}>عالية</option></select></label></div></section>
 <section class="card orchard-viewport-card"><div id="orchardViewport" class="orchard-viewport${orchardImmersive?" immersive":""}"><div id="orchardCanvas" class="orchard-canvas"><p class="orchard-loading">جاري تحميل المجسمات…</p></div>
 <div class="orchard-hud" id="orchardHUD"><div id="orchardDetail" class="orchard-overlay">${orchardDetail()}</div>
 <div class="orchard-movement" aria-label="أدوات التجول"><button type="button" aria-label="تقدّمي" onclick="orchardWalk('step',1)">↑</button><div><button aria-label="استديري يسارًا" onclick="orchardWalk('turn',-1)">↶</button><button aria-label="ارجعي" onclick="orchardWalk('step',-1)">↓</button><button aria-label="استديري يمينًا" onclick="orchardWalk('turn',1)">↷</button></div></div>
 <div class="orchard-view-tools"><button onclick="orchardWalk('overhead')">نظرة علوية</button><button onclick="orchardWalk('reset')">المدخل</button><button class="orchard-hide-hud" onclick="toggleOrchardImmersive()" aria-label="إخفاء الواجهة">${orchardIcon("eyeOff")}</button></div></div>
 <button class="orchard-restore-hud" id="orchardRestore" onclick="toggleOrchardImmersive()" aria-label="إظهار الواجهة" title="إظهار الواجهة" ${orchardImmersive?"":"hidden"}>${orchardIcon("eye")}</button></div>
 <div id="orchardLoadStatus" class="muted small-text" role="status">تحميل البستان تدريجيًا…</div><div class="orchard-plants row wrap">${list.map(p=>`<button data-olive-id="${esc(p.id)}" class="${orchardSelected===p.id?"selected":""}" onclick="orchardChoose('${esc(p.id)}',true)">${orchardKind!=="olive"?`<img class="orchard-plant-photo" src="${plantThumbnail(p)}" alt="" width="60" height="60" loading="lazy">`:""}<span>${esc(orchardName(p))}</span><small>${p.label||Life.stages[p.level]} · ${Math.round(p.health)}%</small></button>`).join("")}</div>
 ${!preview&&all.length>orchardPageSize()?`<div class="row"><button onclick="orchardPlot(-1)" ${orchardIndex===0?"disabled":""}>السابق</button><small>المساحة ${orchardIndex+1} / ${Math.ceil(all.length/orchardPageSize())}</small><button onclick="orchardPlot(1)" ${(orchardIndex+1)*orchardPageSize()>=all.length?"disabled":""}>التالي</button></div>`:""}</section>
 <section class="card orchard-foot"><p>اسحبي المشهد لتغيير زاوية النظر، واضغطي على غرسة لاختيارها. الغرسات مرتبطة بأذكارك الشخصية وليست مقياسًا للأجر.</p><button onclick="go('treasures')">مخزن كنوز غِراسي</button><button onclick="go('memories')">حديقة الذكريات</button></section>`;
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
 <div class="orchard-action-rail" aria-label="العناية بالغرسة">${orchardActions.map(([id,name])=>`<button class="orchard-action" type="button" aria-label="${name}" title="${name}" onclick="orchardCareAction('${id}')" ${allow[id]&&orchardReady?"":"disabled"}>${orchardIcon(id)}<span>${name}</span></button>`).join("")}</div>`;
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
function orchardChoose(id,approach=false){if(orchardAnimating||!orchardPlants().some(p=>p.id===id))return;orchardSelected=id;orchardScene?.select(id,approach);if(approach)focusOrchardViewport();if($("orchardDetail"))$("orchardDetail").innerHTML=orchardDetail();document.querySelectorAll("[data-olive-id]").forEach(b=>b.classList.toggle("selected",b.dataset.oliveId===id));}
function orchardCareAction(kind){
 if(orchardAnimating||!orchardReady||!orchardScene)return;
 const p=orchardPlants().find(x=>x.id===orchardSelected);if(!p||!orchardCareState(p).allow[kind])return;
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
function orchardPlot(delta){if(orchardAnimating)return;orchardIndex=Math.max(0,Math.min(Math.ceil(orchardGroupPlants().length/orchardPageSize())-1,orchardIndex+delta));orchardSelected="";orchardPose=null;orchardResetPose=true;render();}
function changeOrchardQuality(q){if(orchardAnimating){if($("orchardQuality"))$("orchardQuality").value=orchardQuality;return;}if(!["low","medium","high"].includes(q))return;orchardQuality=q;try{localStorage.setItem("ghiras-olive-quality",q);}catch{}render();}
function unmountOrchard(){
 orchardEpoch++;orchardReady=false;orchardAnimating=false;orchardActionUntil=0;orchardRefreshPending=false;clearTimeout(orchardRefreshTimer);if(page!=="orchard")orchardImmersive=false;document.body.classList.toggle("orchard-immersive",page==="orchard"&&orchardImmersive);if(orchardScene){if(!orchardResetPose)orchardPose=orchardScene.pose();orchardScene.dispose();orchardScene=null;}orchardResetPose=false;
}
function requestOrchardRefresh(){
 if(orchardAnimating){orchardRefreshPending=true;return;}clearTimeout(orchardRefreshTimer);orchardRefreshTimer=setTimeout(()=>{if(page==="orchard"&&!$("modal").open){if(orchardAnimating)orchardRefreshPending=true;else render();}},100);
}
// When a browser cannot initialize WebGL, keep plant care available through
// a clearly labeled photographic fallback. No simulated snapshot enters memories.
function mountOrchardFallback(host,list,status){
 if(orchardScene){orchardScene.dispose();orchardScene=null;}
 orchardReady=true;host.innerHTML='<div class="orchard-fallback"><img alt="" class="orchard-fallback-photo"><div class="orchard-fallback-effect" aria-hidden="true"></div></div>';
 const view=host.firstElementChild,img=view.querySelector("img"),fx=view.querySelector(".orchard-fallback-effect");let timer=0,moment=0,busy=false,disposed=false,current=null;
 const select=id=>{const p=list.find(x=>x.id===id);if(!p||disposed)return;current=p;img.src=plantThumbnail(p);img.alt=Life.species[p.species].name+" — صورة مرجعية";};
 const api={select,walk(){},pose:()=>null,snapshot:()=>Promise.resolve(null),action(kind,id,callbacks={}){
  if(busy||disposed)return false;select(id);if(!current)return false;busy=true;
  view.dataset.effect=kind;
  fx.replaceChildren();for(let n=0;n<18;n++){let dot=document.createElement("i");dot.style.setProperty("--i",n);dot.style.setProperty("--spread",((n*37)%100)+"%");fx.append(dot);}
  moment=setTimeout(()=>{if(!disposed)callbacks.onMoment?.();},1700);
  timer=setTimeout(()=>{if(disposed)return;busy=false;delete view.dataset.effect;fx.replaceChildren();callbacks.onComplete?.();},2350);
  return true;
 },dispose(){disposed=true;clearTimeout(timer);clearTimeout(moment);host.replaceChildren();}};
 orchardScene=api;orchardChoose(orchardSelected,false);status.textContent="عرض صور بديل • الرسومات ثلاثية الأبعاد غير متاحة على هذا المتصفح؛ العناية والحفظ يعملان.";
 const viewport=$("orchardViewport");viewport.classList.add("fallback-view");viewport.querySelectorAll(".orchard-movement button,.orchard-view-tools button:not(.orchard-hide-hud)").forEach(b=>{b.disabled=true;});
 if(orchardNeedsScroll){orchardNeedsScroll=false;focusOrchardViewport();}
}
async function mountOrchard(){
 const host=$("orchardCanvas");if(!host)return;
 if(orchardImmersive)$("orchardHUD").inert=true;const epoch=++orchardEpoch;const status=$("orchardLoadStatus");const list=orchardPlants();
 try{
  orchardModule??=import(new URL("dist/orchard-scene.js",document.baseURI).href);const module=await orchardModule;
  if(epoch!==orchardEpoch||!host.isConnected)return;
  const scene=await module.createOrchard(host,{quality:orchardQuality,orchardName:Annual.orchardNames[orchardKind],plants:list.map(p=>({...p,displayName:orchardName(p)})),today:today(),night:night(),season:season(),pose:orchardPose,onSelect:id=>orchardChoose(id,false),onContextLost:()=>{if(epoch!==orchardEpoch)return;orchardAnimating=false;mountOrchardFallback(host,orchardPlants(),status);}});
  if(epoch!==orchardEpoch||!host.isConnected){scene.dispose();return;}
  orchardScene=scene;await scene.ready;
  if(epoch!==orchardEpoch||!host.isConnected)return;orchardReady=true;status.textContent="البستان جاهز للتجول.";orchardChoose(orchardSelected,false);if(orchardNeedsScroll){orchardNeedsScroll=false;focusOrchardViewport();}
  if(orchardMode==="personal")void captureOrchardPhoto(scene,list);
 }catch{
  if(epoch!==orchardEpoch)return;
  mountOrchardFallback(host,list,status);
 }
}
function orchardLinkedThumbnail(planId,plants=allOrchardPlants()){
 const plan=s.items.find(x=>x.id===planId),mode=entitlementFor(plan).mode,list=plants.filter(p=>p.planId===planId),p=list.find(x=>!x.completedOn&&!x.annual?.companion)||list.at(-1);
 if(!p)return mode?`<button class="small ghost" onclick="openOrchardPlant('${esc(planId)}','')">${entitlementLabel[mode]}</button>`:"<small>سبق ربط هذا الذكر بغرسة محفوظة.</small>";
 return `<div class="linked-orchard"><button class="small olive-thumb" onclick="openOwnedOlive('${esc(p.id)}')"><img alt="${esc(Life.species[p.species].name)}" loading="lazy" decoding="async" width="60" height="60" src="${plantThumbnail(p)}"><span>${Life.species[p.species].name} · ${p.label||Life.stages[p.level]}<small>${Annual.orchardNames[Annual.orchardGroup(p.species)]} • ${Annual.ageDays(p.planted,today())} يوم</small>${p.progress?`<small>${p.progress.earnedDays.toFixed(2)} من ${Annual.annualPolicy(p.annual.rules).duration} يوم إنجاز</small>`:""}</span></button>${mode==="renewal"?`<button class="small primary" onclick="openOrchardPlant('${esc(planId)}','${p.species}')">ازرعي دورة جديدة</button>`:""}${list.filter(x=>x.completedOn).length?`<small>${fmt(list.filter(x=>x.completedOn).length)} غرسات معمّرة محفوظة</small>`:""}</div>`;
}
function openPlanOlive(planId){const list=allOrchardPlants().filter(p=>p.planId===planId),p=list.find(x=>!x.completedOn)||list.at(-1);if(p)openOwnedOlive(p.id);}
function openOwnedOlive(id){
 if(orchardAnimating)return; const p=allOrchardPlants().find(x=>x.id===id);if(!p)return;
 orchardImmersive=false;orchardKind=Annual.orchardGroup(p.species);const list=orchardGroupPlants(),index=list.findIndex(x=>x.id===id);orchardMode="personal";orchardIndex=Math.floor(index/orchardPageSize());orchardSelected=id;orchardPose=null;orchardResetPose=true;orchardNeedsScroll=true;go("orchard");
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
