// All adjustable values in one policy. Stable tier slots are important:
// editing a threshold never removes or grants the same claimed reward twice.
export const defaultPolicy = Object.freeze({
  version: 1,
  boxAt: [500,1000,5000], boxSeeds:[1,2,3],
  streakAt:[7,15,30,60,90,180,365], streakSeeds:[1,1,2,2,3,4,5],
  wishAt:[750,1500,3500], wishSeeds:[1,1,1],
  growAt:[10,30,80,200], growDays:[0,0,0,0],
  decay:[2,7,21,30], warnings:[7,14,21,27,29],
  dailySeeds:1, harvestSeeds:1, fertilizerBoost:10, harvestInterval:7,
  expansionCost:3, vacationDays:14, vacationCooldown:30,
  starterSeeds:[2,1,1,1,1,1],
});
export const regularSpecies=["olive","palm","orange","rose","jasmine","lavender"];
export const rareSpecies=["blueRose","cherry","goldPalm"];
export const boxes=["برونزي","فضي","ذهبي"];
export const fields={
 boxAt:{label:"عتبات الصناديق (برونزي، فضي، ذهبي)",n:3,min:1,max:100000000,order:"strict"},
 boxSeeds:{label:"بذور كل صندوق",n:3,min:0,max:100},
 streakAt:{label:"محطات الاستمرارية بالأيام",n:7,min:1,max:3650,order:"strict"},
 streakSeeds:{label:"بذور كل محطة استمرار",n:7,min:0,max:100},
 wishAt:{label:"أهداف الأمنيات الثلاث",n:3,min:1,max:100000000,order:"strict"},
 wishSeeds:{label:"البذور عند تحقيق كل أمنية",n:3,min:1,max:100},
 growAt:{label:"أعداد الأذكار لمراحل النمو الأربع",n:4,min:1,max:100000000,order:"strict"},
 growDays:{label:"الحد الأدنى للأيام لكل مرحلة",n:4,min:0,max:3650,order:"nondecreasing"},
 decay:{label:"العطش، الذبول، الخطر، الفقد (أيام)",n:4,min:1,max:3650,order:"strict"},
 warnings:{label:"أيام التنبيه الخمسة قبل الفقد",n:5,min:1,max:3649,order:"strict"},
 starterSeeds:{label:"بذور البداية للأنواع الستة العادية",n:6,min:0,max:100},
 dailySeeds:{label:"بذور إتمام ورد اليوم",min:0,max:100},
 harvestSeeds:{label:"بذور الحصاد",min:0,max:100},
 fertilizerBoost:{label:"نقاط نمو التسميد الرمزية",min:0,max:100000},
 harvestInterval:{label:"فاصل الحصاد بالأيام",min:1,max:3650},
 expansionCost:{label:"عدد البذور لكل توسعة",min:1,max:100},
 vacationDays:{label:"الحد الأعلى للإجازة (يوم)",min:1,max:365},
 vacationCooldown:{label:"الفاصل بين الإجازات (يوم)",min:1,max:3650},
};
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export function validatePolicy(p) {
  if(!p||p.version!==1||Object.keys(p).length!==Object.keys(fields).length+1)return false;
  for(const [k,f] of Object.entries(fields)){
    const v=p[k];
    if(f.n){
      if(!Array.isArray(v)||v.length!==f.n||!v.every(x=>integer(x,f.min,f.max)))return false;
      for(let i=1;i<v.length;i++)if(f.order==="strict"&&v[i]<=v[i-1]||f.order==="nondecreasing"&&v[i]<v[i-1])return false;
    }else if(!integer(v,f.min,f.max))return false;
  }
  return p.warnings.at(-1)<p.decay.at(-1)&&p.vacationDays<=p.vacationCooldown;
}
export const validOrDefault=p=>validatePolicy(p)?p:defaultPolicy;
export function plantRules(policy){
  const p=validOrDefault(policy);
  return {growAt:[...p.growAt],growDays:[...p.growDays],decay:[...p.decay],warnings:[...p.warnings],fertilizerBoost:p.fertilizerBoost,harvestInterval:p.harvestInterval,harvestSeeds:p.harvestSeeds};
}
// Existing plants retain the rules in force when planted, even when admin
// edits settings. Older plants without a pinned policy use original defaults.
export const rulesFor=p=>p?.rules||plantRules(defaultPolicy);
export function extraCount(extras={},date="9999-12-31"){
  return Object.entries(extras).filter(([d])=>d<=date).reduce((n,[,x])=>n+Math.max(0,Number(x?.qty)||0)+Math.max(0,Number(x?.others)||0)+Math.max(0,Number(x?.manual)||0)+Math.max(0,Number(x?.manualOthers)||0),0);
}
export function bestStreak(activity,date="9999-12-31"){
  let previous=null,best=0,run=0;
  for(const d of Object.keys(activity).filter(d=>d<=date&&activity[d]>0).sort()){
    const day=Math.floor(Date.parse(d+"T00:00:00Z")/86400000);
    if(!Number.isFinite(day))continue;
    run=previous!==null&&day===previous+1?run+1:1;best=Math.max(best,run);previous=day;
  }
  return best;
}
export function treasureState(g){
  return g.treasures??=( {claimed:{},wish:null,wishes:{}} );
}
export function available(g,policy,extras,streak,date="9999-12-31"){
  const p=validOrDefault(policy),t=treasureState(g),total=extraCount(extras,date);
  return [
    ...p.boxAt.map((goal,i)=>({id:"box-"+i,category:"box",goal,current:total,kind:rareSpecies[i],qty:p.boxSeeds[i],claimed:t.claimed["box-"+i],label:"الصندوق "+boxes[i]})),
    ...p.streakAt.map((goal,i)=>({id:"streak-"+i,category:"streak",goal,current:streak,kind:i>=3?rareSpecies[(i-3)%3]:regularSpecies[i],qty:p.streakSeeds[i],claimed:t.claimed["streak-"+i],label:goal+" يوم استمرار"})),
  ];
}
function addSeed(g,kind,qty){g.seeds[kind]=Math.max(0,Number(g.seeds[kind])||0)+qty;}
export function claim(g,policy,id,extras,streak,date){
  const item=available(g,policy,extras,streak,date).find(x=>x.id===id);
  if(!item||item.claimed||item.current<item.goal)return false;
  const t=treasureState(g);
  t.claimed[id]={date,goal:item.goal,qty:item.qty,kind:item.kind};
  addSeed(g,item.kind,item.qty);
  g.revision++;
  return true;
}
export function selectWish(g,policy,index,extras,date){
  if(!Number.isInteger(index)||index<0||index>=rareSpecies.length)return false;
  const t=treasureState(g),p=validOrDefault(policy),kind=rareSpecies[index];
  if(t.wish||t.wishes[kind])return false;
  t.wish={kind,goal:p.wishAt[index],qty:p.wishSeeds[index],baseline:extraCount(extras,date),date};
  g.revision++;return true;
}
export function wishProgress(g,extras,date){
  const w=treasureState(g).wish;
  return w?{...w,current:Math.max(0,extraCount(extras,date)-w.baseline)}:null;
}
export function claimWish(g,extras,date){
  const t=treasureState(g),w=wishProgress(g,extras,date);
  if(!w||t.wishes[w.kind]||w.current<w.goal)return false;
  addSeed(g,w.kind,w.qty);t.wishes[w.kind]={...w,claimed:date};t.wish=null;g.revision++;return true;
}
