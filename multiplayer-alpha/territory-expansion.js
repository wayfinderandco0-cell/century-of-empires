'use strict';
// New strategic cells inherit the parent state's current occupation and legal ownership,
// never reset historical or alternate-history conquest, and never duplicate buildings/units.
function migrateTerritoryState(state,world){
 const changed=[],restartedArmies=[],restartedCommanders=[];
 for(const region of world.regions){
  if(!region.splitFrom||state.provinces[region.id])continue;
  const parent=state.provinces[region.splitFrom];
  if(!parent)throw Error('Missing parent territory '+region.splitFrom);
  state.provinces[region.id]={owner:parent.owner,controller:parent.controller,industry:0,fort:0,unrest:parent.unrest??2,morale:parent.morale??100};
  changed.push(region.id);
 }
 if(!changed.length&&state.mapRevision===world.mapRevision)return {changed,restartedArmies,restartedCommanders,modified:false};
 const bridges=world.splitRouteMigrations||{};
 const expand=(origin,route)=>{
  if(!Array.isArray(route)||!route.length)return {route,firstChanged:false};
  const result=[];let from=origin;
  for(const to of route){const via=bridges[[from,to].sort().join(':')];if(via)result.push(via);result.push(to);from=to;}
  return {route:result,firstChanged:result[0]!==route[0]};
 };
 for(const army of Object.values(state.armies||{})){
  const r=expand(army.location,army.route);if(r.route)army.route=r.route;
  if(r.firstChanged&&army.status==='marching')restartedArmies.push(army.id);
 }
 for(const commander of Object.values(state.commanders||{})){
  if(!commander.travel)continue;const r=expand(commander.location,commander.travel.route);commander.travel.route=r.route;
  if(r.firstChanged)restartedCommanders.push(commander.id);
 }
 state.mapRevision=world.mapRevision;
 return {changed,restartedArmies,restartedCommanders,modified:true};
}
// Normalize fractional map-weight summation before integer tax thresholds; rates and weights are unchanged.
function weightedTerritoryCount(entries,byId){return Math.round(entries.reduce((sum,[id])=>sum+(byId.get(id)?.territoryWeight??1),0)*1e6)/1e6;}
function baseProvinceYield(id,byId){return byId.get(id)?.baseYield??(2+[...id].reduce((n,c)=>n+c.charCodeAt(0),0)%3);}
module.exports={migrateTerritoryState,weightedTerritoryCount,baseProvinceYield};
