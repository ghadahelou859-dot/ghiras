// Enhanced garden is an opt-in extension; legacy gardens and dhikr records
// remain unchanged. State belongs to the current guest/account local record.
const Life = Ghiras.life, Rewards=Ghiras.rewards, Annual=Ghiras.annual, Identity=Ghiras.identity;
const annualRules=()=>Annual.annualPolicy(s.annualPolicy);
const rewardPolicy=()=>Rewards.validOrDefault(s.rewardPolicy);
let careView = {
  angle: 0,
  zoom: 1,
  index: 0,
  walk: false,
  x: 0,
  z: 3.4,
  yaw: 0,
  care: true,
};
let gardenAlbum = "month",
  albumKey = "",
  gardenSelected = "",
  gardenEffect = "";
const careActivity = () => Life.dailyActivity(s.records, s.extraDays, (id,d)=>{const item=s.items.find(x=>x.id===id);return item?target(item,d):null;});
const careState = () => s.gardenCare;
function resetCareView() {
  careView = {
    angle: 0,
    zoom: 1,
    index: 0,
    walk: false,
    x: 0,
    z: 3.4,
    yaw: 0,
    care: true,
  };
  gardenSelected = "";
  gardenAlbum = "month";
  albumKey = "";
  gardenEffect = "";
}
function updateGardenLife(confirmed = false) {
  const g = careState();
  if (!g || (account && !confirmed)) return;
  const date = today(),
    activity = careActivity();
  if (date < g.started) return;
  const before = JSON.stringify(g.memories[date] || null),
    rev = g.revision;
  Life.reconcile(g, activity, date, daily(date).done,rewardPolicy(),annualRules());
  Life.capture(g, activity, date, { season: season(), night: night() });
  // If a cloud ledger has just been pulled, reconcile only against that
  // verified state. A stale local record can never finalize loss on its own.
  if (g.revision !== rev || before !== JSON.stringify(g.memories[date])) {
    if (confirmed && account) s.gardenDirty = uid();
    else gardenChanged();
  }
}
function gardenChanged() {
  if (account) {
    s.gardenDirty = uid();
    schedule();
  }
  save();
}
function startCare(kind=null) {
  if (careState()) {go("care");if(kind)plantCare(kind);return;}
  if (account && !s.gardenRemoteReady)
    {sync();return toast("انتظري اكتمال مزامنة الحساب ثم اختاري الغرسة مجددًا.");}
  s.gardenCare = Life.createGarden(today(),rewardPolicy());
  gardenChanged();
  go("care");
  if(kind)plantCare(kind);
}
const healthNames = {
  healthy: "بخير",
  thirsty: "تحتاج إلى الماء",
  wilting: "تذبل تدريجيًا",
  critical: "تحتاج إنقاذًا",
  lost: "مفقودة",
};
function carePage() {
  const g = careState();
  if (!g)
    return `${orchardCatalog()}<section class="card"><h2>غرساتك تبدأ بذكر تختارينه</h2><p>اختاري نوع النبات واربطيه بأحد أذكارك. حديقتك الرمزية وسجل أذكارك السابق يظلان محفوظين.</p><button class="primary" onclick="openOrchardPlant('','')">اختيار الغرسة الأولى</button><button onclick="go('home')">رجوع</button></section>`;
  const activity = careActivity(),
    plants = Life.scenePlants(g, activity, today()),
    count = plants.length,
    lost = g.plants.filter((p) => p.lostOn).length;
  const warnings = plants
    .filter((p) => p.inactive >= (p.annual?Annual.annualPolicy(p.annual.rules).warnings:Rewards.rulesFor(p).warnings)[0])
    .sort((a, b) => b.inactive - a.inactive);
  const currentVacation = g.vacations.find(
    (v) => v.start <= today() && v.end >= today(),
  );
  const seedTotal = Rewards.regularSpecies.reduce((n,k)=>n+(g.seeds[k]||0),0);
  const current = plants.find((p) => p.id === gardenSelected);
  const selected = current || plants[0];
  if (selected) gardenSelected = selected.id;
  else gardenSelected = "";
  const maxPlot = Math.max(1, Math.ceil(count / 6));
  careView.index = Math.max(0, Math.min(careView.index, maxPlot - 1));
  return `${orchardCatalog()}<section class="card care-head"><div class="row"><div><div class="eyebrow">حديقة غِراس التفاعلية</div><h2>حديقةٌ تنمو معك</h2></div><button class="ghost" onclick="go('home')">الحديقة السابقة</button></div><p class="muted">رمز للاستمرارية لا مقياس للأجر. لا تُحذف أذكارك أو إنجازاتك إذا ذبلت الغرسة.</p><div class="stats">${stat(count, "غرسات حية")}${stat(seedTotal, "بذور في المخزن")}${stat(g.plots * 6 - count, "مساحات شاغرة")}</div><div class="row wrap"><button class="primary" onclick="go('adhkar')">اذكري الله</button><button onclick="openSeeds()">ازرعي بذرة</button><button onclick="go('memories')">حديقة الذكريات</button></div><p class="muted small-text">${account ? "الحديقة التفاعلية قيد التجربة؛ " + (s.gardenConflict ? "يوجد تعارض محفوظ بين جهازين." : s.gardenRemoteReady ? (s.gardenDirty ? "بانتظار مزامنة الحديقة." : "مرتبطة بحسابك.") : "الحفظ على هذا الجهاز حتى اكتمال مزامنة الحديقة.") : "وضع الضيف • محفوظة على هذا الجهاز."}</p>${s.gardenConflict ? '<button onclick="openGardenConflict()">مراجعة نسخة الجهازين</button>' : ""}</section>
  ${warnings.length ? `<section class="card care-warning" role="status"><b>🌿 غرسات تحتاج رعايتك</b><p>${warnings.length} غرسات لم تُسقَ وتحتاج إلى متابعة. تفقّدي حالتها داخل البستان. الأشجار المعمّرة المحمية لا تُفقد بسبب الانقطاع.</p><button onclick="showCareAlerts()">عرض التنبيهات</button></section>` : ""}
  <details class="card"><summary>السجل السابق للغرسات ومعلوماتها</summary>
  ${count? `<div class="care-plants">${plants.map(p=>`<button class="plant-choice" onclick="openOwnedOlive('${esc(p.id)}')"><b>${Life.species[p.species].name}</b><small>${p.label||Life.stages[p.level]} · ${healthNames[p.status]}</small><span class="mini-health"><i style="width:${Math.max(0,p.health)}%"></i></span></button>`).join("")}</div>`:"<p>لا توجد غرسات بعد.</p>"}
  ${lost?`<h3>غرسات محفوظة في سجل الحديقة</h3>${g.plants.filter(p=>p.lostOn).map(p=>`<p>${esc(Life.species[p.species]?.name||p.species)} · زرعت ${esc(p.planted)} · فقدت ${esc(p.lostOn)}</p>`).join("")}`:""}</details>
  <section class="card"><h2>تخصيص الحديقة</h2><div class="row wrap"><button onclick="openSeeds()">مخزن البذور</button><button onclick="go('treasures')">كنوز غِراسي</button><button onclick="openVacation()">وضع الإجازة</button><button onclick="expandCare()" ${seedTotal < rewardPolicy().expansionCost ? "disabled" : ""}>توسعة (${fmt(rewardPolicy().expansionCost)} بذور)</button></div><p class="muted">كل توسعة تفتح ست مساحات جديدة. جميع البذور مجانية.</p><div class="decor-options">${[
    ["pond", "بركة"],
    ["bench", "مقعد"],
    ["wildlife", "طيور وفراشات"],
  ]
    .map(
      ([id, label]) =>
        `<label><input type="checkbox" ${g.decor[id] ? "checked" : ""} onchange="setCareDecor('${id}',this.checked)">${label}</label>`,
    )
    .join(
      "",
    )}</div><button onclick="go('settings')">اختيار الفصل والإضاءة</button><button onclick="downloadCareCalendar()">تنبيهات التقويم</button><p class="muted">التقويم اختياري؛ مواعيده تقديرية وتحتاج تحديثًا بعد العناية.</p><p class="muted">فقدت ${lost} غرسة رمزية. سجلك وإحصائيات الذكر لم تتغير.</p></section>`;
}
function openSeeds() {
  const g = careState();
  if (!g) return;
  modal(
    `<h2>مخزن البذور</h2><p>بذور البداية والمكافآت والحصاد، منفصلة عن حق الغرسة الأساسية المجانية لكل ذكر.</p><div class="seed-grid">${Object.entries(
      Life.species,
    )
      .map(
        ([id, k]) =>
          `<button onclick="chooseCareSeed('${id}')" ${g.seeds[id]>0 ? "" : "disabled"}><span>${k.icon}</span><b>${k.name}</b><small>${g.seeds[id]||0} بذور</small></button>`,
      )
      .join(
        "",
      )}</div><p class="muted">إهداء البذور متاح للحسابات المتصلة عبر رمز صديق، دون إظهار البريد أو أعداد الأذكار.</p><button onclick="openSeedGifts()">إهداء واستلام البذور</button><button onclick="closeModal()">إغلاق</button>`,
  );
}
function chooseStarterSeed(kind){openOrchardPlant("",kind);}
function chooseCareSeed(kind){if(!careState()?.seeds[kind])return toast("لا توجد بذرة في المخزن");modal(`<h2>زراعة غرسة مكافأة</h2><p>تُخصم بذرة واحدة من المخزن، دون المساس بحقوق الأذكار المجانية.</p><button class="primary" onclick="plantCare('${kind}')">زراعة ${Life.species[kind].name}</button><button onclick="openSeeds()">رجوع</button>`);}
function plantCare(kind) {
  const g = careState();
  if(account&&(!s.gardenRemoteReady||s.gardenConflict))return toast("انتظري مزامنة الحديقة.");
  if (!g || !Life.plant(g, kind, careActivity(), today(), uid(),rewardPolicy(),null,null,{source:"reward"}))
    return toast("لا توجد بذرة أو مساحة متاحة");
  gardenSelected = g.plants.at(-1).id;
  careView.index = Math.floor((Life.activePlants(g).length - 1) / 6);
  gardenEffect = "plant";
  gardenChanged();
  closeModal();
  openOwnedOlive(gardenSelected);
  toast("زُرعت غرسة مكافأة من المخزن.");
}
function selectCare(id) {
  const p = Life.activePlants(careState());
  const idx = p.findIndex((x) => x.id === id);
  if (idx < 0) return;
  gardenSelected = id;
  careView.index = Math.floor(idx / 6);
  render();
}
function doCare(action) {
  const g = careState();
  if (
    !g ||
    !Life.act(
      g,
      gardenSelected,
      action,
      careActivity(),
      today(),
      daily(today()).done,
    )
  )
    return toast("أكملي شرط العناية أولًا");
  gardenEffect = action;
  gardenChanged();
  render();
  toast(
    {
      water: "تم ري الغرسة",
      fertilize: "تم تسميد الغرسة",
      harvest: "أضيفت بذرة إلى المخزن",
      rescue: "تم إنقاذ الغرسة",
    }[action],
  );
}
function showCareAlerts() {
  const g = careState(),
    activity = careActivity();
  const list = Life.scenePlants(g, activity, today()).filter(
    (p) => p.inactive >= (p.annual?Annual.annualPolicy(p.annual.rules).warnings:Rewards.rulesFor(p).warnings)[0],
  );
  modal(
    `<h2>تنبيهات العناية</h2>${list.map((p) => `<p>${Life.species[p.species].icon} ${Life.species[p.species].name} · ${p.inactive} يومًا دون عناية · متبقٍ ${p.completedOn&&Annual.annualPolicy(p.annual?.rules).protectMature?"محمية من الفقد":Math.max(0,(p.annual?Annual.annualPolicy(p.annual.rules).decay[3]:Rewards.rulesFor(p).decay[3])-p.inactive)+" أيام"}</p>`).join("")}<p>يمكنك العودة للذكر أو تفعيل الإجازة قبل انتهاء مدة الحماية. هذه تنبيهات داخل التطبيق؛ يمكنك تنزيل مواعيد متوقعة للتقويم، وتعديلها بعد العناية. ليست تنبيهات دفع تلقائية.</p><button onclick="downloadCareCalendar()">تنزيل تنبيهات التقويم</button><button onclick="closeModal()">حسنًا</button>`,
  );
}
function openVacation() {
  const g = careState();
  if (!g) return;
  const cur = g.vacations.find((v) => v.start <= today() && v.end >= today());
  modal(
    `<h2>وضع الإجازة</h2><p>نحفظ الغرسات من الذبول طوال الإجازة، دون تسجيل أذكار غير منجزة أو تعديل الاستمرارية. حتى ${rewardPolicy().vacationDays} يومًا، مرة كل ${rewardPolicy().vacationCooldown} يومًا.</p>${cur ? `<p>إجازتك حتى ${esc(cur.end)}</p>` : `<form onsubmit="event.preventDefault();activateVacation(this.days.value)"><label>مدة الإجازة بالأيام<input name="days" type="number" min="1" max="${rewardPolicy().vacationDays}" value="${Math.min(7,rewardPolicy().vacationDays)}" required></label><button class="primary">تفعيل الإجازة</button></form>`}<button onclick="closeModal()">إغلاق</button>`,
  );
}
function activateVacation(n) {
  if (!Life.vacation(careState(), today(), n,rewardPolicy()))
    return toast("تحققي من مدة الإجازة والفاصل بين الإجازات");
  gardenChanged();
  closeModal();
  render();
  toast("تم تفعيل وضع الإجازة");
}
function expandCare() {
  if (!Life.expand(careState(),rewardPolicy()))
    return toast("التوسعة تحتاج بذورًا عادية ومساحة متاحة");
  gardenChanged();
  render();
  toast("اتسعت الحديقة بست مساحات");
}
function setCareDecor(id, enabled) {
  Life.decoration(careState(), id, enabled);
  gardenChanged();
  drawCare();
}
function careMove(action, value = 0) {
  if (action === "walk") {
    careView.walk = !careView.walk;
    careView.x = 0;
    careView.z = 3.4;
    careView.yaw = 0;
  }
  if (action === "turn") {
    if (careView.walk) careView.yaw = (careView.yaw + value + 360) % 360;
    else careView.angle = (careView.angle + value + 360) % 360;
  }
  if (action === "zoom")
    careView.zoom = Math.max(0.8, Math.min(1.5, careView.zoom + value));
  if (action === "step") {
    const yaw = (careView.yaw * Math.PI) / 180;
    const x = Math.max(-4.7, Math.min(4.7, careView.x + Math.sin(yaw) * value));
    const z = Math.max(
      -3.15,
      Math.min(3.4, careView.z - Math.cos(yaw) * value),
    );
    // Keep the camera on the island.
    if ((x / 5.2) ** 2 + (z / 3.7) ** 2 <= 1) {
      careView.x = x;
      careView.z = z;
    }
  }
  if (action === "plot") {
    careView.index += value;
    careView.x = 0;
    careView.z = 3.4;
    careView.yaw = 0;
  }
  if (action === "reset") {
    const idx = careView.index;
    careView = {
      angle: 0,
      zoom: 1,
      index: idx,
      walk: false,
      x: 0,
      z: 3.4,
      yaw: 0,
      care: true,
    };
  }
  if (["step", "turn", "zoom"].includes(action)) drawCare();
  else render();
}
function drawCare() {
  const g = careState(),
    el = $("careScene");
  if (!g || !el) return;
  const plants = Life.scenePlants(g, careActivity(), today()).slice(
      careView.index * 6,
      careView.index * 6 + 6,
    ),
    slot = el.querySelector("svg,canvas");
  if (!slot) return;
  try {
    Ghiras.drawGarden(slot, plants, night(), theme, season(), {
      ...careView,
      interactive:true,
      decor: g.decor,
      focus: plants.findIndex((p) => p.id === gardenSelected),
    });
  } catch {}
  const scene = el.querySelector("svg,canvas");
  let pointer;
  scene.onpointerdown = (e) => {
    if (e.isPrimary) pointer = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  scene.onpointercancel = () => (pointer = null);
  scene.onpointerup = (e) => {
    if (!pointer || pointer.id !== e.pointerId) return;
    const dx = e.clientX - pointer.x,
      dy = e.clientY - pointer.y;
    pointer = null;
    if (Math.abs(dx) > 25 && Math.abs(dx) > Math.abs(dy) * 1.2)
      careMove("turn", dx > 0 ? 25 : -25);
  };
  const effect = $("careEffect");
  if (gardenEffect && effect) {
    effect.textContent = {
      water: "💧 💧 💧",
      fertilize: "✦ 🌱 ✦",
      harvest: "🧺 ✨",
      rescue: "🤍 ✧",
      plant: "🌱 ✨",
    }[gardenEffect];
    effect.classList.remove("playing");
    void effect.offsetWidth;
    effect.classList.add("playing");
    gardenEffect = "";
  }
}
function memoryPair() {
  const g = careState();
  if (!g) return null;
  const collection = gardenAlbum === "year" ? g.years : g.months;
  const keys = Object.keys(collection).sort().reverse();
  if (!keys.includes(albumKey)) albumKey = keys[0] || "";
  return { keys, pair: collection[albumKey] };
}
function memoriesPage() {
  const g = careState();
  if (!g)
    return '<section class="card"><h2>حديقة الذكريات</h2><p>ابدئي حديقة العناية أولًا لتسجيل مراحل نموها.</p><button onclick="go(\'care\')">ابدئي الآن</button></section>';
  const { keys, pair } = memoryPair();
  return `<section class="card"><div class="row"><h2>حديقة الذكريات</h2><button onclick="go('care')">حديقتي</button></div><p>يُحفظ وصف الحديقة القابل لإعادة الرسم عند زيارة غِراس. تظهر صور بستان الزيتون الفعلية في ألبوم اللقطات المحلية عند زيارة البستان، دون اختلاق صور لأيام لم تزوري فيها التطبيق.</p><div class="tabs"><button class="${gardenAlbum === "month" ? "active" : ""}" onclick="changeAlbum('month')">شهري</button><button class="${gardenAlbum === "year" ? "active" : ""}" onclick="changeAlbum('year')">سنوي</button></div><label>${gardenAlbum === "month" ? "الشهر" : "السنة"}<select onchange="albumKey=this.value;render()">${keys.map((k) => `<option ${k === albumKey ? "selected" : ""}>${esc(k)}</option>`).join("")}</select></label></section>${
    pair
      ? `<section class="card"><h2>من أين بدأتِ وإلى أين وصلتِ</h2><div class="memory-grid">${[
          ["first", "البداية"],
          ["last", "آخر زيارة"],
        ]
          .map(
            ([id, label]) =>
              `<article><div id="memory-${id}"><svg viewBox="0 0 980 462" aria-label="صورة الحديقة"></svg></div><b>${label} · ${esc(pair[id].day)}</b><small>${pair[id].plants.length} غرسات حية</small></article>`,
          )
          .join(
            "",
          )}</div>${stats([(gardenAlbum === "month" ? pair.last.monthCount : pair.last.yearCount) ?? Math.max(0, pair.last.count - pair.first.count), "أذكار الفترة"], [Math.max(0, pair.last.planted - pair.first.planted), "غرسات جديدة"], [Math.max(0, pair.last.lost - pair.first.lost), "غرسات مفقودة"])}<p class="muted">الغرسات الجديدة والمفقودة تعكس الفرق بين اللقطتين. أعداد الذكر تخص الفترة حتى آخر لقطة.</p><label><input id="memoryShareNumbers" type="checkbox"> تضمين الأرقام عند المشاركة (اختياري)</label><button class="primary" onclick="exportMemory()">تنزيل / مشاركة المقارنة</button>${gardenAlbum==="year"?'<button onclick="exportYearVideo()">فيديو حصاد السنة</button>':""}</section>`
      : ""
  }<section class="card"><h2>لقطات بستاني الفعلية</h2><p class="muted">تُلتقط تلقائيًا عند زيارة بستان الزيتون في مراحل النمو، وتُحفظ الصور على هذا الجهاز فقط في هذه النسخة. الألبوم الوصفي محفوظ مع حسابك.</p><div id="orchardPhotoAlbum" role="status">جاري قراءة الصور…</div></section><section class="card"><h2>اليوميات الأخيرة</h2>${Object.keys(g.memories)
    .sort()
    .reverse()
    .slice(0, 14)
    .map(
      (d) =>
        `<div class="row entry"><span>${esc(d)}</span><span>${g.memories[d].plants.length} غرسات · ${g.memories[d].count} ذكر مسجل</span></div>`,
    )
    .join("")}</section>`;
}
function changeAlbum(mode) {
  gardenAlbum = mode;
  albumKey = "";
  render();
}
function drawMemory() {
  void renderOrchardPhotos();
  const p = memoryPair()?.pair;
  if (!p) return;
  for (const k of ["first", "last"]) {
    const frame = p[k],
      slot = $("memory-" + k)?.querySelector("svg");
    if (!slot) continue;
    try {
      Ghiras.drawGarden(
        slot,
        Life.framePlants(frame).slice(0, 12),
        frame.night,
        {},
        frame.season,
        { care: true, decor: frame.decor },
      );
    } catch {}
  }
}
async function exportMemory() {
  const owner = s,
    p = memoryPair()?.pair;
  if (!p) return;
  const include = $("memoryShareNumbers")?.checked;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1240;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#F6F3EB";
  ctx.fillRect(0, 0, 1080, 1240);
  ctx.fillStyle = "#426B80";
  ctx.textAlign = "center";
  ctx.font = "bold 52px Arial";
  ctx.fillText("غِراس • حديقة الذكريات", 540, 72);
  for (let i = 0; i < 2; i++) {
    const key = i ? "last" : "first";
    const el = $("memory-" + key)?.querySelector("svg");
    if (!el) return;
    const clone = el.cloneNode(true);
    clone.setAttribute("width", "980");
    clone.setAttribute("height", "462");
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const url = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(clone)], {
        type: "image/svg+xml",
      }),
    );
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      ctx.drawImage(image, 40, 100 + i * 530, 1000, 462);
      ctx.font = "30px Arial";
      ctx.fillStyle = "#426B80";
      ctx.fillText(
        p[key].day + (include ? " · " + p[key].count + " ذكر مسجل" : ""),
        540,
        600 + i * 530,
      );
    } catch {
      return toast("تعذّر إنشاء صورة الذكريات");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  canvas.toBlob((blob) => {
    if (blob && s === owner) download(blob, "ghiras-memories.png");
  }, "image/png");
}

function openGardenConflict() {
  if (!s.gardenConflict) return;
  modal(
    '<h2>نسختان للحديقة</h2><p>تغيرت الحديقة على جهاز آخر قبل المزامنة. النسختان محفوظتان؛ اختيار واحدة لا يمس سجل الأذكار.</p><button onclick="resolveGardenConflict(true)">اعتماد نسخة هذا الجهاز</button><button onclick="resolveGardenConflict(false)">اعتماد النسخة السحابية</button><button onclick="closeModal()">لاحقًا</button>',
  );
}
function resolveGardenConflict(local) {
  const c = s.gardenConflict;
  if (!c) return;
  if(local&&c.state.plants.some(p=>!s.gardenCare?.plants.some(q=>q.id===p.id&&q.planId===p.planId)))return toast("النسخة المحلية لا تتضمن جميع الغرسات السحابية. اعتمدي النسخة السحابية أولًا؛ تبقى المحلية محفوظة احتياطيًا.");
  // Preserve the alternate copy locally instead of silently deleting it.
  s.gardenConflictBackup = local ? c.state : s.gardenCare;
  const currentTreasure=Rewards.treasureState(s.gardenCare), remoteTreasure=Rewards.treasureState(c.state);
  const claims={...remoteTreasure.claimed,...currentTreasure.claimed};
  const wishes={...remoteTreasure.wishes,...currentTreasure.wishes};
  s.gardenCloudRevision = c.revision;
  if (local) s.gardenDirty = uid();
  else {
    s.gardenCare = c.state;
    delete s.gardenDirty;
  }
  Object.assign(Rewards.treasureState(s.gardenCare),{claimed:claims,wishes});
  s.gardenDirty=uid();
  delete s.gardenConflict;
  save();
  closeModal();
  render();
  schedule();
}
function gardenRiskBanner() {
  const g = careState();
  if (!g) return "";
  const plants = Life.scenePlants(g, careActivity(), today());
  const warnings = plants.filter((p) => p.inactive >= (p.annual?Annual.annualPolicy(p.annual.rules).warnings:Rewards.rulesFor(p).warnings)[0]);
  const recent = g.plants.some((p) => p.lostOn === today());
  return warnings.length || recent
    ? `<section class="card care-warning"><b>🌿 ${warnings.length ? "حديقتك تحتاج إلى رعاية" : "يمكنك زرع غرسة بديلة"}</b><p>${warnings.length ? "راجعي التنبيهات قبل انتهاء فترة الذبول." : "سجل الذكر والإنجازات محفوظ كما هو."}</p><button onclick="go('care')">فتح حديقة العناية</button></section>`
    : "";
}
function downloadCareCalendar() {
  const dates = Life.warningSchedule(careState(), careActivity(), today());
  if (!dates.length) return toast("لا توجد مواعيد تنبيه متوقعة");
  download(
    new Blob([Life.careCalendar(dates)], {
      type: "text/calendar;charset=utf-8",
    }),
    "ghiras-garden-reminders.ics",
  );
}

function rewardReady(){
 return !account||(!busy&&s.gardenRemoteReady&&!s.gardenConflict&&!s.gardenDirty&&!s.queue?.length&&!Object.values(s.extraDays||{}).some(x=>x.pending));
}
function treasuresPage(){
 const g=careState(),policy=rewardPolicy(),extras=s.extraDays||{},total=Rewards.extraCount(extras,today());
 const progress=(n,max)=>bar(Math.min(100,Math.round(100*n/max)));
 if(!g)return `<section class="card"><h2>كنوز غِراسي</h2><p>مجموع الذكر الإضافي: ${fmt(total)}</p><button class="primary" onclick="startCare();go('treasures')">ابدئي حديقتك لفتح الكنوز</button></section>`;
 const items=Rewards.available(g,policy,extras,Rewards.bestStreak(careActivity(),today()),today()),t=Rewards.treasureState(g),wish=Rewards.wishProgress(g,extras,today());
 const group=cat=>items.filter(x=>x.category===cat).map(x=>`<article class="reward-tile"><h3>${esc(x.label)}</h3><p>${fmt(Math.min(x.current,x.goal))} / ${fmt(x.goal)}</p>${progress(x.current,x.goal)}<p>${Life.species[x.kind].icon} ${fmt(x.qty)} بذور ${Life.species[x.kind].name}</p><button onclick="claimTreasure('${x.id}')" ${x.claimed||x.current<x.goal?"disabled":""}>${x.claimed?"تم الاستلام":"استلام مجانًا"}</button></article>`).join("");
 return `<section class="card"><div class="row"><h2>كنوز غِراسي</h2><button onclick="go('care')">حديقتي</button></div><p class="muted">العدد لا يصفر عند فتح الصندوق؛ المكافأة لكل محطة مرة واحدة.</p><div class="reward-total"><b>${fmt(total)}</b><span>ذكر إضافي تراكمي</span></div></section><section class="card"><h2>الصناديق المجانية</h2><div class="reward-grid">${group("box")}</div></section><section class="card"><h2>أمنيات الحديقة</h2>${wish?`<h3>${Life.species[wish.kind].icon} ${Life.species[wish.kind].name}</h3><p>${fmt(wish.current)} / ${fmt(wish.goal)}</p>${progress(wish.current,wish.goal)}<button onclick="receiveWish()" ${wish.current<wish.goal?"disabled":""}>تحقيق الأمنية</button>`:`<p>اختاري غرسة نادرة، وواصلي الذكر الإضافي لتحقيقها.</p><div class="reward-grid">${Rewards.rareSpecies.map((k,i)=>`<button onclick="chooseWish(${i})" ${t.wishes[k]?"disabled":""}>${Life.species[k].icon} ${Life.species[k].name} · ${t.wishes[k]?"تمت":fmt(policy.wishAt[i])}</button>`).join("")}</div>`}</section><section class="card"><h2>مكافآت الاستمرارية</h2><div class="reward-grid">${group("streak")}</div></section><section class="card"><h2>البذور النادرة</h2><div class="reward-grid">${Rewards.rareSpecies.map(k=>`<button onclick="go('care');openSeeds()">${Life.species[k].icon} ${Life.species[k].name} · ${fmt(g.seeds[k]||0)}</button>`).join("")}</div></section>`;
}
function claimTreasure(id){
 if(!rewardReady())return toast("انتظري اكتمال مزامنة الحديقة والأذكار");
 if(Rewards.claim(careState(),rewardPolicy(),id,s.extraDays,Rewards.bestStreak(careActivity(),today()),today())){gardenChanged();render();toast("أضيفت المكافأة إلى مخزن البذور");}
 else toast("المكافأة غير متاحة أو سبق استلامها");
}
function chooseWish(i){
 if(!rewardReady())return toast("انتظري اكتمال المزامنة");
 if(Rewards.selectWish(careState(),rewardPolicy(),i,s.extraDays,today())){gardenChanged();render();}
}
function receiveWish(){
 if(!rewardReady())return toast("انتظري اكتمال المزامنة");
 if(Rewards.claimWish(careState(),s.extraDays,today())){gardenChanged();render();toast("تحققت أمنيتك");}
}
async function refreshRewardPolicy(){
 if(!db)return;
 void refreshAnnualPolicy();
 const state=s;
 try{const row=await data(db.from("ghiras_reward_policy").select("configuration,revision").eq("id",1).single());if(state===s&&Rewards.validatePolicy(row.configuration)){s.rewardPolicy=row.configuration;s.rewardPolicyRevision=row.revision;save();}}catch{}
}
async function openRewardAdmin(){
 if(!account||!canManage)return;
 const owner=account;
 try{
 const row=await data(db.from("ghiras_reward_policy").select("configuration,revision").eq("id",1).single());
 if(owner!==account||!canManage)return;
 const p=Rewards.validOrDefault(row.configuration);
 modal(`<form id="rewardAdmin"><h2>إعدادات المكافآت والنمو</h2><p>القيم الجديدة للغرسات الجديدة؛ ما سبق استلامه لا يتكرر. الأمنيات القائمة تحتفظ بهدفها.</p>${Object.entries(Rewards.fields).map(([k,f])=>`<fieldset><legend>${esc(f.label)}</legend><div class="admin-numbers">${(f.n?p[k]:[p[k]]).map((n,i)=>`<label>${f.n?"القيمة "+(i+1):"العدد"}<input required type="number" name="${k}-${i}" min="${f.min}" max="${f.max}" step="1" value="${n}"></label>`).join("")}</div></fieldset>`).join("")}<p role="status"></p><button class="primary">حفظ الإعدادات</button><button type="button" onclick="closeModal()">إغلاق</button></form>`);
 $("rewardAdmin").onsubmit=async e=>{e.preventDefault();const f=e.target,msg=f.querySelector("[role=status]"),b=f.querySelector("button");if(owner!==account||!canManage)return;
 const next={version:1};for(const [k,v] of Object.entries(Rewards.fields))next[k]=v.n?Array.from({length:v.n},(_,i)=>Number(f.elements[k+"-"+i].value)):Number(f.elements[k+"-0"].value);
 if(!Rewards.validatePolicy(next)){msg.textContent="راجعي ترتيب القيم ومدد التنبيه والإجازة.";return;}
 b.disabled=true;
 try{const rows=await data(db.from("ghiras_reward_policy").update({configuration:next,revision:row.revision+1,updated_at:new Date().toISOString()}).eq("id",1).eq("revision",row.revision).select("revision"));if(!rows.length)throw Error("conflict");if(account===owner){s.rewardPolicy=next;s.rewardPolicyRevision=rows[0].revision;save();closeModal();toast("تم حفظ إعدادات غِراس");}}catch{msg.textContent="لم يتم الحفظ؛ أعيدي فتح الإعدادات وتحققي من الاتصال.";}finally{b.disabled=false;}
 };
 }catch{toast("تعذر تحميل إعدادات المكافآت");}
}

// Render only actual monthly snapshots; export on device, never upload.
let videoExporting=false;
async function exportYearVideo(){
 if(videoExporting)return;
 const g=careState(),owner=s,year=albumKey,include=$("memoryShareNumbers")?.checked;
 if(!g||!year)return;
 if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)return toast("متصفحك لا يدعم إنشاء الفيديو؛ يمكنك تنزيل صورة المقارنة.");
 const monthly=Object.entries(g.months).filter(([k])=>k.startsWith(year)).sort(([a],[b])=>a.localeCompare(b)).map(([,pair])=>pair.last);
 const first=g.years[year]?.first,frames=[first,...monthly].filter(Boolean).filter((x,i,a)=>i===0||x.day!==a[i-1].day);
 if(frames.length<2)return toast("يلزم وجود لقطتين محفوظتين على الأقل.");
 videoExporting=true;toast("جاري إعداد فيديو الذكريات…");
 const c=document.createElement("canvas");c.width=720;c.height=960;const ctx=c.getContext("2d"),pictures=[];
 try{
  for(const f of frames){
   const container=document.createElement("div"),slot=document.createElementNS("http://www.w3.org/2000/svg","svg");container.append(slot);
   Ghiras.drawGarden(slot,Life.framePlants(f).slice(0,12),f.night,{},f.season,{care:true,decor:f.decor});
   const svg=container.firstElementChild;svg.setAttribute("xmlns","http://www.w3.org/2000/svg");svg.setAttribute("width","980");svg.setAttribute("height","462");
   const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:"image/svg+xml"}));
   try{const img=new Image();img.src=url;await img.decode();pictures.push({img,f});}finally{URL.revokeObjectURL(url);}
  }
  const stream=c.captureStream(12),type=["video/webm;codecs=vp8","video/mp4","video/webm"].find(x=>MediaRecorder.isTypeSupported(x));
  const rec=new MediaRecorder(stream,type?{mimeType:type,videoBitsPerSecond:1500000}:{}),chunks=[];
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  const ended=new Promise((ok,fail)=>{rec.onstop=ok;rec.onerror=fail;});
  rec.start();
  for(const {img,f} of pictures){if(s!==owner)break;ctx.fillStyle="#F6F3EB";ctx.fillRect(0,0,720,960);ctx.fillStyle="#426B80";ctx.textAlign="center";ctx.font="bold 56px Arial";ctx.fillText("غِراس",360,120);ctx.font="28px Arial";ctx.fillText("حصاد السنة "+year,360,175);ctx.drawImage(img,20,250,680,321);ctx.font="30px Arial";ctx.fillText(f.day,360,665);ctx.fillText(f.plants.length+" غرسات حية",360,727);if(include)ctx.fillText(f.yearCount+" ذكرًا خلال السنة",360,790);await new Promise(r=>setTimeout(r,1250));}
  rec.stop();await ended;stream.getTracks().forEach(t=>t.stop());
  if(s===owner&&chunks.length)download(new Blob(chunks,{type:rec.mimeType}),"ghiras-"+year+(rec.mimeType.includes("mp4")?".mp4":".webm"));
 }catch{toast("تعذر إنشاء الفيديو. يمكنك تنزيل المقارنة بدلًا منه.");}finally{videoExporting=false;}
}

let giftBusy=false;
async function openSeedGifts(){
 if(!account)return toast("سجّلي الدخول إلى حساب غِراس لإهداء البذور.");
 if(!careState())return toast("ابدئي حديقتك أولًا.");
 const owner=account;
 try{const v=await data(db.rpc("ghiras_seed_gift",{action:"list"}));if(account!==owner)return;
 modal(`<h2>هدايا البذور</h2><p>شاركي رمزك مع صديق تختارينه. لا يظهر بريدك أو عدد أذكارك.</p><label>رمز حديقتك<input readonly dir="ltr" value="${esc(v.code)}" onclick="this.select()"></label><form id="giftForm"><label>رمز الصديق<input name="friend" required dir="ltr" placeholder="رمز الحديقة" pattern="[0-9a-fA-F-]{36}"></label><label>اختر بذرة<select name="kind">${Object.entries(Life.species).filter(([k])=>careState().seeds[k]>0).map(([k,x])=>`<option value="${k}">${esc(x.name)} · ${fmt(careState().seeds[k])}</option>`).join("")}</select></label><button class="primary" ${Object.values(careState().seeds).some(n=>n>0)?"":"disabled"}>إهداء بذرة واحدة</button></form><h3>الهدايا</h3>${v.gifts.map(x=>`<div class="entry row"><span>${x.direction==="sent"?"أرسلتِ":"وصلتك"} ${Life.species[x.species]?.name||"بذرة"}</span>${x.direction==="received"&&!x.claimed_at?`<button onclick="claimSeedGift('${esc(x.id)}')">استلام</button>`:`<small>${x.claimed_at?"تم الاستلام":"بانتظار الاستلام"}</small>`}</div>`).join("")||"<p>لا توجد هدايا بعد.</p>"}<button onclick="closeModal()">إغلاق</button>`);
 $("giftForm").onsubmit=e=>{e.preventDefault();const f=e.target,friend=f.friend.value.trim().toLowerCase(),kind=f.kind.value;if(!/^[0-9a-f-]{36}$/.test(friend)||!Life.species[kind])return toast("أدخلي رمز صديق صحيحًا");if(!confirm("إرسال بذرة "+Life.species[kind].name+" إلى هذا الرمز؟"))return;sendSeedGift(friend,kind);};
 }catch{toast("تعذر تحميل الهدايا. تحققي من الاتصال.");}
}
async function sendSeedGift(friend,kind){
 if(giftBusy||!rewardReady())return toast("انتظري اكتمال مزامنة الحديقة");
 const prior=s.giftDraft;
 if(prior&&(prior.friend!==friend||prior.kind!==kind))return toast("يوجد إرسال غير مؤكد؛ أعيدي المحاولة بالرمز والبذرة نفسيهما.");
 const draft=s.giftDraft??={id:uid(),friend,kind};save();
 await performGift({action:"send",request_id:draft.id,friend_code:friend,kind,expected:s.gardenCloudRevision},true);
}
async function claimSeedGift(id){
 if(giftBusy||!rewardReady())return toast("انتظري اكتمال مزامنة الحديقة");
 await performGift({action:"claim",request_id:id,expected:s.gardenCloudRevision},false);
}
async function performGift(args,sending){
 const owner=account,state=s;giftBusy=true;
 try{const v=await data(db.rpc("ghiras_seed_gift",args));if(!v.ok)throw Error("gift failed");
 if(s!==state||account!==owner)return;
 if(sending)delete s.giftDraft;save();closeModal();await sync();if(s===state){render();toast(sending?"تم إرسال البذرة":"تم استلام البذرة");}
 }catch(e){if(s===state){if(sending&&["invalid friend code","invalid species","no seed available","garden changed","garden required"].includes(e.message)){delete s.giftDraft;save();}toast("لم يُؤكّد النقل. تحققي من الرمز والمزامنة ثم أعيدي المحاولة.");schedule();}}finally{giftBusy=false;}
}

// The new, separately versioned annual configuration does not modify the
// old reward policy or the rules pinned to previously planted cycles.
async function refreshAnnualPolicy(){
 const state=s;if(!db)return;
 try{const row=await data(db.from("ghiras_annual_policy").select("configuration,revision").eq("id",1).single());if(state===s&&Annual.validateAnnual(row.configuration)){s.annualPolicy=row.configuration;s.annualPolicyRevision=row.revision;save();}}catch{}
}
async function openAnnualAdmin(){
 if(!account||!canManage||!db)return;
 const owner=account;
 try{
 const row=await data(db.from("ghiras_annual_policy").select("configuration,revision").eq("id",1).single());
 if(account!==owner||!canManage)return;
 const p=Annual.annualPolicy(row.configuration);
 modal(`<form id="annualAdmin"><h2>النمو السنوي والبساتين</h2><p>تُطبق هذه القواعد على الدورات الجديدة فقط؛ لا تُختصر سنوات الغرسات الحالية.</p>
 <label>أيام الإنجاز لاكتمال دورة<input name="duration" type="number" min="7" max="3650" required value="${p.duration}"></label>
 ${[["stages","مراحل النمو الست (أيام الإنجاز)"],["decay","العطش، الذبول، الخطر، الفقد"],["warnings","أيام التنبيه"]].map(([key,label])=>`<fieldset><legend>${label}</legend><div class="admin-numbers">${p[key].map((v,i)=>`<label>${key==="stages"?Annual.stageNames[i+1]:i+1}<input name="${key}-${i}" type="number" min="1" max="3650" value="${v}" required></label>`).join("")}</div></fieldset>`).join("")}
 <label>بذور مكافأة الدورة<input name="annualSeeds" min="0" max="100" type="number" required value="${p.annualSeeds}"></label><label>عدد الغرسات في مساحة البستان<input name="orchardSize" min="1" max="6" type="number" required value="${p.orchardSize}"></label><label><input name="protectMature" type="checkbox" ${p.protectMature?"checked":""}> حماية الغرسات المعمّرة من الفقد</label><p role="status"></p><button class="primary">حفظ</button><button type="button" onclick="closeModal()">إلغاء</button></form>`);
 $("annualAdmin").onsubmit=async e=>{
 e.preventDefault();if(account!==owner||!canManage)return;const f=e.target,status=f.querySelector("[role=status]"),b=f.querySelector("button");const next={version:1,duration:Number(f.duration.value),annualSeeds:Number(f.annualSeeds.value),orchardSize:Number(f.orchardSize.value),protectMature:f.protectMature.checked};
 for(const k of ["stages","decay","warnings"])next[k]=p[k].map((_,i)=>Number(f.elements[k+"-"+i].value));
 if(!Annual.validateAnnual(next))return status.textContent="راجعي ترتيب المراحل والتنبيهات والمدة.";
 b.disabled=true;try{const rows=await data(db.from("ghiras_annual_policy").update({configuration:next,revision:row.revision+1,updated_at:new Date().toISOString()}).eq("id",1).eq("revision",row.revision).select("revision"));if(!rows.length)throw Error("conflict");if(account===owner){s.annualPolicy=next;s.annualPolicyRevision=rows[0].revision;save();closeModal();toast("تم حفظ إعدادات النمو السنوي.");}}catch{status.textContent="تعذّر الحفظ؛ أعيدي فتح لوحة الإعدادات.";}finally{b.disabled=false;}
 };
 }catch{toast("تعذر تحميل إعدادات النمو السنوي.");}
}
