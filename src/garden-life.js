import {dhikrKey,plantEntitlement} from "./dhikr-identity.js";
import * as Annual from "./annual-growth.js";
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
  lemon: {name:"ليمون",icon:"🍋",shape:"tree",color:"#89a85a"},
  pomegranate: {name:"رمان",icon:"🌿",shape:"tree",color:"#628a5b"},
  fig: {name:"تين",icon:"🌿",shape:"tree",color:"#688758"},
  grape: {name:"عنب",icon:"🍇",shape:"tree",color:"#678c59"},
  almond: {name:"لوز",icon:"🌸",shape:"tree",color:"#a4b28a"},
  apple: {name:"تفاح",icon:"🍎",shape:"tree",color:"#73994c"},
  seasonal: {name:"زهرة موسمية",icon:"🌷",shape:"flower",color:"#d8a675"},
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
const cap = 48; // legacy garden only; linked orchards use paginated land.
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
export function dailyActivity(records = {}, extras = {}, goalFor=null) {
  const result = {}, byPlan = {}, goals = {}, extraActivity={};
  for (const [d, r] of Object.entries(records)) {
    if (!validDate(d)) continue;
    for (const [id,row] of Object.entries(r || {})) {
      (byPlan[id] ??= {})[d] = nonnegative(row?.inside) + nonnegative(row?.manual);
      const target = Number(row?.goal ?? goalFor?.(id,d));
      if(Number.isFinite(target)&&target>0)(goals[id]??={})[d]=target;
    }
    result[d] = Object.values(r || {}).reduce(
      (n, row) => n + nonnegative(row?.inside) + nonnegative(row?.manual),
      0,
    );
  }
  for (const [d, x] of Object.entries(extras)) {
    if (validDate(d)){
      extraActivity[d]=nonnegative(x?.qty)+nonnegative(x?.others)+nonnegative(x?.manual)+nonnegative(x?.manualOthers);
      result[d]=(result[d]||0)+extraActivity[d];
    }
  }
  // Non-enumerable: existing aggregate calculations, memory recipes and tests
  // still receive the same civil-date ledger. Per-plan activity is derived only.
  Object.defineProperty(result, "byPlan", {value: byPlan, enumerable:false});
  Object.defineProperty(result, "goals", {value:goals,enumerable:false});
  Object.defineProperty(result, "extraActivity", {value:extraActivity,enumerable:false});
  return result;
}
export function plantActivity(p, activity) {
  if(p?.source==="reward")return activity?.extraActivity||{};
  if (!p?.planId || !p?.linkedFrom || !activity?.byPlan) return activity;
  const personal = activity.byPlan[p.planId] || {};
  const filtered = {};
  for (const [d,n] of Object.entries(activity)) if (d < p.linkedFrom) filtered[d] = n;
  for (const [d,n] of Object.entries(personal)) if (d >= p.linkedFrom) filtered[d] = n;
  return filtered;
}
export function linkPlant(g,id,planId,date,options=null) {
  const p=activePlants(g).find(p=>p.id===id);
  if(!p || p.planId || p.source==="reward" || (options&&plantEntitlement(g,options.plan,options.plans).mode!=="basic") || !planId || !validDate(date) || g.plants.some(x=>x.planId===planId&&x.annual&&!x.annual.companion&&!x.completedOn&&!x.lostOn))return false;
  // Keep all historical growth and the current day's activity untouched. The
  // linked plan takes effect tomorrow; never reassign an already linked plant.
  p.planId=String(planId); p.linkedFrom=plus(date,1);
  if(options){p.source="linked-existing";p.dhikrKey=dhikrKey(options.plan.text);}
  g.revision++;return true;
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
  const ledger=activity;
  activity=plantActivity(p,activity);
  const annual=p.annual&& !p.annual.companion;
  const settings=Annual.annualPolicy(p.annual?.rules);
  const protectedMature=annual&&p.completedOn&&p.completedOn<=date&&settings.protectMature;
  const rules=rulesFor(p),[thirst,wilt,critical,loss]=annual?settings.decay:rules.decay;
  const progress=annual?(p.completedOn&&p.completedOn<=date&&p.completedProgress?p.completedProgress:Annual.annualProgress(p,ledger,p.completedOn&&p.completedOn<date?p.completedOn:date)):null;
  if (p.lostOn)
    return {
      inactive: loss,
      lostOn: p.lostOn,
      level: p.lossLevel || 0,
      health: 0,
      status: "lost",
      ...(annual?{...Annual.visualStage(p,p.lossProgress||Annual.annualProgress(p,ledger,p.lostOn)),progress:p.lossProgress||Annual.annualProgress(p,ledger,p.lostOn),age:Annual.ageDays(p.planted,p.lostOn)}:{}),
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
    if (!protectedMature && countGap(last, next - 1) >= loss) {
      lostOn = findLoss(last, next - 1);
      break;
    }
    last = next;
  }
  if (!lostOn) {
    inactivity = countGap(last, end);
    if (!protectedMature && inactivity >= loss) lostOn = findLoss(last, end);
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
  const actualProgress=annual?(lostOn?Annual.annualProgress(p,ledger,lostOn):progress):null;
  const visual=annual?Annual.visualStage(p,actualProgress):null;
  if(annual)level=visual.modelLevel;else if(p.annual?.companion)level=p.annual.visualFloor||0;
  return {
    inactive: lostOn ? loss : inactivity,
    lostOn,
    level,
    growth:annual?actualProgress.units/1000:p.annual?.companion?p.annual.legacyGrowth||0:growth,
    ...(annual?{...visual,progress:actualProgress,age:Annual.ageDays(p.planted,date),mature:!!p.completedOn}:{}),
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
export function reconcile(g, activity, date, goalDone = false, policy=defaultPolicy, annualConfig=null) {
  if (!validDate(date) || date < g.started) return false;
  let changed = false;
  // Additive migration: preserve planted date and historical appearance.
  // If several old plants share a plan, the newest becomes the yearly cycle;
  // the others remain as independent legacy companions, not falsely matured.
  if(annualConfig){
    const linked=activePlants(g).filter(p=>p.planId&&!p.annual).sort((a,b)=>b.planted.localeCompare(a.planted));
    const claimed=new Set(activePlants(g).filter(p=>p.annual&&!p.annual.companion&&!p.completedOn).map(p=>p.planId));
    for(const p of linked){
      const old=plantHealth(g,p,activity,date);
      if(old.lostOn){p.lostOn=old.lostOn;p.lossLevel=old.level;g.history.push({day:old.lostOn,type:"lost",species:p.species,id:p.id});changed=true;continue;}
      if(claimed.has(p.planId)){p.annual={companion:true,visualFloor:old.level,legacyGrowth:old.growth};changed=true;continue;}
      claimed.add(p.planId);
      p.annual={number:Annual.nextCycle(g,p.planId),from:p.linkedFrom||p.planted,rules:Annual.pinAnnual(annualConfig),visualFloor:old.level,legacyGrowth:old.growth};
      changed=true;
    }
  }
  for (const p of activePlants(g)) {
    const h = plantHealth(g, p, activity, date);
    const closed=p.annual&&!p.annual.companion&&!p.completedOn?Annual.annualProgress(p,activity,date,{closed:true,limit:h.lostOn||date}):null;
    if (h.lostOn && !(closed?.completion&&closed.completion<h.lostOn&&Annual.annualPolicy(p.annual.rules).protectMature)) {
      p.lostOn = h.lostOn;
      p.lossLevel = h.level;
      if(h.progress)p.lossProgress=structuredClone(h.progress);
      g.history.push({ day: h.lostOn, type: "lost", species: p.species,id:p.id });
      changed = true;
    } else if(p.annual&&!p.annual.companion&&!p.completedOn){
      // Finalize closed civil days only, so same-day correction cannot unlock
      // and award the same annual cycle twice. Retain the completed count.
      const done=closed||Annual.annualProgress(p,activity,date,{closed:true});
      if(done.completion){
        p.completedOn=done.completion;p.completedProgress=done;
        g.seeds[p.species]=nonnegative(g.seeds[p.species])+Annual.annualPolicy(p.annual.rules).annualSeeds;
        g.history.push({day:done.completion,type:"annual-complete",species:p.species,id:p.id,cycle:p.annual.number});
        changed=true;
      }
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
export function plant(g, kind, activity, date, id, policy=defaultPolicy, planId=null, annualConfig=null, options=null) {
  if(!Object.hasOwn(species,kind)||!validDate(date)||date<g.started||!id||g.plants.some(p=>p.id===id))return false;
  let source="legacy",previous=null,key=null;
  if(annualConfig){
    const plan=options?.plan||{id:planId,text:"",archived:false};
    if(!planId||plan.id!==planId)return false;
    const entitlement=plantEntitlement(g,plan,options?.plans||[]);
    source=entitlement.mode;previous=entitlement.previous;key=dhikrKey(plan.text);
    if(!source)return false;
    if(source==="renewal"&&previous.completedOn>=date)return false;
    if((source==="basic"||source==="renewal")&&rareSpecies.includes(kind))return false;
    if(source==="replacement"&&!(g.seeds[kind]>0))return false;
  }else if(options?.source==="reward"){
    if(planId||!(g.seeds[kind]>0))return false;
    source="reward";
  }else if(!(g.seeds[kind]>0)||activePlants(g).length>=Math.min(cap,g.plots*6))return false;
  // Free entitlement and earned seed inventory are independent. Renewal
  // consumes the previous completed plant entitlement, not a seed.
  if(["legacy","reward","replacement"].includes(source))g.seeds[kind]--;
  if(source==="renewal")previous.renewedOn=date;
  if(annualConfig||source==="reward")g.plots=Math.max(g.plots,Math.ceil((activePlants(g).length+1)/6));
  g.plants.push({
    id,species:kind,planted:date,source,
    baseline:(source==="reward"?activity.extraActivity?.[date]:planId&&activity.byPlan?activity.byPlan[planId]?.[date]:activity[date])||0,
    ...(planId?{planId:String(planId),linkedFrom:date,...(key?{dhikrKey:key}:{})}:{}),
    ...(annualConfig?{annual:{number:Annual.nextCycle(g,planId),from:date,rules:Annual.pinAnnual(annualConfig)},harvestCount:0}:{}),
    watered:null,fertilizer:0,rules:plantRules(policy),
  });
  g.history.push({day:date,type:"planted",species:kind,id,source});g.revision++;
  return true;
}
export function act(g, id, action, activity, date, goalDone = false) {
  const p = g.plants.find((x) => x.id === id);
  if (!p || p.lostOn || !validDate(date) || date < p.planted) return false;
  const h = plantHealth(g, p, activity, date), rules=rulesFor(p);
  if (h.lostOn || !((p.completedOn?activity:plantActivity(p,activity))[date] > 0)) return false;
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
    p.harvestCount=(p.harvestCount||0)+1;
    g.seeds[p.species] = nonnegative(g.seeds[p.species]) + rules.harvestSeeds;
  } else if (
    action === "rescue" &&
    plantHealth(g, p, activity, plus(date, -1)).inactive >= (p.annual&&!p.annual.companion?Annual.annualPolicy(p.annual.rules).decay:rules.decay)[1] &&
    p.rescued !== date
  ) {
    p.rescued = date;
  } else return false;
  g.history.push({ day: date, type: action, species: p.species,id:p.id });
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
    // No personal text or totals in each plant recipe; retained identifiers
    // allow longitudinal comparisons. Existing album format stays compatible.
    orchardPlants: visible.filter(p=>p.annual&&!p.annual.companion).map(p=>[p.id,p.species,p.level,Math.round(p.health),p.stage??null,p.completedOn||null]),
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
  // Monthly/yearly first/last retain the full private plant identities.
  // Avoid duplicating these in the 90-day rolling recipe list.
  const {orchardPlants,...dailyFrame}=frame;g.memories[date] = dailyFrame;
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
  const due = new Set(), current=toDay(date);
  for(const p of activePlants(g)){
    const now=plantHealth(g,p,activity,date);
    if(now.lostOn)continue;
    const policy=p.annual&&!p.annual.companion?Annual.annualPolicy(p.annual.rules):rulesFor(p);
    for(const target of policy.warnings){
      if(now.inactive>=target)continue;
      const needed=target-now.inactive;
      let end=current,remaining=needed;
      const limit=needed+g.vacations.reduce((n,v)=>n+Math.max(0,toDay(v.end)-toDay(v.start)+1),0);
      for(let i=1;i<=limit&&remaining>0;i++){
        end=current+i;
        if(!g.vacations.some(v=>toDay(v.start)<=end&&toDay(v.end)>=end))remaining--;
      }
      if(!remaining)due.add(dateAt(end));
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
