// Enhanced garden is an opt-in extension; legacy gardens and dhikr records
// remain unchanged. State belongs to the current guest/account local record.
const Life = Ghiras.life;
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
const careActivity = () => Life.dailyActivity(s.records, s.extraDays);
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
  Life.reconcile(g, activity, date, daily(date).done);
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
function startCare() {
  if (careState()) return go("care");
  if (account && !s.gardenRemoteReady)
    return toast("انتظري اكتمال مزامنة الحساب قبل إنشاء الحديقة.");
  s.gardenCare = Life.createGarden(today());
  gardenChanged();
  go("care");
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
    return `<section class="card garden-intro"><div class="eyebrow">حديقة غِراس الجديدة</div><h2>ازرعي حديقة تشبهك</h2><p>اختاري أول بذرة، واعتني بها مع وردك اليومي. تبقى حديقتك السابقة وسجل أذكارك محفوظين كما هما.</p><button class="primary" onclick="startCare()">ابدئي حديقتك التفاعلية</button><button onclick="go('home')">حديقتي السابقة</button></section><section class="card"><h2>بذور البداية المجانية</h2><div class="seed-grid">${Object.entries(
      Life.species,
    )
      .map(([id, k]) => `<div><span>${k.icon}</span><b>${k.name}</b></div>`)
      .join("")}</div></section>`;
  const activity = careActivity(),
    plants = Life.scenePlants(g, activity, today()),
    count = plants.length,
    lost = g.plants.filter((p) => p.lostOn).length;
  const warnings = plants
    .filter((p) => p.inactive >= 7)
    .sort((a, b) => b.inactive - a.inactive);
  const currentVacation = g.vacations.find(
    (v) => v.start <= today() && v.end >= today(),
  );
  const seedTotal = Object.values(g.seeds).reduce((n, v) => n + v, 0);
  const current = plants.find((p) => p.id === gardenSelected);
  const selected = current || plants[0];
  if (selected) gardenSelected = selected.id;
  else gardenSelected = "";
  const maxPlot = Math.max(1, Math.ceil(count / 6));
  careView.index = Math.max(0, Math.min(careView.index, maxPlot - 1));
  return `<section class="card care-head"><div class="row"><div><div class="eyebrow">حديقة غِراس التفاعلية</div><h2>حديقةٌ تنمو معك</h2></div><button class="ghost" onclick="go('home')">الحديقة السابقة</button></div><p class="muted">رمز للاستمرارية لا مقياس للأجر. لا تُحذف أذكارك أو إنجازاتك إذا ذبلت الغرسة.</p><div class="stats">${stat(count, "غرسات حية")}${stat(seedTotal, "بذور في المخزن")}${stat(g.plots * 6 - count, "مساحات شاغرة")}</div><div class="row wrap"><button class="primary" onclick="go('adhkar')">اذكري الله</button><button onclick="openSeeds()">ازرعي بذرة</button><button onclick="go('memories')">حديقة الذكريات</button></div><p class="muted small-text">${account ? "الحديقة التفاعلية قيد التجربة؛ " + (s.gardenConflict ? "يوجد تعارض محفوظ بين جهازين." : s.gardenRemoteReady ? (s.gardenDirty ? "بانتظار مزامنة الحديقة." : "مرتبطة بحسابك.") : "الحفظ على هذا الجهاز حتى اكتمال مزامنة الحديقة.") : "وضع الضيف • محفوظة على هذا الجهاز."}</p>${s.gardenConflict ? '<button onclick="openGardenConflict()">مراجعة نسخة الجهازين</button>' : ""}</section>
  ${warnings.length ? `<section class="card care-warning" role="status"><b>🌿 غرسات تحتاج رعايتك</b><p>${warnings.length} غرسات لم تُسقَ منذ 7 أيام أو أكثر. أقرب فقدان بعد ${Math.max(0, 30 - warnings[0].inactive)} أيام دون عناية أو وضع إجازة.</p><button onclick="showCareAlerts()">عرض التنبيهات</button></section>` : ""}
  <section class="card care-garden"><div id="careScene" class="care-scene">${gardenArt(plants.slice(careView.index * 6, careView.index * 6 + 6))}<div class="care-overlay" id="careEffect" aria-hidden="true"></div></div><div class="care-controls"><div class="row wrap"><button class="primary" onclick="careMove('walk')">${careView.walk ? "نظرة من الأعلى" : "ادخلي الحديقة"}</button><button onclick="careMove('turn',-25)" aria-label="انظري يسارًا">↶</button><button onclick="careMove('turn',25)" aria-label="انظري يمينًا">↷</button>${careView.walk ? `<button onclick="careMove('step',.65)">تقدّمي</button><button onclick="careMove('step',-.65)">ارجعي</button>` : `<button onclick="careMove('zoom',.15)">+</button><button onclick="careMove('zoom',-.15)">−</button>`}<button onclick="careMove('reset')">إعادة العرض</button></div><div class="row"><button onclick="careMove('plot',-1)" ${careView.index === 0 ? "disabled" : ""}>السابق</button><small>المساحة ${careView.index + 1} / ${maxPlot}</small><button onclick="careMove('plot',1)" ${careView.index >= maxPlot - 1 ? "disabled" : ""}>التالي</button></div></div></section>
  <section class="card"><div class="row"><h2>غرساتي</h2><span class="pill">${currentVacation ? "إجازة حتى " + esc(currentVacation.end) : "العناية اليومية"}</span></div>
  ${count ? `<div class="care-plants">${plants.map((p) => `<button class="plant-choice ${gardenSelected === p.id ? "selected" : ""}" onclick="selectCare('${esc(p.id)}')"><span class="kind">${Life.species[p.species].icon}</span><b>${Life.species[p.species].name}</b><small>${Life.stages[p.level]} · ${healthNames[p.status]}</small><span class="mini-health"><i style="width:${Math.max(0, p.health)}%"></i></span></button>`).join("")}</div>` : "<p>اختاري من مخزن البذور لتبدئي حديقة العناية.</p>"}
  ${selected ? `<div class="care-detail"><h3>${Life.species[selected.species].icon} ${Life.species[selected.species].name}</h3><div class="row"><span>${Life.stages[selected.level]}</span><b>الصحة ${Math.round(selected.health)}%</b></div>${bar(selected.health)}<p class="muted">النمو يتزايد مع الذكر. الري يتاح بعد ذكر اليوم، والتسميد والحصاد بعد إتمام ورد اليوم.</p><div class="care-actions"><button onclick="doCare('water')" ${activity[today()] && selected.watered !== today() ? "" : "disabled"}>💧 ري</button><button onclick="doCare('fertilize')" ${daily(today()).done && selected.fertilized !== today() ? "" : "disabled"}>🌱 تسميد</button><button onclick="doCare('harvest')" ${daily(today()).done && selected.level === 4 && (!selected.harvested || day(today()) - day(selected.harvested) >= 7) ? "" : "disabled"}>🧺 حصاد</button><button onclick="doCare('rescue')" ${activity[today()] && Life.plantHealth(g, selected, activity, shift(today(), -1)).inactive >= 7 && selected.rescued !== today() ? "" : "disabled"}>🤍 إنقاذ</button></div></div>` : ""}</section>
  <section class="card"><h2>تخصيص الحديقة</h2><div class="row wrap"><button onclick="openSeeds()">مخزن البذور</button><button onclick="openVacation()">وضع الإجازة</button><button onclick="expandCare()" ${g.plots >= 8 || seedTotal < 3 ? "disabled" : ""}>توسعة (3 بذور)</button></div><p class="muted">كل توسعة تفتح ست مساحات جديدة. جميع البذور مجانية.</p><div class="decor-options">${[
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
    `<h2>مخزن البذور</h2><p>بذرة إضافية عند إتمام ورد اليوم، وبذرة من حصاد غرسة ناضجة. لا مشتريات.</p><div class="seed-grid">${Object.entries(
      Life.species,
    )
      .map(
        ([id, k]) =>
          `<button onclick="plantCare('${id}')" ${g.seeds[id] && Life.activePlants(g).length < g.plots * 6 ? "" : "disabled"}><span>${k.icon}</span><b>${k.name}</b><small>${g.seeds[id]} بذور</small></button>`,
      )
      .join(
        "",
      )}</div><p class="muted">إهداء البذور للأصدقاء سيُفعّل بعد اختبار التحويل الآمن بين الحسابات.</p><button onclick="closeModal()">إغلاق</button>`,
  );
}
function plantCare(kind) {
  const g = careState();
  if (!g || !Life.plant(g, kind, careActivity(), today(), uid()))
    return toast("لا توجد بذرة أو مساحة متاحة");
  gardenSelected = g.plants.at(-1).id;
  careView.index = Math.floor((Life.activePlants(g).length - 1) / 6);
  gardenEffect = "plant";
  gardenChanged();
  closeModal();
  render();
  toast("زرعت غرسة جديدة 🌱");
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
    (p) => p.inactive >= 7,
  );
  modal(
    `<h2>تنبيهات العناية</h2>${list.map((p) => `<p>${Life.species[p.species].icon} ${Life.species[p.species].name} · ${p.inactive} يومًا دون عناية · متبقٍ ${30 - p.inactive} أيام</p>`).join("")}<p>يمكنك العودة للذكر أو تفعيل الإجازة قبل 30 يومًا. هذه تنبيهات داخل التطبيق؛ يمكنك تنزيل مواعيد متوقعة للتقويم، وتعديلها بعد العناية. ليست تنبيهات دفع تلقائية.</p><button onclick="downloadCareCalendar()">تنزيل تنبيهات التقويم</button><button onclick="closeModal()">حسنًا</button>`,
  );
}
function openVacation() {
  const g = careState();
  if (!g) return;
  const cur = g.vacations.find((v) => v.start <= today() && v.end >= today());
  modal(
    `<h2>وضع الإجازة</h2><p>نحفظ الغرسات من الذبول طوال الإجازة، دون تسجيل أذكار غير منجزة أو تعديل الاستمرارية. حتى 14 يومًا، مرة كل 30 يومًا.</p>${cur ? `<p>إجازتك حتى ${esc(cur.end)}</p>` : `<form onsubmit="event.preventDefault();activateVacation(this.days.value)"><label>مدة الإجازة بالأيام<input name="days" type="number" min="1" max="14" value="7" required></label><button class="primary">تفعيل الإجازة</button></form>`}<button onclick="closeModal()">إغلاق</button>`,
  );
}
function activateVacation(n) {
  if (!Life.vacation(careState(), today(), n))
    return toast("الإجازة متاحة مرة كل 30 يومًا");
  gardenChanged();
  closeModal();
  render();
  toast("تم تفعيل وضع الإجازة");
}
function expandCare() {
  if (!Life.expand(careState()))
    return toast("التوسعة تحتاج 3 بذور ومساحة متاحة");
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
    slot = el.querySelector("svg");
  if (!slot) return;
  try {
    Ghiras.drawGarden(slot, plants, night(), theme, season(), {
      ...careView,
      decor: g.decor,
      focus: plants.findIndex((p) => p.id === gardenSelected),
    });
  } catch {}
  const scene = el.querySelector("svg");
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
  return `<section class="card"><div class="row"><h2>حديقة الذكريات</h2><button onclick="go('care')">حديقتي</button></div><p>تُحفظ صورة قابلة لإعادة الرسم تلقائيًا عند زيارة غِراس. لا نضيف صورًا لأيام لم تزوري فيها التطبيق.</p><div class="tabs"><button class="${gardenAlbum === "month" ? "active" : ""}" onclick="changeAlbum('month')">شهري</button><button class="${gardenAlbum === "year" ? "active" : ""}" onclick="changeAlbum('year')">سنوي</button></div><label>${gardenAlbum === "month" ? "الشهر" : "السنة"}<select onchange="albumKey=this.value;render()">${keys.map((k) => `<option ${k === albumKey ? "selected" : ""}>${esc(k)}</option>`).join("")}</select></label></section>${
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
          )}</div>${stats([(gardenAlbum === "month" ? pair.last.monthCount : pair.last.yearCount) ?? Math.max(0, pair.last.count - pair.first.count), "أذكار الفترة"], [Math.max(0, pair.last.planted - pair.first.planted), "غرسات جديدة"], [Math.max(0, pair.last.lost - pair.first.lost), "غرسات مفقودة"])}<p class="muted">الغرسات الجديدة والمفقودة تعكس الفرق بين اللقطتين. أعداد الذكر تخص الفترة حتى آخر لقطة.</p><label><input id="memoryShareNumbers" type="checkbox"> تضمين الأرقام عند المشاركة (اختياري)</label><button class="primary" onclick="exportMemory()">تنزيل / مشاركة المقارنة</button></section>`
      : ""
  }<section class="card"><h2>اليوميات الأخيرة</h2>${Object.keys(g.memories)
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
  // Preserve the alternate copy locally instead of silently deleting it.
  s.gardenConflictBackup = local ? c.state : s.gardenCare;
  s.gardenCloudRevision = c.revision;
  if (local) s.gardenDirty = uid();
  else {
    s.gardenCare = c.state;
    delete s.gardenDirty;
  }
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
  const warnings = plants.filter((p) => p.inactive >= 7);
  const recent = g.plants.some((p) => p.lostOn === today());
  return warnings.length || recent
    ? `<section class="card care-warning"><b>🌿 ${warnings.length ? "حديقتك تحتاج إلى رعاية" : "يمكنك زرع غرسة بديلة"}</b><p>${warnings.length ? "راجعي التنبيهات قبل مرور 30 يومًا دون عناية." : "سجل الذكر والإنجازات محفوظ كما هو."}</p><button onclick="go('care')">فتح حديقة العناية</button></section>`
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
