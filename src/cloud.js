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
function accountDialog() {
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
  modal(`<form id="auth"><h2>حساب غِراس</h2><p>ستبقى حديقة الضيف مستقلة على الجهاز.</p>
 <label>البريد الإلكتروني<input dir="ltr" name="email" required type="email" autocomplete="email"></label>
 <label>كلمة المرور<input dir="ltr" name="password" type="password" minlength="8" required autocomplete="current-password"></label>
 <button type="submit" value="login">دخول</button><button type="submit" value="join">حساب جديد</button><button type="button" onclick="passwordResetDialog()">نسيت كلمة المرور / إعادة إرسال التأكيد</button><button type="button" onclick="closeModal()">إلغاء</button><button type="button" class="ghost" id="connectionCheck">فحص الاتصال</button><p role="status" id="connectionResult"></p><p role="alert"></p></form>`);
  $("connectionCheck").onclick = async (e) => {
    const button = e.currentTarget,
      result = $("connectionResult");
    button.disabled = true;
    result.textContent = "جاري فحص قاعدة البيانات…";
    try {
      result.textContent = (await Ghiras.connectionCheck())
        ? "الاتصال بقاعدة غِراس يعمل."
        : "تعذّر التحقق من الاتصال. جرّب مجددًا.";
    } catch {
      result.textContent =
        "تعذّر الاتصال ضمن المهلة. تحقق من الشبكة وأعد المحاولة.";
    } finally {
      button.disabled = false;
    }
  };
  $("auth").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target,
      creds = Object.fromEntries(new FormData(f));
    const buttons = [
        ...f.querySelectorAll('button[type="submit"],button:not([type])'),
      ],
      alert = f.querySelector("[role=alert]");
    buttons.forEach((b) => (b.disabled = true));
    alert.textContent = "جاري التحقق…";
    try {
      const joining = e.submitter?.value === "join";
      const redirect =
        location.protocol === "https:"
          ? location.origin + location.pathname
          : undefined;
      const { error, data: result } = await (joining
        ? db.auth.signUp({ ...creds, options: { emailRedirectTo: redirect } })
        : db.auth.signInWithPassword(creds));
      alert.textContent = error
        ? error.code === "email_not_confirmed"
          ? "أكّد حسابك من رسالة البريد ثم سجّل الدخول."
          : authMessage(error)
        : !result.session
          ? "راجعي بريدك (بما فيه الرسائل غير المرغوبة) لتأكيد الحساب، ثم عودي إلى غِراس وسجّلي الدخول."
          : "";
    } catch {
      alert.textContent = "تعذرت العملية. تحقق من الشبكة وأعد المحاولة.";
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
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
    statusText(rerun ? "بانتظار المزامنة" : "تمت المزامنة");
    save();
    if (
      !$("modal").open &&
      (!focusId || s.extraDays[today()]) &&
      !["admin", "settings"].includes(page)
    )
      render();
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
      if (record.manual + op.delta < 0) {
        if (
          !confirm(
            "الرصيد المتاح " +
              record.manual +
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
function startCloud() {
  if (!db) return;
  db.auth.onAuthStateChange((event, session) =>
    setTimeout(() => {
      if (event === "INITIAL_SESSION" && !session && !account)
        configureReminder();
      switchUser(session?.user.id || null);
      if(event==="PASSWORD_RECOVERY"&&session) recoveryPasswordDialog();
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


function authMessage(error){
 const messages={email_not_confirmed:"أكّدي بريدك أولًا من الرسالة.",invalid_credentials:"البريد أو كلمة المرور غير صحيحة.",user_already_exists:"هذا البريد مسجل؛ سجّلي الدخول أو استعيدي كلمة المرور.",email_exists:"البريد مسجل بالفعل.",over_email_send_rate_limit:"بلغ البريد حد الإرسال مؤقتًا. حاولي لاحقًا.",over_request_rate_limit:"محاولات كثيرة؛ انتظري ثم أعيدي المحاولة.",email_address_not_authorized:"خدمة البريد الحالية تسمح بعناوين محددة فقط. يلزم إعداد بريد إرسال مخصص.",signup_disabled:"التسجيل غير مفعّل في قاعدة غِراس.",weak_password:"اختاري كلمة مرور أقوى.",validation_failed:"تحققي من البريد وكلمة المرور."};
 return messages[error?.code]||"تعذرت العملية. تحققي من الاتصال والبيانات.";
}
function authRedirect(){return location.protocol==="https:"?location.origin+location.pathname:undefined;}
function passwordResetDialog(){
 if(!db)return;
 modal(`<form id="recoverForm"><h2>استعادة حساب غِراس</h2><label>البريد الإلكتروني<input name="email" required type="email" autocomplete="email" dir="ltr"></label><button type="submit" value="reset">إرسال رابط تغيير كلمة المرور</button><button type="submit" value="resend">إعادة إرسال تأكيد الحساب</button><button type="button" onclick="accountDialog()">رجوع</button><p role="status"></p></form>`);
 $("recoverForm").onsubmit=async e=>{e.preventDefault();const f=e.target,msg=f.querySelector("[role=status]"),email=f.email.value.trim(),buttons=[...f.querySelectorAll("button")],resend=e.submitter?.value==="resend";buttons.forEach(b=>b.disabled=true);msg.textContent="جاري الإرسال…";
 try{const {error}=await(resend?db.auth.resend({type:"signup",email,options:{emailRedirectTo:authRedirect()}}):db.auth.resetPasswordForEmail(email,{redirectTo:authRedirect()}));msg.textContent=error?authMessage(error):"إذا كان الحساب مؤهلًا، ستصلك رسالة. تحققي أيضًا من البريد غير المرغوب.";}catch{msg.textContent="تعذر الاتصال؛ حاولي مجددًا.";}finally{buttons.forEach(b=>b.disabled=false);}
 };
}
function recoveryPasswordDialog(){
 modal(`<form id="newPassword"><h2>اختاري كلمة مرور جديدة</h2><label>كلمة المرور<input name="password" required type="password" minlength="8" autocomplete="new-password"></label><label>تأكيد كلمة المرور<input name="confirmation" required type="password" minlength="8" autocomplete="new-password"></label><button class="primary">حفظ</button><p role="status"></p></form>`);
 $("newPassword").onsubmit=async e=>{e.preventDefault();const f=e.target,msg=f.querySelector("[role=status]"),btn=f.querySelector("button");if(f.password.value!==f.confirmation.value){msg.textContent="كلمتا المرور غير متطابقتين";return;}btn.disabled=true;try{const {error}=await db.auth.updateUser({password:f.password.value});if(error){msg.textContent=authMessage(error);return;}closeModal();toast("تم تحديث كلمة المرور");}catch{msg.textContent="تعذر الاتصال";}finally{btn.disabled=false;}};
}
