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
function chooseEmptyMuster(staging,forces,required){
 const options=[];
 for(const p of staging){if(p.localCount||p.incoming||p.committed)continue;for(const a of forces.filter(a=>a.routes[p.id]!=null)){const potential=a.attack+Math.max(0,...forces.filter(b=>b.id!==a.id&&b.routes[p.id]!=null).map(b=>b.attack));if(a.attack<required&&potential<required)continue;const eta=a.routes[p.id];options.push({id:a.id,destination:p.id,eta,attack:a.attack,score:Math.min(required,a.attack)-eta/1000*.25});}}
 return options.sort((a,b)=>b.score-a.score||a.eta-b.eta||a.destination.localeCompare(b.destination)||byId(a,b))[0]||null;
}
function pickSynchronized(forces,required,canGroup){
 // At most four already-stationary formations. The engine synchronizes their
 // real legal adjacent arrivals; no bonus or teleportation is introduced.
 const ready=[...forces].sort((a,b)=>b.attack-a.attack||byId(a,b)),chosen=[];
 for(const a of ready){if(chosen.length>=4)break;if(canGroup([...chosen,a]))chosen.push(a);if(chosen.length>=2&&new Set(chosen.map(x=>x.location)).size>=2&&chosen.reduce((n,x)=>n+x.attack,0)>=required&&chosen.every(x=>x.attack<required))return chosen;}
 return [];
}
module.exports={observedThreats,donorAllowed,defensiveNeeds,pickDefense,chooseEmptyMuster,pickSynchronized};
