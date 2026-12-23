const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  fmt = (n) => Number(n).toLocaleString("ar"),
  key = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
  day = (k) => Math.round(Date.parse(k + "T00:00:00Z") / 86400000),
  shift = (k, n) =>
    new Date((day(k) + n) * 86400000).toISOString().slice(0, 10),
  real = () => key(new Date()),
  uid = () =>
    globalThis.crypto?.randomUUID?.() ||
    Date.now().toString(36) + Math.random().toString(36).slice(2),
  num = (v, min = 0, max = 1000000) =>
    Math.max(min, Math.min(max, Math.floor(Number(v) || 0)));
const baseItems = [
  ["sub", "سبحان الله", "tree"],
  ["ham", "الحمد لله", "flower"],
  ["tak", "الله أكبر", "tree"],
  ["ist", "أستغفر الله", "sprout"],
  ["palm", "سبحان الله العظيم وبحمده", "palm"],
  ["haw", "لا حول ولا قوة إلا بالله", "water"],
  ["sal", "اللهم صل وسلم على نبينا محمد", "flower"],
];
const types = {
  tree: "🌳",
  flower: "🌷",
  sprout: "🌱",
  palm: "🌴",
  water: "💧",
};
const lib = [
  ...baseItems,
  ["tahlil", "لا إله إلا الله", "tree"],
  ["subh", "سبحان الله وبحمده", "palm"],
  ["fixed-am", "سبحان الله وبحمده — ورد الصباح والمساء", "palm", 100],
  ["fixed-sleep", "سبحان الله — قبل النوم", "tree", 33],
  ["fixed-hamd", "الحمد لله — قبل النوم", "flower", 33],
  ["fixed-tak", "الله أكبر — قبل النوم", "tree", 34],
];
function plan(date = real()) {
  return {
    start: 10,
    interval: 7,
    step: 5,
    max: 100,
    mode: "completed",
    paused: false,
    anchor: date,
    base: 10,
  };
}
function fresh() {
  return {
    items: baseItems.map(([id, text, type]) => ({
      id,
      text,
      type,
      created: real(),
      plan: plan(),
    })),
    records: {},
    reflections: {},
    share: false,
    offset: 0,
    style: "mixed",
    season: "auto",
    light: "auto",
    quiet: false,
    vibrate: false,
    reminder: "20:00",
    remind: false,
    publicItems: lib.map(([id, text, type, fixed]) => ({
      id,
      text,
      type,
      fixed: fixed || 0,
    })),
    campaigns: [
      {
        id: "fitr",
        name: "غِراس عيد الفطر",
        text: "الله أكبر",
        goal: 100000,
        start: "2027-03-10",
        end: "2027-03-12",
        sample: 0,
      },
      {
        id: "adha",
        name: "غِراس عيد الأضحى",
        text: "الله أكبر",
        goal: 100000,
        start: "2027-05-16",
        end: "2027-05-19",
        sample: 0,
      },
      {
        id: "friday",
        name: "غِراس الجمعة",
        text: "الصلاة على النبي ﷺ",
        goal: 100000,
        start: "2026-01-01",
        end: "2027-12-31",
        sample: 16400,
      },
      {
        id: "ramadan",
        name: "حديقة رمضان",
        text: "أذكار متنوعة",
        goal: 1000000,
        start: "2027-02-08",
        end: "2027-03-10",
        sample: 0,
      },
      {
        id: "ten",
        name: "غِراس عشر ذي الحجة",
        text: "الذكر والتكبير",
        goal: 500000,
        start: "2027-05-07",
        end: "2027-05-16",
        sample: 0,
      },
    ],
    feedback: [],
  };
}
let s;
try {
  s = JSON.parse(localStorage.getItem("ghiras-full-v2")) || fresh();
} catch {
  s = fresh();
}
let page = "home",
  focusId = null,
  focusCampaign = null,
  period = "all",
  historyMonth = "",
  shareNumbers = false;
const today = () => shift(real(), s.offset);
function save() {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(s));
  } catch {
    statusText("تعذّر الحفظ على الجهاز، لا تغلق الصفحة");
    toast("لم يتمكن المتصفح من حفظ البيانات؛ تبقى في الجلسة الحالية فقط.");
  }
}
function toast(t) {
  $("toast").textContent = t;
  $("toast").hidden = false;
  clearTimeout(window.tt);
  window.tt = setTimeout(() => ($("toast").hidden = true), 2500);
}
function record(id, k = today(), create = false) {
  if (create) {
    s.records[k] ??= {};
    s.records[k][id] ??= { inside: 0, manual: 0, shared: 0, campaigns: {} };
  }
  return (
    s.records[k]?.[id] || { inside: 0, manual: 0, shared: 0, campaigns: {} }
  );
}
const total = (r) => (r?.inside || 0) + (r?.manual || 0);
const completionAmount = (r) => (r?.completions || []).reduce((sum, c) => sum + c.amount, 0);
const ordinaryManual = (r) => Math.max(0, (r?.manual || 0) - completionAmount(r));
function completePersonal(id, date = today()) {
  if (date !== today()) { render(); return toast("بدأ يوم جديد. راجعي الهدف قبل التسجيل."); }
  const x = active(date).find(i => i.id === id);
  if (!x) return;
  const t = target(x, date), n = Math.max(0, t - total(record(id, date)));
  if (!n) return;
  const r = record(id, date, true), token = uid();
  r.goal ??= t;
  r.completions ??= [];
  r.completions.push({ id: token, amount: n });
  r.manual += n;
  enqueueCompletion(id, date, token);
  if (s.vibrate) navigator.vibrate?.(35);
  render();
  toast("أضيف " + fmt(n) + " إلى هدفك الشخصي فقط 🌱");
}
function undoPersonalCompletion(id, date, token) {
  if (date !== today()) { render(); return toast("بدأ يوم جديد. لم يتغير سجل الأمس."); }
  const r = record(id, date), i = (r.completions || []).findIndex(c => c.id === token);
  if (i < 0) return;
  const [c] = r.completions.splice(i, 1);
  r.manual -= c.amount;
  enqueueCompletion(id, date, uid(), token);
  render();
  toast("تم التراجع عن " + fmt(c.amount) + " من زر تم فقط");
}
function completionControls(x, r, t) {
  const done = total(r) >= t, last = r.completions?.at(-1), date = today();
  return `<div class="goal-completion"><button type="button" class="goal-done ${done ? "is-complete" : ""}" onclick="completePersonal('${x.id}','${date}')" ${done ? "disabled" : ""}>${done ? "✓ مكتمل" : "تم"}</button>${last ? `<button type="button" class="small ghost goal-undo" onclick="undoPersonalCompletion('${x.id}','${date}','${last.id}')" aria-label="تراجع عن تم لذكر ${esc(x.text)}">تراجع عن تم</button>` : ""}</div>`;
}
const active = (k = today()) =>
  s.items.filter((x) => x.created <= k && (!x.archived || x.archived > k));
function target(x, k = today()) {
  return record(x.id, k).goal ?? plannedTarget(x, k);
}
function plannedTarget(x, k = today()) {
  if (x.fixed) return x.fixed;
  const p = x.plan;
  let n = 0;
  if (!p.paused) {
    if (p.mode === "calendar") n = Math.max(0, day(k) - day(p.anchor));
    else {
      let t = p.base;
      for (const d of Object.keys(s.records).sort()) {
        if (d < p.anchor || d >= k) continue;
        if (total(record(x.id, d)) >= (record(x.id, d).goal ?? t)) {
          n++;
          t = Math.min(p.max, p.base + Math.floor(n / p.interval) * p.step);
        }
      }
    }
  }
  return Math.min(p.max, p.base + Math.floor(n / p.interval) * p.step);
}
function daily(k) {
  let items = active(k),
    goal = items.reduce((a, x) => a + target(x, k), 0),
    progress = items.reduce(
      (a, x) => a + Math.min(target(x, k), total(record(x.id, k))),
      0,
    ),
    all = Object.values(s.records[k] || {}).reduce((a, r) => a + total(r), 0);
  return {
    goal,
    progress,
    all,
    done: goal > 0 && progress >= goal,
    pct: goal ? Math.round((progress / goal) * 100) : 0,
  };
}
function aggregate(filter = () => true) {
  let a = { inside: 0, manual: 0, shared: 0, days: 0 };
  for (const [k, rs] of Object.entries(s.records)) {
    if (!filter(k)) continue;
    let v = Object.values(rs);
    a.inside += v.reduce((n, r) => n + r.inside, 0);
    a.manual += v.reduce((n, r) => n + r.manual, 0);
    a.shared += v.reduce((n, r) => n + r.shared, 0);
    if (v.some((r) => total(r) > 0)) a.days++;
  }
  for (const [k, x] of Object.entries(s.extraDays || {}))
    if (filter(k)) { a.inside += (x.qty||0)+(x.others||0); a.manual += (x.manual||0)+(x.manualOthers||0); }
  return a;
}
function streak(k = today(), complete = false) {
  let n = 0,
    ok = (d) => (complete ? daily(d).done : daily(d).all > 0);
  if (!ok(k)) k = shift(k, -1);
  while (ok(k) && n < 10000) {
    n++;
    k = shift(k, -1);
  }
  return n;
}
function longest() {
  let n = 0,
    last = "",
    best = 0;
  for (const k of Object.keys(s.records).sort()) {
    if (!daily(k).all) continue;
    n = last && day(k) - day(last) === 1 ? n + 1 : 1;
    best = Math.max(best, n);
    last = k;
  }
  return best;
}
function itemTotal(id) {
  return Object.values(s.records).reduce((n, d) => n + total(d[id] || {}), 0);
}
function lastSeen(id) {
  return Object.keys(s.records)
    .filter((k) => total(record(id, k)) > 0)
    .sort()
    .at(-1);
}
function plants() {
  return active().map((x) => {
    let days = Object.keys(s.records).filter(
      (k) => total(record(x.id, k)) > 0,
    ).length;
    let t = itemTotal(x.id),
      last = lastSeen(x.id);
    return {
      type: x.type,
      n: 1 + Math.floor(t / 100),
      level:
        days >= 7 || (days >= 3 && t >= 100)
          ? 3
          : days >= 3 || t >= 30
            ? 2
            : t
              ? 1
              : 0,
      dry: day(today()) - day(last || x.created) >= 2,
      text: x.text,
    };
  });
}
function season() {
  if (s.season !== "auto") return s.season;
  let m = Number(today().slice(5, 7));
  return m >= 3 && m <= 5
    ? "spring"
    : m >= 6 && m <= 8
      ? "summer"
      : m >= 9 && m <= 11
        ? "autumn"
        : "winter";
}
function night() {
  return (
    s.light === "night" ||
    (s.light === "auto" &&
      (new Date().getHours() < 6 || new Date().getHours() >= 19))
  );
}
function gardenArt(list, community = false) {
  let dark = night(),
    se = season(),
    sky = dark ? "#263e4c" : se === "winter" ? "#d9e6e4" : "#f2edda",
    ground = se === "autumn" ? "#c3ae78" : "#a4bd88",
    out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 330" role="img" aria-label="حديقة رقمية رمزية"><defs><linearGradient id="g${community}" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${dark ? "#4e6260" : "#faf2de"}"/></linearGradient><linearGradient id="land${community}" x2="0" y2="1"><stop stop-color="${ground}"/><stop offset="1" stop-color="${dark ? "#4d6b58" : "#719b70"}"/></linearGradient></defs><rect width="800" height="330" fill="url(#g${community})"/><circle cx="680" cy="66" r="34" fill="${dark ? "#e9e7ca" : "#efd19a"}"/><path d="M0 147Q100 60 225 128T455 128T800 90V330H0" fill="${dark ? "#3e5e56" : "#c8d7bb"}"/><path d="M0 192Q155 115 320 166T550 158T800 147V330H0" fill="url(#land${community})"/><path d="M355 330Q490 248 400 207T440 157" stroke="${dark ? "#929b81" : "#e8d8ac"}" stroke-width="36" fill="none"/><path d="M800 224Q725 181 650 234T575 330" fill="none" stroke="#8bbec1" stroke-width="27" opacity="${list.some((p) => p.type === "water" && p.level > 0) || community ? 1 : 0.25}"/>`;
  let flat = [];
  for (const p of list) {
    for (let j = 0; j < Math.min(p.n, 5); j++)
      flat.push({ ...p, level: j ? Math.max(1, p.level - 1) : p.level });
  }
  flat = flat.slice(0, 32);
  flat.forEach((p, i) => {
    let x = 45 + ((i * 137) % 710),
      y = 178 + ((i * 67) % 125),
      scale =
        (0.68 + (y - 178) / 220) *
        (p.level === 0
          ? 0.48
          : p.level === 1
            ? 0.72
            : p.level === 2
              ? 0.9
              : 1.12),
      green = p.dry ? "#a4a06c" : se === "autumn" ? "#a9a35d" : "#507c52",
      light = p.dry ? "#c2b988" : "#8fad6c",
      type = p.level === 0 ? "sprout" : p.type;
    if (s.style !== "mixed" && !community && p.level > 0 && type !== "water")
      type = s.style;
    let art =
      type === "palm"
        ? `<path d="M0 0Q-8-25 0-72" stroke="#987952" stroke-width="7" fill="none"/><path d="M0-72Q-40-100-49-67Q-25-83 0-72Q-14-109 9-101Q4-86 0-72Q42-100 50-70Q25-83 0-72Q38-67 26-46Q16-66 0-72Q-30-65-28-46Q-13-63 0-72" fill="${green}"/>`
        : type === "flower"
          ? `<path d="M0 0V-42M0-14q-20-18-23-3M0-24q20-17 23-3" stroke="${green}" stroke-width="4" fill="none"/>${Array.from({ length: 5 }, (_, j) => `<circle cx="${Math.cos(j * 1.257) * 10}" cy="${-43 + Math.sin(j * 1.257) * 10}" r="9" fill="${p.dry ? "#cbb99d" : ["#e7b2ac", "#f7dfc3", "#d1b5d6"][i % 3]}"/>`).join("")}<circle cy="-43" r="6" fill="#d6aa61"/>`
          : type === "sprout" || type === "water"
            ? `<path d="M0 0V-27M0-10Q-23-12-22-29Q-1-28 0-10M0-17Q4-39 23-32Q20-17 0-17" stroke="${green}" stroke-width="3" fill="${light}"/>`
            : `<path d="M0 0V-45" stroke="#92764f" stroke-width="7"/><circle cx="-17" cy="-42" r="24" fill="${green}"/><circle cx="18" cy="-44" r="24" fill="${green}"/><circle cy="-62" r="28" fill="${light}"/>`;
    out += `<g transform="translate(${x} ${y}) scale(${scale})"><ellipse rx="27" ry="6" fill="#36573b" opacity=".17"/><g class="grow">${art}</g></g>`;
  });
  if (se === "winter" && !dark)
    for (let i = 0; i < 22; i++)
      out += `<path d="M${(i * 39) % 800} ${(i * 17) % 140}l-5 12" stroke="#a7c4c7" opacity=".45" stroke-width="1.5"/>`;
  if (dark)
    for (let i = 0; i < 17; i++)
      out += `<circle cx="${(i * 71) % 800}" cy="${(i * 29) % 110}" r="1.5" fill="#fff6d7"/>`;
  return out + "</svg>";
}
function bar(p) {
  return `<div class="bar"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`;
}
function stat(n, t) {
  return `<div class="stat"><b>${fmt(n)}</b><small>${t}</small></div>`;
}
function stats(...a) {
  return `<div class="stats">${a.map((x) => stat(...x)).join("")}</div>`;
}
const pages = [
  ["home", "home", "الرئيسية"],
  ["adhkar", "dhikr", "أذكاري"],
  ["care", "plant", "بساتيني"],
  ["community", "community", "الجماعية"],
  ["library", "book", "المكتبة"],
  ["treasures", "gift", "الكنوز"],
  ["history", "chart", "إنجازاتي"],
  ["admin", "settings", "الإدارة"],
];
const mobilePrimary = new Set(["home","adhkar","care","community"]);
const navPaths = {
 home:'<path d="M3 10.8 12 3l9 7.8V21h-6v-7H9v7H3z"/>',
 dhikr:'<circle cx="12" cy="12" r="8"/><path d="M12 4v3m0 10v3M4 12h3m10 0h3"/><circle cx="12" cy="12" r="2"/>',
 plant:'<path d="M12 21v-9M12 14C4 14 3 9 3 5c6 0 9 3 9 9Zm0 2c0-6 3-9 9-9 0 6-3 9-9 9ZM6 21h12"/>',
 community:'<circle cx="12" cy="7" r="3"/><path d="M6 21v-3a6 6 0 0 1 12 0v3M5 7a3 3 0 0 0 0 6M19 7a3 3 0 0 1 0 6M2 21v-3a4 4 0 0 1 3-4m17 7v-3a4 4 0 0 0-3-4"/>',
 book:'<path d="M3 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-3-2H3zM21 4h-6a3 3 0 0 0-3 3v14a4 4 0 0 1 3-2h6z"/>',
 gift:'<rect x="3" y="9" width="18" height="5" rx="1"/><path d="M5 14v7h14v-7M12 9v12M12 9C4 9 5 2 9 4c2 1 3 5 3 5Zm0 0c8 0 7-7 3-5-2 1-3 5-3 5Z"/>',
 chart:'<path d="M3 3v18h18M7 16v-4m5 4V7m5 9V4"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m12 2 2 3 4 0 1 4 3 3-3 3-1 4h-4l-2 3-2-3H6l-1-4-3-3 3-3 1-4h4z"/>',
 more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
 account:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3-8 8-8s8 3 8 8"/>'
};
function navIcon(name){return `<svg class="nav-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">${navPaths[name]||navPaths.more}</svg>`;}
function navCurrent(){return ["orchard","memories"].includes(page)?"care":page;}
function mobileMore(){
  modal(`<div class="row"><h2>المزيد</h2><button type="button" class="ghost" onclick="closeModal()" aria-label="إغلاق">×</button></div><div class="more-menu">${pages.filter(([id])=>!mobilePrimary.has(id)&&(id!=="admin"||canManage)).map(([id,ico,label])=>`<button onclick="closeModal();go('${id}')">${navIcon(ico)}<span>${label}</span></button>`).join("")}<button onclick="closeModal();go('settings')">${navIcon("settings")}<span>الإعدادات</span></button><button onclick="accountDialog()">${navIcon("account")}<span>${account?"حسابي":"الدخول"}</span></button></div>`);
}
function go(p) {
  page = p;
  focusId = null;
  focusCampaign = null;
  render();
  window.scrollTo(0, 0);
}
const extraTotal = (x) => x ? (x.qty||0)+(x.others||0)+(x.manual||0)+(x.manualOthers||0) : 0;
function guestExtra(k) {
  const pool =
    s.extraLibrary ??
    [
      "سبحان الله وبحمده",
      "لا إله إلا الله",
      "لا حول ولا قوة إلا بالله",
      "أستغفر الله وأتوب إليه",
    ].map((arabic_text, i) => ({
      id: String(i),
      arabic_text,
      goal: [10, 15, 10, 20][i],
    }));
  if (!pool.length) return;
  const past = Object.values(s.extraDays);
  let cycle = past.reduce((n, x) => Math.max(n, x.cycle), 1);
  const seen = new Set(
    past.filter((x) => x.cycle === cycle).map((x) => x.item),
  );
  const remaining=pool.filter(x=>!seen.has(x.id));
  let choice=remaining[Math.floor(Math.random()*remaining.length)];
  if (!choice) {
    cycle++;
    choice = pool[Math.floor(Math.random()*pool.length)];
  }
  s.extraDays[k] = {
    day: k,
    item: choice.id,
    text: choice.arabic_text,
    goal: choice.goal,
    cycle,
    qty: 0,
    others: 0,
    manual:0, manualOthers:0,
    revision: 0,
  };
}
function extraTap(k, delta) {
  const x = s.extraDays[k];
  if (k !== today() || !x) return render();
  if (delta < 0 && !x.qty) return;
  x.qty += delta;
  x.revision++;
  if (account) {
    x.pending = true;
    schedule();
  }
  save();
  updateGardenLife();
  showExtra();
}
function changeExtraManual(k,amount,set=false){
  const x=s.extraDays?.[k];
  if(!x||k>today()||(!set&&k!==today())) return toast("انتهى يوم هذا الذكر.");
  if(!Number.isSafeInteger(amount)||amount<0||(!set&&amount===0)) return toast("أدخلي عددًا صحيحًا.");
  const next=set?amount:(x.manual||0)+amount;
  if(!Number.isSafeInteger(next)||!Number.isSafeInteger(next+(x.qty||0)+(x.others||0)+(x.manualOthers||0))) return toast("العدد أكبر من دقة التخزين.");
  if(next===(x.manual||0)) return;
  x.manual=next;x.revision++;
  if(account){x.pending=true;schedule();}
  save();updateGardenLife();render();
  toast(set?"تم تصحيح العدد اليدوي":"تم حفظ الذكر الشخصي");
}
function extraManualDialog(k,correct=false){
  const x=s.extraDays?.[k];if(!x)return;
  modal(`<form id="extraManualForm"><h2>${correct?"تصحيح الإدخال اليدوي":"إدخال ذكر إضافي"}</h2><p>${esc(x.text)}</p><p>للحديقة الشخصية فقط. ${correct?"صحّحي مجموع إدخالات هذا الجهاز دون تغيير المسبحة أو أعداد الأجهزة الأخرى.":""}</p><label>العدد<input name="amount" inputmode="numeric" type="number" step="1" min="${correct?0:1}" required value="${correct?(x.manual||0):""}"></label><div class="actions"><button class="primary">حفظ</button><button type="button" onclick="closeModal()">إلغاء</button></div></form>`);
  $("extraManualForm").onsubmit=e=>{e.preventDefault(); const n=Number(e.target.amount.value); if(!Number.isSafeInteger(n)||n<0||(!correct&&!n))return toast("أدخلي عددًا صحيحًا.");closeModal();changeExtraManual(k,n,correct);};
}
function showExtra() {
  const k = today();
  s.extraDays ??= {};
  if (!account && !s.extraDays[k] && daily(k).done) guestExtra(k);
  const x = s.extraDays[k];
  if (page === "history") {
    const list = Object.keys(s.extraDays).filter(inPeriod).sort().reverse();
    if (list.length)
      $("view").insertAdjacentHTML(
        "beforeend",
        '<section class="card"><h2>سجلّ غِراس إضافية</h2>' +
          list
            .map((d) => {
              const r = s.extraDays[d];
              return `<p><time>${d}</time> · ${esc(r.text)} <b>${fmt(extraTotal(r))} / ${fmt(r.goal)}</b> <button class="ghost" onclick="extraManualDialog('${d}',true)">تصحيح اليدوي</button></p>`;
            })
            .join("") +
          "</section>",
      );
    return;
  }
  if (!["home", "adhkar"].includes(page)) return;
  if (!x) {
    if (account && daily(k).done)
      $("view").insertAdjacentHTML(
        "beforeend",
        '<p class="card">أتممت وردك. يظهر اقتراح غِراس إضافية عند توفره بعد المزامنة.</p>',
      );
    return;
  }
  const count = extraTotal(x);
  if (!$("extra"))
    (
      $("view").querySelector(".hero") || $("view").firstElementChild
    ).insertAdjacentHTML(
      "afterend",
      '<section id="extra" class="card"></section>',
    );
  const el = $("extra");
  if (!el.firstChild) {
    el.innerHTML = `<div class="eyebrow">غِراس إضافية · حتى منتصف الليل</div><h2>${esc(x.text)}</h2><p class="muted">ذكر اختياري لهدف شخصي، لا يؤثر في استمراريتك.</p>
 <p id="extraProgress" aria-live="polite"></p><div class="actions"><button class="primary" onclick="extraTap('${k}',1)">تسجيل ذكر إضافي</button><button id="extraUndo" class="ghost" onclick="extraTap('${k}',-1)">تراجع على هذا الجهاز</button><button onclick="s.quiet=!s.quiet;render()">${s.quiet ? "إظهار العدد" : "إخفاء العدد"}</button></div><p id="extraBreakdown" class="muted"></p><div class="extra-quick" aria-label="إضافة سريعة شخصية">${[33,100,500,1000].map(n=>`<button onclick="changeExtraManual('${k}',${n})">+${fmt(n)}</button>`).join("")}</div><div class="actions"><button onclick="extraManualDialog('${k}')">إدخال يدوي</button><button onclick="extraManualDialog('${k}',true)">تصحيح اليدوي</button><button onclick="go('treasures')">كنوز غِراسي</button></div><p class="muted">الإضافات السريعة واليدوية شخصية فقط. استمري دون هدف إلزامي حتى منتصف الليل.</p>`;
  }
  $("extraBreakdown").textContent=s.quiet?"":"المسبحة: "+fmt((x.qty||0)+(x.others||0))+" · يدوي: "+fmt((x.manual||0)+(x.manualOthers||0));
  $("extraProgress").textContent = s.quiet
    ? ""
    : fmt(count) + " من " + fmt(x.goal) + (count >= x.goal ? " · تمّ 🌱" : "");
  $("extraUndo").disabled = !x.qty;
}
let displayedDay;
function checkDay() {
  if (today() !== displayedDay) {
    render();
    schedule();
  }
}
function midnight() {
  const now = new Date();
  setTimeout(
    () => {
      checkDay();
      midnight();
    },
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now + 50,
  );
}
document.addEventListener("visibilitychange", checkDay);
addEventListener("focus", checkDay);
midnight();

function render() {
  if(page==="orchard"&&orchardAnimating){orchardRefreshPending=true;return;}
  unmountOrchard();
  displayedDay = today();
  updateGardenLife();
  // Same terrace camera and composition; future approved variants can select a local asset.
  document.body.dataset.season=season();
  document.body.dataset.light=night()?"night":"day";
  document.body.dataset.weather="unconfigured";
  document.body.dataset.world=page==="orchard"&&(orchardMode==="preview"||orchardGroupPlants().length)?"orchard":"terrace";
  document.body.dataset.page=page;
  let title = pages.find((x) => x[0] === page)?.[2] || ({care:"حديقة العناية",orchard:Annual.orchardNames[orchardKind]||"البستان",memories:"حديقة الذكريات",treasures:"كنوز غِراسي"}[page] || "الإعدادات");
  $("heading").textContent = title;
  $("date").textContent = (s.offset ? "محاكاة اليوم • " : "") + today();
  const current=navCurrent();
  $("nav").innerHTML = pages.filter(([id])=>id!=="admin"||canManage).map(([id,ico,t])=>
    `<button class="${current===id?"active":""} ${mobilePrimary.has(id)?"nav-primary":"nav-overflow"}" onclick="go('${id}')" ${current===id?'aria-current="page"':""}>${navIcon(ico)}<span>${t}</span></button>`
  ).join("")+`<button class="nav-more ${!mobilePrimary.has(current)?"active":""}" onclick="mobileMore()" aria-haspopup="dialog">${navIcon("more")}<span>المزيد</span></button>`;
  $("view").innerHTML = (
    { home, adhkar, community, library, history, admin, settings, care: carePage, orchard:orchardPage, memories: memoriesPage, treasures: treasuresPage }[page] || home
  )();
  showExtra();
  save();
  if (["home", "community"].includes(page)) renderGarden();
  if (page === "care") drawCare();
  if (page === "orchard") mountOrchard();
  if (page === "memories") drawMemory();
  if (page === "admin" && canManage) loadAdmin();
  if (page === "settings" && account) {
    document.querySelectorAll("#view .card").forEach((el) => {
      if (/اختبار مرور الأيام|بيانات التجربة/.test(el.textContent)) el.remove();
    });
  }
}
// Render at most 12 plants per viewport, even with very large achievements.
const gardenViews = {
  home: { angle: 0, zoom: 1, index: 0 },
  community: { angle: 0, zoom: 1, index: 0 },
};
const gardenPageSize = 12;
function gardenCollection() {
  if (page === "home")
    return plants().map((x) => ({
      ...x,
      type: s.style === "mixed" || x.type === "water" ? x.type : s.style,
    }));
  const n = Number((account?s.totals:publicCommunityTotals)?.total || 0);
  if (!n) return [];
  const count = 1 + Math.floor(n / 1000);
  return ["tree", "palm", "flower"]
    .map((type, i) => ({
      type,
      level: Math.min(3, Math.ceil(n / 100)),
      n: Math.floor((count + 2 - i) / 3),
    }))
    .filter((x) => x.n > 0);
}
function gardenSlice(list, index, size = gardenPageSize) {
  let offset = index * size,
    out = [];
  // Distribute species round by round. Binary search skips whole rounds on
  // large gardens without allocating any of the preceding meshes.
  const before = (round) => list.reduce((n, p) => n + Math.min(p.n, round), 0);
  let lo = 0,
    hi = list.reduce((n, p) => Math.max(n, p.n), 0);
  if (offset >= before(hi)) return out;
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2);
    if (before(mid) <= offset) lo = mid;
    else hi = mid - 1;
  }
  offset -= before(lo);
  for (
    let round = lo;
    out.length < size && round < list.reduce((n, p) => Math.max(n, p.n), 0);
    round++
  ) {
    for (const p of list) {
      if (p.n <= round) continue;
      if (offset > 0) {
        offset--;
        continue;
      }
      out.push({
        ...p,
        n: 1,
        level: round ? Math.max(1, p.level - 1) : p.level,
      });
      if (out.length === size) break;
    }
  }
  return out;
}
function renderGarden() {
  const card = document.querySelector(".garden");
  if (!card) return;
  const view = gardenViews[page],
    list = gardenCollection();
  const count = list.reduce((n, p) => n + p.n, 0),
    pages = Math.max(1, Math.ceil(count / gardenPageSize));
  view.index = Math.max(0, Math.min(view.index, pages - 1));
  const slot = card.querySelector(":scope > svg");
  if (!slot) return;
  try {
    Ghiras.drawGarden(
      slot,
      gardenSlice(list, view.index),
      night(),
      theme,
      season(),
      view,
    );
  } catch {
    /* Retain the previous lightweight scene. */
  }
  const scene = card.querySelector(":scope > svg");
  // Release-to-rotate: horizontal swipes don't start a costly animation loop,
  // and vertical page scrolling remains available on a phone.
  let pointer;
  scene.onpointerdown = (e) => {
    if (e.isPrimary && e.button === 0)
      pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  scene.onpointercancel = () => {
    pointer = null;
  };
  scene.onpointerup = (e) => {
    if (!pointer || pointer.id !== e.pointerId) return;
    const dx = e.clientX - pointer.x,
      dy = e.clientY - pointer.y;
    pointer = null;
    if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 1.3)
      gardenAdjust("angle", dx > 0 ? 30 : -30);
  };
  let controls = card.querySelector(".garden-controls");
  if (!controls) {
    controls = document.createElement("div");
    controls.className = "garden-controls";
    card.querySelector(":scope > svg").after(controls);
  }
  controls.innerHTML = `<div class="garden-tools" role="group" aria-label="التحكم بمنظر الحديقة"><button aria-label="تدوير يمين" onclick="gardenAdjust('angle',30)">↻</button><button aria-label="تدوير يسار" onclick="gardenAdjust('angle',-30)">↺</button><button aria-label="تكبير الحديقة" onclick="gardenAdjust('zoom',0.15)" ${view.zoom >= 1.49 ? "disabled" : ""}>+</button><button aria-label="تصغير الحديقة" onclick="gardenAdjust('zoom',-0.15)" ${view.zoom <= 0.81 ? "disabled" : ""}>−</button><button onclick="gardenAdjust('reset',0)">إعادة العرض</button></div><div class="garden-paging"><button aria-label="جزء الحديقة السابق" onclick="gardenAdjust('index',-1)" ${view.index === 0 ? "disabled" : ""}>السابق</button><span role="status">${count ? fmt(count) + " غرس · " + fmt(view.index + 1) + " / " + fmt(pages) : "بانتظار أول غرسة"}</span><button aria-label="جزء الحديقة التالي" onclick="gardenAdjust('index',1)" ${view.index === pages - 1 ? "disabled" : ""}>التالي</button></div>`;
}
function gardenAdjust(action, amount) {
  const v = gardenViews[page];
  if (!v) return;
  if (action === "reset") Object.assign(v, { angle: 0, zoom: 1, index: 0 });
  else if (action === "angle") v.angle = (v.angle + amount + 360) % 360;
  else if (action === "zoom")
    v.zoom = Math.max(0.8, Math.min(1.5, v.zoom + amount));
  else if (action === "index") v.index += amount;
  renderGarden();
}
function starterPlan() {
  if (!account || s.items.length) return;
  if (busy) return toast("انتظر اكتمال المزامنة الأولى ثم أضف ورد البداية");
  for (const [, text, type] of baseItems) {
    const item = {
      id: uid(),
      text,
      type,
      created: today(),
      plan: plan(today()),
    };
    s.items.push(item);
    dirty(item);
  }
  render();
  toast("تمت إضافة الورد الأول: 10 مرات لكل ذكر");
}
function home() {
  let a = aggregate(),
    d = daily(today()),
    p = plants(),
    dry = p.filter((x) => x.dry).length;
  return `${s.notice ? `<div class="card"><b>رسالة عامة تجريبية</b><p>${esc(s.notice)}</p></div>` : ""}<div class="hero card"><div class="hero-intro"><h2>ازرع يومك بذكر الله</h2><p class="muted">أحب الأعمال إلى الله أدومها وإن قل.</p></div>${stats([streak(), "أيام الاستمرار"], [a.inside + a.manual, "مجموع أذكاري"], [allOrchardPlants().length, "غرساتي"])}<div class="row"><b>ورد اليوم</b><span>${d.progress} / ${d.goal}</span></div>${bar(d.pct)}<div class="hero-actions"><button class="primary" onclick="go('adhkar')">ابدأ الذكر</button><button onclick="go('community')">حديقتنا الجماعية</button></div></div>${gardenRiskBanner()}${orchardEntry()}<section class="card garden-upgrade"><div><h2>حديقة غِراس التفاعلية</h2><p>ازرعي بذورك، تجوّلي واعتني بها، وتابعي ذكريات نموها.</p></div><button class="primary" onclick="go('care')">دخول بساتيني</button><button onclick="go('treasures')">كنوز غِراسي</button></section><details class="card"><summary>سجل الحديقة الرمزية السابق</summary><div class="card garden">${gardenArt(p)}<div class="garden-foot"><div class="row"><h2>حديقتي الخاصة</h2><span class="pill">${dry ? "تحتاج للري" : "تنمو معك"}</span></div><p class="muted">${dry ? "بعض الغراس عطشى. عد للذكر دون أن تفقد ما زرعته." : "كل ذكر له غرسة تنمو على مهل."} الحديقة رمز، وليست مقياسًا للأجر.</p></div></div><div class="card"><h2>غِراسي</h2>${p.map((x) => `<div class="entry row"><div class="row"><div class="plant-icon">${types[x.type]}</div><div><b>${esc(x.text)}</b><p class="muted">${["بذرة", "نبتة", "نمو", "مزهرة"][x.level]}${x.dry ? " • عطشى" : ""}</p></div></div><span class="pill">${x.n} غرس</span></div>`).join("") || "<p>أضف ذكرك الأول.</p>"}</div></details>`;
}
function adhkar() {
  let d = daily(today());
  const oliveList=allOrchardPlants();
  if (focusId) {
    let x = s.items.find((i) => i.id === focusId);
    if (!x) {
      focusId = null;
      focusCampaign = null;
      return adhkar();
    }
    let r = record(x.id),
      c = focusCampaign
        ? s.campaigns.find((z) => z.id === focusCampaign)
        : null;
    return `<div class="card focus-counter ${s.quiet ? "quiet" : ""}"><div class="row"><button class="small ghost" onclick="focusId=null;focusCampaign=null;render()">رجوع</button><button class="small" onclick="s.quiet=!s.quiet;render()">${s.quiet ? "إظهار العدد" : "إخفاء العدد"}</button></div><div class="eyebrow">${c ? esc(c.name) : "جلسة ذكر هادئة"}</div><h2>${esc(x.text)}</h2><p class="muted">خذ وقتك واستحضر المعنى.</p><button class="tap" aria-label="تسجيل ذكر واحد" onclick="tap('${x.id}',1)"><span>اذكر الله<b class="count">${fmt(total(r))}</b></span></button><div class="count">الهدف ${target(x)} ${bar((total(r) / target(x)) * 100)}<p>من العداد ${r.inside} • يدوي ${r.manual}</p></div><button class="ghost" onclick="tap('${x.id}',-1)">تراجع عن ضغطة</button><button onclick="focusId=null;focusCampaign=null;render()">إنهاء الجلسة</button></div>`;
  }
  return `${account && !s.items.length ? '<div class="card"><h2>ابدأ بخطوة صغيرة</h2><p>سبعة أذكار، عشر مرات لكل ذكر. تستطيع تعديل الأهداف أو إضافة ذكر من اختيارك.</p><button class="primary" onclick="starterPlan()">إضافة ورد البداية</button></div>' : ""}<div class="card"><div class="row wrap"><div><h2>ورد اليوم</h2><p class="muted">${d.progress} من ${d.goal} • ${d.pct}%</p></div><button class="primary" onclick="editItem()">+ ذكر جديد</button></div>${bar(d.pct)}${freeLinkSummary()}<p class="muted goal-done-hint">عند ختم وردك بمسبحة خارجية، اضغطي «تم» لتسجيل العدد المتبقي شخصيًا فقط.</p><div class="row wrap"><button class="small ghost" onclick="manualForm()">إدخال من مسبحة خارجية</button><button class="small ghost" onclick="s.quiet=!s.quiet;render()">${s.quiet ? "إظهار العدد" : "وضع هادئ"}</button></div></div><div class="dhikr-list ${s.quiet ? "quiet" : ""}">${active()
    .map((x) => {
      let r = record(x.id),
        t = target(x);
      return `<div class="entry card dhikr-entry"><div class="row"><div style="flex:1;min-width:0"><h3>${esc(x.text)}</h3><div class="count"><small>${fmt(total(r))} / ${t} ${total(r) >= t ? "✓" : ""} • ${r.inside} عداد + ${r.manual} يدوي</small>${bar((total(r) / t) * 100)}</div></div><div class="controls"><button class="minus" onclick="tap('${x.id}',-1)" aria-label="تراجع">−</button><button class="plus" onclick="tap('${x.id}',1)" aria-label="تسجيل ذكر واحد">+</button></div></div>${completionControls(x,r,t)}${orchardLinkedThumbnail(x.id,oliveList)}<div class="row wrap dhikr-actions"><small>${x.fixed ? "عدد مأثور ثابت" : x.plan.paused ? "الهدف ثابت مؤقتًا" : t === x.plan.max ? "بلغت الهدف النهائي" : `+${x.plan.step} كل ${x.plan.interval} ${x.plan.mode === "completed" ? "يوم مكتمل" : "أيام"}`}</small><div><button class="small ghost" onclick="startSession('${x.id}')">جلسة</button> <button class="small ghost" onclick="manualForm('${x.id}')">يدوي</button> <button class="small ghost" onclick="editItem('${x.id}')">تعديل</button></div></div></div>`;
    })
    .join(
      "",
    )}</div><div class="card"><h2>لحظة تأمل</h2><p class="muted">اختيار خاص بك فقط، لا يدخل في تقييم العبادة أو الإدارة.</p><div class="tabs">${["بحضور وتركيز", "أحاول التركيز", "أفضل عدم الإجابة"].map((t) => `<button class="${s.reflections[today()] === t ? "active" : ""}" onclick="reflect('${t}')">${t}</button>`).join("")}</div></div>`;
}
function reflect(t) {
  s.reflections[today()] = t;
  render();
}
function startSession(id, c = null) {
  page = "adhkar";
  focusId = id;
  focusCampaign = c;
  render();
  window.scrollTo(0, 0);
}
function tap(id, delta) {
  let x = s.items.find((i) => i.id === id);
  if (!x) return;
  let r = record(id, today(), true),
    was = total(r) >= target(x);
  if (delta > 0) {
    r.goal ??= target(x);
    const eid = enqueue(id, today(), "counter", 1);
    r.inside++;
    if (s.share) r.shared++;
    if (s.share && focusCampaign) {
      r.campaigns[focusCampaign] = (r.campaigns[focusCampaign] || 0) + 1;
    }
    r.lastShared = !!s.share;
    r.lastCampaign = s.share ? focusCampaign : null;
    r.stack ??= [];
    r.stack.push([!!s.share, s.share ? focusCampaign : null, eid]);
  } else if (r.inside > 0) {
    if (account && !r.stack?.at(-1)?.[2])
      return toast("لا تتوفر ضغطة قابلة للتراجع");
    enqueue(id, today(), "counter", -1, r.stack?.at(-1)?.[2]);
    r.inside--;
    let e = r.stack?.pop();
    if (e?.[0] || (!e && r.shared > r.inside))
      r.shared = Math.max(0, r.shared - 1);
    if (e?.[1]) r.campaigns[e[1]] = Math.max(0, (r.campaigns[e[1]] || 0) - 1);
  }
  if (!was && total(r) >= target(x)) {
    if (s.vibrate) navigator.vibrate?.(35);
    toast("تم تحقيق هدف الذكر اليوم 🌱");
  }
  render();
}
function modal(html) {
  $("modal").innerHTML = html;
  if (!$("modal").open) $("modal").showModal();
}
function closeModal() {
  $("modal").close();
}
function restoreArchivedDhikr(text){
 const list=Identity.matchingDhikr(s.items,text).filter(i=>i.archived);
 const old=list.find(i=>careState()?.plants.some(p=>p.planId===i.id))||list[0];
 if(!old)return null;
 delete old.archived;dirty(old);return old;
}
function editItem(id) {
  let x = s.items.find((i) => i.id === id),
    p = x?.plan || plan(today());
  modal(
    `<form id="edit"><div class="row"><h2>${x ? "تعديل الذكر" : "إضافة غِراس جديد"}</h2><button type="button" class="ghost" onclick="closeModal()">×</button></div><div class="formgrid"><label class="full">نص الذكر<input name="text" maxlength="180" required value="${esc(x?.text || "")}" ${x?.fixed ? "readonly" : ""}></label><label class="full">نوع الغِراس<select name="type">${Object.entries(
      types,
    )
      .map(
        ([k, v]) =>
          `<option value="${k}" ${k === x?.type ? "selected" : ""}>${v} ${{ tree: "شجرة", flower: "وردة", sprout: "نبتة", palm: "نخلة", water: "ماء" }[k]}</option>`,
      )
      .join(
        "",
      )}</select></label>${x?.fixed ? `<p class="full">عدد ثابت: ${x.fixed} — لا يخضع للزيادة.</p>` : `<label>بداية المرحلة<input name="start" type="number" min="1" max="100000" value="${x ? target(x) : p.start}" required></label><label>كل كم يوم؟<input name="interval" type="number" min="1" max="365" value="${p.interval}" required></label><label>مقدار الزيادة<input name="step" type="number" min="1" max="100000" value="${p.step}" required></label><label>الهدف النهائي<input name="max" type="number" min="1" max="100000" value="${p.max}" required></label><label class="full">طريقة الزيادة<select name="mode"><option value="completed" ${p.mode === "completed" ? "selected" : ""}>بعد أيام تحقيق الهدف</option><option value="calendar" ${p.mode === "calendar" ? "selected" : ""}>حسب مرور الأيام</option></select></label><label class="full"><input name="paused" type="checkbox" ${p.paused ? "checked" : ""}> تثبيت الهدف مؤقتًا</label><div class="note full" id="planPreview"></div>`}</div>${!x?'<label><input type="checkbox" name="linkSeed" checked> اختيار غرسة أساسية مجانية بعد الحفظ</label>':""}<button class="primary" type="submit">حفظ</button> ${x ? `<button class="danger" type="button" onclick="archive('${x.id}')">أرشفة الذكر من القائمة</button>` : ""}</form>`,
  );
  let f = $("edit");
  function pv() {
    if (!$("planPreview")) return;
    let d = new FormData(f),
      a = num(d.get("start"), 1),
      b = num(d.get("step"), 1),
      m = num(d.get("max"), 1);
    $("planPreview").textContent =
      m < a
        ? "الهدف النهائي لا يقل عن البداية."
        : `الهدف: ${a} ← ${Math.min(m, a + b)} ← ${Math.min(m, a + 2 * b)} كل ${d.get("interval")} أيام؛ حتى ${m}. يبقى هدف اليوم محفوظًا إذا سبق تسجيل ذكر فيه.`;
  }
  f.oninput = pv;
  pv();
  f.onsubmit = (e) => {
    e.preventDefault();
    let d = new FormData(f),
      text = d.get("text").trim();
    if (!Identity.dhikrKey(text)) return toast("أدخلي نص الذكر");
    if (x&&Identity.matchingPlant(careState(),x,s.items).length&&Identity.dhikrKey(x.text)!==Identity.dhikrKey(text))return toast("لا يمكن تغيير نص ذكر مرتبط بغرسة؛ أضيفي ذكرًا جديدًا بدلًا من ذلك.");
    if (Identity.matchingDhikr(s.items,text,id).some(i=>!i.archived)) {
      toast("الذكر موجود بالفعل");
      return;
    }
    if(!x){const restored=restoreArchivedDhikr(text);if(restored){closeModal();render();toast("أعيد الذكر السابق مع سجله وغرسته.");if(d.has("linkSeed")&&entitlementFor(restored).mode)openOrchardPlant(restored.id,"");return;}}
    if(x&&Identity.matchingDhikr(s.items,text,id).some(i=>i.archived))return toast("هذا النص موجود في ذكر سابق؛ أعيدي إضافته لاستعادته.");
    let item = x || { id: uid(), created: today(), plan: plan(today()) };
    if (!x?.fixed) {
      let st = num(d.get("start"), 1),
        max = num(d.get("max"), 1);
      if (max < st) {
        toast("تحقق من الهدف النهائي");
        return;
      }
      // Preserve goals in older guest records when replacing a plan.
      if (x)
        for (const date of Object.keys(s.records).sort()) {
          const previous = s.records[date][x.id];
          if (previous && total(previous)) previous.goal ??= target(x, date);
        }
      item.plan = {
        start: st,
        base: st,
        max,
        interval: num(d.get("interval"), 1, 365),
        step: num(d.get("step"), 1),
        mode: d.get("mode"),
        paused: d.has("paused"),
        anchor: today(),
      };
    }
    item.text = text;
    item.type = d.get("type");
    if (!x) s.items.push(item);
    dirty(item);
    closeModal();
    render();
    toast("تم الحفظ");
    if(!x&&d.has("linkSeed"))openOrchardPlant(item.id,"");
  };
}
function archive(id) {
  if (!confirm("أرشفة الذكر مع الاحتفاظ بسجل إنجازاتك وغرستك؟")) return;
  s.items.find((x) => x.id === id).archived = today();
  dirty(s.items.find((x) => x.id === id));
  closeModal();
  render();
}
function manualForm(id) {
  let items = active();
  if (!items.length) {
    toast("أضف ذكرًا أولًا");
    return;
  }
  modal(
    `<form id="manual"><div class="row"><h2>إضافة ذكر خارجي</h2><button type="button" onclick="closeModal()">×</button></div><div class="note">هذا العدد يضاف إلى الحديقة الشخصية فقط، ولا يشارك في الحديقة الجماعية.</div><div class="formgrid"><label class="full">الذكر<select name="id">${items.map((x) => `<option value="${x.id}" ${id === x.id ? "selected" : ""}>${esc(x.text)}</option>`).join("")}</select></label><label>عدد التكرارات<input name="n" type="number" min="0" max="1000000" required value="10"></label><label>اليوم<input name="date" type="date" value="${today()}" max="${today()}" required></label><label class="full">نوع العملية<select name="op"><option value="add">إضافة إلى العدد السابق</option><option value="set">تصحيح العدد اليدوي (غير زر تم)</option></select></label></div><button class="primary">حفظ شخصيًا</button></form>`,
  );
  $("manual").onsubmit = (e) => {
    e.preventDefault();
    let d = new FormData(e.target),
      x = items.find((x) => x.id === d.get("id")),
      k = d.get("date");
    if (!x || k < x.created || k > today()) {
      toast("اختر يومًا ضمن فترة الذكر");
      return;
    }
    let r = record(x.id, k, true),
      n = num(d.get("n"));
    if (n || r.manual) r.goal ??= target(x, k);
    const delta = d.get("op") === "set" ? n - ordinaryManual(r) : n;
    enqueue(x.id, k, "manual", delta);
    r.manual += delta;
    closeModal();
    render();
    toast("تم التسجيل في حديقتك الشخصية فقط");
  };
}
function campaignMine(id) {
  return Object.values(s.records).reduce(
    (n, d) =>
      n + Object.values(d).reduce((a, r) => a + (r.campaigns?.[id] || 0), 0),
    0,
  );
}
function community() {
  let a = aggregate(),
    t = aggregate((k) => k === today()),
    w = aggregate((k) => k >= shift(today(), -6) && k <= today()),
    available=account?s.totals:publicCommunityTotals,
    all=Number(available?.total||0);
  return `<div class="card garden">${gardenArt(
    Array.from(
      { length: Math.min(15, 5 + Math.floor(all / 100000)) },
      (_, i) => ({
        type: ["tree", "palm", "flower", "water"][i % 4],
        level: 3,
        n: 2,
      }),
    ),
    true,
  )}<div class="garden-foot"><div class="eyebrow">معًا ننمو</div><h2>حديقة غِراس الجماعية</h2><p class="muted">${available ? "إجمالي Supabase دون أسماء أو ترتيب" : "الإجمالي العام لم يصل بعد؛ لا نعرض أرقامًا افتراضية."}</p><div class="stats"><div class="stat"><b>${available?fmt(all):"—"}</b><small>الإجمالي العام</small></div>${stat(t.shared,account?"مساهمتي اليوم":"محاكاة اليوم محليًا")}${stat(a.shared,account?"مساهمتي الكلية":"محاكاة محلية")}</div><div class="row"><b>المحطة القادمة: ${available?fmt((Math.floor(all / 1000000) + 1) * 1000000):"—"}</b><small>${fmt(w.shared)} مساهمتي هذا الأسبوع</small></div>${bar((all / ((Math.floor(all / 1000000) + 1) * 1000000)) * 100)}<label><input type="checkbox" ${s.share ? "checked" : ""} onchange="changeConsent('share',this.checked)"> أوافق على مشاركة الضغطات الجديدة بصورة مجهولة</label><div class="note">الإدخال اليدوي لا يدخل هنا. إلغاء المشاركة يوقف المساهمات الجديدة؛ تبقى المساهمات السابقة ضمن الإجمالي.</div></div></div><div class="card"><h2>المبادرات الجماعية</h2><p class="muted">${account ? "المبادرات المنشورة ومساهمتك الخاصة" : "التواريخ والأهداف أمثلة محلية فقط."}</p>${s.campaigns
    .map((c) => {
      let mine = campaignMine(c.id),
        is = today() >= c.start && today() <= c.end;
      return `<div class="entry"><div class="row"><h3>${esc(c.name)}</h3><span class="pill">${is ? "متاحة" : "خارج الفترة"}</span></div><p>${esc(c.text)}</p><small>${fmt(account ? s.totals?.campaigns?.[c.id] || 0 : mine)} / ${fmt(c.goal)} • مساهمتي ${mine}</small>${bar(((account ? s.totals?.campaigns?.[c.id] || 0 : mine) / c.goal) * 100)}<button class="small primary" onclick="joinCampaign('${c.id}')" ${is ? "" : "disabled"}>ابدأ الذكر للمبادرة</button></div>`;
    })
    .join("")}</div>`;
}
function joinCampaign(id) {
  if (!s.share) {
    toast("فعّل الموافقة على المشاركة أولًا");
    return;
  }
  let c = s.campaigns.find((x) => x.id === id);
  if (!c || today() < c.start || today() > c.end) return;
  if (account && !active().some((x) => Identity.dhikrKey(x.text)===Identity.dhikrKey(c.text))) {
    if (!c.text) return toast("لم يتم تحديد ذكر المبادرة");
    const item = {
      id: uid(),
      text: c.text,
      type: "tree",
      created: today(),
      plan: plan(),
    };
    if(!restoreArchivedDhikr(c.text)){s.items.push(item);dirty(item);}
  }
  let x =
    active().find((x) => Identity.dhikrKey(x.text)===Identity.dhikrKey(c.text)) ||
    active().find(
      (x) => x.id === (id === "friday" ? "sal" : id === "ten" ? "tak" : "sub"),
    ) ||
    active()[0];
  if (!x) {
    toast("أضف ذكرًا أولًا");
    return;
  }
  startSession(x.id, id);
}
function library() {
  return `<div class="card"><h2>مكتبة الأذكار</h2><p class="muted">محتوى تجريبي مختصر، يحتاج إلى مراجعة دينية كاملة قبل النشر. الأعداد الشخصية ليست بديلًا عن الأعداد المأثورة.</p>${s.publicItems.map((x) => `<div class="entry row"><div style="flex:1"><h3>${esc(x.text)}</h3><small>${x.fixed ? "عدد ثابت: " + x.fixed : "ذكر مطلق • خطة شخصية مرنة"}</small>${explain(x)}${x.source ? `<p class="muted">${esc(x.source)}</p>` : ""}</div><button class="small" onclick="addLib('${x.id}')">${active().some((i) => Identity.dhikrKey(i.text)===Identity.dhikrKey(x.text)) ? "مضاف" : "إضافة"}</button></div>`).join("")}</div>`;
}
function addLib(id) {
  let x = s.publicItems.find((i) => i.id === id);
  if (!x || active().some((i) => Identity.dhikrKey(i.text)===Identity.dhikrKey(x.text))) {
    toast("الذكر مضاف بالفعل");
    return;
  }
  const restored=restoreArchivedDhikr(x.text);
  if(!restored){s.items.push({ ...x, id: uid(), created: today(), plan: plan(today()) });dirty(s.items.at(-1));}
  render();
  toast("أضيف إلى أذكاري بخطة مستقلة");
}
function inPeriod(k) {
  const now = today();
  if (k > now) return false;
  switch (period) {
    case "day":
      return k === now;
    case "week":
      return k >= shift(now, -6);
    case "month":
      return k.startsWith(now.slice(0, 7));
    case "year":
      return k.startsWith(now.slice(0, 4));
    default:
      return true;
  }
}
function history() {
  let a = aggregate(inPeriod),
    month = historyMonth || today().slice(0, 7),
    first = month + "-01",
    days = new Date(
      Number(month.slice(0, 4)),
      Number(month.slice(5)),
      0,
    ).getDate(),
    off = new Date(first + "T12:00:00").getDay();
  return `<div class="card"><h2>رحلتي بالأرقام</h2><div class="tabs">${[
    ["day", "اليوم"],
    ["week", "آخر 7 أيام"],
    ["month", "هذا الشهر"],
    ["year", "هذا العام"],
    ["all", "منذ البداية"],
  ]
    .map(
      ([id, t]) =>
        `<button class="${period === id ? "active" : ""}" onclick="period='${id}';render()">${t}</button>`,
    )
    .join(
      "",
    )}</div>${stats([a.inside + a.manual, "مجموع أذكاري"], [a.days, "أيام الذكر"], [a.shared, "مساهمتي الجماعية"])}${stats([a.inside, "بالسبحة"], [a.manual, "يدوي خاص"], [Object.keys(s.records).filter((k) => inPeriod(k) && daily(k).done).length, "أيام مكتملة"])}
<p class="muted">استمراري الحالي ${streak()} • أطول استمرار ${longest()} يومًا</p></div><div class="card"><div class="row"><h2>تقويم الاستمرار</h2><input aria-label="شهر التقويم" type="month" style="max-width:170px" value="${month}" onchange="historyMonth=this.value;render()"></div><div class="heat">${["أحد", "إثن", "ثلا", "أرب", "خمي", "جمع", "سبت"].map((x) => `<small>${x}</small>`).join("")}${"<span></span>".repeat(off)}${Array.from(
    { length: days },
    (_, i) => {
      let k = shift(first, i),
        d = daily(k);
      return `<div class="${d.done ? "done" : d.all ? "partial" : ""}" title="${k}: ${d.all + extraTotal(s.extraDays?.[k])}">${i + 1}</div>`;
    },
  ).join(
    "",
  )}</div><p class="muted">أخضر: مكتمل • فاتح: ذكر مسجل • رمادي: لا تسجيل</p></div><div class="card"><h2>السجل اليومي</h2>${
    Object.keys(s.records)
      .sort()
      .reverse()
      .filter(inPeriod)
      .map(
        (k) =>
          `<div class="entry row"><span>${k}</span><b>${fmt(daily(k).all + extraTotal(s.extraDays?.[k]))} ${daily(k).done ? "✓" : ""}</b></div>`,
      )
      .join("") || '<p class="muted">لا تسجيلات بعد.</p>'
  }</div><div class="card"><h2>بطاقة حديقتي للمشاركة</h2><p class="muted">الأعداد مخفية افتراضيًا.</p><label><input type="checkbox" ${shareNumbers ? "checked" : ""} onchange="shareNumbers=this.checked"> إظهار الأعداد في البطاقة</label><button class="primary" onclick="shareCard()">إنشاء بطاقة PNG</button> <button onclick="exportCSV()">تصدير سجل CSV</button></div>`;
}
function shareCard() {
  const owner = s;
  const count = shareNumbers ? aggregate().inside + aggregate().manual : null;
  const holder = document.createElement("div");
  const slot = document.createElement("span");
  holder.append(slot);
  Ghiras.drawGarden(
    slot,
    plants().map((x) => ({
      ...x,
      type: s.style === "mixed" ? x.type : s.style,
    })),
    night(),
    theme,
    season(),
  );
  const scene = holder.firstChild;
  scene.setAttribute("width", "980");
  scene.setAttribute("height", "462");
  let svg = new XMLSerializer().serializeToString(scene),
    blob = new Blob([svg], { type: "image/svg+xml" }),
    url = URL.createObjectURL(blob),
    img = new Image();
  img.onload = () => {
    let cv = document.createElement("canvas");
    cv.width = 1080;
    cv.height = 1440;
    let ctx = cv.getContext("2d");
    ctx.fillStyle = "#faf7ed";
    ctx.fillRect(0, 0, 1080, 1440);
    ctx.drawImage(img, 0, 340, 1080, 445);
    ctx.textAlign = "center";
    ctx.fillStyle = "#465933";
    ctx.font = "bold 100px Tahoma, Arial";
    ctx.fillText("غِراس", 540, 190);
    ctx.font = "38px Tahoma, Arial";
    ctx.fillText("مِنَ الذِّكْرِ إِلَى الأَثَرِ", 540, 260);
    ctx.font = "42px Tahoma, Arial";
    ctx.fillText("حديقتي تنمو مع الذكر", 540, 950);
    if (count !== null) ctx.fillText(`${fmt(count)} ذكر مسجل`, 540, 1050);
    ctx.font = "25px Tahoma, Arial";
    ctx.fillText("غِراس • نموذج تجريبي", 540, 1320);
    cv.toBlob((b) => {
      if (b && s === owner) download(b, "ghiras-card.png");
    }, "image/png");
    URL.revokeObjectURL(url);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    toast("تعذر إنشاء البطاقة");
  };
  img.src = url;
}
function admin() {
  return canManage
    ? '<div id="panel" class="card">جارٍ التحميل…</div>'
    : "<p>يتطلب صلاحية الإدارة</p>";
}
function download(blob, name) {
  if (Ghiras.nativeShare)
    return Ghiras.nativeShare(blob, name).catch(() =>
      toast("لم تتم مشاركة الملف"),
    );
  let a = document.createElement("a"),
    u = URL.createObjectURL(blob);
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}
function exportCSV() {
  let rows = [
    ["التاريخ", "الذكر", "داخل التطبيق", "يدوي", "جماعي"],
    ...Object.entries(s.records).flatMap(([k, d]) =>
      Object.entries(d).map(([id, r]) => [
        k,
        s.items.find((x) => x.id === id)?.text || id,
        r.inside,
        r.manual,
        r.shared,
      ]),
    ),
  ];
  let csv = rows
    .map((r) =>
      r
        .map(
          (v) =>
            '"' +
            String(v)
              .replace(/^[=+@-]/, "'$&")
              .replace(/"/g, '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  download(
    new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
    "ghiras-personal.csv",
  );
}
function settings() {
  return `<div class="card"><h2>تخصيص الحديقة</h2><div class="formgrid"><label>نوع الحديقة<select onchange="s.style=this.value;render()">${[
    ["mixed", "متنوعة"],
    ["tree", "زيتون وأشجار"],
    ["palm", "نخيل"],
    ["flower", "ورود"],
  ]
    .map(
      ([v, t]) =>
        `<option value="${v}" ${s.style === v ? "selected" : ""}>${t}</option>`,
    )
    .join(
      "",
    )}</select></label><label>الفصل<select onchange="s.season=this.value;render()">${[
    ["auto", "تلقائي"],
    ["spring", "ربيع"],
    ["summer", "صيف"],
    ["autumn", "خريف"],
    ["winter", "شتاء"],
  ]
    .map(
      ([v, t]) =>
        `<option value="${v}" ${s.season === v ? "selected" : ""}>${t}</option>`,
    )
    .join(
      "",
    )}</select></label><label>الإضاءة<select onchange="s.light=this.value;render()">${[
    ["auto", "تلقائي"],
    ["day", "نهار"],
    ["night", "ليل"],
  ]
    .map(
      ([v, t]) =>
        `<option value="${v}" ${s.light === v ? "selected" : ""}>${t}</option>`,
    )
    .join(
      "",
    )}</select></label><label>التذكير اليومي<input type="time" value="${s.reminder}" onchange="changeReminderTime(this.value)"></label></div><label><input type="checkbox" ${s.remind ? "checked" : ""} onchange="enableReminder(this.checked)"> ${Ghiras.nativeReminder ? "تذكير يومي من الجهاز حتى بعد إغلاق التطبيق" : "تذكير أثناء فتح التطبيق"}</label>${Ghiras.nativeReminder ? "" : '<button onclick="exportReminder()">تنزيل تذكير للتقويم</button><p class="muted">استورد الملف في تقويمك للتذكير بعد إغلاق المتصفح. عدّل التذكير المستورد أو ألغِه من التقويم.</p>'}<label><input type="checkbox" ${s.vibrate ? "checked" : ""} onchange="s.vibrate=this.checked;save()"> اهتزاز اختياري عند تحقيق الهدف</label></div><div class="card"><h2>اختبار مرور الأيام</h2><p class="muted">جرّب العطش والتدرج. المحاكاة تغيّر تاريخ التسجيل محليًا.</p><div class="row wrap"><button onclick="advance(1)">+ يوم</button><button onclick="advance(7)">+ أسبوع</button><button onclick="advance(-s.offset)">التاريخ الحقيقي</button></div><p class="muted">اليوم في المحاكاة: ${today()}</p></div><div class="card"><h2>الخصوصية والمشاركة</h2><label><input type="checkbox" ${s.share ? "checked" : ""} onchange="changeConsent('share',this.checked)"> مشاركة ضغطات العداد الجديدة</label>${account ? `<label><input type="checkbox" ${s.analytics ? "checked" : ""} onchange="changeConsent('analytics',this.checked)"> أوافق على أن ترى الإدارة إحصاءات نشاطي وأهدافي وأعداد السبحة واليدوي خلال 30 يومًا برمز خاص دون اسمي أو بريدي. يمكنني إيقاف الموافقة في أي وقت. لا تدخل الأعداد اليدوية الحديقة الجماعية.</label>` : '<button onclick="clearShared()">حذف مساهماتي التجريبية</button>'}</div><div class="card"><h2>أرسل ملاحظة</h2><textarea id="feedback" maxlength="500" placeholder="اقتراحك للنموذج"></textarea><button onclick="feedback()">${account ? "إرسال الملاحظة" : "حفظ الملاحظة على الجهاز"}</button></div><div class="card"><h2>بيانات التجربة</h2><p class="muted">حذف بيانات التجربة لا يؤثر على النسخة القديمة. جميع البيانات في هذا المتصفح.</p><button class="danger" onclick="reset()">إعادة ضبط النموذج</button></div>`;
}
function advance(n) {
  s.offset = Math.max(0, s.offset + n);
  render();
  toast("تم تغيير تاريخ المحاكاة");
}
function clearShared() {
  if (!confirm("حذف المساهمات الجماعية المحلية دون حذف الذكر الشخصي؟")) return;
  for (let d of Object.values(s.records))
    for (let r of Object.values(d)) {
      r.shared = 0;
      r.campaigns = {};
      r.stack = (r.stack || []).map(() => [false, null]);
    }
  render();
}
async function feedback() {
  let v = $("feedback").value.trim();
  if (v) {
    if (account) {
      try {
        await data(db.from("ghiras_feedback").insert({ body: v }));
        $("feedback").value = "";
        toast("تم إرسال الملاحظة");
      } catch {
        toast("تعذر إرسال الملاحظة");
      }
      return;
    }
    s.feedback.push(v);
    render();
    toast("حفظت الملاحظة محليًا");
  }
}
function reset() {
  if (confirm("حذف جميع بيانات النسخة التجريبية؟")) {
    if (account) return;
    s = fresh();
    configureReminder();
    go("home");
  }
}
applyTheme(s.currentTheme);
render();
startCloud();
if (!db) configureReminder();

// Private preview authentication redirects must be handled by the browser,
// not a service worker. Older deployed workers are retired by sw.js.
const privatePreview =
  location.hostname.endsWith(".chatgpt.site") ||
  document.querySelector('meta[name="ghiras-private-preview"]')?.content === "true";
if (!Ghiras.nativeReminder && "serviceWorker" in navigator &&
    location.protocol !== "file:") {
  if (privatePreview) {
    navigator.serviceWorker
      .getRegistration(new URL("./", location.href).href)
      .then(async (registration) => {
        if (registration?.scope === new URL("./", location.href).href) {
          // Fetch the retirement worker so already-controlled tabs stop
          // intercepting navigations; this does not clear localStorage.
          await registration.update().catch(() => {});
          await registration.unregister();
        }
      })
      .catch(() => {});
  } else {
    navigator.serviceWorker
      .register("./sw.js")
      .catch(() =>
        toast("تعذّر تجهيز العمل دون اتصال. حاول مجددًا عند توفر الإنترنت."),
      );
  }
}
