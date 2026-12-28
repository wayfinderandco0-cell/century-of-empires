'use strict';
// Human-selectable majors are deliberately distinct from all simulation polities.
const PLAYABLE_NATIONS=Object.freeze(['GB','FR','PR','AT','RU','ES','OT','SW','PL','NL','PT','IT']);
const MINOR_POLITIES=Object.freeze({
 MA:Object.freeze({name:'Morocco',capital:'fez',port:'rabat',color:'#a8735d',accent:'#dcb29a',troops:18,treasury:80,stock:{food:80,iron:35,timber:40},portFort:0,reference:'Independent Alaouite Sultanate. Fez is the scenario administrative seat, not a claim of court residence in 1780.'}),
 MT:Object.freeze({name:'Order of St John',capital:'valletta',port:'valletta',color:'#9e6f83',accent:'#dfb6c7',troops:14,treasury:70,stock:{food:45,iron:35,timber:40},portFort:1,reference:'Order of St John governed Malta under Grand Master Emmanuel de Rohan; the island is a sovereign AI polity.'})
});
const isPlayableNation=n=>PLAYABLE_NATIONS.includes(n);
const isMinorNation=n=>Object.hasOwn(MINOR_POLITIES,n);
// Call after regular territory migration or when constructing a fresh campaign.
// One-time marker prevents restoring eliminated/captured minor forces on subsequent boots.
function initializeMinorPolities(state){
 state.minorPolitiesInitialized??=[];
 const added=[];
 for(const [nation,p] of Object.entries(MINOR_POLITIES)){
  if(state.minorPolitiesInitialized.includes(nation))continue;
  const capital=state.provinces?.[p.capital],port=state.provinces?.[p.port];if(!capital||!port)throw Error('Missing initial minor polity territory '+nation);
  state.armies??={};state.fleets??={};state.treasury??={};state.resources??={};
  // A pristine new polity receives its small garrison and transport once, never a resurrection.
  if(!state.eliminated?.includes(nation)&&capital.controller===nation){
   if(!Object.values(state.armies).some(a=>a.nation===nation)&&!Object.values(state.fleets).some(f=>f.nation===nation&&f.cargo))state.armies[nation+'_1']={id:nation+'_1',nation,location:p.capital,troops:p.troops,morale:100,route:[],arriveAt:0,departAt:0,origin:null,status:'stationed',unitType:'infantry',unitLevel:1};
   state.treasury[nation]??=p.treasury;state.resources[nation]??={...p.stock};
   if(port.controller===nation){
    port.shipyard??=1;if(!port.fort&&p.portFort)port.fort=p.portFort;
    if(!Object.values(state.fleets).some(f=>f.nation===nation))state.fleets[nation+'_fleet_1']={id:nation+'_fleet_1',nation,shipType:'transport',location:p.port,hp:65,route:[],arriveAt:0};
   }
  }else{state.treasury[nation]??=0;state.resources[nation]??={food:0,iron:0,timber:0};}
  state.minorPolitiesInitialized.push(nation);added.push(nation);
 }
 return added;
}
function humanCampaignSeat(players,token){const seat=Object.hasOwn(players||{},token)?players[token]:null;return seat&&isPlayableNation(seat.nation)?seat:null;}
module.exports={PLAYABLE_NATIONS,MINOR_POLITIES,isPlayableNation,isMinorNation,initializeMinorPolities,humanCampaignSeat};
