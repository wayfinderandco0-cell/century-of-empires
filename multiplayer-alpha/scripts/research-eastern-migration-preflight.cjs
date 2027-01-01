'use strict';
// Research-only fail-closed screening for the three amended Baltic sea
// lanes, one revised road and relocated Kronstadt approach. No writes or
// production endpoints. This is NOT a deployment authorization or a lock.
const pair=(a,b)=>[a,b].sort().join(':');
const road=new Set(['helsinki:st_petersburg']);
const sea=new Set(['helsinki:st_petersburg','koenigsberg:st_petersburg','st_petersburg:stockholm']);
const port='st_petersburg';
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
function inspect(save,world){
 const blockers={malformed:0,landLeg:0,landQueued:0,navalLeg:0,navalQueued:0,relocatedPort:0,portTransfer:0,roadBattle:0,nearNavalBattle:0,pursuit:0,unknownLocation:0};
 if(!object(save)||save.version!==1||save.mapRevision!==world?.mapRevision||!object(save.armies)||!object(save.fleets)||!object(save.players)||!object(save.provinces)||(save.navalBattles!==undefined&&!Array.isArray(save.navalBattles))||(save.roadEngagements!==undefined&&!object(save.roadEngagements))){
  blockers.malformed++;return {geometryScreenClear:false,blockers,seatCount:null,warning:'Incomplete or different saved campaign, not safe to infer.'};
 }
 const known=new Set(world.regions.map(r=>r.id));
 if(Object.keys(save.provinces).length!==known.size||[...known].some(id=>!object(save.provinces[id]))){blockers.malformed++;return {geometryScreenClear:false,blockers,seatCount:null,warning:'Saved province set incomplete or different.'};}
 const involved=new Set(),affected=(routeMap,loc,route)=>[loc,...route].slice(0,-1).map((a,i)=>routeMap.has(pair(a,route[i])));
 const unit=(u,isFleet)=>{
  if(!object(u)||typeof u.id!=='string'||!Array.isArray(u.route)||typeof u.location!=='string'||u.route.some(r=>typeof r!=='string')){blockers.malformed++;return;}
  if(!known.has(u.location)||u.route.some(r=>!known.has(r))){blockers.unknownLocation++;return;}
  const hits=affected(isFleet?sea:road,u.location,u.route);
  if(hits[0]){blockers[isFleet?'navalLeg':'landLeg']++;involved.add(u.id);}
  if(hits.slice(1).some(Boolean)){blockers[isFleet?'navalQueued':'landQueued']++;involved.add(u.id);}
  // A ship docked at the old approach also changes visual/engagement geometry.
  // Even ordinary engagements nearby, transfers, and chasing targets are held.
  if(isFleet&&u.location===port&&!u.route.length){blockers.relocatedPort++;involved.add(u.id);}
  if(isFleet&&u.location===port&&u.transfer){blockers.portTransfer++;involved.add(u.id);}
 };
 for(const u of Object.values(save.armies))unit(u,false);
 for(const u of Object.values(save.fleets))unit(u,true);
 for(const e of Object.values(save.roadEngagements||{})){
  if(!object(e)||typeof e.from!=='string'||typeof e.to!=='string'||!Array.isArray(e.units)||(e.reinforcements!==undefined&&!Array.isArray(e.reinforcements))){blockers.malformed++;continue;}
  if(road.has(pair(e.from,e.to))||e.units.some(x=>involved.has(x))||(e.reinforcements||[]).some(x=>involved.has(x)))blockers.roadBattle++;
 }
 for(const e of save.navalBattles||[]){
  if(!object(e)||!object(e.position)||typeof e.from!=='string'||typeof e.to!=='string'||!Number.isFinite(e.position.x)||!Number.isFinite(e.position.y)){blockers.malformed++;continue;}
  // Conservative regional buffer covering the old/new approach and near-route
  // engagement; no guess about live distance from stale battle position.
  if(sea.has(pair(e.from,e.to))||e.from===port||e.to===port||(e.position.x>=1010&&e.position.x<=1120&&e.position.y>=280&&e.position.y<=380))blockers.nearNavalBattle++;
 }
 for(const u of [...Object.values(save.armies),...Object.values(save.fleets)]){
  if(!object(u))continue;const p=u.targetPursuit||u.navalPursuit;
  if(p&&!object(p)){blockers.malformed++;continue;}
  if(p&&(involved.has(u.id)||involved.has(p.id)||p.endpoint===port||p.location===port))blockers.pursuit++;
 }
 return {geometryScreenClear:Object.values(blockers).every(v=>v===0),blockers,seatCount:Object.keys(save.players).length,warning:'Snapshot-only; geometry/source review, atomic save lock, full actual engine/mobile validation and approved maintenance window still required.'};
}
module.exports={inspect};
