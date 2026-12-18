// Annual progression uses thousandths of an achieved target-day. It never
// credits a missed day or more than one day for an exceptionally large count.
export const defaultAnnual=Object.freeze({version:1,duration:365,stages:[7,30,60,90,180,270],protectMature:true,annualSeeds:1,decay:[1,3,21,30],warnings:[7,14,21,28,29],orchardSize:6});
export const stageNames=["بذرة","برعم","شتلة صغيرة","أغصان جديدة","شجرة صغيرة","نمو متوسط","نمو متقدم","معمّرة"];
export const defaultSpecies = ["olive","palm","lemon","orange","pomegranate","fig","grape","almond","apple","jasmine","rose","lavender","blueRose","cherry","goldPalm","seasonal"];
const n=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const asc=(arr,len,max)=>Array.isArray(arr)&&arr.length===len&&arr.every((v,i)=>n(v,1,max)&&(!i||v>arr[i-1]));
export function validateAnnual(p){
 return !!p&&p.version===1&&Object.keys(p).length===8&&n(p.duration,7,3650)&&asc(p.stages,6,p.duration-1)&&typeof p.protectMature==="boolean"&&n(p.annualSeeds,0,100)&&asc(p.decay,4,3650)&&asc(p.warnings,5,p.decay[3]-1)&&n(p.orchardSize,1,6);
}
export const annualPolicy=p=>validateAnnual(p)?p:defaultAnnual;
export const pinAnnual=p=>structuredClone(annualPolicy(p));
const day=d=>Math.floor(Date.parse(d+"T00:00:00Z")/86400000);
export const ageDays=(planted,date)=>Math.max(0,day(date)-day(planted)+1);
export function annualProgress(p,activity,date,{closed=false,limit=date}={}){
 const rules=annualPolicy(p.annual?.rules),from=p.annual?.from||p.planted;
 const cutoff=closed?new Date((day(date)-1)*86400000).toISOString().slice(0,10):date;
 const maxDate=limit<cutoff?limit:cutoff;
 let units=0,count=0,days=0,completion=null;
 const personal=activity.byPlan?.[p.planId]||{}, goals=activity.goals?.[p.planId]||{};
 for(const d of Object.keys(personal).sort()){
  if(d<from||d>maxDate)continue;
  const raw=Math.max(0,Number(personal[d])||0);
  const value=Math.max(0,raw-(d===p.planted?Number(p.baseline)||0:0));
  if(!value)continue;
  // Historical counts without a frozen goal are not guessed as full days.
  const goal=Number(goals[d]); if(!Number.isFinite(goal)||goal<=0)continue;
  count+=value;days++;
  units+=Math.min(1000,Math.floor(1000*value/goal));
  if(units>=rules.duration*1000){units=rules.duration*1000;completion=d;break;}
 }
 return {units,count,days,completion,pct:Math.min(100,units/(rules.duration*10)),earnedDays:units/1000};
}
export function visualStage(p,progress){
 const rule=annualPolicy(p.annual?.rules),earned=progress.earnedDays;
 const stage=p.completedOn?7:rule.stages.filter(d=>earned>=d).length;
 const modelLevel=stage===0?0:stage===1?1:stage===2?2:stage<=4?3:4;
 return {stage,modelLevel:Math.max(modelLevel,p.annual?.visualFloor||0),label:stageNames[stage]};
}
export function orchardGroup(kind){
 return ["blueRose","cherry","goldPalm"].includes(kind)?"rare":kind;
}
export const orchardNames={olive:"بستان الزيتون",palm:"بستان النخيل",lemon:"بستان الليمون",orange:"بستان البرتقال",pomegranate:"بستان الرمان",fig:"بستان التين",grape:"بستان العنب",almond:"بستان اللوز",apple:"بستان التفاح",jasmine:"بستان الياسمين",rose:"بستان الورد",lavender:"بستان الخزامى",rare:"بستان النباتات النادرة",seasonal:"بستان النباتات الموسمية"};
export function groupPlants(plants){
 const result={};for(const p of plants){const key=orchardGroup(p.species);(result[key]??=[]).push(p);}return result;
}
export function currentCycle(g,planId){return g.plants.find(p=>p.planId===planId&&!p.lostOn&&!p.completedOn&&!p.annual?.companion);}
export function nextCycle(g,planId){return 1+g.plants.filter(p=>p.planId===planId&&p.completedOn).reduce((m,p)=>Math.max(m,p.annual?.number||1),0);}
export function cycleAvailable(g,planId){return !!planId&&!currentCycle(g,planId);}
