'use strict';
// This self-contained function is used directly on the server and embedded verbatim
// in the served game HTML. Costs are integer nominal milliseconds, before factors
// constant for the selected formation (speed, commander, nation, supply).
// A DP over (province,hop count) keeps the 24-leg bound exact. Positive leg costs
// make cycles strictly worse; lower cost, then fewer legs, then lexical IDs win.
function fastestDomesticRoute(regions,provinces,visibleIds,nation,from,to,scale,cap=24,legacyRoute){
 if(!Array.isArray(regions)||!provinces||!nation||typeof from!=='string'||typeof to!=='string'||from===to||!Number.isFinite(scale)||scale<=0||!Number.isInteger(cap)||cap<1||cap>24)return null;
 const byId=new Map(regions.map(r=>[r.id,r])),own=id=>byId.has(id)&&provinces[id]?.controller===nation;
 if(!own(from)||!own(to))return null;
 const visible=new Set(visibleIds||[]),road=id=>{const r=visible.has(id)&&own(id)?provinces[id]?.roads:0;return Number.isInteger(r)?Math.max(0,Math.min(3,r)):0;};
 const leg=(a,b)=>{const x=byId.get(a),y=byId.get(b),distance=Math.hypot(y.x-x.x,y.y-x.y);
  const base=[a,b].sort().join(':')==='helsinki:stockholm'?60:Math.max(7,Math.min(30,distance*.10+4)),terrain=y.terrain==='hills'?1.22:y.terrain==='forest'?1.17:1;
  const centiseconds=Math.max(15,Math.round(base*terrain*scale*100));return centiseconds*(10-Math.min(road(a),road(b)));};
 let frontier=new Map([[from,{costMs:0,route:[],key:''}]]),best=null;
 for(let hops=1;hops<=cap&&frontier.size;hops++){
  const next=new Map();
  for(const [id,prior] of frontier){
   // Use ONLY the dry, legal land-travel graph; never fall back to raw map neighbors.
   for(const dest of byId.get(id).landNeighbors||[]){
    if(!own(dest))continue;
    const costMs=prior.costMs+leg(id,dest);if(!Number.isSafeInteger(costMs)||costMs<=prior.costMs)continue;
    if(best&&costMs>best.costMs)continue;
    const key=prior.key+'\u0000'+dest,old=next.get(dest);
    if(old&&(old.costMs<costMs||old.costMs===costMs&&old.key<=key))continue;
    next.set(dest,{costMs,route:[...prior.route,dest],key});
   }
  }
  const hit=next.get(to);if(hit&&(!best||hit.costMs<best.costMs||hit.costMs===best.costMs&&(hit.route.length<best.route.length||hit.route.length===best.route.length&&hit.key<best.key)))best=hit;
  // Reaching a goal is terminal; continuing out of it cannot improve a positive-cost path.
  next.delete(to);frontier=next;
 }
 if(!best)return null;
 const result={route:best.route,costMs:best.costMs};
 if(legacyRoute!==undefined){
  if(!Array.isArray(legacyRoute)||!legacyRoute.length||legacyRoute.length>cap||legacyRoute.at(-1)!==to)return null;
  let id=from,costMs=0;for(const dest of legacyRoute){if(!own(dest)||!(byId.get(id).landNeighbors||[]).includes(dest))return null;costMs+=leg(id,dest);id=dest;}
  if(!Number.isSafeInteger(costMs)||costMs<=0)return null;result.legacyCostMs=costMs;
 }
 return result;
}
module.exports={fastestDomesticRoute};
