// Identity for a personal dhikr, not an Islamic equivalence judgment.
// Ignore formatting, Arabic tashkeel/tatweel, common Alef spellings and punctuation.
export function dhikrKey(text){
 return String(text??"").normalize("NFKC").toLowerCase()
   .replace(/[أإآٱ]/gu,"ا").replace(/ى/gu,"ي")
   .replace(/[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed\u200b-\u200f\u202a-\u202e\u2060-\u2069]/gu,"")
   .replace(/[\s،؛؟!.,:;?…\-—–_"'(){}\[\]/\\]+/gu,"");
}
export function matchingDhikr(items,text,exclude=null){
 const key=dhikrKey(text);if(!key)return [];
 return items.filter(x=>x.id!==exclude&&dhikrKey(x.text)===key);
}
export function matchingPlant(g,plan,plans=[]){
 if(!g||!plan)return [];
 const key=dhikrKey(plan.text);
 const ids=new Set([plan.id,...(key?plans.filter(x=>dhikrKey(x.text)===key).map(x=>x.id):[])]);
 return g.plants.filter(p=>p.planId&&(ids.has(p.planId)||(key&&p.dhikrKey===key)));
}
export function plantEntitlement(g,plan,plans=[]){
 if(!plan||plan.archived)return {mode:null,reason:"archived"};
 const linked=matchingPlant(g,plan,plans);
 if(!linked.length)return {mode:"basic",linked};
 const own=linked.filter(p=>p.planId===plan.id);
 // The old ID must be restored; never count the same canonical text twice.
 if(!own.length)return {mode:null,linked,reason:"previous-plan"};
 if(linked.some(p=>!p.lostOn&&!p.completedOn&&!p.annual?.companion))return {mode:null,linked,reason:"active"};
 const last=own.filter(p=>!p.annual?.companion).at(-1);
 if(last?.completedOn&&!last.renewedOn)return {mode:"renewal",linked,previous:last};
 if(last?.lostOn)return {mode:"replacement",linked,previous:last};
 return {mode:null,linked,reason:"used"};
}
