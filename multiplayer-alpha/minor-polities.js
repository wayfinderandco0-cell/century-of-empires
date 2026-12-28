'use strict';
// Human-selectable majors are deliberately distinct from all simulation polities.
const PLAYABLE_NATIONS=Object.freeze(['GB','FR','PR','AT','RU','ES','OT','SW','PL','NL','PT','IT','DK']);
const MINOR_POLITIES=Object.freeze({
 MA:Object.freeze({name:'Morocco',capital:'fez',port:'rabat',color:'#a8735d',accent:'#dcb29a',troops:18,treasury:80,stock:{food:80,iron:35,timber:40},portFort:0,reference:'Independent Alaouite Sultanate. Fez is the scenario administrative seat, not a claim of court residence in 1780.'}),
 MT:Object.freeze({name:'Order of St John',capital:'valletta',port:'valletta',color:'#9e6f83',accent:'#dfb6c7',troops:14,treasury:70,stock:{food:45,iron:35,timber:40},portFort:1,reference:'Order of St John governed Malta under Grand Master Emmanuel de Rohan; the island is a sovereign AI polity.'}),
 SA:Object.freeze({name:'Kingdom of Sardinia',capital:'turin',port:'cagliari',color:'#816d9d',accent:'#c5b5dd',troops:14,portTroops:10,treasury:90,stock:{food:70,iron:45,timber:50},portFort:0,reference:'House of Savoy, ruled by Victor Amadeus III, held mainland Piedmont and Sardinia. AI-only historical kingdom; Turin is its capital.'}),
 CH:Object.freeze({name:'Swiss Confederacy',capital:'berne',port:null,color:'#b58682',accent:'#edc1b8',troops:18,treasury:80,stock:{food:65,iron:40,timber:50},reference:'Old Swiss Confederacy of 13 cantons, with subject and allied districts. Two source-informed strategic core regions; non-dynastic, AI-only polity.'}),
 RG:Object.freeze({name:'Republic of Ragusa',capital:'ragusa',port:'ragusa',color:'#8b9972',accent:'#c8d3ab',troops:10,treasury:60,stock:{food:45,iron:25,timber:35},portFort:0,reference:'Autonomous aristocratic trading republic under Ottoman protection; historic Adriatic port and AI-only non-dynastic polity.'})
});
const isPlayableNation=n=>PLAYABLE_NATIONS.includes(n);
const isMinorNation=n=>Object.hasOwn(MINOR_POLITIES,n);
// Call after regular territory migration or when constructing a fresh campaign.
// One-time marker prevents restoring eliminated/captured minor forces on subsequent boots.
function initializeMinorPolities(state){
 state.minorPolitiesInitialized??=[];
 const added=[];
 // The 1780 setup corrects Turin to Savoy once. Existing alternate-history occupation is not overwritten.
 if(!state.minorPolitiesInitialized.includes('SA')){
  const t=state.provinces?.turin,m=state.provinces?.milan;
  if(t?.owner==='IT'&&t.controller==='IT'&&!state.battles?.turin){
   t.owner=t.controller='SA';
   if(m?.controller==='IT'&&!state.battles?.milan){
    const moved=new Set();for(const a of Object.values(state.armies||{}))if(a.nation==='IT'&&a.location==='turin'&&a.status==='stationed'&&!a.route?.length&&!(a.transferUntil>Date.now())){a.location='milan';moved.add(a.id);}
    for(const c of Object.values(state.commanders||{}))if(c.nation==='IT'&&((c.army&&moved.has(c.army))||(!c.travel&&!c.army&&c.status==='available'&&c.location==='turin')))c.location='milan';
   }
  }
 }
 for(const [nation,p] of Object.entries(MINOR_POLITIES)){
  if(state.minorPolitiesInitialized.includes(nation))continue;
  const capital=state.provinces?.[p.capital],port=p.port?state.provinces?.[p.port]:null;if(!capital||(p.port&&!port))throw Error('Missing initial minor polity territory '+nation);
  state.armies??={};state.fleets??={};state.treasury??={};state.resources??={};
  // A pristine new polity receives its small garrison and transport once, never a resurrection.
  const atCapital=capital.controller===nation,atPort=port?.controller===nation,home=atCapital?p.capital:p.portTroops&&atPort?p.port:null;
  if(!state.eliminated?.includes(nation)&&home){
   if(!Object.values(state.armies).some(a=>a.nation===nation)&&!Object.values(state.fleets).some(f=>f.nation===nation&&f.cargo))state.armies[nation+'_1']={id:nation+'_1',nation,location:home,troops:atCapital?p.troops:p.portTroops,morale:100,route:[],arriveAt:0,departAt:0,origin:null,status:'stationed',unitType:'infantry',unitLevel:1};
   state.treasury[nation]??=p.treasury;state.resources[nation]??={...p.stock};
   if(port?.controller===nation){
    if(p.portTroops&&atCapital&&!Object.values(state.armies).some(a=>a.nation===nation&&a.location===p.port))state.armies[nation+'_2']={id:nation+'_2',nation,location:p.port,troops:p.portTroops,morale:100,route:[],arriveAt:0,departAt:0,origin:null,status:'stationed',unitType:'infantry',unitLevel:1};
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
