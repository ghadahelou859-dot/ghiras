// Bستان الزيتون prototype. Existing garden JSON remains version 1.
// Only owned active olives are grouped; the historical symbolic garden stays intact.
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
function orchardOlives(){const g=careState();return g?Life.scenePlants(g,careActivity(),today()).filter(p=>p.species==="olive"):[]}
function orchardName(p){return p.previewName||s.items.find(x=>x.id===p.planId)?.text||(p.planId?"ذكر محفوظ / مؤرشف":"زيتونة مستقلة");}
function orchardPlants(){return orchardMode==="preview"?orchardSamples:orchardOlives().slice(orchardIndex*6,orchardIndex*6+6);}
function orchardReset(){
 orchardMode="personal";orchardIndex=0;orchardSelected="";orchardPose=null;orchardNeedsScroll=false;orchardEpoch++; orchardActionUntil=0;clearTimeout(orchardRefreshTimer);if(orchardScene)orchardScene.dispose();orchardScene=null;
}
function orchardEntry(){
 const plants=orchardOlives(),attention=plants.filter(p=>p.status!=="healthy").length;
 return `<section class="card orchard-door"><div class="orchard-door-art"><img src="./assets/orchard/olive-cover.jpg" alt="بستان زيتون ثلاثي الأبعاد" loading="lazy"></div><div><h2>بستان الزيتون</h2><p class="muted">${plants.length ? fmt(plants.length)+" غرسات • "+(attention?fmt(attention)+" تحتاج إلى العناية":"جميع الغرسات بخير") : "يفتح عند زراعة أول زيتونة."}</p><button class="primary" onclick="openOrchard('${plants.length?"personal":"preview"}')">${plants.length?"دخول البستان":"معاينة البستان"}</button><button onclick="openOrchardPlant()">ازرعي زيتونة</button></div></section>`;
}
function openOrchard(mode="personal"){
 orchardMode=mode;orchardSelected="";orchardIndex=0;orchardPose=null;orchardResetPose=true;orchardNeedsScroll=true;
 go("orchard");
}
function openOrchardPlant(preselected=""){
 const g=careState();
 if(!g&&account&&!s.gardenRemoteReady){sync();return toast("انتظري مزامنة الحديقة قبل الزراعة.");}
 if(g&&(!g.seeds.olive||Life.activePlants(g).length>=g.plots*6))return toast("تحتاجين إلى بذرة زيتون ومساحة متاحة.");
 const list=active();
 modal(`<form id="olivePlantForm"><h2>زراعة زيتونة</h2><p>اختاري ذكرًا من قائمتك. ستنمو الزيتونة باستقلال عن النباتات الأخرى وفق ذكرك المرتبط بها.</p><label>الذكر المرتبط<select name="plan" required>${list.length?'<option value="">اختاري ذكرًا شخصيًا</option>'+list.map(x=>`<option value="${esc(x.id)}" ${x.id===preselected?"selected":""}>${esc(x.text)}</option>`).join(""):'<option value="">لا يوجد ذكر شخصي بعد</option>'}</select></label><p class="muted">بذور الزيتون المتاحة: ${fmt(g?.seeds.olive??rewardPolicy().starterSeeds[0]??0)}</p><button type="submit" class="primary" ${list.length?"":"disabled"}>ازرعي في بستان الزيتون</button>${!list.length?'<button type="button" onclick="closeModal();go(\'adhkar\')">أضيفي ذكرًا أولًا</button>':""}<button type="button" onclick="closeModal()">إلغاء</button><p role="status" id="plantStatus"></p></form>`);
 $("olivePlantForm").onsubmit=e=>{
  e.preventDefault();const id=e.target.plan.value;
  if(!active().some(x=>x.id===id))return $("plantStatus").textContent="اختاري ذكرًا من القائمة.";
  // Create a new garden only when the existing account-scoped read is ready.
  const created=!careState();const garden=careState()||Life.createGarden(today(),rewardPolicy());
  const newId=uid();
  if(!Life.plant(garden,"olive",careActivity(),today(),newId,rewardPolicy(),id)){return $("plantStatus").textContent="لا تتوفر بذرة أو مساحة كافية.";}
  if(created)s.gardenCare=garden;
  gardenChanged();closeModal();orchardMode="personal";orchardIndex=Math.floor((orchardOlives().length-1)/6);orchardSelected=newId;orchardPose=null;orchardResetPose=true;orchardNeedsScroll=true;go("orchard");toast("زُرعت زيتونة مرتبطة بذكرك.");
 };
}
function orchardLink(id){
 const p=orchardOlives().find(x=>x.id===id);if(!p||p.planId)return;
 modal(`<form id="oliveLinkForm"><h2>ربط الغرسة بذكر</h2><p>يبقى نمو الغرسة السابق محفوظًا. يبدأ الربط الجديد غدًا دون تعديل سجلك.</p><label>الذكر<select required name="plan"><option value="">اختاري ذكرًا</option>${active().map(x=>`<option value="${esc(x.id)}">${esc(x.text)}</option>`).join("")}</select></label><button type="submit" class="primary">حفظ الربط</button><button type="button" onclick="closeModal()">إلغاء</button></form>`);
 $("oliveLinkForm").onsubmit=e=>{e.preventDefault();if(active().some(x=>x.id===e.target.plan.value)&&Life.linkPlant(careState(),id,e.target.plan.value,today())){gardenChanged();closeModal();render();toast("تم حفظ الربط، ويبدأ أثره غدًا.");}};
}
function orchardPage(){
 const all=orchardOlives(),preview=orchardMode==="preview";
 if(!preview&&!all.length)return `<section class="card"><h2>بستان الزيتون لم يُفتح بعد</h2><p>ازرعي أول غرسة زيتون مرتبطة بذكر من قائمتك.</p><button class="primary" onclick="openOrchardPlant()">ازرعي زيتونة</button><button onclick="openOrchard('preview')">معاينة البستان</button><button onclick="go('care')">حديقة العناية</button></section>`;
 const list=orchardPlants();if(!list.some(p=>p.id===orchardSelected))orchardSelected=list[0]?.id||"";
 return `<section class="card orchard-header"><div class="row wrap"><div><h2>بستان الزيتون</h2><p class="muted">${preview?"معاينة تفاعلية لمراحل النمو • بلا تأثير على حسابك":fmt(all.length)+" زيتونات • "+fmt(all.filter(p=>p.status!=="healthy").length)+" تحتاج إلى عناية"}</p></div><button class="ghost" onclick="go('care')">رجوع للحديقة</button></div><div class="row wrap"><button class="${preview?"ghost":"primary"}" onclick="openOrchard('personal')">بستاني</button><button class="${preview?"primary":"ghost"}" onclick="openOrchard('preview')">معاينة النمو</button><button onclick="openOrchardPlant()">زراعة زيتونة</button><label class="orchard-quality">الجودة <select id="orchardQuality" onchange="changeOrchardQuality(this.value)"><option value="low" ${orchardQuality==="low"?"selected":""}>منخفضة</option><option value="medium" ${orchardQuality==="medium"?"selected":""}>متوسطة</option><option value="high" ${orchardQuality==="high"?"selected":""}>عالية</option></select></label></div></section>
 <section class="card orchard-viewport-card"><div class="orchard-viewport"><div id="orchardCanvas" class="orchard-canvas"><p class="orchard-loading">جاري تحميل المجسمات الطبيعية…</p></div><div class="orchard-scene-label">${preview?"معاينة فقط":"بستانك الشخصي"}</div><div class="orchard-guide">اسحبي المشهد لتغيير زاوية النظر • المسِي غرسة لاختيارها</div><div class="orchard-movement" aria-label="أدوات التجول"><button type="button" aria-label="تقدّمي" onclick="orchardWalk('step',1)">↑</button><div><button aria-label="استديري يسارًا" onclick="orchardWalk('turn',-1)">↶</button><button aria-label="ارجعي" onclick="orchardWalk('step',-1)">↓</button><button aria-label="استديري يمينًا" onclick="orchardWalk('turn',1)">↷</button></div></div><div class="orchard-view-tools"><button onclick="orchardWalk('overhead')">نظرة علوية</button><button onclick="orchardWalk('reset')">المدخل</button></div><aside id="orchardDetail" class="orchard-care-panel">${orchardDetail()}</aside></div><div id="orchardLoadStatus" class="muted small-text" role="status">تحميل البستان تدريجيًا…</div><div class="row wrap orchard-plants">${list.map(p=>`<button class="${p.id===orchardSelected?"selected":""}" data-olive-id="${esc(p.id)}" onclick="orchardChoose('${esc(p.id)}',true)"><span>${esc(orchardName(p))}</span><small>${Life.stages[p.level]} · ${Math.round(p.health)}%</small></button>`).join("")}</div>${!preview&&all.length>6?`<div class="row"><button onclick="orchardPlot(-1)" ${orchardIndex===0?"disabled":""}>السابق</button><small>المساحة ${orchardIndex+1} / ${Math.ceil(all.length/6)}</small><button onclick="orchardPlot(1)" ${(orchardIndex+1)*6>=all.length?"disabled":""}>التالي</button></div>`:""}</section><section class="card orchard-foot"><p>الغرسات مرتبطة بأذكارك الشخصية وليست مقياسًا للأجر. لا تتغير سجلات الذكر عند ذبول غرسة أو خسارتها.</p><button onclick="go('treasures')">مخزن كنوز غِراسي</button><button onclick="go('memories')">حديقة الذكريات</button></section>`;
}
function orchardDetail(){
 const p=orchardPlants().find(p=>p.id===orchardSelected);
 if(!p)return "<p>اختاري غرسة للعناية.</p>";
 const preview=orchardMode==="preview";
 const a=Life.plantActivity(p,careActivity()),hasActivity=!!a[today()];
 const plan=s.items.find(x=>x.id===p.planId);
 const goalDone=p.planId&&plan?total(record(plan.id))>=target(plan):daily(today()).done;
 const rules=Rewards.rulesFor(p);
 const allow={water:preview||hasActivity&&p.watered!==today(),fertilize:preview||hasActivity&&goalDone&&p.fertilized!==today(),harvest:(preview||hasActivity&&goalDone)&&p.level===4&&(!p.harvested||day(today())-day(p.harvested)>=rules.harvestInterval),rescue:preview||hasActivity&&Life.plantHealth(careState(),p,careActivity(),shift(today(),-1)).inactive>=rules.decay[1]&&p.rescued!==today()};
 return `<div class="orchard-detail-top"><div><b>${esc(orchardName(p))}</b><small>${Life.stages[p.level]} • ${healthNames[p.status]||"بخير"}</small></div><b>${Math.round(p.health)}%</b></div>${bar(p.health)}
 <div class="orchard-action-grid">${[["water","ري"],["fertilize","تسميد"],["harvest","حصاد"],["rescue","إنقاذ"]].map(([id,name])=>`<button onclick="orchardCareAction('${id}')" ${allow[id]?"":"disabled"}>${name}</button>`).join("")}</div>${!preview&&!p.planId?`<button class="ghost" onclick="orchardLink('${esc(p.id)}')">ربط بذكر شخصي</button>`:""}${!preview&&!hasActivity?"<small>سجّلي الذكر المرتبط أولًا لتتاح العناية.</small>":""}`;
}
function focusOrchardViewport(){if(matchMedia("(max-width: 660px)").matches)document.querySelector(".orchard-viewport")?.scrollIntoView({block:"center",behavior:"instant"});}
function orchardChoose(id,approach=false){if(!orchardPlants().some(p=>p.id===id))return;orchardSelected=id;orchardScene?.select(id,approach);if(approach)focusOrchardViewport();if($("orchardDetail"))$("orchardDetail").innerHTML=orchardDetail();document.querySelectorAll("[data-olive-id]").forEach(b=>b.classList.toggle("selected",b.dataset.oliveId===id));}
function orchardCareAction(kind){
 const p=orchardPlants().find(x=>x.id===orchardSelected);if(!p)return;
 if(orchardMode==="preview"){if(!orchardScene)return toast("تعذّر تشغيل المعاينة ثلاثية الأبعاد.");orchardScene.select(p.id,true);orchardScene.action(kind,p.id);return;}
 const plan=s.items.find(x=>x.id===p.planId),done=p.planId&&plan?total(record(plan.id))>=target(plan):daily(today()).done;
 if(!Life.act(careState(),p.id,kind,careActivity(),today(),done))return toast("أكملي شروط العناية أولًا.");
 orchardActionUntil=Date.now()+2150;orchardScene?.select(p.id,true);orchardScene?.action(kind,p.id);gardenChanged();$("orchardDetail").innerHTML=orchardDetail();
 toast({water:"تم ري الزيتونة",fertilize:"تم التسميد",harvest:"تم الحصاد وإضافة البذور",rescue:"تم إنقاذ الزيتونة"}[kind]);
}
function orchardWalk(cmd,value=1){orchardScene?.walk(cmd,value);}
function orchardPlot(delta){orchardIndex=Math.max(0,Math.min(Math.ceil(orchardOlives().length/6)-1,orchardIndex+delta));orchardSelected="";orchardPose=null;orchardResetPose=true;render();}
function changeOrchardQuality(q){if(!["low","medium","high"].includes(q))return;orchardQuality=q;try{localStorage.setItem("ghiras-olive-quality",q);}catch{}render();}
function unmountOrchard(){
 orchardEpoch++;if(orchardScene){if(!orchardResetPose)orchardPose=orchardScene.pose();orchardScene.dispose();orchardScene=null;}orchardResetPose=false;
}
function requestOrchardRefresh(){
 clearTimeout(orchardRefreshTimer);orchardRefreshTimer=setTimeout(()=>{if(page==="orchard"&&!$("modal").open)render();},Math.max(100,orchardActionUntil-Date.now()));
}
async function mountOrchard(){
 const host=$("orchardCanvas");if(!host)return;
 const epoch=++orchardEpoch;const status=$("orchardLoadStatus");const list=orchardPlants();
 try{
  orchardModule??=import(new URL("dist/orchard-scene.js",document.baseURI).href);const module=await orchardModule;
  if(epoch!==orchardEpoch||!host.isConnected)return;
  const scene=await module.createOrchard(host,{quality:orchardQuality,plants:list,today:today(),night:night(),season:season(),pose:orchardPose,onSelect:id=>orchardChoose(id,false),onReady:()=>{if(epoch===orchardEpoch){status.textContent="البستان جاهز للتجول.";orchardChoose(orchardSelected,false);if(orchardNeedsScroll){orchardNeedsScroll=false;focusOrchardViewport();}}}});
  if(epoch!==orchardEpoch||!host.isConnected){scene.dispose();return;}
  orchardScene=scene;await scene.ready;
 }catch{
  if(epoch!==orchardEpoch)return;
  if(orchardScene){orchardScene.dispose();orchardScene=null;}
  host.innerHTML='<div class="orchard-unavailable"><p>تعذّر تشغيل المجسمات على هذا الجهاز. جرّبي جودة منخفضة أو متصفحًا حديثًا.</p><button onclick="changeOrchardQuality(\'low\')">تشغيل منخفض</button><button onclick="go(\'care\')">حديقة العناية السابقة</button></div>';
  status.textContent="العناية السابقة وسجلاتك ما زالت متاحة.";
 }
}
function orchardLinkedThumbnail(planId,plants=orchardOlives()){
 const olives=plants.filter(p=>p.planId===planId);
 if(!olives.length)return `<button class="small ghost" onclick="openOrchardPlant('${esc(planId)}')">ربط زيتونة</button>`;
 return `<button class="small olive-thumb" onclick="openPlanOlive('${esc(planId)}')"><img alt="" src="./assets/orchard/olive-stage-${olives[0].level}.jpg"><span>${fmt(olives.length)} زيتون • ${Life.stages[olives[0].level]}</span></button>`;
}
function openPlanOlive(planId){const all=orchardOlives(),index=all.findIndex(p=>p.planId===planId);if(index<0)return;orchardMode="personal";orchardIndex=Math.floor(index/6);orchardSelected=all[index].id;orchardPose=null;orchardResetPose=true;orchardNeedsScroll=true;go("orchard");}

function openOwnedOlive(id){
 const all=orchardOlives(),index=all.findIndex(p=>p.id===id);if(index<0)return;orchardMode="personal";orchardIndex=Math.floor(index/6);orchardSelected=id;orchardPose=null;orchardResetPose=true;orchardNeedsScroll=true;go("orchard");
}
