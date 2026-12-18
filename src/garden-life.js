import {defaultPolicy,regularSpecies,rareSpecies,validOrDefault,plantRules,rulesFor} from "./reward-policy.js";
// Personal garden cosmetics are deliberately separate from the immutable dhikr
// ledger. All dates are civil days; no background timer or server fee needed.
export const species = Object.freeze({
  olive: { name: "زيتون", icon: "🫒", shape: "tree", color: "#779363" },
  palm: { name: "نخيل", icon: "🌴", shape: "palm", color: "#539367" },
  orange: { name: "برتقال", icon: "🍊", shape: "tree", color: "#8cb76a" },
  rose: { name: "ورد", icon: "🌹", shape: "flower", color: "#c66d83" },
  jasmine: { name: "ياسمين", icon: "🌼", shape: "flower", color: "#f7edca" },
  blueRose: {name:"ورد أزرق نادر",icon:"💠",shape:"flower",color:"#718fc4"},
  cherry: {name:"كرز مزهر نادر",icon:"🌸",shape:"tree",color:"#d19cae"},
  goldPalm: {name:"نخلة ذهبية نادرة",icon:"🌴",shape:"palm",color:"#c4ad65"},
  lavender: { name: "خزامى", icon: "🪻", shape: "flower", color: "#9b86b6" },
});
export const stages = ["بذرة", "برعم", "غرسة", "نامية", "مزهرة / مثمرة"];
export const warningDays = [7, 14, 21, 27, 29];
const toDay = (date) => Math.floor(Date.parse(date + "T00:00:00Z") / 86400000);
const dateAt = (day) => new Date(day * 86400000).toISOString().slice(0, 10);
const plus = (date, n) => dateAt(toDay(date) + n);
const validDate = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(toDay(v));
const nonnegative = (x) => Math.max(0, Math.floor(Number(x) || 0));
const cap = 48;
export function createGarden(date, policy = defaultPolicy) {
  return {
    version: 1,
    started: date,
    plots: 1,
    plants: [],
    seeds: Object.fromEntries([...regularSpecies,...rareSpecies].map((k,i)=>[k,validOrDefault(policy).starterSeeds[i]||0])),
    earned: {},
    vacations: [],
    decor: { pond: true, bench: true, wildlife: true },
    memories: {},
    months: {},
    years: {},
    history: [],
    revision: 0,
  };
}
export function dailyActivity(records = {}, extras = {}) {
  const result = {}, byPlan = {};
  for (const [d, r] of Object.entries(records)) {
    if (!validDate(d)) continue;
    for (const [id,row] of Object.entries(r || {})) {
      (byPlan[id] ??= {})[d] = nonnegative(row?.inside) + nonnegative(row?.manual);
    }
    result[d] = Object.values(r || {}).reduce(
      (n, row) => n + nonnegative(row?.inside) + nonnegative(row?.manual),
      0,
    );
  }
  for (const [d, x] of Object.entries(extras)) {
    if (validDate(d))
      result[d] =
        (result[d] || 0) + nonnegative(x?.qty) + nonnegative(x?.others) + nonnegative(x?.manual) + nonnegative(x?.manualOthers);
  }
  // Non-enumerable: existing aggregate calculations, memory recipes and tests
  // still receive the same civil-date ledger. Per-plan activity is derived only.
  Object.defineProperty(result, "byPlan", {value: byPlan, enumerable:false});
  return result;
}
export function plantActivity(p, activity) {
  if (!p?.planId || !p?.linkedFrom || !activity?.byPlan) return activity;
  const personal = activity.byPlan[p.planId] || {};
  const filtered = {};
  for (const [d,n] of Object.entries(activity)) if (d < p.linkedFrom) filtered[d] = n;
  for (const [d,n] of Object.entries(personal)) if (d >= p.linkedFrom) filtered[d] = n;
  return filtered;
}
export function linkPlant(g,id,planId,date) {
  const p=activePlants(g).find(p=>p.id===id);
  if(!p || p.species!=="olive" || p.planId || !planId || !validDate(date))return false;
  // Keep all historical growth and the current day's activity untouched. The
  // linked plan takes effect tomorrow; never reassign an already linked plant.
  p.planId=String(planId); p.linkedFrom=plus(date,1); g.revision++;return true;
}
function protectedDays(g, begin, end) {
  return g.vacations.reduce(
    (n, v) =>
      n +
      Math.max(
        0,
        Math.min(end, toDay(v.end)) - Math.max(begin, toDay(v.start)) + 1,
      ),
    0,
  );
}
// Evaluate each interval in chronological order: a new day of dhikr cannot
// retroactively resurrect a plant already lost after thirty inactivity days.
export function plantHealth(g, p, activity, date) {
  activity=plantActivity(p,activity);
  const rules=rulesFor(p),[thirst,wilt,critical,loss]=rules.decay;
  if (p.lostOn)
    return {
      inactive: loss,
      lostOn: p.lostOn,
      level: p.lossLevel || 0,
      health: 0,
      status: "lost",
    };
  let last = toDay(p.planted),
    end = toDay(date),
    inactivity = 0,
    lostOn = null;
  const activeDays = Object.keys(activity)
    .filter((d) => d >= p.planted && d <= date && activity[d] > 0)
    .map(toDay);
  const careDays = [p.watered, p.rescued]
    .filter(validDate)
    .map(toDay)
    .filter((d) => d >= last && d <= end);
  const points = [...new Set([...activeDays, ...careDays])].sort(
    (a, b) => a - b,
  );
  const countGap = (a, b) => Math.max(0, b - a - protectedDays(g, a + 1, b));
  function findLoss(a, b) {
    let lo = a + 1,
      hi = b;
    while (lo < hi) {
      let mid = Math.floor((lo + hi) / 2);
      if (countGap(a, mid) >= loss) hi = mid;
      else lo = mid + 1;
    }
    return dateAt(lo);
  }
  for (const next of points) {
    if (next <= last) continue;
    // The active day is not an inactivity day.
    if (countGap(last, next - 1) >= loss) {
      lostOn = findLoss(last, next - 1);
      break;
    }
    last = next;
  }
  if (!lostOn) {
    inactivity = countGap(last, end);
    if (inactivity >= loss) lostOn = findLoss(last, end);
  }
  const limit = lostOn || date;
  let count = 0;
  for (const [d, n] of Object.entries(activity)) {
    if (d >= p.planted && d <= limit)
      count += Math.max(0, n - (d === p.planted ? p.baseline : 0));
  }
  const growth = count + Math.max(0,p.fertilizer||0)*rules.fertilizerBoost;
  let level=0;
  for(let i=0;i<4;i++) if(growth>=rules.growAt[i]&&toDay(limit)-toDay(p.planted)>=rules.growDays[i]) level=i+1;
  return {
    inactive: lostOn ? loss : inactivity,
    lostOn,
    level,
    growth,
    health: lostOn ? 0 : Math.max(0, 100 - Math.max(0, inactivity - thirst + 1) * (100/Math.max(1,loss-thirst+1))),
    status: lostOn
      ? "lost"
      : inactivity >= critical
        ? "critical"
        : inactivity >= wilt
          ? "wilting"
          : inactivity >= thirst
            ? "thirsty"
            : "healthy",
  };
}
export const activePlants = (g) => g.plants.filter((p) => !p.lostOn);
export function reconcile(g, activity, date, goalDone = false, policy=defaultPolicy) {
  if (!validDate(date) || date < g.started) return false;
  let changed = false;
  for (const p of activePlants(g)) {
    const h = plantHealth(g, p, activity, date);
    if (h.lostOn) {
      p.lostOn = h.lostOn;
      p.lossLevel = h.level;
      g.history.push({ day: h.lostOn, type: "lost", species: p.species });
      changed = true;
    }
  }
  if (goalDone && !g.earned[date]) {
    g.earned[date] = true;
    // Alternating seed types, never more than once per completed day.
    const varieties = regularSpecies;
    const seed =
      varieties[
        ((toDay(date) % varieties.length) + varieties.length) % varieties.length
      ];
    g.seeds[seed] = nonnegative(g.seeds[seed]) + validOrDefault(policy).dailySeeds;
    changed = true;
  }
  if (changed) g.revision++;
  return changed;
}
export function plant(g, kind, activity, date, id, policy=defaultPolicy, planId=null) {
  if (
    !species[kind] ||
    !g.seeds[kind] ||
    activePlants(g).length >= Math.min(cap, g.plots * 6) ||
    !validDate(date) ||
    date < g.started ||
    g.plants.some((p) => p.id === id)
  )
    return false;
  g.seeds[kind]--;
  g.plants.push({
    id,
    species: kind,
    planted: date,
    baseline: (planId && activity.byPlan ? activity.byPlan[planId]?.[date] : activity[date]) || 0,
    ...(planId ? {planId:String(planId),linkedFrom:date} : {}),
    watered: null,
    fertilizer: 0,
    rules:plantRules(policy),
  });
  g.history.push({ day: date, type: "planted", species: kind });
  g.revision++;
  return true;
}
export function act(g, id, action, activity, date, goalDone = false) {
  const p = g.plants.find((x) => x.id === id);
  if (!p || p.lostOn || !validDate(date) || date < p.planted) return false;
  const h = plantHealth(g, p, activity, date), rules=rulesFor(p);
  if (h.lostOn || !(plantActivity(p,activity)[date] > 0)) return false;
  if (action === "water" && p.watered !== date) p.watered = date;
  else if (action === "fertilize" && goalDone && p.fertilized !== date) {
    p.fertilized = date;
    p.fertilizer = (p.fertilizer || 0) + 1;
  } else if (
    action === "harvest" &&
    goalDone &&
    h.level === 4 &&
    p.harvested !== date &&
    (!p.harvested || toDay(date) - toDay(p.harvested) >= rules.harvestInterval)
  ) {
    p.harvested = date;
    g.seeds[p.species] = nonnegative(g.seeds[p.species]) + rules.harvestSeeds;
  } else if (
    action === "rescue" &&
    plantHealth(g, p, activity, plus(date, -1)).inactive >= rules.decay[1] &&
    p.rescued !== date
  ) {
    p.rescued = date;
  } else return false;
  g.history.push({ day: date, type: action, species: p.species });
  g.revision++;
  return true;
}
export function vacation(g, date, length, policy=defaultPolicy) {
  const cfg=validOrDefault(policy);
  const days = Number(length);
  if (
    !validDate(date) ||
    date < g.started ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > cfg.vacationDays ||
    g.vacations.some((v) => toDay(v.start) > toDay(date) - cfg.vacationCooldown)
  )
    return false;
  g.vacations.push({ start: date, end: plus(date, days - 1) });
  g.revision++;
  return true;
}
export function expand(g, policy=defaultPolicy) {
  const cost=validOrDefault(policy).expansionCost;
  if (
    g.plots >= 8 ||
    regularSpecies.reduce((n,k)=>n+nonnegative(g.seeds[k]),0)<cost
  )
    return false;
  let remaining = cost;
  for (const k of regularSpecies) {
    const qty = Math.min(remaining, nonnegative(g.seeds[k]));
    g.seeds[k] -= qty;
    remaining -= qty;
  }
  g.plots++;
  g.revision++;
  return true;
}
export function decoration(g, key, enabled) {
  if (!["pond", "bench", "wildlife"].includes(key)) return false;
  g.decor[key] = !!enabled;
  g.revision++;
  return true;
}
export function scenePlants(g, activity, date) {
  return activePlants(g)
    .map((p) => {
      const h = plantHealth(g, p, activity, date);
      return {
        ...p,
        ...h,
        n: 1,
        type: species[p.species].shape,
        color: species[p.species].color,
        dry: h.inactive >= rulesFor(p).decay[0],
      };
    })
    .filter((p) => !p.lostOn);
}
export function capture(g, activity, date, lighting) {
  const visible = scenePlants(g, activity, date);
  const frame = {
    day: date,
    plants: visible.map((p) => [p.species, p.level, Math.round(p.health)]),
    count: Object.entries(activity)
      .filter(([d]) => d <= date)
      .reduce((n, [, v]) => n + v, 0),
    planted: g.plants.length,
    lost: g.plants.filter((p) => p.lostOn && p.lostOn <= date).length,
    monthCount: Object.entries(activity)
      .filter(([d]) => d <= date && d.startsWith(date.slice(0, 7)))
      .reduce((n, [, v]) => n + v, 0),
    yearCount: Object.entries(activity)
      .filter(([d]) => d <= date && d.startsWith(date.slice(0, 4)))
      .reduce((n, [, v]) => n + v, 0),
    plots: g.plots,
    decor: { ...g.decor },
    season: lighting.season,
    night: !!lighting.night,
  };
  // One compact visual recipe per observed day, first and latest per month,
  // and first/last of each year. Images can be reconstructed without uploads.
  const month = date.slice(0, 7),
    year = date.slice(0, 4);
  if (!g.months[month]) g.months[month] = { first: frame, last: frame };
  else {
    if (date < g.months[month].first.day) g.months[month].first = frame;
    if (date >= g.months[month].last.day) g.months[month].last = frame;
  }
  if (!g.years[year]) g.years[year] = { first: frame, last: frame };
  else {
    if (date < g.years[year].first.day) g.years[year].first = frame;
    if (date >= g.years[year].last.day) g.years[year].last = frame;
  }
  g.memories[date] = frame;
  const dates = Object.keys(g.memories).sort();
  for (const d of dates.slice(0, Math.max(0, dates.length - 90)))
    delete g.memories[d];
  return frame;
}
export function framePlants(frame) {
  return frame.plants.map(([kind, level, health]) => ({
    type: species[kind]?.shape || "tree",
    species: kind,
    color: species[kind]?.color,
    level,
    dry: health < 95,
    health,
    n: 1,
  }));
}

// Calendar reminders are forecasts assuming no further activity. They do not
// falsely record dhikr, and no identifiers or counts are exported.
export function warningSchedule(g, activity, date) {
  const due = new Set();
  for (const p of activePlants(g)) {
    const now = plantHealth(g, p, activity, date);
    if (now.lostOn) continue;
    for (const threshold of rulesFor(p).warnings) {
      if (now.inactive >= threshold) continue;
      for (let i = 1; i <= rulesFor(p).decay[3]+365; i++) {
        const next = plus(date, i),
          h = plantHealth(g, p, activity, next);
        if (h.inactive >= threshold) {
          due.add(next);
          break;
        }
      }
    }
  }
  return [...due].sort();
}
export function careCalendar(dates, now = new Date()) {
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ghiras//Garden Care//AR",
    ...dates.flatMap((d) => [
      "BEGIN:VEVENT",
      "UID:care-" + d + "@ghiras.app",
      "DTSTAMP:" + stamp,
      "DTSTART:" + d.replace(/-/g, "") + "T190000",
      "DURATION:PT5M",
      "SUMMARY:غِراس · راجعي حديقتك",
      "CLASS:PRIVATE",
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:PT0M",
      "DESCRIPTION:راجعي غرساتك",
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
