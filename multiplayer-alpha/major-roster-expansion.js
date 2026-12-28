'use strict';
// Historical Denmark–Norway becomes a new human-playable major only after its geographic release.
// Snapshot old native Sweden holdings before creating child cells; never infer ownership from a parent already transferred.
const NEW_CHILD_NATIVE=Object.freeze({malmo:'SW',uppsala:'SW',abo:'SW',aarhus:'DK',aalborg:'DK',bergen:'DK',trondheim:'DK'});
const TRANSFERRED_OLD=Object.freeze(['copenhagen','oslo']);
function snapshotDanishParents(state,world){const ids=new Set([...TRANSFERRED_OLD,...Object.keys(NEW_CHILD_NATIVE).map(id=>world.regions.find(r=>r.id===id)?.splitFrom).filter(Boolean)]);return Object.fromEntries([...ids].filter(id=>state.provinces?.[id]).map(id=>[id,{owner:state.provinces[id].owner,controller:state.provinces[id].controller,activeBattle:!!state.battles?.[id]}]));}
const native=p=>p?.owner==='SW'&&p.controller==='SW'&&!p.activeBattle;
function initializeDenmarkNorway(state,world,prior=null,now=Date.now()){
 state.majorRosterInitialized??=[];if(state.majorRosterInitialized.includes('DK'))return {added:false,transferred:[],newDanishCells:[],withdrawn:[],leftForeign:[]};
 const transferred=[],newDanishCells=[],withdrawn=[],leftForeign=[],by=new Map(world.regions.map(r=>[r.id,r]));
 if(prior){
  for(const id of TRANSFERRED_OLD)if(native(prior[id])&&state.provinces[id]?.owner==='SW'&&state.provinces[id].controller==='SW'){state.provinces[id].owner=state.provinces[id].controller='DK';transferred.push(id);}
  for(const [id,owner]of Object.entries(NEW_CHILD_NATIVE)){const parent=by.get(id)?.splitFrom;if(native(prior[parent])&&state.provinces[id]?.owner==='SW'&&state.provinces[id].controller==='SW'){state.provinces[id].owner=state.provinces[id].controller=owner;if(owner==='DK')newDanishCells.push(id);}}
  if(transferred.includes('oslo')&&by.get('oslo')?.neighbors.includes('gothenburg')&&state.provinces.gothenburg?.controller==='SW'&&!state.battles?.oslo&&!state.battles?.gothenburg){
   const moved=new Set;for(const a of Object.values(state.armies||{}))if(a.nation==='SW'&&a.location==='oslo'&&a.status==='stationed'&&!a.route?.length&&!(a.transferUntil>now)){a.location='gothenburg';moved.add(a.id);withdrawn.push(a.id);}
   for(const c of Object.values(state.commanders||{}))if(c.nation==='SW'&&((c.army&&moved.has(c.army))||(!c.travel&&!c.army&&c.location==='oslo'&&c.status==='available')))c.location='gothenburg';
  }
  for(const a of Object.values(state.armies||{}))if(a.nation==='SW'&&transferred.includes(a.location)&&a.status==='stationed'&&!a.route?.length)leftForeign.push(a.id);
 }
 state.armies??={};state.treasury??={};state.resources??={};const home=state.provinces.copenhagen?.controller==='DK'?'copenhagen':Object.keys(state.provinces).find(id=>state.provinces[id].controller==='DK');
 if(home&&!state.eliminated?.includes('DK')){
  if(!Object.values(state.armies).some(a=>a.nation==='DK')&&!Object.values(state.fleets||{}).some(f=>f.nation==='DK'&&f.cargo))state.armies.DK_1={id:'DK_1',nation:'DK',location:home,troops:32,morale:100,route:[],arriveAt:0,departAt:0,origin:null,status:'stationed',unitType:'infantry',unitLevel:1};
  state.treasury.DK??=140;state.resources.DK??={food:100,iron:80,timber:80};
 }
 state.majorRosterInitialized.push('DK');return {added:true,transferred,newDanishCells,withdrawn,leftForeign};
}
function restrictDanishMigrationRoute(army,newlyDanish,controllerAt,authorized){
 if(!Array.isArray(army.route)||!army.route.length)return null;
 const at=army.route.findIndex(id=>newlyDanish.includes(id)&&controllerAt(id)!==army.nation&&!authorized(army.nation,controllerAt(id)));
 if(at<0)return null;const stopBefore=army.route[at];army.route=army.route.slice(0,at);delete army.attackAuthorized;delete army.mergeOnArrival;
 if(!army.route.length){army.status='stationed';army.arriveAt=0;army.departAt=0;army.origin=null;delete army.pausedAt;}
 return {stopBefore,remaining:army.route.length};
}
module.exports={NEW_CHILD_NATIVE,TRANSFERRED_OLD,snapshotDanishParents,initializeDenmarkNorway,restrictDanishMigrationRoute};
