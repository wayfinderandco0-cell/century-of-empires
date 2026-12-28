'use strict';
// New strategic cells inherit the parent state's current occupation and legal ownership,
// never reset historical or alternate-history conquest, and never duplicate buildings/units.
function migrateTerritoryState(state,world){
 const changed=[],restartedArmies=[],restartedCommanders=[],insertedArmyLegs=[],insertedCommanderLegs=[];
 for(const region of world.regions){
  if(state.provinces[region.id])continue;
  // Truly new geographic regions were never independently represented in an old save.
  if(region.initialRegion){state.provinces[region.id]={owner:region.owner,controller:region.owner,industry:0,fort:0,unrest:2,morale:100};changed.push(region.id);continue;}
  if(!region.splitFrom)continue;
  const parent=state.provinces[region.splitFrom];
  if(!parent)throw Error('Missing parent territory '+region.splitFrom);
  state.provinces[region.id]={owner:parent.owner,controller:parent.controller,industry:0,fort:0,unrest:parent.unrest??2,morale:parent.morale??100};
  changed.push(region.id);
 }
 if(!changed.length&&state.mapRevision===world.mapRevision)return {changed,restartedArmies,restartedCommanders,insertedArmyLegs,insertedCommanderLegs,modified:false};
 const bridges=world.splitRouteMigrations||{};
 const expand=(origin,route)=>{
  if(!Array.isArray(route)||!route.length)return {route,firstChanged:false,inserted:[]};
  const result=[],inserted=[];let from=origin;
  // Multiple topology revisions can subdivide an already substituted leg; recurse with a cycle guard.
  const leg=(from,to,seen=new Set())=>{const key=[from,to].sort().join(':'),via=bridges[key];if(!via)return [to];if(seen.has(key)||via===from||via===to)throw Error('Cyclic territory route migration '+key);const next=new Set(seen);next.add(key);return [...leg(from,via,next),...leg(via,to,next)];};
  for(const to of route){const expanded=leg(from,to);for(let i=0;i<expanded.length-1;i++)inserted.push({id:expanded[i],index:result.length+i});result.push(...expanded);from=to;}
  return {route:result,firstChanged:result[0]!==route[0],inserted};
 };
 for(const army of Object.values(state.armies||{})){
  const r=expand(army.location,army.route);if(r.route)army.route=r.route;
  if(r.firstChanged&&army.status==='marching')restartedArmies.push(army.id);
  if(r.inserted.length)insertedArmyLegs.push({id:army.id,legs:r.inserted});
 }
 for(const commander of Object.values(state.commanders||{})){
  if(!commander.travel)continue;const r=expand(commander.location,commander.travel.route);commander.travel.route=r.route;
  if(r.firstChanged)restartedCommanders.push(commander.id);
  if(r.inserted.length)insertedCommanderLegs.push({id:commander.id,legs:r.inserted});
 }
 state.mapRevision=world.mapRevision;
 return {changed,restartedArmies,restartedCommanders,insertedArmyLegs,insertedCommanderLegs,modified:true};
}
// A newly introduced sovereign transit cannot inherit a generic attack authorization.
function restrictMigratedBerneRoutes(state,migration,authorized){
 const notices=[];
 for(const item of migration.insertedArmyLegs||[]){
  const a=state.armies?.[item.id],legs=item.legs.filter(l=>l.id==='berne');if(!a||!legs.length)continue;
  const host=state.provinces?.berne?.controller,blocked=legs.find(l=>!authorized(a.nation,host,'army')),hadAttack=!!a.attackAuthorized;
  // Even lawful passage today can expire before arrival: require fresh, explicit attacks
  // rather than allowing the previous generic authorization to create a Swiss war.
  delete a.attackAuthorized;
  if(blocked){a.route=a.route.slice(0,blocked.index);delete a.mergeOnArrival;
   if(!a.route.length){a.status='stationed';a.arriveAt=0;a.departAt=0;a.origin=null;delete a.pausedAt;delete a.fieldRetreat;delete a.groupId;}
   notices.push({id:a.id,nation:a.nation,kind:'army',blocked:true,remaining:a.route.length});
  }else if(hadAttack)notices.push({id:a.id,nation:a.nation,kind:'army',blocked:false,remaining:a.route.length});
 }
 for(const item of migration.insertedCommanderLegs||[]){
  const c=state.commanders?.[item.id],legs=item.legs.filter(l=>l.id==='berne');if(!c?.travel||!legs.length)continue;
  const blocked=legs.find(l=>!authorized(c.nation,state.provinces?.berne?.controller,'commander'));if(!blocked)continue;
  c.travel.route=c.travel.route.slice(0,blocked.index);const remaining=c.travel.route.length;if(!remaining)delete c.travel;
  notices.push({id:c.id,nation:c.nation,kind:'commander',blocked:true,remaining});
 }
 return notices;
}
// Normalize fractional map-weight summation before integer tax thresholds; rates and weights are unchanged.
function weightedTerritoryCount(entries,byId){return Math.round(entries.reduce((sum,[id])=>sum+(byId.get(id)?.territoryWeight??1),0)*1e6)/1e6;}
function baseProvinceYield(id,byId){return byId.get(id)?.baseYield??(2+[...id].reduce((n,c)=>n+c.charCodeAt(0),0)%3);}
module.exports={migrateTerritoryState,restrictMigratedBerneRoutes,weightedTerritoryCount,baseProvinceYield};
