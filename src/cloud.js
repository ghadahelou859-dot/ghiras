const db = Ghiras.db;
let account = null,
  canManage = false,
  busy = false,
  rerun = false,
  syncTimer;
const storageKey = () =>
  account ? "ghiras-user-" + account : "ghiras-full-v2";
function statusText(t) {
  $("sync").textContent = t;
}
async function data(request) {
  const { error, data } = await request;
  if (error) throw error;
  return data;
}
function switchUser(id) {
  if (account === id) return;
  closeModal();
  account = id;
  canManage = false;
  adminRows = {};
  reportRows = [];
  shareNumbers = false;
  resetCareView();
  orchardReset();
  for (const view of Object.values(gardenViews))
    Object.assign(view, { angle: 0, zoom: 1, index: 0 });
  historyMonth = "";
  period = "all";
  $("modal").replaceChildren();
  $("toast").hidden = true;
  try {
    s = JSON.parse(localStorage.getItem(storageKey())) || fresh();
  } catch {
    s = fresh();
  }
  if (id && !s.cloud) {
    s = fresh();
    Object.assign(s, {
      cloud: true,
      items: [],
      campaigns: [],
      queue: [],
      offset: 0,
    });
  }
  s.gardenRemoteReady = false;
  applyTheme(s.currentTheme);
  configureReminder();
  $("account").textContent = id ? "حسابي" : "الدخول";
  statusText(id ? "بانتظار المزامنة" : "ضيف • على الجهاز");
  go("home");
  if (id) sync();
}
function accountDialog(mode = "login", preset = "") {
  if (!db)
    return modal(
      '<h2>وضع الضيف</h2><p>الحسابات بانتظار إعداد الاتصال الآمن بمشروع غِراس. تبقى بياناتك على هذا الجهاز.</p><button onclick="closeModal()">حسنًا</button>',
    );
  if (account)
    return modal(`<h2>حسابي</h2><p>بيانات الضيف منفصلة. ستبقى نسخة هذا الحساب على الجهاز بعد الخروج للمزامنة لاحقًا.</p>
 ${s.items
   .filter((x) => x.conflict)
   .map(
     (x) =>
       `<p>تعارض بين «${esc(x.text)}» و«${esc(x.conflict.arabic_text)}»</p><button onclick="resolvePlan('${x.id}',true)">اعتماد المحلي</button><button onclick="resolvePlan('${x.id}',false)">اعتماد السحابي</button>`,
   )
   .join("")}
 ${s.manualConflict ? '<p>تغيّر الرصيد اليدوي على جهاز آخر. استرجع رصيد الخادم ثم أعد التصحيح. سيُلغى فقط طلب الخصم المتعارض.</p><button onclick="reconcileManual()">مراجعة التصحيح</button>' : ""}
 <p>أحداث بانتظار الإرسال ${s.queue.length} · أيام إضافية بانتظار المزامنة ${Object.values(s.extraDays || {}).filter((x) => x.pending).length}</p>
 <button onclick="closeModal();sync()">مزامنة الآن</button>
 <button onclick="db.auth.signOut({scope:'local'})">خروج</button><button onclick="closeModal()">إغلاق</button>`);
  const joining = mode === "join";
  modal(`<form id="auth" novalidate><h2>${joining ? "إنشاء حساب غِراس" : "حساب غِراس"}</h2><p>ستبقى حديقة الضيف مستقلة على الجهاز.</p>
 <label>البريد الإلكتروني<input dir="ltr" name="email" required type="email" autocomplete="email" value="${esc(preset)}"></label>
 <label>كلمة المرور<input dir="ltr" name="password" type="password" required autocomplete="${joining ? "new-password" : "current-password"}"></label>
 ${joining ? '<p class="muted">استخدمي 8 أحرف على الأقل.</p><label>تأكيد كلمة المرور<input dir="ltr" name="confirmation" type="password" required autocomplete="new-password"></label>' : ""}
 <button type="submit" class="primary">${joining ? "إنشاء الحساب" : "دخول"}</button>
 <p class="auth-feedback" role="status" aria-live="polite"></p>
 <button type="button" id="authChange">${joining ? "لديّ حساب • دخول" : "إنشاء حساب جديد"}</button>
 <button type="button" id="authRecovery">نسيت كلمة المرور</button>
 <button type="button" id="authResend">إعادة إرسال تأكيد الحساب</button>
 <button type="button" onclick="closeModal()">إلغاء</button>
 <button type="button" class="ghost" id="connectionCheck">فحص الاتصال</button><p role="status" id="connectionResult"></p></form>`);
  const f = $("auth");
  $("authChange").onclick = () => accountDialog(joining ? "login" : "join", f.email.value.trim());
  $("authRecovery").onclick = () => passwordResetDialog("reset", f.email.value.trim());
  $("authResend").onclick = () => passwordResetDialog("resend", f.email.value.trim());
  $("connectionCheck").onclick = async (e) => {
    const button = e.currentTarget, result = $("connectionResult");
    button.disabled = true;
    result.textContent = "جاري فحص قاعدة البيانات…";
    try {
      result.textContent = (await Ghiras.connectionCheck())
        ? "الاتصال بقاعدة غِراس يعمل."
        : "تعذّر التحقق من الاتصال. جرّبي مجددًا.";
    } catch {
      result.textContent = "تعذّر الاتصال ضمن المهلة. تحققي من الشبكة وأعيدي المحاولة.";
    } finally { button.disabled = false; }
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const email = f.email.value.trim(), password = f.password.value;
    const msg = f.querySelector(".auth-feedback");
    f.email.value = email;
    if (!validAuthEmail(f.email)) return authFeedback(msg, "أدخلي بريدًا إلكترونيًا صحيحًا.", true);
    if (!password || (joining && password.length < 8)) return authFeedback(msg, joining ? "اختاري كلمة مرور من 8 أحرف على الأقل." : "أدخلي كلمة المرور.", true);
    if (joining && password !== f.confirmation.value) return authFeedback(msg, "كلمتا المرور غير متطابقتين.", true);
    const done = lockAuth(f, msg, joining ? "جاري إنشاء الحساب وإرسال طلب التأكيد…" : "جاري تسجيل الدخول…");
    if (!done) return;
    try {
      const {error, data: result} = await (joining
        ? db.auth.signUp({ email, password, options: { emailRedirectTo: authRedirect() } })
        : db.auth.signInWithPassword({ email, password }));
      if (!f.isConnected || !$("modal").open) return;
      if (error?.code === "email_not_confirmed") return confirmationDialog(email, "أكّدي بريدك أولًا لتتمكني من الدخول.");
      if (error) return authFeedback(msg, authMessage(error), true);
      if (!result?.session) {
        if (joining) return confirmationDialog(email, "تم قبول طلب إنشاء الحساب. افتحي رسالة تأكيد غِراس في بريدك.");
        return authFeedback(msg, "لم تكتمل جلسة الدخول. تحققي من تأكيد البريد.", true);
      }
      authFeedback(msg, "تم تسجيل الدخول. جاري إعداد حديقتك…");
    } catch { authFeedback(msg, "تعذّر الاتصال. تحققي من الشبكة وأعيدي المحاولة.", true); }
    finally { done(); }
  };
}
function validAuthEmail(input) {
  return !!input.value.trim() && !input.validity.typeMismatch;
}
function authFeedback(el, message, error = false) {
  el.textContent = message;
  el.classList.toggle("auth-error", error);
}
function lockAuth(form, msg, label) {
  if (form.dataset.busy) return null;
  form.dataset.busy = "true";
  form.setAttribute("aria-busy", "true");
  const buttons = [...form.querySelectorAll("button")], submit = form.querySelector('button[type="submit"]');
  const initial = submit?.textContent;
  buttons.forEach(b => b.disabled = true);
  if (submit) submit.textContent = "يرجى الانتظار…";
  authFeedback(msg, label);
  return () => {
    delete form.dataset.busy;
    form.removeAttribute("aria-busy");
    buttons.forEach(b => b.disabled = false);
    if (submit) submit.textContent = initial;
  };
}
function confirmationDialog(email, message) {
  modal(`<form id="confirmForm"><h2>أكّدي بريدك الإلكتروني</h2><p>${esc(message)}</p><p dir="ltr" class="auth-email">${esc(email)}</p><p>تحققي أيضًا من البريد غير المرغوب. بعد الضغط على رابط التأكيد ستعودين إلى غِراس، ويمكنك تسجيل الدخول بكلمة المرور.</p><button type="button" class="primary" id="confirmedLogin">تسجيل الدخول بعد التأكيد</button><button type="submit">إعادة إرسال التأكيد</button><p class="auth-feedback" role="status" aria-live="polite"></p><button type="button" id="otherEmail">استخدام بريد آخر</button><button type="button" onclick="closeModal()">إغلاق</button></form>`);
  $("confirmedLogin").onclick = () => accountDialog("login", email);
  $("otherEmail").onclick = () => accountDialog("join");
  const f = $("confirmForm");
  f.onsubmit = async e => {
    e.preventDefault();
    const msg = f.querySelector(".auth-feedback"), done = lockAuth(f, msg, "جاري إرسال طلب التأكيد…");
    if (!done) return;
    try {
      const {error} = await db.auth.resend({type:"signup", email, options:{emailRedirectTo:authRedirect()}});
      authFeedback(msg, error ? authMessage(error) : "تم قبول طلب إعادة الإرسال. تحققي من بريدك وانتظري قبل محاولة أخرى.", !!error);
    } catch { authFeedback(msg, "تعذّر الاتصال. حاولي مجددًا.", true); }
    finally { done(); }
  };
}
function schedule() {
  if (!account) return;
  statusText("بانتظار المزامنة");
  clearTimeout(syncTimer);
  syncTimer = setTimeout(sync, 900);
}
function changeConsent(key, enabled) {
  s[key] = enabled;
  if (account) {
    s.preferencesDirty ??= {};
    s.preferencesDirty[key] = uid();
    if (!enabled) for (const op of s.queue) op[key] = false;
    schedule();
  }
  render();
}
function dirty(item) {
  if (!account) return;
  item.dirty = uid();
  schedule();
}
function enqueue(id, date, source, delta, undo = null) {
  if (!account) return;
  let eid;
  while (delta) {
    const n = Math.max(-100000, Math.min(delta, 100000));
    eid = uid();
    s.queue.push({
      id: eid,
      plan: id,
      day: date,
      source,
      delta: n,
      undo,
      share: s.share && source === "counter",
      analytics: !!s.analytics,
      campaign: source === "counter" ? focusCampaign : null,
    });
    delta -= n;
  }
  schedule();
  return eid;
}
// Completion operations carry intent, not an asserted count. The server
// computes the remaining goal under its per-account lock, including other devices.
function enqueueCompletion(id, date, request, undo = null) {
  if (!account) return;
  s.queue.push({id:request, plan:id, day:date,
    source:undo ? "complete_undo" : "complete", undo,
    share:false, analytics:!!s.analytics, campaign:null});
  schedule();
}
function planRow(x, user) {
  const p = x.plan;
  return {
    id: x.id,
    user_id: user,
    arabic_text: x.text,
    plant: { tree: "olive", sprout: "rose", water: "flower" }[x.type] || x.type,
    start_count: x.fixed || p.start,
    current_target: plannedTarget(x),
    step_days: p.interval,
    step_count: p.step,
    final_target: x.fixed || p.max,
    mode: x.fixed ? "fixed" : p.mode === "calendar" ? "calendar" : "adaptive",
    start_date: x.created,
    step_anchor: p.anchor,
    archived_on: x.archived || null,
    visual_type: x.type,
    paused: p.paused,
    archived: !!x.archived,
    revision: (x.revision || 0) + 1,
  };
}
function fromRow(r) {
  return {
    id: r.id,
    text: r.arabic_text,
    type:
      r.visual_type || { olive: "tree", rose: "sprout" }[r.plant] || r.plant,
    created: r.start_date,
    archived: r.archived ? r.archived_on || r.start_date : null,
    revision: r.revision,
    fixed: r.mode === "fixed" ? r.current_target : 0,
    plan: {
      start: r.start_count,
      base: r.start_count,
      max: r.final_target,
      interval: r.step_days,
      step: r.step_count,
      mode: r.mode === "calendar" ? "calendar" : "completed",
      anchor: r.step_anchor || r.start_date,
      paused: r.paused,
    },
  };
}
async function dailyTargets(owner) {
  const result = [];
  for (;;) {
    const part = await data(
      db
        .from("ghiras_daily_targets")
        .select("plan_id,local_day,target")
        .eq("user_id", owner)
        .order("local_day")
        .order("plan_id")
        .range(result.length, result.length + 499),
    );
    result.push(...part);
    if (part.length < 500) return result;
  }
}
async function rows(table, owner) {
  const out = [];
  for (;;) {
    let query = db
      .from("ghiras_" + table)
      .select()
      .eq("user_id", owner)
      .order("id")
      .limit(500);
    if (out.length) query = query.gt("id", out.at(-1).id);
    const part = await data(query);
    out.push(...part);
    if (part.length < 500) return out;
  }
}
function rebuild(events, targets = []) {
  const records = {},
    cancelled = new Set(events.map((e) => e.reversal_of).filter(Boolean));
  events.sort((a, b) => a.received_at.localeCompare(b.received_at));
  for (const e of events) {
    if (cancelled.has(e.id) || e.reversal_of) continue;
    const d = (records[e.local_day] ??= {});
    const r = (d[e.plan_id] ??= {
      inside: 0,
      manual: 0,
      shared: 0,
      campaigns: {},
      stack: [],
    });
    if (e.source === "manual") {
      r.manual += e.count_delta;
      if (e.completion_id && e.count_delta > 0) {
        r.completions ??= [];
        let c = r.completions.find(c => c.id === e.completion_id);
        if (!c) { c = {id:e.completion_id, amount:0}; r.completions.push(c); }
        c.amount += e.count_delta;
      }
      continue;
    }
    r.inside += e.count_delta;
    if (e.community_eligible) r.shared += e.count_delta;
    if (e.campaign_id)
      r.campaigns[e.campaign_id] =
        (r.campaigns[e.campaign_id] || 0) + e.count_delta;
    if (e.count_delta === 1)
      r.stack.push([e.community_eligible, e.campaign_id, e.id]);
  }
  for (const t of targets) {
    const d = (records[t.local_day] ??= {});
    const r = (d[t.plan_id] ??= {
      inside: 0,
      manual: 0,
      shared: 0,
      campaigns: {},
      stack: [],
    });
    r.goal = t.target;
  }
  return records;
}
async function sync() {
  if (!account) return;
  if (busy) {
    rerun = true;
    return;
  }
  const owner = account,
    state = s;
  const current = () => s === state && account === owner;
  busy = true;
  try {
    if (!navigator.onLine) throw Error();
    // Do not create preferences/plans against the pre-migration schema.
    const admin = await data(db.rpc("ghiras_is_admin"));
    if (!current()) return;
    if (typeof admin !== "boolean") throw Error("Invalid readiness response");
    if (canManage && !admin) {
      adminRows = {};
      reportRows = [];
      canManage = false;
      if (page === "admin") {
        closeModal();
        $("modal").replaceChildren();
        go("home");
      }
    }
    // Keep offline queues intact when only the first migration is installed.
    await data(db.from("ghiras_extra_library").select("id,goal").limit(0));
    if (!current()) return;
    const changes = { ...s.preferencesDirty };
    if (Object.keys(changes).length) {
      // Only write the toggles actually edited here, never a stale consent from another device.
      const patch = {};
      if (changes.share) patch.community_opt_in = s.share;
      if (changes.analytics) patch.analytics_opt_in = !!s.analytics;
      await data(
        db.from("ghiras_preferences").upsert({ user_id: owner, ...patch }),
      );
      if (!current()) return;
      for (const [field, mark] of Object.entries(changes)) {
        if (s.preferencesDirty[field] === mark)
          delete s.preferencesDirty[field];
      }
      if (!Object.keys(s.preferencesDirty).length) delete s.preferencesDirty;
    }
    const pref = await data(
      db.from("ghiras_preferences").select().eq("user_id", owner).maybeSingle(),
    );
    if (!current()) return;
    if (!pref)
      await data(
        db
          .from("ghiras_preferences")
          .upsert({ user_id: owner }, { ignoreDuplicates: true }),
      );
    if (!current()) return;
    if (!s.preferencesDirty?.share) s.share = !!pref?.community_opt_in;
    if (!s.preferencesDirty?.analytics) s.analytics = !!pref?.analytics_opt_in;
    for (const x of state.items.filter((x) => x.dirty)) {
      if (!current()) return;
      const mark = x.dirty,
        row = planRow(x, owner),
        table = db.from("ghiras_plans");
      const result = await data(
        (x.revision
          ? table.update(row).eq("id", x.id).eq("revision", x.revision)
          : table.upsert(row, { ignoreDuplicates: true })
        ).select(),
      );
      if (!current()) return;
      if (!result.length) {
        const existing = await data(
          db.from("ghiras_plans").select().eq("id", x.id).single(),
        );
        if (!current()) return;
        if (Object.keys(row).some((k) => existing[k] !== row[k])) {
          x.conflict = existing;
          save();
          statusText("تعارض • افتح حسابي");
          return;
        }
      }
      x.revision = row.revision;
      if (mark === x.dirty) delete x.dirty;
      save();
    }
    while (state.queue.length) {
      if (
        !current() ||
        state.items.some((x) => x.dirty) ||
        state.preferencesDirty
      ) {
        rerun = true;
        return;
      }
      const batch = state.queue.slice(0, 250);
      try {
        await data(db.rpc("ghiras_submit", { batch }));
      } catch (error) {
        if (
          current() &&
          error.message === "invalid correction" &&
          batch.some((op) => op.source === "manual" && op.delta < 0)
        ) {
          state.manualConflict = true;
          save();
          statusText("تعارض تصحيح يدوي • افتح حسابي");
          return;
        }
        throw error;
      }
      if (!current()) return;
      state.queue.splice(0, batch.length);
      save();
    }
    s.extraDevice ??= crypto.randomUUID();
    save();
    const updates = Object.values(s.extraDays || {})
      .filter((x) => x.pending)
      .map(({ day, item, qty, revision,manual }) => ({ day, item, qty, revision,manual:manual||0 }));
    const [plans, events, targets, totals, extras] = await Promise.all([
      rows("plans", owner),
      rows("events", owner),
      dailyTargets(owner),
      data(db.rpc("ghiras_totals")),
      data(
        db.rpc("ghiras_extra_sync", {
          device: s.extraDevice,
          local_today: today(),
          updates,
        }),
      ),
    ]);
    if (
      !current() ||
      s.queue.length ||
      s.preferencesDirty ||
      s.items.some((x) => x.dirty)
    )
      return;
    canManage = admin;
    s.items = plans.map(fromRow);
    s.records = rebuild(events, targets);
    s.extraDays ??= {};
    for (const x of extras) {
      const currentDay = s.extraDays[x.day];
      if (currentDay?.revision > x.revision) {
        currentDay.others = x.others;
        currentDay.manualOthers=x.manualOthers||0;
        rerun = true;
      } else s.extraDays[x.day] = x;
    }
    s.totals = totals;
    await syncGardenCare(owner, state, current);
    if (!current()) return;
    statusText(!state.gardenRemoteReady ? "مزامنة الحديقة غير مكتملة" : state.gardenConflict ? "تعارض الحديقة • راجعي النسختين" : rerun ? "بانتظار المزامنة" : "تمت المزامنة");
    save();
    if (
      !$("modal").open &&
      (!focusId || s.extraDays[today()]) &&
      !["admin", "settings"].includes(page)
    )
      page==="orchard" ? requestOrchardRefresh() : render();
  } catch (error) {
    if (current())
      statusText(
        ["PGRST202", "PGRST205", "42P01"].includes(error.code)
          ? "المزامنة بانتظار تحديث قاعدة البيانات"
          : "محفوظ محليًا • تعذرت المزامنة",
      );
  } finally {
    busy = false;
    if (rerun) {
      rerun = false;
      schedule();
    }
  }
}
async function reconcileManual() {
  if (busy || !s.manualConflict) return;
  const state = s;
  try {
    const remote = await rows("events", account);
    if (s !== state) return;
    const applied = new Set(remote.map((e) => e.id)),
      totals = rebuild(remote);
    for (const op of state.queue) {
      if (op.source !== "manual" || applied.has(op.id)) continue;
      const day = (totals[op.day] ??= {});
      const record = (day[op.plan] ??= { manual: 0 });
      if (ordinaryManual(record) + op.delta < 0) {
        if (
          !confirm(
            "الرصيد اليدوي المتاح (دون زر تم) " +
              ordinaryManual(record) +
              " بتاريخ " +
              op.day +
              ". إلغاء طلب خصم " +
              -op.delta +
              "؟",
          )
        )
          return;
        state.queue = state.queue.filter((row) => row.id !== op.id);
        break;
      }
      record.manual += op.delta;
    }
    delete state.manualConflict;
    save();
    closeModal();
    sync();
  } catch {
    toast("تعذر جلب الرصيد");
  }
}
function resolvePlan(id, keep) {
  const x = s.items.find((i) => i.id === id);
  if (keep) {
    x.revision = x.conflict.revision;
    delete x.conflict;
  } else s.items[s.items.indexOf(x)] = fromRow(x.conflict);
  closeModal();
  render();
  schedule();
}
const authCallbackCode = (() => {
  const hash = new URLSearchParams(location.hash.slice(1));
  const search = new URLSearchParams(location.search);
  return hash.get("error_code") || search.get("error_code") || (hash.has("error") || search.has("error") ? "callback_error" : "");
})();
function startCloud() {
  if (!db) return;
  db.auth.onAuthStateChange((event, session) =>
    setTimeout(() => {
      if (event === "INITIAL_SESSION" && !session && !account)
        configureReminder();
      switchUser(session?.user.id || null);
      if (event === "PASSWORD_RECOVERY" && session) recoveryPasswordDialog();
      if (event === "INITIAL_SESSION" && authCallbackCode && !session) {
        // Remove failed callback parameters, never render tokens or raw server messages.
        history.replaceState(null, "", location.pathname);
        modal(`<h2>لم يكتمل رابط الحساب</h2><p>${esc(authMessage({code:authCallbackCode}))}</p><button onclick="passwordResetDialog('resend')">إعادة إرسال التأكيد</button><button onclick="passwordResetDialog()">استعادة كلمة المرور</button><button onclick="accountDialog()">رجوع للدخول</button>`);
      }
      refreshContent();
    }, 0),
  );
  addEventListener("online", () => {
    sync();
    refreshContent();
  });
  setInterval(() => {
    if (!document.hidden) {
      sync();
      refreshContent();
    }
  }, 60000);
}

// Cosmetic state uses a separate table. Failure never blocks the dhikr ledger.
async function syncGardenCare(owner, state, current) {
  try {
    const remote = await data(
      db
        .from("ghiras_garden_care")
        .select("revision,state")
        .eq("user_id", owner)
        .maybeSingle(),
    );
    if (!current()) return;
    const currentRevision = state.gardenCloudRevision || 0;
    if (
      remote &&
      (remote.state?.version !== 1 || !Array.isArray(remote.state.plants))
    )
      throw Error("Unknown garden data");
    state.gardenRemoteReady = true;
    if (remote && remote.revision !== currentRevision) {
      if (state.gardenCare && state.gardenDirty) {
        state.gardenConflict = remote;
        save();
        return;
      }
      state.gardenCare = remote.state;
      state.gardenCloudRevision = remote.revision;
      delete state.gardenConflict;
    }
    if (state.gardenConflict) return;
    // Initialize only after a successful owner-scoped read. Never replace a
    // remote garden, guest data, or pending local changes.
    if (!state.gardenCare && !remote) {
      state.gardenCare = Life.createGarden(today(), rewardPolicy());
      state.gardenDirty = uid();
    }
    if (!state.gardenCare) return;
    updateGardenLife(true);
    if (!remote || state.gardenDirty) {
      const mark = state.gardenDirty,
        revision = (remote?.revision || 0) + 1;
      const payload = {
        state: structuredClone(state.gardenCare),
        revision,
        updated_at: new Date().toISOString(),
      };
      let rows;
      if (remote)
        rows = await data(
          db
            .from("ghiras_garden_care")
            .update(payload)
            .eq("user_id", owner)
            .eq("revision", remote.revision)
            .select("revision"),
        );
      else
        rows = await data(
          db
            .from("ghiras_garden_care")
            .upsert({ user_id: owner, ...payload }, { ignoreDuplicates: true })
            .select("revision"),
        );
      if (!current()) return;
      if (!rows?.length) {
        rerun = true;
        return;
      }
      state.gardenCloudRevision = revision;
      if (state.gardenDirty === mark) delete state.gardenDirty;
      else rerun = true;
    }
    save();
  } catch {
    if (current()) {
      state.gardenRemoteReady = false;
      save();
    }
  }
}


function authMessage(error) {
  const messages = {
    email_not_confirmed: "أكّدي بريدك أولًا من الرسالة.",
    invalid_credentials: "البريد أو كلمة المرور غير صحيحة.",
    user_already_exists: "هذا البريد مسجل؛ سجّلي الدخول أو استعيدي كلمة المرور.",
    email_exists: "البريد مسجل بالفعل.",
    over_email_send_rate_limit: "بلغ البريد حد الإرسال مؤقتًا. حاولي لاحقًا.",
    over_request_rate_limit: "محاولات كثيرة؛ انتظري ثم أعيدي المحاولة.",
    email_address_not_authorized: "خدمة البريد الحالية تسمح بعناوين محددة فقط. تواصلي مع إدارة غِراس.",
    signup_disabled: "التسجيل غير مفعّل حاليًا. تواصلي مع إدارة غِراس.",
    weak_password: "اختاري كلمة مرور أقوى.",
    validation_failed: "تحققي من البريد وكلمة المرور.",
    otp_expired: "انتهت صلاحية الرابط أو استُخدم سابقًا. اطلبي رابطًا جديدًا.",
    same_password: "اختاري كلمة مرور مختلفة عن السابقة.",
    unexpected_failure: "تعذّر إكمال الطلب في خدمة الحسابات. حاولي لاحقًا."
  };
  return messages[error?.code] || "تعذّرت العملية. تحققي من الاتصال والبيانات.";
}
// The same explicitly allowlisted HTTPS destination for confirmation,
// resend and recovery, including desktop/local development.
function authRedirect() {
  return "https://ghiras-private-beta.ghadahelou859.chatgpt.site/";
}
function passwordResetDialog(mode = "reset", preset = "") {
  if (!db) return;
  const resend = mode === "resend";
  modal(`<form id="recoverForm" novalidate><h2>${resend ? "إعادة تأكيد الحساب" : "استعادة حساب غِراس"}</h2><label>البريد الإلكتروني<input name="email" required type="email" autocomplete="email" dir="ltr" value="${esc(preset)}"></label><button class="primary" type="submit">${resend ? "إعادة إرسال تأكيد الحساب" : "إرسال رابط تغيير كلمة المرور"}</button><p class="auth-feedback" role="status" aria-live="polite"></p><button type="button" id="recoverBack">رجوع</button></form>`);
  const f = $("recoverForm");
  $("recoverBack").onclick = () => accountDialog("login", f.email.value.trim());
  f.onsubmit = async e => {
    e.preventDefault();
    const email = f.email.value.trim(), msg = f.querySelector(".auth-feedback");
    f.email.value = email;
    if (!validAuthEmail(f.email)) return authFeedback(msg, "أدخلي بريدًا إلكترونيًا صحيحًا.", true);
    const done = lockAuth(f, msg, "جاري الإرسال…");
    if (!done) return;
    try {
      const {error} = await (resend
        ? db.auth.resend({type:"signup",email,options:{emailRedirectTo:authRedirect()}})
        : db.auth.resetPasswordForEmail(email,{redirectTo:authRedirect()}));
      authFeedback(msg,error ? authMessage(error) : "إذا كان الحساب مؤهلًا، ستصلك رسالة. تحققي أيضًا من البريد غير المرغوب.",!!error);
    } catch { authFeedback(msg,"تعذّر الاتصال؛ حاولي مجددًا.",true); }
    finally { done(); }
  };
}
function recoveryPasswordDialog() {
  modal(`<form id="newPassword" novalidate><h2>اختاري كلمة مرور جديدة</h2><label>كلمة المرور<input name="password" required type="password" autocomplete="new-password"></label><label>تأكيد كلمة المرور<input name="confirmation" required type="password" autocomplete="new-password"></label><button type="submit" class="primary">حفظ</button><p class="auth-feedback" role="status" aria-live="polite"></p></form>`);
  const f = $("newPassword");
  f.onsubmit = async e => {
    e.preventDefault();
    const msg = f.querySelector(".auth-feedback");
    if (f.password.value.length < 8) return authFeedback(msg,"اختاري كلمة مرور من 8 أحرف على الأقل.",true);
    if (f.password.value !== f.confirmation.value) return authFeedback(msg,"كلمتا المرور غير متطابقتين.",true);
    const done = lockAuth(f,msg,"جاري حفظ كلمة المرور…");
    if (!done) return;
    try {
      const {error} = await db.auth.updateUser({password:f.password.value});
      if (error) return authFeedback(msg,authMessage(error),true);
      closeModal();
      toast("تم تحديث كلمة المرور");
    } catch { authFeedback(msg,"تعذّر الاتصال",true); }
    finally { done(); }
  };
}
