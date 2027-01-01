'use strict';
// Land command policy. No game-state mutations, no foreign private intelligence.
const byId=(a,b)=>String(a.id).localeCompare(String(b.id));
function observedThreats(provinces,hostiles){
 const own=new Map(provinces.map(p=>[p.id,p])),out=new Map();
 const add=(id,e,power,direct,deadline)=>{if(!own.has(id)||power<=0)return;let t=out.get(id);if(!t){t={id,power:0,direct:false,deadline:Infinity,sources:[],enemies:[]};out.set(id,t);}t.power+=power;t.direct||=direct;t.deadline=Math.min(t.deadline,Math.max(0,deadline));if(!t.sources.includes(e.location))t.sources.push(e.location);if(!t.enemies.includes(e.id))t.enemies.push(e.id);};
 for(const e of [...hostiles].sort(byId)){
  // An observed underway destination is evidence only if the caller verified both ends
  // visible. Never derive a target from an unseen order or ghost formation.
  if(e.moving&&e.endpoint&&own.has(e.endpoint)){add(e.endpoint,e,e.attack,true,e.arrivalMs);continue;}
  if(e.moving&&e.endpoint)continue; // a visible departure is not a stationary incursion
  if(own.has(e.location)){add(e.location,e,e.attack,true,0);continue;} // visible march away from controlled territory
  const adjacent=provinces.filter(p=>p.neighbors.includes(e.location));
  for(const p of adjacent)add(p.id,e,e.attack/adjacent.length,false,e.etaByProvince?.[p.id]??0);
 }
 return [...out.values()].map(t=>({...t,sources:t.sources.sort(),enemies:t.enemies.sort()})).sort(byId);
}
function donorAllowed({origin,destination,capital,controlled,departing,stationed,threat,attack,targetThreat,retreat}){
 if(!controlled)return true;
 const remaining=Math.max(0,stationed-departing);
 // Same existing 12-troop capital reserve used by the old selective branches,
 // now consistent across every scoped land movement, including group commands.
 if(origin===capital)return remaining>=12;
 if(!threat||threat.power<=0)return true;
 if(retreat&&!targetThreat)return true; // do not trap a genuinely routed/weak reserve
 // Assaulting the sole visible adjacent threat is different from abandoning a
 // threatened border; an observed incoming threat must still be guarded.
 if(attack&&!threat.direct&&threat.sources.length===1&&threat.sources[0]===destination)return true;
 return remaining>=Math.min(12,threat.direct?12:8);
}
function defensiveNeeds(provinces,threats,defenders,incoming,dayMs){
 const by=new Map(provinces.map(p=>[p.id,p]));
 return threats.map(t=>{
  const p=by.get(t.id),deadline=t.deadline+dayMs*(t.direct?1.5:1);
  const ground=defenders.filter(a=>a.location===t.id).reduce((n,a)=>n+a.power,0);
  const reinforcements=incoming.filter(a=>a.destination===t.id&&a.eta<=deadline).reduce((n,a)=>n+a.power,0);
  const defense=(ground+reinforcements)*p.defenseFactor,gap=t.power*1.15-defense;
  return {...t,defense,gap,deadlineMs:deadline,score:gap+(p.capital?25:0)+(p.port?5:0)+p.industry*4+(t.direct?18:0)};
 }).filter(t=>t.gap>(t.direct?1:8)).sort((a,b)=>b.score-a.score||byId(a,b));
}
function pickDefense(need,candidates,dayMs){
 return candidates.filter(a=>a.eta<=need.deadlineMs&&a.defense>0).map(a=>({...a,score:Math.min(need.gap,a.defense)*1.5+(a.eta<=need.deadline?10:0)-a.eta/Math.max(1,dayMs)*8-(a.donorRisk||0)})).filter(a=>a.score>0).sort((a,b)=>b.score-a.score||a.eta-b.eta||byId(a,b))[0]||null;
}
function chooseEmptyMuster(staging,forces,required,canGroupAt=()=>true){
 const options=[];
 for(const p of staging){
  if(p.localCount||p.incoming||p.committed)continue;
  const reachable=forces.filter(a=>Number.isFinite(a.routes[p.id])&&a.routes[p.id]>=0).sort((a,b)=>b.attack-a.attack||byId(a,b));
  // Individual legal departures can overlap a threatened origin's reserve;
  // require a whole viable cohort before committing a staging move.
  const shortlist=reachable.slice(0,12), checks={count:0};
  for(const a of shortlist){
   if(checks.count>=96)break;
   const others=shortlist.filter(b=>b.id!==a.id);
   const findCohort=(group,from,power)=>{
    if(++checks.count>96||!canGroupAt(p.id,group))return false;
    if(power>=required)return true;
    if(group.length===4)return false;
    const remainder=others.slice(from,from+4-group.length).reduce((n,b)=>n+b.attack,0);
    if(power+remainder<required)return false;
    for(let i=from;i<others.length;i++){
     if(findCohort([...group,others[i]],i+1,power+others[i].attack))return true;
     if(checks.count>=96)break;
    }
    return false;
   };
   if(!findCohort([a],0,a.attack))continue;
   const eta=a.routes[p.id];
   options.push({id:a.id,destination:p.id,eta,attack:a.attack,score:Math.min(required,a.attack)-eta/1000*.25});
  }
 }
 return options.sort((a,b)=>b.score-a.score||a.eta-b.eta||a.destination.localeCompare(b.destination)||byId(a,b))[0]||null;
}
function pickSynchronized(forces,required,canGroup){
 // At most four already-stationary formations. The engine is the only
 // authority for legal routes, home reserves and synchronized travel.
 const ready=[...forces].filter(a=>Number.isFinite(a.attack)&&a.attack>0).sort((a,b)=>b.attack-a.attack||byId(a,b));
 if(!Number.isFinite(required)||required<=0)return [];
 const legal=[],chosen=[];
 for(const a of ready){
  if(chosen.length>=4)break;
  if(canGroup([...chosen,a]))chosen.push(a);
  if(chosen.length>=2&&new Set(chosen.map(x=>x.location)).size>=2&&chosen.reduce((n,x)=>n+x.attack,0)>=required&&chosen.every(x=>x.attack<required))return chosen;
 }
 // The strongest-first pass can occupy a shared origin's reserve allowance
 // with an incompatible donor and miss a smaller legal combination. Retain
 // that fast path and search only a bounded deterministic shortlist when it
 // fails; no extra engine orders or hidden information are used.
 for(const a of ready){
  if(a.attack>=required){if(canGroup([a]))return [];continue;}
  if(canGroup([a]))legal.push(a);
 }
 const shortlist=legal.slice(0,12);
 // Preserve at least a representative of another reachable origin even
 // when the twelve strongest happen to be concentrated in one province.
 if(shortlist.length===12&&new Set(shortlist.map(a=>a.location)).size===1){
  const other=legal.find(a=>a.location!==shortlist[0].location);
  if(other)shortlist[11]=other;
 }
 let checks=0;const maxChecks=96;
 for(let size=2;size<=4;size++){
  const search=(from,group,power)=>{
   if(checks>=maxChecks)return null;
   if(group.length===size){
    if(power<required||new Set(group.map(a=>a.location)).size<2)return null;
    checks++;return canGroup(group)?group:null;
   }
   const needed=size-group.length;
   if(shortlist.length-from<needed||power+shortlist.slice(from,from+needed).reduce((n,a)=>n+a.attack,0)<required)return null;
   for(let i=from;i<=shortlist.length-needed;i++){
    const found=search(i+1,[...group,shortlist[i]],power+shortlist[i].attack);
    if(found)return found;
    if(checks>=maxChecks)break;
   }
   return null;
  };
  const found=search(0,[],0);if(found)return found;
  if(checks>=maxChecks)break;
 }
 return [];
}
// Campaign review policy. Inputs are the game's observed or public data only.
function pickCampaignObjective(targets,previous,posture){
 const viable=targets.filter(t=>posture!=='recovery'||t.home);
 if(!viable.length||posture==='development')return null;
 const prior=viable.find(t=>t.id===previous);
 // Never abandon an existing committed campaign movement during a review.
 if(prior?.committed)return prior.id;
 const ranked=viable.map(t=>{
  const power=Math.max(0,t.ready||0),required=Math.max(8,t.required||8);
  const readiness=t.visible?Math.min(36,24*power/required):Math.min(12,8*power/required);
  const resistance=t.visible&&power<required?Math.min(22,14*(1-power/required)):0;
  const score=t.value+readiness-resistance+(t.home?8:0);
  return {...t,score};
 }).sort((a,b)=>b.score-a.score||byId(a,b));
 const established=ranked.find(t=>t.id===previous);
 // Keep comparable objectives stable; switch only for a substantial improvement.
 if(established&&ranked[0].score-established.score<15)return previous;
 return ranked[0].id;
}
module.exports={observedThreats,donorAllowed,defensiveNeeds,pickDefense,chooseEmptyMuster,pickSynchronized,pickCampaignObjective};
