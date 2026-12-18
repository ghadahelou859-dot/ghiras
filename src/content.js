let publicCommunityTotals = null;
let theme = {},
  adminRows = {},
  reportRows = [];
const benefits = {
  sub: ["تنزيه الله عن كل نقص", "من أحب الكلام إلى الله", "صحيح مسلم 2137"],
  ham: [
    "الثناء على الله بكماله ونعمه",
    "من أحب الكلام إلى الله",
    "صحيح مسلم 2137",
  ],
  tak: ["تعظيم الله فوق كل شيء", "من أحب الكلام إلى الله", "صحيح مسلم 2137"],
  ist: [
    "طلب المغفرة من الله",
    "كان النبي ﷺ يستغفر الله ويتوب إليه في اليوم أكثر من سبعين مرة",
    "صحيح البخاري 6307",
  ],
  palm: [
    "تنزيه الله العظيم مع حمده",
    "غُرست له نخلة في الجنة",
    "جامع الترمذي 3464",
  ],
  haw: [
    "لا تحوّل ولا قوة إلا بعون الله",
    "كنز من كنوز الجنة",
    "صحيح البخاري 6384",
  ],
  sal: [
    "دعاء بالصلاة والسلام على النبي ﷺ",
    "من صلى عليه واحدة صلى الله عليه عشرًا",
    "صحيح مسلم 408",
  ],
  tahlil: ["إفراد الله بالعبادة", "من أحب الكلام إلى الله", "صحيح مسلم 2137"],
  subh: [
    "تنزيه الله مع الثناء عليه",
    "ورد فضل قولها مئة مرة في اليوم",
    "صحيح البخاري 6405",
  ],
  "fixed-am": [
    "التسبيح مع الحمد صباحًا ومساءً",
    "ورد فضل المداومة عليها مئة مرة حين يصبح وحين يمسي",
    "صحيح مسلم 2692",
  ],
};
function explain(x) {
  const info =
    benefits[x.id] ||
    (x.id.startsWith("fixed-")
      ? ["ذكر قبل النوم", "هذه الأذكار معًا خير من خادم", "صحيح البخاري 6318"]
      : [x.meaning, x.virtue]);
  return info
    .filter(Boolean)
    .map((t) => '<p class="muted">' + esc(t) + "</p>")
    .join("");
}
function exportReminder() {
  if (!s.reminder) return toast("حدّد وقتًا أولًا");
  download(
    new Blob([Ghiras.calendar(s.reminder)], {
      type: "text/calendar;charset=utf-8",
    }),
    "ghiras.ics",
  );
}
let reminderRevision = 0;
async function configureReminder(interactive = false) {
  if (!Ghiras.nativeReminder) return;
  const revision = ++reminderRevision;
  const state = s;
  try {
    const ok = await Ghiras.nativeReminder(
      state.remind,
      state.reminder,
      interactive,
    );
    if (state !== s || revision !== reminderRevision) return;
    if (!ok) {
      s.remind = false;
      save();
      if (page === "settings") render();
      toast("لم يُفعّل التذكير. تحقّق من إذن الإشعارات في الجهاز.");
    } else if (interactive)
      toast(s.remind ? "تمت جدولة التذكير اليومي" : "أُلغي التذكير");
  } catch {
    if (state === s && revision === reminderRevision)
      toast("تعذّر تحديث التذكير. تحقّق من إعدادات إشعارات الجهاز.");
  }
}
function changeReminderTime(time) {
  if (!time) {
    render();
    return;
  }
  s.reminder = time;
  save();
  if (s.remind) configureReminder(true);
}
async function enableReminder(on) {
  s.remind = on;
  save();
  if (Ghiras.nativeReminder) return configureReminder(true);
  if (on && "Notification" in window && Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {}
  }
  if (on) toast("يعمل التذكير أثناء فتح التطبيق");
}
function remind() {
  if (Ghiras.nativeReminder) return;
  const now = new Date();
  if (
    !s.remind ||
    s.lastReminder === real() ||
    !s.reminder ||
    now.toTimeString().slice(0, 5) < s.reminder
  )
    return;
  s.lastReminder = real();
  save();
  const message = "لحظة هادئة لوردك اليومي";
  toast(message);
  if (window.Notification?.permission === "granted" && navigator.serviceWorker)
    navigator.serviceWorker.ready
      .then((reg) =>
        reg.showNotification("غِراس", {
          body: message,
          icon: "./icons/192.png",
          tag: "ghiras-daily",
        }),
      )
      .catch(() => {});
}
setInterval(remind, 30000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) remind();
});
const palette = {
  green: "#426B80",
  cream: "#F6F3EB",
  leaves: "#547940",
  roses: "#db826d",
};
const fonts = ["Tahoma", "Arial", "serif", "system-ui"];
function applyTheme(config = {}) {
  theme = {
    icon: config.icon,
    crown: config.crown === "مخروطي" ? "مخروطي" : "مستدير",
    bloom: config.bloom === "مزدوجة" ? "مزدوجة" : "بسيطة",
  };
  for (const [key, base] of Object.entries(palette)) {
    theme[key] = /^#[a-f0-9]{6}$/i.test(config[key]) ? config[key] : base;
    document.documentElement.style.setProperty("--" + key, theme[key]);
  }
  document.body.style.fontFamily = fonts.includes(config.font)
    ? config.font
    : "";
  if (
    /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(
      config.background,
    )
  ) {
    theme.background = config.background;
  }
  // Official background stays the fixed terrace on all normal screens.
  // An administrator can still preview a saved theme in the theme editor.
  document.body.style.removeProperty("background-image");
  document.body.style.removeProperty("background-size");
  document.querySelector(".brand h1").textContent = "غِراس";
}
async function refreshContent() {
  void refreshRewardPolicy();
  const state = s;
  if(!account)void data(db.rpc("ghiras_totals")).then(t=>{if(state===s&&!account&&Number.isFinite(t?.total)){const changed=JSON.stringify(publicCommunityTotals)!==JSON.stringify(t);publicCommunityTotals=t;if(changed&&page==="community"&&!$("modal").open)render();}}).catch(()=>{});
  try {
    const [libRows, camps, styles, extras] = await Promise.all(
      ["library", "campaigns", "themes", "extra_library"].map((t) => {
        let query = db
          .from("ghiras_" + t)
          .select()
          .eq("published", true);
        if (t === "extra_library")
          return data(query.order("id")).catch(() => null);
        if (t === "themes") {
          const stamp = new Date().toISOString();
          query = query
            .or("starts_at.is.null,starts_at.lte." + stamp)
            .or("ends_at.is.null,ends_at.gt." + stamp)
            .order("priority", { ascending: false })
            .order("updated_at", { ascending: false })
            .limit(1);
        }
        return data(query);
      }),
    );
    if (state !== s) return;
    const now = Date.now();
    const activeTheme = styles
      .filter(
        (t) =>
          (!t.starts_at || Date.parse(t.starts_at) <= now) &&
          (!t.ends_at || Date.parse(t.ends_at) > now),
      )
      .sort(
        (a, b) =>
          b.priority - a.priority || b.updated_at.localeCompare(a.updated_at),
      )[0];
    if (extras && !account) s.extraLibrary = extras;
    s.currentTheme = activeTheme?.configuration || {};
    applyTheme(s.currentTheme);
    s.publicItems = [
      ...fresh().publicItems,
      ...libRows.map((r) => ({
        id: r.id,
        text: r.arabic_text,
        type: "tree",
        meaning: r.meaning,
        virtue: r.virtue,
        source: r.source_reference,
        fixed: r.prescribed_count,
      })),
    ];
    if (account)
      s.campaigns = camps.map((c) => ({
        id: c.id,
        name: c.title,
        text: c.description || "",
        start: key(new Date(c.starts_at)),
        end: key(new Date(c.ends_at)),
        goal: c.goal,
        sample: 0,
      }));
    save();
    if (["community", "library", "home"].includes(page) && !$("modal").open)
      render();
  } catch {
    /* Keep the last validated offline content. */
  }
}
const fields = {
  extra_library: { arabic_text: "نص الذكر", goal: "العدد المقترح" },
  library: {
    arabic_text: "نص الذكر",
    meaning: "المعنى",
    virtue: "الفضل",
    source_reference: "المصدر",
    prescribed_count: "العدد المأثور إن وجد",
  },
  campaigns: {
    title: "اسم المبادرة",
    description: "نص الذكر",
    goal: "الهدف",
    starts_at: "تبدأ",
    ends_at: "تنتهي",
  },
  themes: {
    name: "اسم المظهر",
    priority: "الأولوية",
    starts_at: "يبدأ",
    ends_at: "ينتهي",
  },
  costs: {
    label: "بند التكلفة",
    usd: "التكلفة بالدولار",
    incurred: "تاريخ التكلفة",
  },
};
const sections = {
  extra_library: "غِراس إضافية",
  library: "المكتبة",
  campaigns: "المبادرات",
  themes: "المظاهر",
  costs: "تكاليف مسجّلة يدويًا",
};
async function loadAdmin() {
  const panel = $("panel");
  try {
    const report = await data(db.rpc("ghiras_report"));
    const [notes, ...tables] = await Promise.all(
      ["feedback", ...Object.keys(fields)].map((t) =>
        data(db.from("ghiras_" + t).select()),
      ),
    );
    if (!canManage || panel !== $("panel")) return;
    Object.keys(fields).forEach((t, i) => (adminRows[t] = tables[i]));
    const costs = adminRows.costs.reduce((n, r) => n + Number(r.usd), 0);
    reportRows = [
      ["حسابات ذات تفضيلات", report.users],
      ["نشطون بموافقة", report.participants],
      ["نشاط ٧ أيام فأكثر ٪", report.regular_percent],
      ["تحقيق الأهداف المسجلة ٪", report.completed_percent],
      ["السبحة", report.counter],
      ["يدوي", report.manual],
      ["الجماعية منذ البداية", report.community],
      ["إجمالي التكلفة بالدولار", costs.toFixed(2)],
    ];
    panel.innerHTML =
      '<section class="manage"><h2>إعدادات الحديقة والمكافآت</h2><button onclick="openRewardAdmin()">تعديل الأعداد والمدد</button><button onclick="openAnnualAdmin()">دورات النمو السنوية والبساتين</button></section>' + "<h2>تقرير آخر ٣٠ يومًا</h2><p>تقتصر مؤشرات النشاط على الموافقات. تحقيق الأهداف محسوب لأيام الخطط المسجلة فقط.</p>" +
      reportRows
        .map(([k, v]) => `<p class="row">${k}<b>${v ?? "—"}</b></p>`)
        .join("") +
      (Array.isArray(report.individuals)
        ? `<section class="manage"><h3>متابعة المشتركين بموافقتهم</h3><p>رموز خاصة بالإدارة دون أسماء أو بريد. الأعداد وآخر استمرار ضمن 30 يومًا، دون الأذكار الإضافية. ${report.participants > report.individuals.length ? "عرض أول " + fmt(report.individuals.length) + " من " + fmt(report.participants) + " نشطًا." : ""}</p><div class="member-list">${report.individuals.map((m) => `<div class="entry"><b dir="ltr">${esc(m.code)}</b><div class="row wrap"><small>العداد: ${fmt(m.counter)} · يدوي: ${fmt(m.manual)}</small><small>أيام النشاط: ${fmt(m.active_days)} · الاستمرار: ${fmt(m.streak)}</small></div></div>`).join("") || "<p>لا توجد موافقات نشطة حتى الآن.</p>"}</div></section>`
        : "") +
      '<div class="actions"><button onclick="excel()">Excel</button><button onclick="window.print()">حفظ PDF بالطباعة</button></div><section class="manage">' +
      Object.entries(sections)
        .map(
          ([t, label]) =>
            `<h3>${label}</h3><button onclick="editor('${t}')">إضافة</button>` +
            adminRows[t]
              .map(
                (row, i) =>
                  `<button class="ghost" onclick="editor('${t}',${i})">${esc(row[Object.keys(fields[t])[0]])} ${t === "costs" ? row.usd : row.published ? "✓" : "مسودة"}</button>`,
              )
              .join(""),
        )
        .join("") +
      "<h3>الملاحظات</h3>" +
      notes.map((n) => "<p>" + esc(n.body) + "</p>").join("") +
      "</section>";
  } catch {
    panel.textContent = "تعذّر تحميل الإدارة. تحقق من الصلاحيات والاتصال.";
  }
}
function editor(t, i) {
  if (!canManage) return;
  const row = adminRows[t][i] || {},
    cfg = row.configuration || {};
  const labels = [
    "رمضان",
    "الجمعة",
    "الحج",
    "عيد الفطر",
    "عيد الأضحى",
    "الربيع",
    "الصيف",
    "الخريف",
    "الشتاء",
  ];
  modal(
    `<form id="editor"><h2>${sections[t]}</h2><datalist id="occasions">${labels.map((v) => "<option>" + v + "</option>").join("")}</datalist>` +
      Object.entries(fields[t])
        .map(([k, label]) => {
          const date = k.endsWith("_at"),
            numeric = ["priority", "goal", "prescribed_count", "usd"].includes(
              k,
            );
          const value =
            date && row[k]
              ? new Date(
                  Date.parse(row[k]) -
                    new Date(row[k]).getTimezoneOffset() * 60000,
                )
                  .toISOString()
                  .slice(0, 16)
              : (row[k] ?? (k === "priority" ? 0 : ""));
          return `<label>${label}<input name="${k}" ${["name", "title"].includes(k) ? 'list="occasions"' : ""} type="${date ? "datetime-local" : numeric ? "number" : k === "incurred" ? "date" : "text"}" step="${k === "usd" ? "0.01" : "1"}" value="${esc(value)}" ${k === "prescribed_count" || (date && t === "themes") ? "" : "required"}></label>`;
        })
        .join("") +
      (t === "themes"
        ? Object.keys(palette)
            .map(
              (k, i) =>
                `<label>${["الواجهة", "الخلفية", "الأشجار", "الورود"][i]}<input name="${k}" type="color" value="${esc(cfg[k] || palette[k])}"></label>`,
            )
            .join("") +
          [
            ["font", "الخط", fonts],
            ["crown", "شكل الشجرة", ["مستدير", "مخروطي"]],
            ["bloom", "بتلات الوردة", ["بسيطة", "مزدوجة"]],
            ["icon", "الرمز", ["🌿", "🌙", "🌴", "🌷"]],
          ]
            .map(
              ([k, label, list]) =>
                `<label>${label}<select name="${k}">${list.map((v) => `<option ${v === cfg[k] ? "selected" : ""}>${v}</option>`).join("")}</select></label>`,
            )
            .join("") +
          '<label>خلفية حتى ٢٥٦ كيلوبايت<input id="upload" type="file" accept="image/png,image/jpeg,image/webp"></label><label><input name="remove" type="checkbox">إزالة الخلفية</label><button type="button" id="preview">معاينة</button><div id="sample"></div>'
        : "") +
      (t === "costs"
        ? ""
        : '<label><input name="published" type="checkbox" ' +
          (row.published ? "checked" : "") +
          ">نشر داخل التطبيق في الفترة المحددة</label>") +
      '<button>حفظ</button><button type="button" onclick="closeModal()">إلغاء</button><p role="alert"></p></form>',
  );
  const f = $("editor");
  async function configuration() {
    const values = Object.fromEntries(new FormData(f)),
      result = { ...cfg };
    for (const k of [...Object.keys(palette), "font", "icon", "crown", "bloom"])
      result[k] = values[k];
    if (values.remove) delete result.background;
    const file = $("upload").files[0];
    if (file) {
      if (
        file.size > 262144 ||
        !["image/png", "image/jpeg", "image/webp"].includes(file.type)
      )
        throw Error();
      const bitmap = await createImageBitmap(file);
      const pixels = bitmap.width * bitmap.height;
      bitmap.close();
      if (pixels > 8000000) throw Error();
      result.background = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(file);
      });
    }
    return result;
  }
  if (t === "themes") {
    const presets = [
      ["#214b4c", "#faf4e1", "#5c8967", "#cd9866", "🌙"],
      ["#315b43", "#f2f7ef", "#408051", "#cc8096", "🌿"],
      ["#584b36", "#fff9eb", "#567047", "#e6a853", "🌴"],
      ["#31665e", "#fff7ee", "#559173", "#dc7392", "🌷"],
      ["#654332", "#faf4ea", "#5b7739", "#c37755", "🌴"],
      ["#456c40", "#f9f8e5", "#66a051", "#e47791", "🌷"],
      ["#2a6656", "#fffbe8", "#458f56", "#dc6943", "🌴"],
      ["#704526", "#fcf0de", "#af642b", "#d74e37", "🌿"],
      ["#37596c", "#f1f5f7", "#4f736e", "#9971aa", "🌿"],
    ];
    f.elements.namedItem("name").onchange = (e) => {
      const preset = presets[labels.indexOf(e.target.value)];
      if (preset)
        [...Object.keys(palette), "icon"].forEach(
          (key, n) => (f.elements.namedItem(key).value = preset[n]),
        );
    };
  }
  if (t === "themes")
    $("preview").onclick = async () => {
      try {
        const c = await configuration();
        if (f !== $("editor") || !canManage || !$("modal").open) return;
        applyTheme(c);
        $("sample").innerHTML = "<h3>غِراس</h3><svg></svg>";
        $("sample").style.backgroundImage=theme.background?'url("'+theme.background+'")':"";
        $("sample").style.backgroundSize="cover";
        Ghiras.drawGarden(
          document.querySelector("#sample svg"),
          [
            { type: "tree", level: 3 },
            { type: "flower", level: 3 },
          ],
          false,
          theme,
        );
      } catch {
        toast("تعذرت قراءة الصورة");
      }
    };
  if (t === "themes")
    $("modal").addEventListener("close", () => applyTheme(s.currentTheme), {
      once: true,
    });
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const v = new FormData(f),
        payload = {};
      for (const k of Object.keys(fields[t])) {
        const value = v.get(k);
        payload[k] = !value
          ? null
          : k.endsWith("_at")
            ? new Date(value).toISOString()
            : value;
      }
      if (t !== "costs") payload.published = v.has("published");
      if (t === "themes") {
        payload.configuration = await configuration();
        if (f !== $("editor") || !canManage || !$("modal").open) return;
        payload.updated_at = new Date().toISOString();
      }
      const table = db.from("ghiras_" + t);
      await data(
        (row.id
          ? table.update(payload).eq("id", row.id)
          : table.insert(payload)
        )
          .select()
          .single(),
      );
      closeModal();
      render();
      refreshContent();
    } catch {
      f.querySelector("[role=alert]").textContent =
        "تعذّر الحفظ. تحقق من الحقول والفترة والصلاحيات.";
    }
  };
}
function excel() {
  const files = {},
    xml = (name, body) =>
      (files[name] = Ghiras.strToU8(
        '<?xml version="1.0" encoding="UTF-8"?>' + body,
      ));
  const ns = "http://schemas.openxmlformats.org/";
  const rel = (name, type, target) =>
    xml(
      name,
      `<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/${type}" Target="${target}"/></Relationships>`,
    );
  rel("_rels/.rels", "officeDocument", "xl/workbook.xml");
  rel("xl/_rels/workbook.xml.rels", "worksheet", "worksheets/sheet1.xml");
  xml(
    "[Content_Types].xml",
    `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
  );
  xml(
    "xl/workbook.xml",
    `<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets><sheet name="غراس" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  );
  xml(
    "xl/worksheets/sheet1.xml",
    `<worksheet xmlns="${ns}spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><cols><col min="1" max="1" width="40" customWidth="1"/></cols><sheetData>${reportRows.map(([k, v]) => `<row><c t="inlineStr"><is><t>${esc(k)}</t></is></c><c><v>${v ?? ""}</v></c></row>`).join("")}</sheetData></worksheet>`,
  );
  download(
    new Blob([Ghiras.zipSync(files)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    "ghiras.xlsx",
  );
}
