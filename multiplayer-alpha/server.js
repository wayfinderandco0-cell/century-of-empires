// Century of Empires: first truly networked vertical slice. Node 22, zero external dependencies.
// Internet exposure requires a real HTTPS host and production security hardening (see README).
'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {gzipSync}=require('node:zlib');
const {encodeStateFrame}=require('./stream-patch.cjs');
const {provinceArmyAssignments}=require('./army-consolidation.cjs');
const {fastestDomesticRoute}=require('./fastest-domestic-route.cjs');
const {planDevelopment:planAiDevelopment,fundingPlan:aiFundingPlan,materialFloor:aiMaterialFloor}=require('./ai-development.cjs');
const {observedThreats:aiObservedThreats,donorAllowed:aiDonorAllowed,defensiveNeeds:aiDefensiveNeeds,pickDefense:aiPickDefense,chooseEmptyMuster:aiChooseEmptyMuster,pickSynchronized:aiPickSynchronized,pickCampaignObjective:aiPickCampaignObjective}=require('./ai-land-strategy.cjs');
const {combinedModifier,attributeModifier,normalizeAttributes}=require('./character-attributes.cjs');
const {currentOfficeModifier,appointOffice,eligibleForOffice,OFFICES}=require('./character-offices.cjs');
const characterProfiles=require('./portrait-transfer/character-profiles.json');
const commanderReview=require('./portrait-transfer/commander-review.json');
const portraitIndex=require('./portrait-transfer/index.json');
const startingGovernmentReview=require('./portrait-transfer/starting-government-review.json');
const portraitAtlasNames=new Set(Object.values(portraitIndex).map(p=>p.atlas));
const characterProfilesById=new Map(characterProfiles.map(p=>[p.id,p]));
const commanderProfilesById=new Map(commanderReview.candidates.map(c=>[c.id,characterProfilesById.get(c.profile)]));
const {URL}=require('node:url');
const PORT=Number(process.env.PORT||8787);
const DAY_SEC=Number(process.env.DAY_SEC||45);
const REALTIME_SCALE=Math.max(.02,Math.min(10,Number(process.env.REALTIME_SCALE||1))); // 1 normally; accelerate deterministic integration tests
const DATA=path.resolve(process.env.SAVE_FILE||path.join(__dirname,'data','campaign.json'));
const WORLD=JSON.parse(fs.readFileSync(path.join(__dirname,'data','world.json'),'utf8'));
const ROUTE_ATLAS=require('./data/route-atlas-1780.json');
const {migrateTerritoryState,restrictMigratedBerneRoutes,weightedTerritoryCount,baseProvinceYield}=require('./territory-expansion');
ROUTE_ATLAS.terrainLand=require('./data/terrain-land-routes-1780.json').records;
WORLD.routeAtlas=ROUTE_ATLAS;
// Epoch-specific atlas entries are data, not automatic historical ownership transfers.
function atlasRouteRecord(kind,key,year){const r=ROUTE_ATLAS[kind]?.[key]||(kind==='land'?ROUTE_ATLAS.terrainLand?.[key]:null);return r&&(!r.validFromYear||year>=r.validFromYear)&&(!r.validToYear||year<=r.validToYear)?r:null;}
function atlasCampaignYear(){return Number(dateLabel().slice(0,4));}
// Remove abstract sea crossings from the shared land graph.
const seaOnly=[['bristol','dublin'],['manchester','dublin'],['plymouth','dublin'],['bristol','nantes'],['plymouth','nantes'],['marseille','palermo'],['barcelona','palermo'],['naples','palermo'],['sarajevo','naples'],['berlin','copenhagen'],['potsdam','copenhagen'],['stettin','copenhagen'],['magdeburg','copenhagen'],['munster','copenhagen'],['munster','gothenburg'],['stettin','stockholm'],['stockholm','copenhagen'],['gothenburg','copenhagen'],['koenigsberg','helsinki'],['smolensk','ankara'],['kaluga','ankara'],['tula','ankara'],['ryazan','ankara'],['izmir','salonika'],['izmir','sofia'],['izmir','bucharest']];
const blockedLand=new Set(seaOnly.map(pair=>pair.sort().join(':')));
for(const p of WORLD.regions)p.neighbors=p.neighbors.filter(id=>!blockedLand.has([p.id,id].sort().join(':')));
const BYID=new Map(WORLD.regions.map(p=>[p.id,p]));
// Northern mainland route skirts the Gulf of Bothnia, not a Baltic sea crossing.
WORLD.landWaypoints={...(WORLD.splitRouteWaypoints||{}),'helsinki:stockholm':[{x:960,y:100},{x:810,y:100}]};
const {applyLandTravelGeography,landTravelNeighbors:travelNeighborsFor,landTravelEdge:travelEdgeFor,landAccessPoint:landAccessPointFor,validTravelPrefix,blockedTravelReason}=require('./land-travel-geography.cjs');
applyLandTravelGeography(WORLD);
const landTravelNeighbors=id=>travelNeighborsFor(BYID,id),landTravelEdge=(a,b)=>travelEdgeFor(BYID,a,b),landAccessPoint=id=>landAccessPointFor(WORLD,BYID.get(id));
const {PLAYABLE_NATIONS,MINOR_POLITIES,isPlayableNation,isMinorNation,initializeMinorPolities,humanCampaignSeat}=require('./minor-polities');
const {snapshotDanishParents,initializeDenmarkNorway,restrictDanishMigrationRoute}=require('./major-roster-expansion');
const {SAVOY_CANDIDATES,documentedPairs,dynasticPolity,dynasticPairAllowed}=require('./savoy-dynasty');
const CAPITALS={GB:'london',FR:'paris',PR:'berlin',AT:'vienna',RU:'moscow',ES:'madrid',OT:'constantinople',SW:'stockholm',PL:'warsaw',NL:'amsterdam',PT:'lisbon',IT:'rome',DK:'copenhagen',...Object.fromEntries(Object.entries(MINOR_POLITIES).map(([tag,p])=>[tag,p.capital]))};
const NAMES={GB:'Great Britain',FR:'France',PR:'Prussia',AT:'Austria',RU:'Russia',ES:'Spain',OT:'Ottomans',SW:'Sweden',PL:'Poland',NL:'Netherlands',PT:'Portugal',IT:'Italian States',DK:'Denmark–Norway',...Object.fromEntries(Object.entries(MINOR_POLITIES).map(([tag,p])=>[tag,p.name]))};
const COLORS={GB:'#9b6060',FR:'#6d879c',PR:'#6f7890',AT:'#a59469',RU:'#739180',ES:'#b38b59',OT:'#668e87',SW:'#8d91a5',PL:'#a7808b',NL:'#9b846b',PT:'#879b6f',IT:'#a38d76',DK:'#ae786d',...Object.fromEntries(Object.entries(MINOR_POLITIES).map(([tag,p])=>[tag,p.color]))};
const ACCENTS={GB:'#d99c95',FR:'#a4c6d5',PR:'#aab5db',AT:'#ddc78a',RU:'#a6d5b5',ES:'#e4c18b',OT:'#a3d1c7',SW:'#b8c1e0',PL:'#e4bdcd',NL:'#dec6a7',PT:'#c8d7a7',IT:'#d9c4a8',DK:'#e1b9aa',...Object.fromEntries(Object.entries(MINOR_POLITIES).map(([tag,p])=>[tag,p.accent]))};
const nations=Object.keys(CAPITALS);
const playableNations=PLAYABLE_NATIONS;
WORLD.playableNations=[...playableNations];WORLD.aiOnlyNations=Object.fromEntries(Object.entries(MINOR_POLITIES).map(([tag,p])=>[tag,{name:p.name,reference:p.reference}]));
// Only public, immutable geography is cacheable. Hash the exact normalized map/route data.
const WORLD_VERSION=crypto.createHash('sha256').update(JSON.stringify(WORLD)).digest('hex');
const WORLD_DOCUMENT=JSON.stringify({...WORLD,worldVersion:WORLD_VERSION});
const WORLD_GZIP=gzipSync(WORLD_DOCUMENT);
function acceptsGzip(req){const parts=String(req.headers['accept-encoding']||'').toLowerCase().split(',').map(s=>s.trim().split(';'));const entry=parts.find(p=>p[0]==='gzip')||parts.find(p=>p[0]==='*');return !!entry&&!entry.slice(1).some(p=>/^\s*q\s*=\s*0(?:\.0*)?\s*$/.test(p));}
const GAME_HTML_TEMPLATE=fs.readFileSync(path.join(__dirname,'public','index.html'),'utf8').replace('/* DOMESTIC_FASTEST_ROUTE_V1 */',()=>fastestDomesticRoute.toString()+'\nconst domesticFastestScale='+JSON.stringify(REALTIME_SCALE)+';');
// Historical campaign roster: provisional gameplay eligibility years, not appointment dates.
const HISTORICAL_COMMANDERS={
DK:[['dk_wilhelm_von_huth','Heinrich Wilhelm von Huth',1780,'artillery',.10]],
GB:[['rodney','George Brydges Rodney',1780,'naval',.15],['nelson','Horatio Nelson',1793,'naval',.15]],
FR:[['rochambeau','Comte de Rochambeau',1780,'infantry',.12],['bonaparte','Napoleon Bonaparte',1793,'artillery',.15]],
PR:[['frederick','Frederick the Great',1780,'infantry',.15],['brunswick','Charles William Ferdinand, Duke of Brunswick',1780,'infantry',.12],['mollendorff','Wichard von Möllendorff',1780,'defense',.12],['blucher','Gebhard von Blücher',1794,'cavalry',.12]],
AT:[['laudon','Ernst von Laudon',1780,'defense',.15],['charles','Archduke Charles',1792,'defense',.15]],
RU:[['suvorov','Alexander Suvorov',1780,'offense',.15],['kutuzov','Mikhail Kutuzov',1790,'defense',.12]],
ES:[['galvez','Bernardo de Gálvez',1780,'offense',.12],['gravina','Federico Gravina',1793,'naval',.15]],
OT:[['cezayirli','Cezayirli Gazi Hasan Pasha',1780,'naval',.12],['kucuk','Küçük Hüseyin Pasha',1792,'naval',.12]],
SW:[['ehrensvard','Carl August Ehrensvärd',1780,'naval',.12],['döbeln','Georg Carl von Döbeln',1788,'infantry',.12]],
PL:[['branicki','Franciszek Ksawery Branicki',1780,'cavalry',.10],['kosciuszko','Tadeusz Kościuszko',1789,'defense',.15]],
NL:[['zoutman','Johan Zoutman',1780,'naval',.12],['dewinter','Jan Willem de Winter',1795,'naval',.12]],
PT:[['forbes','John Forbes of Skellater',1780,'infantry',.10],['gomes','Gomes Freire de Andrade',1793,'infantry',.12]],
IT:[['colli','Michelangelo Alessandro Colli-Marchi',1780,'defense',.10],['provera','Giovanni Provera',1796,'defense',.12]]
};
// Commander bonuses are additive: general leadership applies to all compatible troops,
// specialty applies only to the matching unit type or combat context.
// Provisional historically inspired balance ratings; individual source review pending.
const COMMANDER_PROFICIENCIES={"rodney":{"infantry":0,"cavalry":0,"artillery":0,"naval":0.15,"offense":0,"defense":0},"nelson":{"infantry":0,"cavalry":0,"artillery":0,"naval":0.15,"offense":0.05,"defense":0},"rochambeau":{"infantry":0.12,"cavalry":0.05,"artillery":0.08,"naval":0,"offense":0,"defense":0.05},"bonaparte":{"infantry":0.1,"cavalry":0.08,"artillery":0.15,"naval":0,"offense":0.05,"defense":0},"frederick":{"infantry":0.15,"cavalry":0.1,"artillery":0.06,"naval":0,"offense":0.05,"defense":0},"blucher":{"infantry":0.08,"cavalry":0.12,"artillery":0.04,"naval":0,"offense":0.05,"defense":0},"laudon":{"infantry":0.08,"cavalry":0.05,"artillery":0.05,"naval":0,"offense":0,"defense":0.15},"charles":{"infantry":0.1,"cavalry":0.05,"artillery":0.06,"naval":0,"offense":0,"defense":0.15},"suvorov":{"infantry":0.12,"cavalry":0.06,"artillery":0.04,"naval":0,"offense":0.15,"defense":0},"kutuzov":{"infantry":0.08,"cavalry":0.05,"artillery":0.05,"naval":0,"offense":0,"defense":0.12},"galvez":{"infantry":0.08,"cavalry":0.03,"artillery":0.08,"naval":0,"offense":0.12,"defense":0},"gravina":{"infantry":0,"cavalry":0,"artillery":0,"naval":0.15,"offense":0,"defense":0},"cezayirli":{"infantry":0.03,"cavalry":0,"artillery":0,"naval":0.12,"offense":0,"defense":0},"kucuk":{"infantry":0,"cavalry":0,"artillery":0,"naval":0.12,"offense":0,"defense":0},"ehrensvard":{"infantry":0,"cavalry":0,"artillery":0,"naval":0.12,"offense":0,"defense":0.05},"döbeln":{"infantry":0.12,"cavalry":0.03,"artillery":0.03,"naval":0,"offense":0,"defense":0.05},"branicki":{"infantry":0.04,"cavalry":0.1,"artillery":0.02,"naval":0,"offense":0,"defense":0},"kosciuszko":{"infantry":0.08,"cavalry":0.03,"artillery":0.08,"naval":0,"offense":0,"defense":0.15},"zoutman":{"infantry":0,"cavalry":0,"artillery":0,"naval":0.12,"offense":0,"defense":0.05},"dewinter":{"infantry":0,"cavalry":0,"artillery":0,"naval":0.12,"offense":0,"defense":0},"forbes":{"infantry":0.1,"cavalry":0.04,"artillery":0.03,"naval":0,"offense":0,"defense":0},"gomes":{"infantry":0.12,"cavalry":0.04,"artillery":0.04,"naval":0,"offense":0,"defense":0},"colli":{"infantry":0.06,"cavalry":0.03,"artillery":0.04,"naval":0,"offense":0,"defense":0.1},"provera":{"infantry":0.06,"cavalry":0.03,"artillery":0.04,"naval":0,"offense":0,"defense":0.12}};
const COMMANDER_GENERAL_BONUS=.05;
function commanderCombatMultiplier(commander,unitType,context){
 if(!commander)return 1;
 const specialty=commander.specialty;
 const matches=specialty===unitType||specialty===context;
 const ratings=COMMANDER_PROFICIENCIES[commander.id];
 const profile=commanderProfilesById.get(commander.id);
 const attributes=normalizeAttributes(profile?.attribute_rating_status==='approved'?profile.attributes:{});
 return 1+combinedModifier([COMMANDER_GENERAL_BONUS,ratings?Number(ratings[unitType]||0)+(context!==unitType?Number(ratings[context]||0):0):(matches?Number(commander.bonus||0):0),attributeModifier(attributes[unitType==='naval'?'naval':'military']),attributeModifier(attributes.tactics,.05)]);
}
function transferMergedCommander(from,to){
 if(!from.commander)return;
 const leader=game.commanders?.[from.commander];
 if(!leader||leader.army!==from.id)return;
 if(to.commander){leader.army=null;leader.location=to.location;leader.status='available';}
 else{to.commander=leader.id;leader.army=to.id;leader.location=to.location;}
 delete from.commander;
}
// Idempotent migration: preserve recruited, assigned and fallen commanders.
function ensureStartingCommanders(){
 game.commanders??={};
 for(const [nation,roster] of Object.entries(HISTORICAL_COMMANDERS)){
  const entry=roster[0];if(!entry||game.eliminated?.includes(nation))continue;
  const [id,name,year,specialty,bonus]=entry;
  if(year>1780||commanderExit(id))continue;
  const capital=CAPITALS[nation];
  const location=game.provinces[capital]?.controller===nation?capital:Object.keys(game.provinces).find(p=>game.provinces[p].controller===nation);
  if(!location)continue;
  const newlyCreated=!game.commanders[id]&&activeCommanders(nation).length<MAX_ACTIVE_COMMANDERS;
  if(newlyCreated){
   game.commanders[id]={id,name,nation,specialty,bonus,location,army:null,status:'available'};
   event(name+' is available to command '+NAMES[nation]+' at no recruitment cost.');
  }
  const leader=game.commanders[id];
  // Only a freshly created opening commander assumes command automatically.
  // A saved independent or travelling commander is a deliberate player state.
  if(newlyCreated&&leader?.status==='available'&&!leader.army){
   const formation=localCommanderArmy(leader);
   if(formation){leader.army=formation.id;leader.status='assigned';formation.commander=id;leader.recordedCommands=(leader.recordedCommands||0)+1;event(name+' assumes command of '+NAMES[nation]+' troops.');}
  }
 }
}
// Verified historical exit dates; extend only with reviewed sources.
// Provisional historical death-year limits: year-end is a gameplay approximation,
// not a claim about the exact date of death. Refine against historical sources.
const COMMANDER_DEATH_YEARS={"rodney":1792,"nelson":1805,"rochambeau":1807,"bonaparte":1821,"brunswick":1806,"mollendorff":1816,"blucher":1819,"laudon":1790,"charles":1847,"suvorov":1800,"kutuzov":1813,"galvez":1786,"gravina":1806,"cezayirli":1790,"kucuk":1803,"ehrensvard":1800,"döbeln":1820,"branicki":1819,"kosciuszko":1817,"zoutman":1793,"dewinter":1812,"forbes":1808,"gomes":1817,"colli":1806,"provera":1804};
// Reviewed British expansion; preserve existing starting commander and save IDs.
HISTORICAL_COMMANDERS.GB.push(...[["wellesley","Arthur Wellesley",1802,"defense",0.15],["moore","John Moore",1798,"infantry",0.12],["howe","Richard Howe",1780,"naval",0.12],["jervis","John Jervis",1787,"naval",0.12],["collingwood","Cuthbert Collingwood",1799,"naval",0.12],["cornwallis","Charles Cornwallis",1780,"infantry",0.1]]);
HISTORICAL_COMMANDERS.FR.push(...[["lafayette","Marquis de Lafayette",1780,"offense",0.12],["davout","Louis-Nicolas Davout",1793,"infantry",0.15],["ney","Michel Ney",1796,"cavalry",0.12]]);
HISTORICAL_COMMANDERS.PR.push(...[["scharnhorst","Gerhard von Scharnhorst",1807,"artillery",0.12],["gneisenau","August Neidhardt von Gneisenau",1813,"defense",0.12],["yorck","Ludwig Yorck von Wartenburg",1807,"infantry",0.12]]);
HISTORICAL_COMMANDERS.AT.push(...[["schwarzenberg","Karl Philipp, Prince of Schwarzenberg",1796,"cavalry",0.12],["mack","Karl Mack von Leiberich",1794,"defense",0.08]]);
HISTORICAL_COMMANDERS.RU.push(...[["potemkin","Grigory Potemkin",1780,"offense",0.12],["bagration","Pyotr Bagration",1799,"infantry",0.15],["barclay","Michael Andreas Barclay de Tolly",1799,"defense",0.12],["ushakov","Fyodor Ushakov",1790,"naval",0.15]]);
HISTORICAL_COMMANDERS.ES.push(...[["cordova","Luis de Córdova y Córdova",1780,"naval",0.15],["churruca","Cosme Damián de Churruca",1802,"naval",0.1],["castanos","Francisco Javier Castaños",1795,"infantry",0.12]]);
const COMMANDER_EXIT=Object.fromEntries(Object.entries(COMMANDER_DEATH_YEARS).map(([id,year])=>[id,{date:year+'-12-31',status:'deceased'}]));
Object.assign(COMMANDER_EXIT,{"wellesley":{"date":"1852-09-14","status":"deceased"},"moore":{"date":"1809-01-16","status":"deceased"},"howe":{"date":"1799-08-05","status":"deceased"},"jervis":{"date":"1823-03-13","status":"deceased"},"collingwood":{"date":"1810-03-07","status":"deceased"},"cornwallis":{"date":"1805-10-05","status":"deceased"}});
Object.assign(COMMANDER_EXIT,{lafayette:{date:"1834-05-20",status:"deceased"},davout:{date:"1823-06-01",status:"deceased"},ney:{date:"1815-12-07",status:"deceased"}});
Object.assign(COMMANDER_EXIT,{"scharnhorst":{"date":"1813-06-28","status":"deceased"},"gneisenau":{"date":"1831-08-23","status":"deceased"},"yorck":{"date":"1830-10-04","status":"deceased"}});
Object.assign(COMMANDER_EXIT,{"schwarzenberg":{"date":"1820-10-15","status":"deceased"},"mack":{"date":"1828-10-22","status":"deceased"}});
Object.assign(COMMANDER_EXIT,{"potemkin":{"date":"1791-10-16","status":"deceased"},"bagration":{"date":"1812-09-24","status":"deceased"},"barclay":{"date":"1818-05-26","status":"deceased"},"ushakov":{"date":"1817-10-14","status":"deceased"}});
Object.assign(COMMANDER_EXIT,{"cordova":{"date":"1796-07-29","status":"deceased"},"churruca":{"date":"1805-10-21","status":"deceased"},"castanos":{"date":"1852-09-24","status":"deceased"}});
COMMANDER_EXIT.frederick={date:'1786-08-17',status:'deceased'};
COMMANDER_EXIT.dk_wilhelm_von_huth={date:'1806-05-06',status:'deceased'};
const COMMANDER_ENTRY_DATES={dk_wilhelm_von_huth:'1772-01-17',castanos:'1795-02-09',ushakov:'1790-04-01',schwarzenberg:'1796-09-06',mack:'1794-02-24',scharnhorst:'1807-07-17',yorck:'1807-10-01',davout:'1793-08-01',ney:'1796-09-01',jervis:'1787-09-24',collingwood:'1799-02-14'};
function commanderEligible(id,year){return dateLabel()>=(COMMANDER_ENTRY_DATES[id]||year+'-01-01')&&!commanderExit(id);}
function commanderExit(id){const exit=COMMANDER_EXIT[id]||(game.commanders?.[id]?.retireYear?{date:game.commanders[id].retireYear+'-01-01',status:'retired'}:null);return exit&&dateLabel()>=exit.date?exit:null;}
const ROYAL_CANDIDATES=[...SAVOY_CANDIDATES,
["fr_josephine","FR","Joséphine de Beauharnais","1763-06-23","1814-05-29","1796-03-09","F","French aristocrat, widowed in July 1794 and released from prison on 6 August. Alternate-history candidate until her historical remarriage in 1796.","1794-08-06"],
["pr_wilhelmina","PR","Princess Wilhelmina of Prussia","1774-11-18","1837-10-12","1791-10-01","F","Hohenzollern princess and daughter of Frederick William II; alternate-history candidate before her historical marriage to the Dutch Prince Willem Frederik.","1790-11-18"],
["gb_augusta_sophia","GB","Princess Augusta Sophia","1768-11-08","1840-09-22",null,"F","Daughter of George III and Queen Charlotte; Hanoverian princess. Historical dates provisional."],
["pr_augustus","PR","Prince Augustus of Prussia","1779-09-19","1843-07-19",null,"M","Son of Prince Augustus Ferdinand of Prussia; Hohenzollern prince. Historical dates provisional."],
["at_maria_clementina","AT","Maria Clementina of Austria","1777-04-24","1801-11-15","1797-06-25","F","Daughter of Leopold II; Habsburg archduchess. Historical dates provisional."],
["at_marie_louise","AT","Marie Louise of Austria","1791-12-12","1847-12-17","1810-03-11","F","Daughter of Francis II; Habsburg archduchess. Historical dates provisional."],
["at_john","AT","Archduke John of Austria","1782-01-20","1859-05-11","1829-02-18","M","Son of Leopold II; Habsburg archduke. Historical dates provisional."],
["ru_catherine","RU","Catherine Pavlovna","1788-05-21","1819-01-09","1809-08-03","F","Daughter of Paul I; Romanov grand duchess. Historical dates provisional."],
["ru_maria","RU","Maria Pavlovna","1786-02-16","1859-06-23","1804-08-03","F","Daughter of Paul I; Romanov grand duchess. Historical dates provisional."],

["pl_poniatowski","PL","Prince Józef Poniatowski","1763-05-07","1813-10-19",null,"M","Nephew of King Stanisław August; Polish military officer and future marshal of France. Historically unmarried."],
["pt_benedita","PT","Infanta Maria Benedita","1746-07-25","1829-08-18",null,"F","Portuguese infanta and widow of José, Prince of Brazil, from 1788; alternate-history remarriage candidate.","1788-09-11"],
["ot_esma_young","OT","Esma Sultan (daughter of Abdülhamid I)","1778-07-17","1848-06-04",null,"F","Ottoman princess, widowed in 1803 after her marriage to Küçük Hüseyin Pasha; alternate-history remarriage candidate.","1803-12-08"],
["ot_hatice","OT","Hatice Sultan","1768-06-14","1822-07-17",null,"F","Daughter of Sultan Mustafa III; widowed in 1798 after her marriage to Seyyid Ahmed Pasha; alternate-history remarriage candidate.","1798-01-01"],
["it_maurizio","IT","Prince Maurizio of Savoy","1762-12-13","1799-09-01",null,"M","Duke of Montferrat, son of Victor Amadeus III of Sardinia; historically unmarried."],
["fr_angouleme","FR","Louis Antoine, Duke of Angoulême","1775-08-06","1844-06-03","1799-06-10","M","Elder son of the future Charles X of France; Bourbon dynastic candidate before his historical marriage."],
["pl_izabela_lubomirska","PL","Izabela Lubomirska","1736-05-21","1816-11-25",null,"F","Polish aristocrat and patron of the arts; widowed in 1783. Alternate-history remarriage candidate.","1783-01-01"],
["ru_dashkova","RU","Princess Yekaterina Dashkova","1743-03-28","1810-01-15",null,"F","Russian aristocrat and intellectual; widowed in 1764. Alternate-history remarriage candidate."],
["sw_fersen","SW","Count Axel von Fersen","1755-09-04","1810-06-20",null,"M","Swedish count, soldier and diplomat; remained unmarried."],
["fr_conde","FR","Louis Joseph, Prince of Condé","1736-08-09","1818-05-13","1798-10-24","M","Widowed Bourbon prince; alternate-history candidate."],
["at_maximilian","AT","Archduke Maximilian Francis","1756-12-08","1801-07-26","1784-01-01","M","Habsburg archduke; later archbishop-elector. Alternate-history candidate before ecclesiastical appointment."],
['nl_bentinck','NL','Charlotte Sophie, Countess Bentinck','1715-08-05','1800-02-04',null,'F','German-born aristocrat connected to the Dutch Bentinck family and estates; divorced in 1740. Corresponded with prominent European intellectuals and courts. Alternative-history Dutch diplomatic candidate.'],
['nl_louise_orange','NL','Princess Louise of Orange-Nassau','1770-11-28','1819-10-15','1790-10-14','F','Daughter of Stadtholder William V and Wilhelmina of Prussia; historically married the hereditary prince of Brunswick.'],
['nl_frederick_orange','NL','Prince Frederick of Orange-Nassau','1774-02-15','1799-01-06',null,'M','Son of Stadtholder William V; military officer who remained unmarried.'],
['nl_karl_nassau','NL','Prince Karl Friedrich Wilhelm of Nassau-Weilburg','1775-05-01','1807-05-11',null,'M','Son of Princess Carolina of Orange-Nassau; remained unmarried. Dutch dynastic connection through his mother.'],
['pt_maria_ana','PT','Infanta Maria Ana of Braganza','1736-10-07','1813-05-16',null,'F','Daughter of Joseph I of Portugal; unmarried patron of the arts and convent education. Alternative-history diplomatic candidate.'],
['gb_chudleigh','GB','Elizabeth Chudleigh, Countess of Bristol','1721-03-08','1788-08-26',null,'F','British courtier and controversial aristocrat; her lawful husband Augustus Hervey died in 1779. Alternative-history remarriage candidate.'],
['nl_luise_nassau','NL','Princess Wilhelmine Luise of Nassau-Weilburg','1765-09-28','1837-10-10','1786-01-09','F','Born in The Hague; daughter of Princess Carolina of Orange-Nassau, later married Heinrich XIII of Reuss.'],
['ot_esma','OT','Esma Sultan','1726-03-14','1788-08-13',null,'F','Ottoman dynasty; daughter of Ahmed III and widow of Grand Vizier Muhsinzade Mehmed Pasha since 1774. Alternative-history remarriage candidate.'],
['pr_elisabeth_christine','PR','Elisabeth Christine of Brunswick','1746-11-08','1840-02-18',null,'F','Former crown princess of Prussia; her marriage to Frederick William was dissolved in 1769. Alternative-history remarriage candidate.'],
['pr_friederike_luise','PR','Princess Friederike Luise of Prussia','1714-08-29','1784-02-04',null,'F','House of Hohenzollern; sister of Frederick the Great and widowed Margravine of Brandenburg-Ansbach since 1757.'],
['ru_yusupov','RU','Prince Nikolai Borisovich Yusupov','1750-10-26','1831-07-15','1793-01-01','M','House of Yusupov; Russian nobleman, diplomat and art collector who served Catherine II.'],
['pr_louis_ferdinand','PR','Prince Louis Ferdinand of Prussia','1772-11-18','1806-10-10',null,'M','House of Hohenzollern; nephew of Frederick the Great, military officer and composer.'],
['pl_potocki','PL','Jan Potocki','1761-03-08','1815-12-23','1783-01-01','M','Polish aristocrat, traveler, historian and writer; member of the Potocki family.'],
['pr_louise','PR','Princess Louise of Prussia','1770-05-24','1836-12-07','1796-03-17','F','House of Hohenzollern; daughter of Prince Augustus Ferdinand of Prussia.'],
['gb_elizabeth','GB','Princess Elizabeth','1770-05-22','1840-01-10','1818-04-07','F','House of Hanover; daughter of George III, later Landgravine of Hesse-Homburg.'],
['fr_louise_adelaide','FR','Princess Louise Adélaïde of Bourbon','1757-10-05','1824-03-10','1786-01-01','F','House of Bourbon-Condé; daughter of Louis Joseph, Prince of Condé; later entered religious life.'],
['gb_william','GB','Prince William Henry','1765-08-21','1837-06-20','1818-07-11','M','House of Hanover; naval officer and future King William IV.'],
['gb_edward','GB','Prince Edward Augustus','1767-11-02','1820-01-23','1818-05-29','M','House of Hanover; future Duke of Kent and father of Queen Victoria.'],
['gb_ernest','GB','Prince Ernest Augustus','1771-06-05','1851-11-18','1815-05-29','M','House of Hanover; future King of Hanover.'],
['at_elisabeth','AT','Archduchess Elisabeth of Austria','1743-08-13','1808-09-22',null,'F','House of Habsburg-Lorraine; daughter of Maria Theresa, later abbess at Innsbruck.'],
['pl_czartoryski','PL','Adam Jerzy Czartoryski','1770-01-14','1861-07-15','1817-09-25','M','House of Czartoryski; Polish prince and future statesman.'],
['es_antonio','ES','Infante Antonio Pascual','1755-12-31','1817-04-20','1795-08-25','M','House of Bourbon; son of Charles III and brother of Charles IV.'],
['pt_maria','PT','Infanta Mariana Vitória','1768-12-15','1788-11-02','1785-04-12','F','House of Braganza; daughter of Maria I, later married Infante Gabriel of Spain.'],
['es_gabriel','ES','Infante Gabriel of Spain','1752-05-12','1788-11-23','1785-04-12','M','House of Bourbon; son of Charles III, known for his scholarly interests.'],

['gb_george','GB','George, Prince of Wales','1762-08-12','1830-06-26','1785-12-15','M','House of Hanover; eldest son of George III, later George IV.'],
['gb_frederick','GB','Prince Frederick, Duke of York','1763-08-16','1827-01-05','1791-09-29','M','House of Hanover; second son of George III and future commander-in-chief.'],
['pr_frederica','PR','Princess Frederica Charlotte of Prussia','1767-05-07','1820-08-06','1791-09-29','F','House of Hohenzollern; daughter of Frederick William II, later Duchess of York.'],
['sw_sophia','SW','Princess Sophia Albertina of Sweden','1753-10-08','1829-03-17',null,'F','House of Holstein-Gottorp; sister of Gustav III and later abbess of Quedlinburg.'],
['it_victor','IT','Victor Emmanuel, Duke of Aosta','1759-07-24','1824-01-10','1789-04-21','M','House of Savoy; son of Victor Amadeus III, later King of Sardinia.'],
['it_maria','IT','Maria Carolina of Savoy','1764-01-17','1782-12-28','1781-10-24','F','House of Savoy; daughter of Victor Amadeus III, later Electoral Princess of Saxony.'],

['gb_charlotte','GB','Charlotte, Princess Royal','1766-09-29','1828-10-05','1797-05-18','F','House of Hanover; eldest daughter of George III and Queen Charlotte.'],
['gb_augustus','GB','Prince Augustus Frederick','1773-01-27','1843-04-21','1793-04-04','M','House of Hanover; sixth son of George III, later Duke of Sussex.'],
['fr_elisabeth','FR','Madame Élisabeth','1764-05-03','1794-05-10',null,'F','House of Bourbon; younger sister of Louis XVI.'],
['pr_ludwig','PR','Prince Louis Charles of Prussia','1773-11-05','1796-12-28','1793-12-26','M','House of Hohenzollern; son of Frederick William II.'],
['at_theresa','AT','Maria Theresa of Austria','1767-01-14','1827-11-07','1787-09-08','F','House of Habsburg-Lorraine; daughter of Leopold II, later Queen of Saxony.'],
['ru_alexander','RU','Grand Duke Alexander Pavlovich','1777-12-23','1825-12-01','1793-10-09','M','House of Romanov; grandson of Catherine II, later Emperor Alexander I.'],
['es_carlota','ES','Infanta Carlota Joaquina','1775-04-25','1830-01-07','1785-05-08','F','Spanish Bourbons; daughter of the future Charles IV.'],
['sw_gustav','SW','Crown Prince Gustav Adolf','1778-11-01','1837-02-07','1797-10-31','M','House of Holstein-Gottorp; son of Gustav III, later Gustav IV Adolf.'],
['nl_william','NL','William Frederick of Orange','1772-08-24','1843-12-12','1791-10-01','M','House of Orange-Nassau; son of Stadtholder William V, later King William I.'],
['pt_joao','PT','Infante João','1767-05-13','1826-03-10','1785-05-08','M','House of Braganza; son of Maria I, later King João VI.']
];
function marriageAcceptanceChance(nation,t,report=economyReport(t),prestige=nationalPrestige(t,report)){const standing=relation(nation,t);const sharedEnemies=nations.filter(e=>e!==nation&&e!==t&&nationWars(nation,e)&&nationWars(t,e)).length;const score=standing+(allied(nation,t)?12:0)+(prestige-50)*.25+(report.morale-60)*.15+Math.min(8,Math.max(0,report.netIncome))+(reliability(t)-50)*.3+Math.min(12,sharedEnemies*6);const influence=currentOfficeModifier(game,'foreign_affairs',nation,dateLabel(),characterProfilesById);const acceptanceChance=Math.max(.02,Math.min(.95,1/(1+Math.exp(-(score-65)/12))+influence));return acceptanceChance;}
function royalRoster(){return [...ROYAL_CANDIDATES,...(game.royalReserves||[])];}
function royalUnreserved(c){return royalEligible(c)&&!(game.marriageOffers||[]).some(o=>o.spouses?.includes(c[0]));}
function reconcileRoyalReserves(){game.royalReserves??=[];const year=Number(dateLabel().slice(0,4));for(const nation of playableNations){if(game.eliminated?.includes(nation)||(game.marriages||[]).filter(m=>!m.ended&&(m.from===nation||m.to===nation)).length>=3)continue;for(const sex of ['M','F']){if(royalRoster().some(c=>c[1]===nation&&c[6]===sex&&royalUnreserved(c)))continue;const serial=game.royalReserves.filter(c=>c[1]===nation&&c[6]===sex).length+1;const name=(sex==='M'?'Count':'Countess')+' of the '+NAMES[nation]+' Court '+serial;game.royalReserves.push(['royal_reserve_'+nation+'_'+sex+'_'+serial,nation,name,(year-24)+'-01-01',(year+42)+'-01-01',null,sex,'Fictional alternate-history noble from the national court, introduced to maintain dynastic diplomacy when historical candidates are unavailable.']);dirty();}}}
function royalEligible(c){if(game.eliminated?.includes(c[1]))return false;const date=dateLabel(),adult=String(Number(c[3].slice(0,4))+16)+c[3].slice(4);return date>=adult&&(!c[8]||date>=c[8])&&date<c[4]&&(!c[5]||date<c[5])&&!(game.marriages||[]).some(m=>m.spouses?.includes(c[0])&&!m.ended);}
const MAX_ACTIVE_COMMANDERS=3;
function activeCommanders(nation){return Object.values(game.commanders||{}).filter(l=>l.nation===nation&&['available','assigned'].includes(l.status)&&!commanderExit(l.id));}
function reconcileCommanders(){
 game.commanderAnnouncements??={};
 for(const leader of Object.values(game.commanders||{})){if(leader.id.startsWith('reserve_')&&!leader.retireYear)leader.retireYear=Number(dateLabel().slice(0,4))+25;}
 for(const [nation,roster] of Object.entries(HISTORICAL_COMMANDERS)){
 if(game.eliminated?.includes(nation))continue;
 for(const [id,name,year] of roster){if(year<=1780||!commanderEligible(id,year)||game.commanderAnnouncements[id])continue;game.commanderAnnouncements[id]=true;event(name+' is now eligible for recruitment by '+NAMES[nation]+'.',{gazettePerson:{id,name}});}
 }
 for(const leader of Object.values(game.commanders||{})){
 if(['available','assigned','relieved'].includes(leader.status)&&commanderExit(leader.id)){
 const exit=commanderExit(leader.id);
 const formation=game.armies[leader.army]||game.fleets?.[leader.army]||Object.values(game.fleets||{}).flatMap(cargoUnits).find(a=>a?.id===leader.army);
 if(formation?.commander===leader.id)delete formation.commander;
 leader.status=exit.status;leader.army=null;if(exit.status==='deceased')recordCharacterMemorial(leader.id,leader.name,leader.nation,'commander',commanderProfilesById.get(leader.id)?.birth||null,'Historical service exit reached; cause not recorded',leader);event(leader.name+(exit.status==='retired'?' has retired':' has died')+'; their command is now vacant.',{gazettePerson:{id:leader.id,name:leader.name}});continue;
 }
 if(leader.status==='available'){const controller=game.provinces[leader.location]?.controller;if(controller&&controller!==leader.nation&&nationWars(leader.nation,controller)){leader.status='captured';leader.capturedBy=controller;delete leader.travel;event(leader.name+' was captured by '+NAMES[controller]+' after the loss of '+(BYID.get(leader.location)?.name||leader.location)+'.');dirty();}continue;}
 if(leader.status!=='assigned')continue;
 const formation=game.armies[leader.army]||game.fleets?.[leader.army]||Object.values(game.fleets||{}).flatMap(cargoUnits).find(a=>a?.id===leader.army);
 if(formation){leader.location=formation.location;continue;}
 leader.status='killed';leader.army=null;recordCharacterMemorial(leader.id,leader.name,leader.nation,'commander',commanderProfilesById.get(leader.id)?.birth||null,'Lost with assigned formation; specific cause not recorded',leader);event(leader.name+' was lost with their formation.',{gazettePerson:{id:leader.id,name:leader.name}});
 }
 for(const nation of playableNations){if(game.eliminated?.includes(nation)||activeCommanders(nation).length)continue;const location=Object.keys(game.provinces).find(id=>game.provinces[id].controller===nation);if(!location)continue;game.commanders??={};const roster=HISTORICAL_COMMANDERS[nation]||[];const year=Number(dateLabel().slice(0,4));let candidate=roster.find(([id,name,start])=>commanderEligible(id,start)&&(!game.commanders[id]||game.commanders[id].status==='relieved'));if(!candidate){let serial=1;while(game.commanders['reserve_'+nation+'_'+serial])serial++;candidate=['reserve_'+nation+'_'+serial,'Reserve Staff Officer '+serial,year,'defense',.05];}if(candidate){const [id,name,start,specialty,bonus]=candidate;game.commanders[id]={id,name,nation,specialty,bonus,location,army:null,status:'available',...(id.startsWith('reserve_')?{retireYear:year+25}:{})};event(name+' has assumed emergency command for '+NAMES[nation]+'.');}}
}
// Bonuses belong only to the single active formation the commander actually leads.
// A flagship uses hull, not troop count, and its admiral remains aboard while sailing.
function commanderSafeProvince(nation,id){
 const owner=game.provinces[id]?.controller;
 return !!owner&&(owner===nation||(!nationWars(nation,owner)&&passage(nation,owner)))&&!Object.values(game.armies).some(a=>a.location===id&&a.troops>0&&nationWars(nation,a.nation));
}
function localCommanderArmy(l,preferred){
 if(!l||l.status!=='available'||l.army||l.travel||commanderExit(l.id)||game.provinces[l.location]?.controller!==l.nation||!commanderSafeProvince(l.nation,l.location))return null;
 const candidates=Object.values(game.armies).filter(a=>a.nation===l.nation&&a.location===l.location&&a.status==='stationed'&&!a.route?.length&&a.troops>0&&!a.commander&&!(a.transferUntil>Date.now())&&!Object.values(game.commanders||{}).some(c=>c.status==='assigned'&&c.army===a.id));
 return preferred?candidates.find(a=>a.id===preferred)||null:candidates.sort((a,b)=>b.troops-a.troops||a.id.localeCompare(b.id))[0]||null;
}
function attachLocalCommander(l,preferred){
 const a=localCommanderArmy(l,preferred);if(!a)return false;
 l.army=a.id;l.location=a.location;l.status='assigned';a.commander=l.id;l.recordedCommands=(l.recordedCommands||0)+1;event(l.name+' assigned to '+NAMES[l.nation]+' formation.');dirty();return true;
}
function attachedCommander(a){
 const l=game.commanders?.[a?.commander];if(!l||l.status!=='assigned'||l.army!==a.id||l.nation!==a.nation||l.travel||commanderExit(l.id))return null;
 if(a.shipType?!(SHIPS[a.shipType]&&(a.hp??SHIPS[a.shipType].hp)>0):!(a.troops>0))return null;
 return l;
}
function attachedCombatMultiplier(a,context){return commanderCombatMultiplier(attachedCommander(a),a.unitType||(a.shipType?'naval':'infantry'),context);}
// Veteran experience is an average completed-battle equivalent per troop; ships and leaders are indivisible.
// Missing or malformed legacy values start at zero. Fractional land averages conserve experience through splits and transfers.
function experienceOf(a){return Number.isFinite(a?.battleExperience)?Math.min(6,Math.max(0,a.battleExperience)):0;}
function experienceBonus(a){const xp=experienceOf(a);return xp>=6?.10:xp>=3?.06:xp>=1?.03:0;}
function veteranMultiplier(a){return 1+Math.min(.15,experienceBonus(a)+experienceBonus(attachedCommander(a)));}
function blendExperience(a,other,amount=other.troops){const value=(experienceOf(a)*a.troops+experienceOf(other)*amount)/(a.troops+amount);if(value>0)a.battleExperience=value;else delete a.battleExperience;}
function recordExperienceParticipation(a,participants){
 if(!a||(a.shipType?!(SHIPS[a.shipType]&&(a.hp??SHIPS[a.shipType].hp)>0):!(a.troops>0)))return;
 participants[a.id]??=[];const l=attachedCommander(a);if(l&&!participants[a.id].includes(l.id))participants[a.id].push(l.id);
}
function awardCompletedBattle(participants,units=game.armies){
 const leaders=new Set();
 for(const [id,commanders] of Object.entries(participants||{})){
  const a=units[id];if(!a||(a.shipType?(a.hp??SHIPS[a.shipType]?.hp??0)<=0:a.troops<=0))continue;
  a.battleExperience=Math.min(6,experienceOf(a)+1);
  const l=attachedCommander(a);if(l&&commanders.includes(l.id)&&!leaders.has(l.id)){leaders.add(l.id);l.completedBattleCount=(Number.isSafeInteger(l.completedBattleCount)&&l.completedBattleCount>=0?l.completedBattleCount:Math.floor(experienceOf(l)))+1;l.battleExperience=Math.min(6,experienceOf(l)+1);}
  dirty();
 }
}
// Naval combat runs repeated volleys. A ship earns at most once per continuous contact episode,
// after two damaging exchanges (or a conclusive sinking) and after all hostile contacts are gone
// for one simulated day. Contacts are kept private, persisted, and never exposed in viewer state.
function recordNavalExperience(engagements,now){
 if(!engagements.length)return;
 game.veteranNavalContacts??={};const touched=new Set();
 for(const [f,e] of engagements){for(const [a,b] of [[f,e],[e,f]]){
  if(!a||!b)continue;const v=game.veteranNavalContacts[a.id]??={opponents:[],volleys:0,commanders:[],clearSince:null};
  if(!v.opponents.includes(b.id))v.opponents.push(b.id);v.clearSince=null;
  if(!touched.has(a.id)){v.volleys=Math.min(2,v.volleys+1);touched.add(a.id);}
  const l=attachedCommander(a);if(l&&!v.commanders.includes(l.id))v.commanders.push(l.id);
 }}
}
function settleNavalExperience(now,sunk=new Set()){
 const episodes=game.veteranNavalContacts||{},fleets=game.fleets||{};
 for(const [id,v] of Object.entries(episodes)){
  const a=fleets[id];if(!a||(a.hp??SHIPS[a.shipType]?.hp??0)<=0){delete episodes[id];dirty();continue;}
  if(v.opponents.some(other=>sunk.has(other))){v.conclusive=true;dirty();}const position=fleetPosition(a,now),enemies=Object.values(fleets).filter(b=>b.id!==id&&SHIPS[b.shipType]&&nationWars(a.nation,b.nation)&&!allied(a.nation,b.nation)&&positionInRange(position,fleetPosition(b,now),Math.max(FIRE_RANGES.naval[a.shipType],FIRE_RANGES.naval[b.shipType])));
  if(enemies.length){if(v.clearSince!=null){v.clearSince=null;dirty();}continue;}
  const conclusive=v.conclusive===true;if(v.clearSince==null){v.clearSince=game.elapsedDays;dirty();}
  if(!conclusive&&game.elapsedDays-v.clearSince<1)continue;
  if(v.volleys>=2||conclusive)awardCompletedBattle({[id]:v.commanders},fleets);
  delete episodes[id];dirty();
 }
}
function formationBonus(a,context){
 const type=a.unitType||(a.shipType?'naval':'infantry');
 const traits=NATIONAL_TRAITS[a.nation]||{};
 return veteranMultiplier(a)*(a.transferUntil>Date.now()?.75:1)*attachedCombatMultiplier(a,context)*(traits[type]||1)*(context==='defense'&&type!=='defense'?(traits.defense||1):1);
}
const NATIONAL_TRAITS={GB:{naval:1.15,landSupply:.95},FR:{artillery:1.10,treasury:.95},PR:{infantry:1.15,recruitment:.90},AT:{defense:1.10,march:.95},RU:{recruitment:1.15,march:.90},ES:{naval:1.08,treasury:.95},OT:{cavalry:1.10,artillery:.95},SW:{infantry:1.10,recruitment:.90},PL:{cavalry:1.15,treasury:.95},NL:{trade:1.15,recruitment:.90},PT:{trade:1.10,recruitment:.90},IT:{defense:1.08,recruitment:.95},DK:{}};

const fresh=()=>{const state={version:1,mapRevision:WORLD.mapRevision,revision:0,serverTime:Date.now(),elapsedDays:0,gazetteRosterDate:'1780-01-01',provinces:Object.fromEntries(WORLD.regions.map(p=>[p.id,{owner:p.owner,controller:p.owner,industry:0,fort:0,unrest:2}])),players:{},armies:Object.fromEntries(playableNations.map(t=>[t+'_1',{id:t+'_1',nation:t,location:CAPITALS[t],troops:t==='GB'?24:t==='RU'?42:32,morale:100,route:[],arriveAt:0,departAt:0,origin:null,status:'stationed'}])),treasury:Object.fromEntries(playableNations.map(t=>[t,140])),queues:[],wars:[],log:[{message:'1780 · European campaign opened.',at:Date.now()}]};initializeMinorPolities(state);initializeDenmarkNorway(state,WORLD);return state;};
const REDIS_URL=process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN=process.env.UPSTASH_REDIS_REST_TOKEN;
const SAVE_KEY=process.env.CAMPAIGN_SAVE_KEY||'century:campaign:v1';
let remotePending=null,remoteRevision=-1;
async function redis(command){const res=await fetch(REDIS_URL,{method:'POST',headers:{Authorization:'Bearer '+REDIS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(command),signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error('Remote storage HTTP '+res.status);const data=await res.json();if(data.error)throw Error('Remote storage command failed');return data.result;}
async function remoteSave(){if(!REDIS_URL||remotePending||remoteRevision===game.revision)return;const revision=game.revision;const snapshot=JSON.stringify(game);remotePending=redis(['SET',SAVE_KEY,snapshot]).then(()=>{remoteRevision=revision}).catch(()=>{console.error('Remote campaign save failed; will retry')}).finally(()=>{remotePending=null});await remotePending;}
let game;
try{game=JSON.parse(fs.readFileSync(DATA,'utf8'));if(game.version!==1)throw Error('save format mismatch');}
catch(e){game=fresh();}
// Resume from server clock, not browser wall clock. Catch-up takes place on server ticks.
let lastTick=Date.now(),saveDirty=true,lastSaved=0;
const listeners=new Set();
function dirty(){game.revision++;saveDirty=true}
const {initializeGazette,recordGazette}=require('./gazette.cjs');
const gazetteHistoricalReferences=require('./data/gazette-historical-references.json');
function event(message,details={}){const at=Date.now();initializeGazette(game,NAMES);const e={at,message,...details};game.log.unshift(e);game.log=game.log.slice(0,40);recordGazette(game,{...e,campaignDay:details.campaignDay??Math.floor(game.elapsedDays)},NAMES);
 // National briefing is a bounded journal of confirmed events, never inferred from movement previews.
 const kind=details.report||(details.military?'battle':null);
 const recipients=[...new Set(details.nations||[])].filter(n=>nations.includes(n));
 if(kind&&recipients.length){game.reportSeq=(game.reportSeq||0)+1;game.nationalReports??={};for(const n of recipients){const list=game.nationalReports[n]??=[];list.push({seq:game.reportSeq,at,date:dateLabel(),kind,message});if(list.length>120)list.splice(0,list.length-120);}}
 dirty()}
function save(){if(!saveDirty)return;fs.mkdirSync(path.dirname(DATA),{recursive:true});const temp=DATA+'.tmp';fs.writeFileSync(temp,JSON.stringify(game));fs.renameSync(temp,DATA);saveDirty=false;lastSaved=Date.now()}
// Explicit port-to-port maritime lanes; separate from land pathfinding.
const SEA_LANES=[["plymouth","nantes"],["bristol","dublin"],["naples","palermo"],["marseille","palermo"],["stettin","stockholm"],["stockholm","helsinki"],["gothenburg","copenhagen"],["stettin","copenhagen"],["izmir","salonika"],["constantinople","izmir"],["london","amsterdam"],["london","plymouth"],["plymouth","dublin"],["plymouth","lisbon"],["amsterdam","copenhagen"],["copenhagen","stockholm"],["copenhagen","oslo"],["lisbon","barcelona"],["barcelona","marseille"],["marseille","naples"],["naples","venice"],["naples","constantinople"],["plymouth","bordeaux"],["bordeaux","bilbao"],["bilbao","porto"],["porto","lisbon"],["lisbon","seville"],["seville","valencia"],["valencia","barcelona"],["nantes","bordeaux"],["plymouth","rouen"],["rouen","london"],["london","norwich"],["norwich","edinburgh"],["edinburgh","oslo"],["dublin","glasgow"],["amsterdam","rotterdam"],["rotterdam","london"],["oslo","gothenburg"],["copenhagen","koenigsberg"],["stettin","koenigsberg"],["koenigsberg","helsinki"],["helsinki","st_petersburg"],["stockholm","st_petersburg"],["naples","salonika"],["salonika","constantinople"],["palermo","izmir"],["gothenburg","edinburgh"],["gothenburg","amsterdam"],["stockholm","koenigsberg"],["helsinki","stettin"],["amsterdam","bordeaux"],["amsterdam","lisbon"],["amsterdam","koenigsberg"],["glasgow","plymouth"],["dublin","lisbon"],["rotterdam","rouen"],["plymouth","porto"],["edinburgh","rotterdam"],["palermo","salonika"],["st_petersburg","koenigsberg"],["stockholm","gothenburg"],["valencia","palermo"],["marseille","valencia"],["izmir","naples"],["venice","salonika"],["algiers","barcelona"],["algiers","marseille"],["algiers","tunis"],["palermo","tunis"],["tripoli","tunis"],["palermo","tripoli"],["izmir","tripoli"],["varna","sinop"],["sinop","taganrog"],["varna","taganrog"],["constantinople","varna"],["lisbon","rabat"],["rabat","seville"],["algiers","rabat"],["palermo","valletta"],["tunis","valletta"],["tripoli","valletta"],["ajaccio","marseille"],["ajaccio","naples"],["ajaccio","cagliari"],["cagliari","palermo"],["cagliari","tunis"],["cork","plymouth"],["cork","lisbon"],["ragusa","venice"],["mahon","barcelona"],["mahon","marseille"],["mahon","algiers"],["candia","izmir"],["candia","naples"],["larnaca","candia"],["larnaca","izmir"],["bergen","torshavn"],["hafnarfjordur","torshavn"],["copenhagen","torshavn"],["aarhus","copenhagen"],["aalborg","aarhus"],["bergen","oslo"],["bergen","trondheim"],["abo","stockholm"],["copenhagen","malmo"],["copenhagen","hafnarfjordur"],["bergen","hafnarfjordur"],["hafnarfjordur","plymouth"],["cork","hafnarfjordur"],["edinburgh","torshavn"],["bergen","edinburgh"],["aalborg","gothenburg"],["malmo","stockholm"],["bordeaux","cork"],["bilbao","cork"],["bordeaux","rabat"],["porto","rabat"],["torshavn","trondheim"],["abo","helsinki"],["naples","ragusa"],["constantinople","sinop"],["bristol","plymouth"]].filter(pair=>pair.every(id=>BYID.has(id)));
const PORTS=new Set(SEA_LANES.flat());
const FIRE_RANGES={naval:{transport:45,frigate:68,line:90},artillery:[60,90,120]};
function positionInRange(a,b,range){return !!(a&&b&&Math.hypot(a.x-b.x,a.y-b.y)<=range);}
function inFireRange(from,to,range){const a=landAccessPoint(from),b=landAccessPoint(to);return !!(a&&b&&Math.hypot(a.x-b.x,a.y-b.y)<=range);}
function artilleryRange(a){return FIRE_RANGES.artillery[(a.unitLevel||1)-1]||60;}
const seaGeometryCache=new Map(),waterGrid=new Map();
const coastPolygons=WORLD.landPath.split('M').filter(Boolean).map(v=>[...v.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(m=>({x:Number(m[1]),y:Number(m[2])})));
function onLand(x,y){let winding=0;for(const poly of coastPolygons)for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[j],b=poly[i],cross=(b.x-a.x)*(y-a.y)-(x-a.x)*(b.y-a.y);if(a.y<=y&&b.y>y&&cross>0)winding++;if(a.y>y&&b.y<=y&&cross<0)winding--;}return winding!==0;}
function seaGeometry(from,to){const pair=[from,to].sort().join(':');const historical=atlasRouteRecord('sea',pair,atlasCampaignYear());if(historical){return from===historical.from?historical.points:[...historical.points].reverse();}const key=from+'>'+to;if(seaGeometryCache.has(key))return seaGeometryCache.get(key);const a=BYID.get(from),b=BYID.get(to),W=125,H=77,step=12;if(!a||!b)return [];const wet=(x,y)=>{const k=y*W+x;if(!waterGrid.has(k))waterGrid.set(k,!onLand(x*step+6,y*step+6));return waterGrid.get(k);};const nearest=p=>{let best=null,d=Infinity;for(let y=Math.max(0,Math.floor(p.y/step)-20);y<Math.min(H,Math.floor(p.y/step)+21);y++)for(let x=Math.max(0,Math.floor(p.x/step)-20);x<Math.min(W,Math.floor(p.x/step)+21);x++){const n=Math.hypot(x*step+6-p.x,y*step+6-p.y);if(n<d&&wet(x,y)){best=y*W+x;d=n;}}return best;};const start=nearest(a),end=nearest(b);if(start===null||end===null)return [];const q=[start],prev=new Map([[start,-1]]);for(let i=0;i<q.length&&!prev.has(end);i++){const k=q[i],x=k%W,y=Math.floor(k/W);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,n=ny*W+nx;if(nx<0||ny<0||nx>=W||ny>=H||prev.has(n)||!wet(nx,ny))continue;prev.set(n,k);q.push(n);}}const route=[];if(prev.has(end))for(let k=end;k!==-1;k=prev.get(k))route.unshift({x:(k%W)*step+6,y:Math.floor(k/W)*step+6});const clear=(p,q)=>{const n=Math.ceil(Math.hypot(q.x-p.x,q.y-p.y)/3);for(let i=0;i<=n;i++){const t=i/Math.max(1,n);if(onLand(p.x+(q.x-p.x)*t,p.y+(q.y-p.y)*t))return false;}return true;};const smooth=[];for(let i=0;i<route.length;){smooth.push(route[i]);if(i===route.length-1)break;let j=route.length-1;while(j>i+1&&!clear(route[i],route[j]))j--;i=j;}seaGeometryCache.set(key,smooth);seaGeometryCache.set(to+'>'+from,[...smooth].reverse());return smooth;}
function seaDistance(from,to){const a=BYID.get(from),b=BYID.get(to);return Math.max(30,Math.hypot(a.x-b.x,a.y-b.y));}
function seaLegTime(from,to,speed=1){return Math.max(1000,30000*REALTIME_SCALE*seaDistance(from,to)/120/speed);}
function seaRoute(origin,destination,allowed=()=>true){if(!PORTS.has(origin)||!PORTS.has(destination))return null;const dist=new Map([[origin,0]]),routes=new Map([[origin,[]]]),pending=new Set(PORTS);while(pending.size){const id=[...pending].sort((a,b)=>(dist.get(a)??Infinity)-(dist.get(b)??Infinity))[0];if(!dist.has(id))break;pending.delete(id);if(id===destination)return routes.get(id);for(const pair of SEA_LANES){if(!pair.includes(id))continue;const next=pair.find(p=>p!==id);if(!pending.has(next)||!allowed(next))continue;const cost=dist.get(id)+seaDistance(id,next);if(cost<(dist.get(next)??Infinity)){dist.set(next,cost);routes.set(next,[...routes.get(id),next]);}}}return null;}
function initialNavalRoute(origin,destination,waypoints){
 if(waypoints==null)return seaRoute(origin,destination);
 if(!Array.isArray(waypoints)||waypoints.length>8||waypoints.some(id=>typeof id!=='string'||!PORTS.has(id)))return null;
 if(!waypoints.length)return seaRoute(origin,destination);
 let at=origin;const route=[];for(const stop of [...waypoints,destination]){if(at===stop||!PORTS.has(stop))return null;const leg=seaRoute(at,stop);if(!leg?.length||route.length+leg.length>24)return null;route.push(...leg);at=stop;}return route;
}
function shortestRoute(origin,destination,allowed=()=>true){
 if(!BYID.has(origin)||!BYID.has(destination))return null;
 if(origin===destination)return [];
 const parents=new Map([[origin,null]]),queue=[origin];
 for(let i=0;i<queue.length;i++){
  const p=BYID.get(queue[i]);for(const n of landTravelNeighbors(p.id)){if(!BYID.has(n)||parents.has(n)||!allowed(n))continue;parents.set(n,p.id);queue.push(n);if(n===destination){const result=[];let cur=n;while(cur!==origin){result.unshift(cur);cur=parents.get(cur)}return result;}}}
 return null;
}
function landRouteFailure(from,to){return shortestRoute(from,to)?'No permitted land route. Request passage or choose another destination.':'No continuous overland route. Naval transport is required.';}
function humanLandMarchPlan(nation,from,to,attack=false,via){const owner=id=>game.provinces[id]?.controller,friendly=id=>owner(id)===nation||passage(nation,owner(id)),neutral=id=>!!owner(id)&&!friendly(id)&&!nationWars(nation,owner(id))&&!allied(nation,owner(id))&&!protectedTreaty(nation,owner(id)),war=id=>!!owner(id)&&nationWars(nation,owner(id))&&!allied(nation,owner(id))&&!protectedTreaty(nation,owner(id));if(!BYID.has(from)||!BYID.has(to)||!owner(to))return {route:null,neutralLegs:[],reason:'Select a valid destination province.'};if(via!==undefined&&(!Array.isArray(via)||via.length>8||via.some(id=>typeof id!=='string'||!BYID.has(id))))return {route:null,neutralLegs:[],reason:'Choose no more than eight valid waypoints.'};const stops=[...(via||[]),to],targets=new Set(stops.filter(neutral).map(owner)),preferred=id=>friendly(id)||war(id)||neutral(id)&&targets.has(owner(id)),any=id=>friendly(id)||war(id)||neutral(id);let at=from,route=[];for(const dest of stops){if(dest===at)continue;const fallback=attack&&(via!==undefined||!friendly(dest));const segment=shortestRoute(at,dest,friendly)||(fallback?shortestRoute(at,dest,preferred)||shortestRoute(at,dest,any):null);if(!segment?.length)return {route:null,neutralLegs:[],reason:landRouteFailure(at,dest)};route.push(...segment);at=dest;}if(route.length>24)return {route:null,neutralLegs:[],reason:'Route exceeds 24 provinces.'};return {route,neutralLegs:route.filter(neutral).map(province=>({province,owner:owner(province)}))};}
// A new dedicated order cannot fall through to legacy BFS on an older server.
// Validate the exact preview against independently observed current geography/roads.
function validatedFastestDomesticMarch(nation,army,to,msg){
 const stale=()=>{throw Error('Fastest domestic route changed or is unavailable. Review the map route again.');};
 if(!army||army.nation!==nation||army.status!=='stationed'||army.route?.length||army.pausedAt||army.shipType||army.troops<=0||army.fieldRetreat||army.routedWithdrawal||army.targetPursuit||army.battleJoin||army.allyDefenseSupport||army.bombardTarget||army.supportTarget||army.forcedPace||army.transferUntil>Date.now()||msg.attack||msg.waypoints!==undefined||msg.warConsent!==undefined||msg.mergeOnArrival||msg.armies!==undefined)stale();
 const assignment=provinceArmyAssignments(game.armies,true),key=assignment.get(army.id);
 if(key&&[...assignment].some(([id,k])=>id!==army.id&&k===key&&game.armies[id]?.nation===nation))stale();
 const own=id=>game.provinces[id]?.controller===nation,visible=formationVisibility(nation);
 if(!own(army.location)||!own(to))stale();
 // A foreign passage corridor, even if legal, retains the legacy route. The optimization
 // never changes a diplomatic tier or plans an attack using unseen tactical information.
 const legacy=humanLandMarchPlan(nation,army.location,to,false);
 if(!legacy.route?.length||legacy.route.some(id=>!own(id)))stale();
 if(Object.values(game.armies).some(a=>a.nation!==nation&&nationWars(nation,a.nation)&&visible.has(physicallyVisitedJunction(a))&&observedArmy(a,nation,Date.now()).location===to))stale();
 const planned=fastestDomesticRoute(WORLD.regions,game.provinces,visible,nation,army.location,to,REALTIME_SCALE,24,legacy.route),submitted=msg.domesticPlan;
 if(!planned||planned.costMs>=planned.legacyCostMs||!submitted||submitted.version!==1||submitted.worldVersion!==WORLD_VERSION||submitted.origin!==army.location||!Array.isArray(submitted.route)||submitted.route.length>24||!sameMarchRoute(submitted.route,planned.route)||submitted.costMs!==planned.costMs)stale();
 return {route:planned.route,neutralLegs:[]};
}
function legTime(from,to){const area=BYID.get(to);const dx=area.x-BYID.get(from).x,dy=area.y-BYID.get(from).y;
 return Math.max(.15,Math.round(([from,to].sort().join(':')==='helsinki:stockholm'?60:Math.max(7,Math.min(30,Math.hypot(dx,dy)*.10+4)))*(area.terrain==='hills'?1.22:area.terrain==='forest'?1.17:1)*REALTIME_SCALE*100)/100);}
function travelTime(from,route){let t=0,p=from;for(const dest of route){t+=legTime(p,dest);p=dest;}return t;}
function dateLabel(){const date=new Date(Date.UTC(1780,0,1)+Math.floor(game.elapsedDays)*86400000);return date.toISOString().slice(0,10)}
function nationWars(a,b){return a!==b&&game.wars.some(w=>w.includes(a)&&w.includes(b))}
function routedWithdrawalSafe(a,id,now=Date.now()){const owner=game.provinces[id]?.controller;return !!owner&&(owner===a.nation||passage(a.nation,owner))&&!Object.values(game.armies).some(e=>nationWars(a.nation,e.nation)&&formationAtProvince(e,id,now));}
function finishRoutedWithdrawal(a){delete a.forcedPace;delete a.paceBaseSpeed;a.route=[];a.arriveAt=0;a.departAt=0;a.origin=null;a.status='routed';delete a.routedWithdrawal;delete a.courseOrigin;delete a.pausedAt;dirty();}
function retreat(army,province){
 delete army.routedWithdrawal;
 clearTargetPursuit(army);delete army.forcedPace;delete army.supportTarget;delete army.bombardTarget;delete army.mergeOnArrival;delete army.attackAuthorized;clearNeutralMarchConsent(army);const safe=landTravelNeighbors(province).filter(id=>game.provinces[id]?.controller===army.nation&&!Object.values(game.armies).some(a=>a.nation!==army.nation&&!allied(army.nation,a.nation)&&a.location===id&&a.troops>0));
 const destination=safe.includes(army.origin)?army.origin:safe[0];
 army.route=[];delete army.pausedAt;army.arriveAt=0;army.departAt=0;army.origin=null;
 if(!army.troops||!destination){delete game.armies[army.id];event(`${NAMES[army.nation]} army destroyed or surrendered near ${BYID.get(province).name}.`,{military:true,province,nations:[army.nation],art:'surrender'});return;}
 army.location=destination;army.status='routed';delete army.detached;if(!permanentArmy(army))delete army.groupId;delete army.provinceArmyId;event(`${NAMES[army.nation]} army retreated to ${BYID.get(destination).name}.`,{military:true,province,nations:[army.nation],art:'retreat'});
}
function protectedTreaty(a,b){return (game.treaties||[]).some(t=>['non_aggression','trade','passage'].includes(t.type)&&[t.from,t.to].includes(a)&&[t.from,t.to].includes(b));}
function passage(a,b){return a!==b&&!nationWars(a,b)&&((game.protectorates||[]).some(p=>p.overlord===a&&p.subject===b)||(game.treaties||[]).some(t=>t.type==='passage'&&[t.from,t.to].includes(a)&&[t.from,t.to].includes(b)));}
function allied(a,b){return a!==b&&(game.alliances||[]).some(pair=>pair.includes(a)&&pair.includes(b));}
const UNIT_TYPES={infantry:{cost:22,count:12,speed:1,attack:1,defense:1,time:22000},cavalry:{cost:32,count:8,speed:1.65,attack:1.35,defense:.8,time:30000},artillery:{cost:48,count:6,speed:.65,attack:2.1,defense:1.35,time:42000}};
const LAND_TIERS={infantry:[1,1.25,1.55],cavalry:[1,1.3,1.6],artillery:[1,1.4,1.85]};
const unitStats=a=>{const type=UNIT_TYPES[a.unitType]?a.unitType:'infantry',base=UNIT_TYPES[type],level=Math.max(1,Math.min(3,a.unitLevel||1)),power=LAND_TIERS[type][level-1];return {...base,attack:base.attack*power,defense:base.defense*power,cost:Math.ceil(base.cost*(1+.5*(level-1))),time:base.time*(1+.25*(level-1)),speed:base.speed*(type==='cavalry'?1-.1*(level-1):type==='artillery'?1-.08*(level-1):1)};};
function terrainDefense(id){return ({mountains:1.35,hills:1.2,forest:1.15})[BYID.get(id)?.terrain]||1;}
function battleEngagedUnits(b){return Object.values(game.armies).filter(a=>a.location===b.province&&a.status==='engaged'&&a.troops>0);}
function battlePartyInfo(b,units=battleEngagedUnits(b)){
 const assigned=new Set([b.attacker,...(b.attackingAllies||[])]),present=new Set(units.map(a=>a.nation)),attackers=[...assigned].filter(n=>present.has(n));
 const defenders=[...new Set(units.filter(a=>!assigned.has(a.nation)&&[...assigned].some(n=>nationWars(n,a.nation))).map(a=>a.nation))];
 if(defenders.includes(b.defender)){defenders.splice(defenders.indexOf(b.defender),1);defenders.unshift(b.defender);}
 const peaceful=list=>list.every((n,i)=>list.slice(i+1).every(other=>!nationWars(n,other)));
 const compatible=peaceful(attackers)&&peaceful(defenders)&&attackers.every(n=>defenders.every(d=>nationWars(n,d)));
 return {compatible,attackers,defenders,nations:compatible&&attackers.length&&defenders.length?[...attackers,...defenders]:[b.attacker,b.defender]};
}
function battleHostPermits(b,nation=b.attacker){const host=game.provinces[b.province]?.controller;return !!host&&(host===nation||passage(nation,host)||nationWars(nation,host)&&!allied(nation,host)&&!protectedTreaty(nation,host));}
function battleCanContinue(b,units,info=battlePartyInfo(b,units)){return info.compatible&&info.defenders.length>0&&info.attackers.length>0&&info.attackers.every(n=>battleHostPermits(b,n));}
function chooseBattlePrimary(b,info){if(info.compatible&&info.attackers.length&&!info.attackers.includes(b.attacker)){b.attacker=info.attackers[0];b.attackingAllies=info.attackers.slice(1);dirty();}if(info.compatible&&info.defenders.length&&!info.defenders.includes(b.defender)){b.defender=info.defenders[0];dirty();}}
function compatibleBattleRole(b,nation){
 const info=battlePartyInfo(b);if(!info.compatible||!info.attackers.length||!info.defenders.length||!battleHostPermits(b,nation))return '';
 if(info.attackers.includes(nation))return 'attacker';if(info.defenders.includes(nation))return 'defender';
 if(info.attackers.some(n=>allied(nation,n)&&!nationWars(nation,n))&&info.attackers.every(n=>!nationWars(nation,n))&&info.defenders.every(n=>nationWars(nation,n)&&!allied(nation,n)&&!protectedTreaty(nation,n)))return 'attacker';
 if(info.attackers.every(n=>nationWars(nation,n)&&!allied(nation,n)&&!protectedTreaty(nation,n))&&info.defenders.every(n=>!nationWars(nation,n)))return 'defender';
 return '';
}
function canTargetBattleFormation(b,nation,targetNation){const info=battlePartyInfo(b),role=compatibleBattleRole(b,nation);return !!role&&(role==='attacker'?info.defenders:info.attackers).includes(targetNation)&&nationWars(nation,targetNation);}
function battleView(b){const units=battleEngagedUnits(b),info=battlePartyInfo(b,units),{joinId,veteranParticipants,...publicBattle}=b;return {...publicBattle,daysRemaining:Math.max(0,Math.ceil(b.endsDay-game.elapsedDays)),participants:info.nations.map(nation=>({nation,role:(info.compatible?info.attackers.includes(nation):nation===b.attacker)?'attacker':'defender'})),multiPartyUnsupported:!info.compatible,sides:info.nations.map(nation=>{const side=units.filter(a=>a.nation===nation),troops=side.reduce((n,a)=>n+a.troops,0);return {nation,troops,morale:troops?Math.round(side.reduce((n,a)=>n+a.troops*a.morale,0)/troops):0};})};}
function formationAtProvince(a,id,now=Date.now()){return a.location===id&&a.troops>0&&['stationed','routed','marching','engaged'].includes(a.status)&&!a.fieldRetreat&&(a.status!=='marching'||positionInRange(armyPosition(a,now),landAccessPoint(id),12));}
function occupation(army,province,attackers=[army],resolve=false,now=Date.now()){const owner=game.provinces[province].controller;
 if(owner!==army.nation&&!passage(army.nation,owner)&&(protectedTreaty(army.nation,owner)||allied(army.nation,owner))){retreat(army,province);return false;}const defenders=Object.values(game.armies).filter(a=>a.nation!==army.nation&&(nationWars(army.nation,a.nation)||(owner!==army.nation&&a.nation===owner&&!passage(army.nation,owner)))&&formationAtProvince(a,province,now));
  if(defenders.length&&!resolve){
   game.battles??={};
   const existing=game.battles[province];
   if(existing&&!compatibleBattleRole(existing,army.nation)){retreat(army,province);return false;}
   if(existing){const prior=battlePartyInfo(existing);if(compatibleBattleRole(existing,army.nation)==='attacker'&&army.nation!==existing.attacker)existing.attackingAllies=[...new Set([...(existing.attackingAllies||[]),army.nation])];for(const a of attackers){clearTargetPursuit(a);delete a.forcedPace;a.status='engaged';a.route=[];delete a.pausedAt;a.arriveAt=0;a.departAt=0;}const current=battlePartyInfo(existing);if(!prior.nations.includes(army.nation)&&current.compatible&&current.nations.includes(army.nation))event(NAMES[army.nation]+' joined the battle near '+BYID.get(province).name+'.',{military:true,province,nations:current.nations,art:'battle'});dirty();return null;}
   for(const enemy of new Set(defenders.map(a=>a.nation))){if(!nationWars(army.nation,enemy)){game.wars.push([army.nation,enemy]);event(`War declared: ${NAMES[army.nation]} and ${NAMES[enemy]}.`);}}
   const total=[...attackers,...defenders].reduce((n,a)=>n+a.troops,0);
   const duration=total<30?2:total<=100?3:total<=250?4:total<=500?5:7;
   const battle=existing||{province,attacker:army.nation,defender:defenders[0].nation,endsDay:game.elapsedDays+duration,nextRound:game.elapsedDays+1,rounds:0};
   game.battles[province]=battle;
   for(const a of [...attackers,...defenders]){clearTargetPursuit(a);delete a.forcedPace;a.status='engaged';a.route=[];delete a.pausedAt;a.arriveAt=0;a.departAt=0;}
   if(!existing)event('Battle begins near '+BYID.get(province).name+'.',{military:true,province,nations:battlePartyInfo(battle).nations,art:'battle'});
   dirty();return null;
  }
  if(defenders.length){const support=Object.values(game.armies).filter(a=>a.nation===army.nation&&a.unitType==='artillery'&&a.status==='stationed'&&a.morale>=50&&a.troops>=3&&a.supportTarget===province&&inFireRange(a.location,province,artilleryRange(a))&&!attackers.includes(a));for(const gun of support){try{order({nation:army.nation},{action:'bombard',army:gun.id,province});}catch(e){/* unavailable support does not block the assault */}}const fort=effectiveBuilding(game.provinces[province],'fort');const atk=attackers.reduce((sum,a)=>sum+Math.max(1,Math.floor(a.troops*(a.morale/100)*unitStats(a).attack*formationBonus(a,'offense'))),0);const def=defenders.reduce((sum,e)=>sum+Math.max(1,Math.floor(e.troops*(e.morale/100)*1.08*terrainDefense(province)*unitStats(e).defense*formationBonus(e,'defense')*(1+fort*(attackers.some(a=>a.unitType==='artillery')?.08:.25)))),0);
   const total=defenders.reduce((sum,e)=>sum+e.troops,0),before=attackers.reduce((n,a)=>n+a.troops,0);
   if(atk<=def){for(const a of attackers){a.troops=Math.max(0,a.troops-Math.ceil(atk*(resolve?.12:.43)*a.troops/before));a.morale=Math.max(0,a.morale-25);}for(const e of defenders){const loss=Math.min(e.troops-1,Math.floor(atk*(resolve?.08:.26)*e.troops/total));e.troops-=loss;e.morale=Math.max(0,e.morale-Math.min(12,Math.round(4+8*atk/def)));}retreat(army,province);event(NAMES[army.nation]+' repelled at '+BYID.get(province).name+': attacker losses '+(before-attackers.reduce((n,a)=>n+a.troops,0))+', defender losses '+(total-defenders.reduce((n,e)=>n+e.troops,0))+'.',{military:true,province,nations:[army.nation,...new Set(defenders.map(e=>e.nation))],art:'battle'});return false;}
   for(const a of attackers){a.troops=Math.max(1,a.troops-Math.ceil(def*(resolve?.10:.36)*a.troops/before));a.morale=Math.max(0,a.morale-Math.max(5,Math.min(15,Math.round(15*def/atk))));}for(const e of defenders){e.troops=Math.max(0,e.troops-Math.ceil(atk*(resolve?.18:.67)*e.troops/total));retreat(e,province);}event(NAMES[army.nation]+' victorious near '+BYID.get(province).name+': attacker losses '+(before-attackers.reduce((n,a)=>n+a.troops,0))+', defender losses '+(total-defenders.reduce((n,e)=>n+e.troops,0))+'.',{military:true,province,nations:[army.nation,...new Set(defenders.map(e=>e.nation))],art:'battle'});
  }
  if(owner!==army.nation&&!passage(army.nation,owner)){if(!nationWars(army.nation,owner)){game.wars.push([army.nation,owner]);event(`War declared: ${NAMES[army.nation]} and ${NAMES[owner]}.`)}
  game.provinces[province].fort=Math.max(0,(game.provinces[province].fort||0)-1);game.provinces[province].controller=army.nation;game.provinces[province].morale=Math.min(50,game.provinces[province].morale??100);if(CAPITALS[owner]===province){for(const unit of Object.values(game.armies)){if(unit.nation===owner)unit.morale=Math.max(0,unit.morale-12);else if(unit.nation===army.nation)unit.morale=Math.min(100,unit.morale+5);}event(`${NAMES[owner]} loses its capital: national army morale falls by 12; capturing army morale rises by 5 nationwide.`);}event(`${NAMES[army.nation]} occupies ${BYID.get(province).name}. Legal ownership unchanged until peace.`,{military:true,province,nations:[army.nation,owner],art:'occupation'});
 }
 return true;
}
function marchComponentSpeed(army){return unitStats(army).speed*commanderLogisticsMultiplier(army);}
function formationSpeed(army){if(!army.groupId)return marchComponentSpeed(army);return Math.min(marchComponentSpeed(army),...Object.values(game.armies).filter(a=>a.nation===army.nation&&a.groupId===army.groupId).map(marchComponentSpeed));}
function commanderLoyaltyMultiplier(army){const leader=attachedCommander(army);if(!leader)return 1;const profile=commanderProfilesById.get(leader.id);return 1+attributeModifier(profile?.attribute_rating_status==='approved'?profile.attributes?.loyalty:null,.10);}
function commanderLogisticsMultiplier(army){const leader=attachedCommander(army);if(!leader)return 1;const profile=commanderProfilesById.get(leader.id);return 1+attributeModifier(profile?.attribute_rating_status==='approved'?profile.attributes?.logistics:null,.10);}
function marchLegMs(army,from,to){return legTime(from,to)*1000/formationSpeed(army)/(army.forcedPace?1.25:1)/(NATIONAL_TRAITS[army.nation]?.march||1)*(1-0.1*Math.min(3,game.provinces[from]?.roads||0,game.provinces[to]?.roads||0))*(game.supplyShortages?.[army.nation]?1.35:1);}
function marchEta(army){if(army.status!=='marching'||!army.route?.length)return null;let eta=army.arriveAt;for(let i=1;i<army.route.length;i++)eta+=marchLegMs(army,army.route[i-1],army.route[i]);return eta;}
function humanControlsNation(n){return Object.values(game.players||{}).some(p=>p.nation===n);}
// Explicitly merged human armies are durable cohorts, unlike a synchronized
// movement group. Never turn a normal order into an implicit split.
function permanentArmy(a){return !!(a?.combinedArmy===true&&a.groupId&&humanControlsNation(a.nation));}
function permanentArmyMembers(a){return permanentArmy(a)?Object.values(game.armies).filter(b=>b.nation===a.nation&&b.combinedArmy===true&&b.groupId===a.groupId&&b.troops>0):[a];}
function expandPermanentArmyIds(ids){return [...new Set(ids.flatMap(id=>{const a=game.armies[id];return a?permanentArmyMembers(a).map(b=>b.id):[id]}))];}
function samePermanentCourse(a,b){return permanentArmy(a)&&permanentArmy(b)&&a.nation===b.nation&&a.groupId===b.groupId&&a.location===b.location&&a.status===b.status&&sameMarchRoute(a.route,b.route)&&a.departAt===b.departAt&&a.arriveAt===b.arriveAt&&a.pausedAt===b.pausedAt;}
function requirePermanentCourse(a){const members=permanentArmyMembers(a);if(members.some(b=>!samePermanentCourse(a,b)))throw Error('Merged army members must share their current route and status. Wait for them to regroup, or explicitly split when stationary.');return members;}
function engagePermanentAtProvince(a){const province=a.location,members=permanentArmyMembers(a);if(members.some(b=>b.status!=='stationed'||b.location!==province||b.route?.length||b.transferUntil>Date.now()))throw Error('Wait for the entire merged army to be ready at this province.');const won=occupation(a,province,members);if(won===false)for(const b of members)if(b.id!==a.id&&game.armies[b.id]&&b.location===province)retreat(b,province);return won;}
function sameMarchRoute(a,b){return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);}
function clearNeutralMarchConsent(a){delete a.neutralWarLegs;delete a.consentedRoute;}
function clearTargetPursuit(a){delete a.targetPursuit;delete a.battleJoin;delete a.allyDefenseSupport;}
function observeFormation(nation,id){const target=game.armies[id],visible=formationVisibility(nation);if(!target||target.nation===nation||target.troops<=0||!visible.has(physicallyVisitedJunction(target)))return null;const moving=target.status==='marching'&&target.route?.length,endpoint=moving?target.route[0]:target.location;if(moving&&!visible.has(endpoint))return null;if(target.status==='engaged'){const battle=game.battles?.[target.location];if(!battle||!canTargetBattleFormation(battle,nation,target.nation))return null;}return {target,location:physicallyVisitedJunction(target),endpoint,moving:!!moving};}
function pursuitAccess(nation,id){const owner=game.provinces[id]?.controller;return !!owner&&(owner===nation||passage(nation,owner)||nationWars(nation,owner)&&!protectedTreaty(nation,owner)&&!allied(nation,owner));}
function declarationBlock(nation,target){if(!target||nation===target||!nations.includes(target)||game.eliminated?.includes(target))return 'Invalid target nation.';if(nationWars(nation,target))return 'Already at war.';if((game.protectorates||[]).some(p=>p.subject===nation||p.overlord===nation&&p.subject===target))return 'Protectorate obligations prohibit declaration of war.';if(protectedTreaty(nation,target))return 'End active treaties before declaring war.';if(allied(nation,target))return 'End the alliance before declaring war.';return '';}
function stationarySurpriseTarget(a,obs){if(!humanControlsNation(a.nation)||!obs||obs.moving||!['stationed','routed'].includes(obs.target.status)||obs.location!==obs.endpoint||declarationBlock(a.nation,obs.target.nation))return false;const host=game.provinces[obs.endpoint]?.controller;return host===a.nation||host===obs.target.nation||nationWars(a.nation,host)&&!protectedTreaty(a.nation,host)&&!allied(a.nation,host);}
function pursuitRoute(a,observed,mode='existing'){if(!observed||allied(a.nation,observed.target.nation)||protectedTreaty(a.nation,observed.target.nation))return null;const tag=observed.target.nation;if(mode==='existing'&&!nationWars(a.nation,tag)||mode!=='existing'&&declarationBlock(a.nation,tag))return null;if(mode==='surprise'&&!stationarySurpriseTarget(a,observed))return null;const permit=id=>pursuitAccess(a.nation,id)||(game.provinces[id]?.controller===tag&&(mode==='declare'||mode==='surprise'&&id===observed.endpoint));if(!permit(observed.endpoint))return null;if(a.location===observed.endpoint)return [];const friendly=id=>game.provinces[id]?.controller===a.nation||passage(a.nation,game.provinces[id]?.controller);return shortestRoute(a.location,observed.endpoint,friendly)||shortestRoute(a.location,observed.endpoint,permit);}
function pendingSurpriseLeg(a,id){const p=a.targetPursuit;if(p?.mode!=='surprise'||p.endpoint!==id||a.route?.length!==1||game.provinces[id]?.controller!==p.nation||p.interrupted)return false;const obs=observeFormation(a.nation,p.id);return !!obs&&obs.target.nation===p.nation&&obs.endpoint===p.endpoint&&obs.location===p.location&&stationarySurpriseTarget(a,obs);}
function applyFormationSurprise(a,obs){const seat=Object.values(game.players||{}).find(p=>p.nation===a.nation);if(!seat||!stationarySurpriseTarget(a,obs)||obs.location!==a.location)throw Error('Surprise contact changed. No war declared.');order(seat,{action:'declare_war',target:obs.target.nation});obs.target.morale=Math.max(0,obs.target.morale-5);changeReliability(a.nation,-4);adjustRelation(obs.target.nation,a.nation,-10);event('Surprise attack by '+NAMES[a.nation]+' on the selected '+NAMES[obs.target.nation]+' formation at '+BYID.get(a.location).name+'. Opening morale −5; additional diplomatic penalty applied.',{military:true,province:a.location,nations:[a.nation,obs.target.nation],art:'battle',report:'battle'});dirty();}
function pursuitNotice(a,text){event(NAMES[a.nation]+' formation attack: '+text,{military:true,province:a.location,nations:[a.nation],art:'battle',report:'battle',courseNation:a.nation});}
function stopPursuit(a,text){clearTargetPursuit(a);a.route=[];a.status='stationed';a.arriveAt=0;a.departAt=0;a.origin=null;delete a.pausedAt;delete a.attackAuthorized;clearNeutralMarchConsent(a);delete a.mergeOnArrival;pursuitNotice(a,text);dirty();}
function actualLocalHostiles(a,now){return Object.values(game.armies).filter(e=>e.id!==a.id&&e.troops>0&&nationWars(a.nation,e.nation)&&e.location===a.location&&['stationed','routed','marching','engaged'].includes(e.status)&&(e.status!=='marching'||positionInRange(armyPosition(e,now),landAccessPoint(a.location),12)));}
function currentContactSnapshot(observed,pos){
 return observed?.moving===true&&Number.isFinite(observed.x)&&Number.isFinite(observed.y)&&positionInRange(observed,pos,24);
}
// Directed bombardment uses the same public contact model as pursuit; target IDs are never authority.
function barrageHostile(nation,other){return !!other&&other!==nation&&nationWars(nation,other)&&!allied(nation,other)&&!protectedTreaty(nation,other);}
function barrageArmyContact(nation,msg,now=Date.now()){
 const contact=observeFormation(nation,msg.target),o=msg.observed;
 if(!contact||!o||o.nation!==contact.target.nation||o.moving!==contact.moving||!barrageHostile(nation,contact.target.nation))return null;
 if(contact.moving){if(o.location!=null||o.endpoint!=null||!currentContactSnapshot(o,armyPosition(contact.target,now)))return null;}
 else if(o.location!==contact.location||(o.endpoint!=null&&o.endpoint!==contact.endpoint))return null;
 return contact;
}
function barrageShipContact(nation,msg,now=Date.now()){
 const contact=observedFleetContact(game.fleets?.[msg.target],navalContactContext(nation,now)),o=msg.observed;
 if(!contact||!o||o.nation!==contact.fleet.nation||o.moving!==contact.moving||!barrageHostile(nation,contact.fleet.nation))return null;
 if(contact.moving){if(o.location!=null||o.endpoint!=null||!currentContactSnapshot(o,contact.position))return null;}
 else if(o.endpoint!==contact.endpoint)return null;
 return contact;
}
function validateFormationAttack(user,msg){const a=game.armies[msg.army],obs=observeFormation(user.nation,msg.target);if(!a||a.nation!==user.nation||a.status!=='stationed'||a.shipType||a.troops<=0)throw Error('Select your stationary land formation.');if(!obs||msg.observed?.nation!==obs.target.nation||(obs.moving?!currentContactSnapshot(msg.observed,armyPosition(obs.target,Date.now()))||msg.observed.endpoint!=null||msg.observed.location!=null:msg.observed?.location!==obs.location||msg.observed?.endpoint!==obs.endpoint))throw Error('Formation is not currently visible at the selected position. Select it again.');const atWar=nationWars(a.nation,obs.target.nation),mode=msg.mode||'existing';if(obs.moving&&(!atWar||mode!=='existing'))throw Error('Declare war in Diplomacy before pursuing a moving contact.');if(atWar&&mode!=='existing')throw Error('War status changed; review the ordinary attack order.');if(!atWar&&!['declare','surprise'].includes(mode))throw Error('This formation is not an enemy at war. Declare war deliberately first.');if(!atWar&&(msg.confirmed!==true||declarationBlock(a.nation,obs.target.nation)))throw Error(declarationBlock(a.nation,obs.target.nation)||'Explicit declaration or surprise confirmation required.');if(mode==='surprise'&&!stationarySurpriseTarget(a,obs))throw Error(obs.moving?'Declare war to pursue a moving neutral formation.':'Surprise attack requires a stationary visible target in permitted contact territory.');const route=pursuitRoute(a,obs,mode);if(!route&&!obs.moving&&!shortestRoute(a.location,obs.endpoint))throw Error(landRouteFailure(a.location,obs.endpoint));if(!route||route.length>24||(obs.moving?!Array.isArray(msg.route)||msg.route.length!==0:!sameMarchRoute(route,msg.route)))throw Error('No current lawful formation attack route. Select the target again.');if(!route.length){if(obs.moving&&!positionInRange(armyPosition(obs.target,Date.now()),landAccessPoint(a.location),12))throw Error('Target is moving away from this point. Select its visible route again.');if(!pursuitAccess(a.nation,a.location)&&!(mode!=='existing'&&game.provinces[a.location]?.controller===obs.target.nation))throw Error('Current host territory does not permit engagement.');}return {a,obs,mode,route};}
function beginFormationAttack(user,msg){const {a,obs,mode,route}=validateFormationAttack(user,msg);
 if(permanentArmy(a)){const members=permanentArmyMembers(a);if(members.length>1)return beginFormationGroupAttack(user,{...msg,armies:members.map(b=>b.id),routes:members.map(b=>({army:b.id,route:[...msg.route]}))});}
if(!route.length){if(mode==='declare')order(user,{action:'declare_war',target:obs.target.nation});if(mode==='surprise')applyFormationSurprise(a,obs);occupation(a,a.location);return;}if(mode==='declare')order(user,{action:'declare_war',target:obs.target.nation});delete a.detached;if(!permanentArmy(a))delete a.groupId;delete a.bombardTarget;delete a.supportTarget;delete a.mergeOnArrival;clearNeutralMarchConsent(a);a.attackAuthorized=true;a.targetPursuit={id:obs.target.id,nation:obs.target.nation,location:obs.location,endpoint:obs.endpoint,remaining:24,...(mode==='surprise'?{mode:'surprise'}:{})};a.route=route;startLeg(a,Date.now());pursuitNotice(a,mode==='surprise'?'approaching selected visible stationary formation; war and surprise effects only on actual contact.':'moving toward selected visible '+NAMES[obs.target.nation]+' formation.');}

function beginFormationGroupAttack(user,msg){
 const requested=Array.isArray(msg.armies)?[...new Set(msg.armies)]:[],ids=expandPermanentArmyIds(requested);
 const leadArmy=game.armies[ids[0]],singlePermanent=permanentArmy(leadArmy)&&ids.every(id=>game.armies[id]?.groupId===leadArmy.groupId&&game.armies[id]?.combinedArmy===true&&game.armies[id]?.nation===leadArmy.nation);
 if(ids.length<2||ids.length>100||!Array.isArray(msg.routes)||msg.routes.length!==requested.length||msg.mode==='surprise'&&!singlePermanent)throw Error('Choose at least two ready formations and one ordinary visible target.');
 const byId=new Map(msg.routes.map(r=>[r?.army,r?.route]));
 if(byId.size!==requested.length||requested.some(id=>!byId.has(id)))throw Error('A selected formation or route changed. Select again.');
 for(const id of requested){const a=game.armies[id];if(permanentArmy(a))for(const b of permanentArmyMembers(a))if(!byId.has(b.id))byId.set(b.id,byId.get(id));}
 if(byId.size!==ids.length||ids.some(id=>!byId.has(id)||game.armies[id]?.transferUntil>Date.now()))throw Error('A selected formation or route changed. Select again.');
 // Validate every selected formation and every route before any declaration or order.
 const plans=ids.map(army=>validateFormationAttack(user,{...msg,army,route:byId.get(army)}));
 if(plans.some(p=>permanentArmy(p.a)&&permanentArmyMembers(p.a).some(b=>b.location!==p.a.location||b.status!=='stationed'||b.route?.length)))throw Error('Wait for the entire merged army to regroup before attacking.');
 const {obs,mode}=plans[0];if(plans.some(p=>p.obs.target.id!==obs.target.id||p.mode!==mode))throw Error('Select one current visible target.');
 const groups=new Map();
 for(const p of plans){const k=JSON.stringify([p.a.location,p.route,permanentArmy(p.a)?p.a.groupId:null]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p);}
 if(mode==='declare')order(user,{action:'declare_war',target:obs.target.nation});
 const now=Date.now();
 for(const members of groups.values()){
  const lead=members[0].a,combined=!!lead.groupId&&members.every(p=>p.a.combinedArmy===true&&p.a.groupId===lead.groupId),groupId=permanentArmy(lead)?lead.groupId:members.length>1?crypto.randomUUID():null;
  for(const {a,route} of members){
   for(const k of ['detached','groupId','bombardTarget','supportTarget','mergeOnArrival','forcedPace'])delete a[k];
   if(groupId)a.groupId=groupId;if(combined&&groupId)a.combinedArmy=true;else delete a.combinedArmy;
   clearNeutralMarchConsent(a);a.attackAuthorized=true;
   if(route.length){a.targetPursuit={id:obs.target.id,nation:obs.target.nation,location:obs.location,endpoint:obs.endpoint,remaining:24,...(mode==='surprise'?{mode:'surprise'}:{})};a.route=[...route];}
  }
  // Assign the full group before computing departure times: the slowest
  // effective member governs the shared route and the initial arrival time.
  if(mode==='surprise'&&!members[0].route.length)applyFormationSurprise(lead,obs);for(const {a,route} of members){if(route.length)startLeg(a,now);else if(a.status==='stationed')occupation(a,a.location);}
 }
 for(const {a,route} of plans)if(route.length)pursuitNotice(a,'moving with selected formations toward a visible '+NAMES[obs.target.nation]+' formation.');
 dirty();
}

function continueTargetPursuit(a,at,now){const p=a.targetPursuit;if(!p)return false;p.remaining--;if(p.mode==='surprise'&&!p.interrupted&&a.location===p.endpoint){const obs=observeFormation(a.nation,p.id);if(obs&&obs.target.nation===p.nation&&obs.location===p.location&&obs.endpoint===p.endpoint&&stationarySurpriseTarget(a,obs)){applyFormationSurprise(a,obs);clearTargetPursuit(a);return true;}}const local=actualLocalHostiles(a,now);if(local.length){clearTargetPursuit(a);pursuitNotice(a,local.some(e=>e.id===p.id)?'selected formation contacted.':'intervening enemy formation encountered; pursuit interrupted. Select a visible target after battle.');return true;}if(p.interrupted||p.remaining<=0){stopPursuit(a,'pursuit interrupted after combat or travel limit. Select a visible target again.');return false;}if(p.mode==='surprise'){const obs=observeFormation(a.nation,p.id);if(!obs||obs.target.nation!==p.nation||obs.location!==p.location||obs.endpoint!==p.endpoint||!stationarySurpriseTarget(a,obs)){stopPursuit(a,'surprise contact lost or diplomatic status changed. No war declared by this order.');return false;}if(a.location===p.endpoint){stopPursuit(a,'surprise contact no longer valid. No war declared by this order.');return false;}if(!a.route?.length||a.route.some((id,index)=>!pursuitAccess(a.nation,id)&&!(index===a.route.length-1&&id===p.endpoint&&game.provinces[id]?.controller===p.nation))){stopPursuit(a,'surprise route no longer lawful. No war declared.');return false;}startLeg(a,at);return false;}if(a.route.some(id=>!pursuitAccess(a.nation,id))){stopPursuit(a,'previous route authority changed. Select a visible target again.');return false;}const obs=observeFormation(a.nation,p.id);if(!obs||obs.target.nation!==p.nation||!nationWars(a.nation,p.nation)){stopPursuit(a,'contact lost or war ended. No further pursuit or town attack.');return false;}const route=pursuitRoute(a,obs);if(!route||route.length>p.remaining){stopPursuit(a,'route no longer lawful. Select a visible target again.');return false;}if(!route.length){stopPursuit(a,'last visible intercept point reached without contact. No town attack.');return false;}p.location=obs.location;p.endpoint=obs.endpoint;a.route=route;startLeg(a,at);return false;}
function landLegAllowed(a,id){if(!landTravelEdge(a.location,id))return false;const owner=game.provinces[id]?.controller;if(!owner)return false;if(owner===a.nation||passage(a.nation,owner))return true;if(protectedTreaty(a.nation,owner)||allied(a.nation,owner))return false;if(nationWars(a.nation,owner))return true;if(a.targetPursuit)return a.targetPursuit.mode==='surprise'&&pendingSurpriseLeg(a,id);if(!humanControlsNation(a.nation))return a.aiPlannerRoute!==true&&a.attackAuthorized===true;return sameMarchRoute(a.consentedRoute,a.route)&&(a.neutralWarLegs||[]).some(l=>l.province===id&&l.owner===owner);}
function haltLandMarch(a,id,reason){if(a.targetPursuit?.mode==='surprise')reason=reason||'surprise contact or route changed. No war declared by this order.';clearTargetPursuit(a);const owner=game.provinces[id]?.controller,where=BYID.get(a.location)?.name||a.location,target=BYID.get(id)?.name||id;delete a.forcedPace;a.route=[];delete a.pausedAt;a.status='stationed';a.arriveAt=0;a.departAt=0;a.origin=null;delete a.attackAuthorized;clearNeutralMarchConsent(a);delete a.mergeOnArrival;clearNeutralMarchConsent(a);event(NAMES[a.nation]+' march halted at '+where+' before '+target+': '+(reason||((NAMES[owner]||'Foreign territory')+' requires current passage or a new confirmed attack. No new war declared.')),{military:true,province:a.location,nations:[a.nation],art:'battle',report:'battle',courseNation:a.nation});}
function enterApprovedNeutral(a,id){const owner=game.provinces[id]?.controller;if(pendingSurpriseLeg(a,id))return;if(!humanControlsNation(a.nation)||!owner||owner===a.nation||passage(a.nation,owner)||nationWars(a.nation,owner))return;if(!landLegAllowed(a,id))throw Error('Unapproved neutral entry.');game.wars.push([a.nation,owner]);for(const u of Object.values(game.armies))if(u.nation===a.nation&&u.neutralWarLegs)u.neutralWarLegs=u.neutralWarLegs.filter(l=>l.owner!==owner);event('Confirmed march: '+NAMES[a.nation]+' entered '+NAMES[owner]+' at '+BYID.get(id).name+'. War declared.',{military:true,province:id,nations:[a.nation,owner],art:'battle'});}
function advanceConsent(a,id){if(sameMarchRoute(a.consentedRoute,a.route)&&a.consentedRoute[0]===id){a.consentedRoute.shift();a.neutralWarLegs=(a.neutralWarLegs||[]).filter(l=>l.province!==id);if(!a.neutralWarLegs.length)clearNeutralMarchConsent(a);}else clearNeutralMarchConsent(a);}
// Saved or stale movement orders may predate the verified geographic travel graph. Never replay an impossible leg.
function revalidateGeographicLandRoutes(now){
 for(const a of Object.values(game.armies||{})){
  if(a.status!=='marching'||!a.route?.length)continue;
  const prior=[...a.route],prefix=validTravelPrefix(BYID,a.location,prior);if(prefix.length===prior.length)continue;
  const before=prefix.length?prefix.at(-1):a.location,stop=prior[prefix.length],reason=blockedTravelReason(WORLD,before,stop);
  if(!prefix.length){haltLandMarch(a,stop,reason+' No new war declared.');delete a.fieldRetreat;if(!permanentArmy(a))delete a.groupId;delete a.aiPlannerRoute;delete a.supportTarget;delete a.bombardTarget;continue;}
  // Continue only the original already-legal prefix, with the original scoped consent, not a newly invented route.
  const consent=sameMarchRoute(a.consentedRoute,prior),legs=(a.neutralWarLegs||[]).filter(l=>prefix.includes(l.province));
  clearTargetPursuit(a);a.route=prefix;clearNeutralMarchConsent(a);if(consent&&legs.length){a.consentedRoute=[...prefix];a.neutralWarLegs=legs;}a.mergeOnArrival=false;delete a.supportTarget;delete a.bombardTarget;
  event(NAMES[a.nation]+' march route shortened at '+BYID.get(before).name+' before '+BYID.get(stop).name+': '+reason+' No new war declared.',{military:true,nations:[a.nation],province:a.location,courseNation:a.nation,report:'movement'});
 }
 for(const l of Object.values(game.commanders||{})){if(!l.travel?.route?.length)continue;const prior=l.travel.route,prefix=validTravelPrefix(BYID,l.location,prior);if(prefix.length===prior.length)continue;if(prefix.length)l.travel.route=prefix;else delete l.travel;event(l.name+' halted or route shortened at the last lawful geography: naval transport or a different overland route is required.',{courseNation:l.nation,nations:[l.nation],report:'movement'});}
 for(const [id,b] of Object.entries(game.roadEngagements||{})){if(landTravelEdge(b.from,b.to))continue;delete game.roadEngagements[id];for(const uid of [...(b.units||[]),...(b.reinforcements||[])]){const u=game.armies[uid];if(u?.pausedAt){const delta=Math.max(0,now-u.pausedAt);u.arriveAt+=delta;u.departAt+=delta;delete u.pausedAt;}}dirty();}
}
function startLeg(army,now){delete army.courseOrigin;delete army.pausedAt;if(!army.route.length){delete army.forcedPace;army.status='stationed';army.arriveAt=0;clearNeutralMarchConsent(army);return}if(!landTravelEdge(army.location,army.route[0])){haltLandMarch(army,army.route[0],blockedTravelReason(WORLD,army.location,army.route[0]));return;}if(humanControlsNation(army.nation)&&!army.fieldRetreat&&!landLegAllowed(army,army.route[0])){haltLandMarch(army,army.route[0]);return;}
 army.origin=army.location;army.departAt=now;army.arriveAt=now+marchLegMs(army,army.location,army.route[0]);army.status='marching';dirty()}
const HISTORICAL_RELATIONS={'FR:GB':-65,'ES:FR':55,'GB:PT':75,'AT:PR':-55,'PL:RU':-65,'OT:RU':-80,'RU:SW':-45,'AT:RU':30,'FR:PL':35,'FR:RU':-15,'GB:NL':-35,'ES:PT':-25,'AT:FR':40,'PL:PR':-55,'AT:PL':-40,'AT:OT':-45};
function reliability(n){return Math.max(0,Math.min(100,game.reliability?.[n]??65));}
function changeReliability(n,delta){game.reliability??={};game.reliability[n]=Math.max(0,Math.min(100,reliability(n)+delta));}
function characterPrestige(n){const leaders=activeCommanders(n).filter(l=>l.status==='assigned');const ratings=leaders.map(l=>commanderProfilesById.get(l.id)).filter(p=>p?.attribute_rating_status==='approved'&&p.attributes?.prestige!=null).map(p=>attributeModifier(p.attributes.prestige,.05)*100);return ratings.length?ratings.reduce((a,b)=>a+b,0)/ratings.length:0;}
function nationalPrestige(n,report=economyReport(n)){const capital=game.provinces[CAPITALS[n]]?.controller===n;const marriages=(game.marriages||[]).filter(o=>!o.ended&&(o.from===n||o.to===n)).length;return Math.max(0,Math.min(100,Math.round(20+Math.min(25,report.lands*2)+(capital?10:-15)+(report.morale-60)*.35+Math.max(-10,Math.min(10,report.netIncome))+Math.min(10,marriages*3)+characterPrestige(n))));}
function adjustRelation(a,b,delta){if(a===b||!nations.includes(a)||!nations.includes(b)||!Number.isFinite(delta))return;game.relationChanges??={};const k=a+':'+b,base=HISTORICAL_RELATIONS[[a,b].sort().join(':')]??0;const current=Math.max(-100-base,Math.min(100-base,game.relationChanges[k]||0));game.relationChanges[k]=Math.max(-100-base,Math.min(100-base,current+delta));}
function mutualRelation(a,b,delta){adjustRelation(a,b,delta);adjustRelation(b,a,delta);}
function relation(a,b){const key=[a,b].sort().join(':');const base=HISTORICAL_RELATIONS[key]??0;return Math.max(-100,Math.min(100,base+(game.relationChanges?.[a+':'+b]||0)+(allied(a,b)?15:0)-(nationWars(a,b)?70:0)));}
// AI development observations are private, value-only snapshots. Foreign structures, stocks
// and orders never enter this planner; known enemies are supplied by the existing fog filter.
function aiDevelopmentObservation(nation,day,own,known,atWar){
 const ourArmies=known.filter(a=>a.nation===nation),hostile=known.filter(a=>nationWars(nation,a.nation)&&!allied(nation,a.nation));
 const ourFleets=Object.values(game.fleets||{}).filter(f=>f.nation===nation);
 const queues=game.queues.filter(q=>q.nation===nation).map(q=>({province:q.province,type:q.type,building:q.building,unitType:q.unitType,unitLevel:q.unitLevel,shipType:q.shipType}));
 const blocks=new Set(blockadedPorts()),owned=new Set(own.filter(id=>game.provinces[id]?.owner===nation)),traffic=new Map();
 const edge=(a,b)=>[a,b].sort().join(':');
 const addTraffic=(from,route,value)=>{let prev=from;for(const next of route||[]){if(owned.has(prev)&&owned.has(next)&&landTravelEdge(prev,next)){const key=edge(prev,next);traffic.set(key,(traffic.get(key)||0)+value);}prev=next;}};
 for(const a of ourArmies)if(a.route?.length)addTraffic(a.location,a.route,Math.min(4,Math.max(1,a.troops/12)));
 if(atWar&&owned.has(CAPITALS[nation])){const fronts=[...owned].filter(id=>landTravelNeighbors(id).some(n=>nationWars(nation,game.provinces[n]?.controller)));for(const id of fronts){const route=shortestRoute(CAPITALS[nation],id,n=>owned.has(n));if(route?.length)addTraffic(CAPITALS[nation],route,1);}}
 const infraBusy=id=>game.queues.some(q=>q.province===id&&['building','fort','industry','repair'].includes(q.type));
 const fields=['industry','fort','farm','mine','lumbermill','tradingpost','barracks','stables','foundry','roads','shipyard'];
 const provinces=[...own].sort().map(id=>{
 const p=game.provinces[id],r=BYID.get(id),legal=owned.has(id),levels=Object.fromEntries(fields.map(k=>[k,p[k]||0])),condition=Object.fromEntries(fields.map(k=>[k,p.condition?.[k]??100])),dmz=(game.demilitarized||[]).some(z=>z.province===id&&z.nation===nation&&z.endsDay>game.elapsedDays);
 const power=a=>a.troops*unitStats(a).attack*a.morale/100,threat=hostile.filter(a=>a.location===id||r.neighbors.includes(a.location)).reduce((v,a)=>v+power(a),0),front=r.neighbors.filter(n=>nationWars(nation,game.provinces[n]?.controller)).length;
 const yieldFor=v=>blocks.has(id)?Math.floor(provinceYield(id,v)/2):provinceYield(id,v),base=yieldFor(p),yieldUpgrade={},yieldRepair={};
 for(const k of ['industry','farm','mine','lumbermill']){yieldUpgrade[k]=levels[k]<3?Math.max(0,yieldFor({...p,[k]:levels[k]+1})-base):0;yieldRepair[k]=levels[k]>0?Math.max(0,yieldFor({...p,condition:{...p.condition,[k]:100}})-base):0;}
 const trade=v=>Math.floor(v*(p.morale??100)/100)*(NATIONAL_TRAITS[nation]?.trade||1);
 return {id,legal,weight:r.territoryWeight??1,resource:r.resource,levels,condition,dmz,threat,front,capital:id===CAPITALS[nation],port:PORTS.has(id),blocked:blocks.has(id),seaLinks:SEA_LANES.filter(pair=>pair.includes(id)).length,stationed:ourArmies.filter(a=>a.location===id&&a.status==='stationed').reduce((n,a)=>n+a.troops,0),infraBusy:infraBusy(id),recruitBusy:game.queues.some(q=>q.province===id&&q.type==='recruit'),shipBusy:game.queues.some(q=>q.province===id&&q.type==='ship'),yieldUpgrade,yieldRepair,tradeUpgrade:levels.tradingpost<3?trade(levels.tradingpost+1)-trade(levels.tradingpost):0,tradeRepair:0,roadPartners:r.neighbors.filter(n=>owned.has(n)).map(n=>({id:n,level:game.provinces[n].roads||0,busy:infraBusy(n),traffic:traffic.get(edge(id,n))||0}))};
 });
 return {nation,day,atWar,provinces,queues,armies:ourArmies.map(a=>({unitType:a.unitType||'infantry',unitLevel:a.unitLevel||1,troops:a.troops})),fleets:ourFleets.map(f=>({shipType:f.shipType,cargo:f.cargo?{troops:f.cargo.troops,unitType:f.cargo.unitType||'infantry'}:null})),budget:economyReport(nation),stock:{...stock(nation)},treasury:game.treasury[nation],market:marketView(),landSupply:NATIONAL_TRAITS[nation]?.landSupply||1,supplyShortage:!!game.supplyShortages?.[nation],occupied:WORLD.regions.filter(r=>game.provinces[r.id]?.owner===nation&&nationWars(nation,game.provinces[r.id]?.controller)).length,stats:Object.fromEntries(['infantry','cavalry','artillery'].map(t=>[t,Object.fromEntries([1,2,3].map(l=>[l,unitStats({unitType:t,unitLevel:l})]))]))};
}
function fundAiDevelopment(nation,command,cost,foodTarget,reserve,project,materials={iron:0,timber:0}){
 const proposal=aiFundingPlan({stock:stock(nation),treasury:game.treasury[nation],market:marketView(),cost,foodTarget,reserve,project,materials});
 if(!proposal)return false;
 for(const [resource,amount] of Object.entries(proposal.sell)){const quote=marketView()[resource];if(!command({action:'market_sell',resource,amount,price:quote.sell}))return false;}
 for(const [resource,amount] of Object.entries(proposal.buy)){const quote=marketView()[resource];if(amount>quote.available||game.treasury[nation]-amount*quote.buy<reserve+(cost.gold||0)||!command({action:'market_buy',resource,amount,price:quote.buy}))return false;}
 const st=stock(nation);return game.treasury[nation]>=reserve+(cost.gold||0)&&st.food>=foodTarget+(cost.food||0)&&st.iron>=(cost.iron||0)+(materials.iron||0)&&st.timber>=(cost.timber||0)+(materials.timber||0);
}
function aiProvisionFood(nation,command,foodTarget,cashReserve,day,atWar=false){
 const st=stock(nation);if(st.food<foodTarget){let target=Math.min(foodTarget,st.food+100);for(let i=0;i<7&&target>st.food;i++){if(fundAiDevelopment(nation,command,{},target,15))break;target=st.food+Math.floor((target-st.food)/2);}}
 // Build a modest cash buffer via legitimate sale of only surplus, never selling the food
 // reserve or the minimum materials stock. No daily speculative buy/sell churn.
 if(day%3===0&&game.treasury[nation]<cashReserve+10&&st.food>=foodTarget)fundAiDevelopment(nation,command,{},foodTarget,cashReserve+25);
 const materials=aiMaterialFloor(atWar);if(st.food>=foodTarget&&(st.iron<materials.iron||st.timber<materials.timber))fundAiDevelopment(nation,command,{},foodTarget,cashReserve,null,materials);
}
function aiDevelop(nation,day,own,knownArmies,atWar,command){
 const urgent=atWar&&WORLD.regions.some(r=>game.provinces[r.id]?.owner===nation&&nationWars(nation,game.provinces[r.id]?.controller));
 const lanes=[];if(day%3===0||day%5===0||urgent)lanes.push('infra');if(day%(atWar?2:3)===0||urgent)lanes.push('recruit');if(day%5===0)lanes.push('naval');if(!lanes.length)return;
 const observation=()=>aiDevelopmentObservation(nation,day,own,knownArmies(),atWar);
 let plan=planAiDevelopment(observation());
 // Choose at most one paid order per independent queue lane, repricing and re-planning
 // after each attempt. Current server order remains the final authority.
 for(let i=0;i<lanes.length;i++){
  const lane=lanes[i];let attempted=false;
  for(const candidate of plan[lane]){
   if(!fundAiDevelopment(nation,command,candidate.cost,candidate.foodTarget??plan.foodTarget,candidate.reserve??plan.reserve,candidate.project,plan.materials))continue;
   command(candidate.order);attempted=true;break;
  }
  if(attempted&&i+1<lanes.length)plan=planAiDevelopment(observation());
 }
}
// Internal AI orders use existing-war access, not the human's explicit neutral consent flow.
function aiScopedLandRoute(nation,from,to,attack=false,waypoints){
 if(!BYID.has(from)||!BYID.has(to)||!game.provinces[to])return null;
 if(waypoints!==undefined&&(!Array.isArray(waypoints)||waypoints.length>8||waypoints.some(id=>typeof id!=='string'||!BYID.has(id))))return null;
 const friendly=id=>game.provinces[id]?.controller===nation||passage(nation,game.provinces[id]?.controller);
 const permit=id=>friendly(id)||attack&&nationWars(nation,game.provinces[id]?.controller)&&!allied(nation,game.provinces[id]?.controller)&&!protectedTreaty(nation,game.provinces[id]?.controller);
 let at=from,route=[];for(const dest of [...(waypoints||[]),to]){if(dest===at)continue;const segment=shortestRoute(at,dest,friendly)||(attack?shortestRoute(at,dest,permit):null);if(!segment?.length)return null;route.push(...segment);at=dest;}
 return route.length&&route.length<=24&&route.every(permit)?route:null;
}
function aiLandEta(nation,army,route,visible){
 let total=0,from=army.location;
 for(const to of route||[]){const seen=id=>game.provinces[id]?.controller===nation||visible.has(id);if(seen(from)&&seen(to))total+=marchLegMs(army,from,to);else{const road=id=>seen(id)?game.provinces[id]?.roads||0:0;total+=legTime(from,to)*1000/formationSpeed(army)/(NATIONAL_TRAITS[nation]?.march||1)*(1-0.1*Math.min(3,road(from),road(to)))*(game.supplyShortages?.[nation]?1.35:1);}from=to;}
 return total;
}
function aiLandAttackPower(a){return a.troops*unitStats(a).attack*a.morale/100*(1+experienceBonus(a));}
function aiLandDefensePower(a){return a.troops*unitStats(a).defense*a.morale/100*(1+experienceBonus(a));}
function aiLandObservation(nation,own,known,visible){
 const now=Date.now(),provinces=[...own].sort().map(id=>({id,neighbors:landTravelNeighbors(id),capital:id===CAPITALS[nation],port:PORTS.has(id),industry:game.provinces[id].industry||0,defenseFactor:terrainDefense(id)*(1+(game.provinces[id].fort||0)*.25)}));
 const hostiles=known.filter(e=>nationWars(nation,e.nation)&&!allied(nation,e.nation)&&e.troops>0&&visible.has(e.location)).map(e=>{
 // Match the public formation observation: only the actual first leg is admissible,
 // and only when its endpoint is itself visible. Never read deeper enemy orders.
 const raw=game.armies[e.id],observedNext=raw?.status==='marching'&&raw.route?.length&&visible.has(raw.route[0])?raw.route[0]:null;
 return {id:e.id,location:e.location,status:e.status,attack:aiLandAttackPower(e),moving:!!observedNext,endpoint:observedNext,arrivalMs:observedNext?Math.max(0,raw.arriveAt-now):0,etaByProvince:Object.fromEntries(provinces.filter(p=>p.neighbors.includes(e.location)).map(p=>[p.id,legTime(e.location,p.id)*1000/unitStats(e).speed]))};
 });
 return {provinces,hostiles,threats:aiObservedThreats(provinces,hostiles)};
}
function aiLandNeeds(nation,observation){
 const own=Object.values(game.armies).filter(a=>a.nation===nation),now=Date.now();
 const defenders=own.filter(a=>['stationed','engaged'].includes(a.status)).map(a=>({location:a.location,power:aiLandDefensePower(a)}));
 const incoming=own.filter(a=>a.status==='marching'&&a.route?.length&&!a.pausedAt).map(a=>({destination:a.route.at(-1),eta:Math.max(0,marchEta(a)-now),power:aiLandDefensePower(a)}));
 return aiDefensiveNeeds(observation.provinces,observation.threats,defenders,incoming,DAY_SEC*1000);
}
// Tactical scans share accepted daily orders with the strategic turn. The
// ledger is process-local, bounded to the current game/day and never exported.
let aiLocalContactClock={game:null,day:-1,sweep:-1,orders:new Map(),reliefs:new Map()};
function aiLocalContactLedger(nation){
 const day=Math.floor(game.elapsedDays);
 if(aiLocalContactClock.game!==game){aiLocalContactClock={game,day,sweep:-1,orders:new Map(),reliefs:new Map()};}
 if(aiLocalContactClock.day!==day){aiLocalContactClock.day=day;aiLocalContactClock.orders.clear();aiLocalContactClock.reliefs.clear();}
 if(!aiLocalContactClock.orders.has(nation))aiLocalContactClock.orders.set(nation,new Set());
 return aiLocalContactClock.orders.get(nation);
}
function aiLocalContactReliefs(nation){
 aiLocalContactLedger(nation);
 if(!aiLocalContactClock.reliefs.has(nation))aiLocalContactClock.reliefs.set(nation,new Set());
 return aiLocalContactClock.reliefs.get(nation);
}
function aiLandCommandContext(nation,observation,visible,shareLocalOrders=false){
 const orderedArmies=shareLocalOrders?aiLocalContactLedger(nation):new Set(),reliefBattles=shareLocalOrders?aiLocalContactReliefs(nation):new Set(),destinations=new Set(Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='marching'&&a.route?.length).map(a=>a.route.at(-1))),byThreat=new Map(observation.threats.map(t=>[t.id,t]));
 // Remember only recent internal AI redeployments, not private enemy plans.
 // A reserve should not reinforce and immediately abandon the same quiet
 // border over and over. Re-evaluate genuine attacks and emergencies normally.
 const aiOnly=!humanControlsNation(nation),day=Math.floor(game.elapsedDays);
 const warKey=()=>game.wars.filter(w=>w.includes(nation)).map(w=>w.find(n=>n!==nation)).sort().join('|');
 const dangerAt=id=>{const nearby=new Set([id,...landTravelNeighbors(id)]),power=new Map();for(const e of observation.hostiles){const pos=e.moving&&e.endpoint?e.endpoint:e.location;if(nearby.has(pos))power.set(pos,(power.get(pos)||0)+e.attack);}return Math.max(0,...power.values());};
 const reverseBlocked=(a,to,route)=>{
  if(!aiOnly||game.provinces[a.location]?.controller!==nation||game.provinces[to]?.controller!==nation)return false;
  const prior=game.aiRedeployments?.[a.id];if(!prior||prior.from!==to||prior.to!==a.location||day-prior.day>3||day<prior.day||prior.wars!==warKey()||prior.mapRevision!==game.mapRevision)return false;
  // Changed ownership or an actual battle/observed incoming attack supersedes
  // the short dwell. Retreat from severe visible danger or low morale is
  // also allowed; the next non-emergency reverse is what the guard catches.
  if(route.some(id=>game.provinces[id]?.controller!==nation))return false;
  if(byThreat.get(to)?.direct||byThreat.get(a.location)?.direct||game.battles?.[to]||game.battles?.[a.location]||experienceOf(a)>prior.experience||a.troops<prior.troops*.8||a.morale<45)return false;
  const current=Object.values(game.armies).filter(u=>u.nation===nation&&u.location===a.location&&['stationed','engaged'].includes(u.status));
  const defense=current.reduce((n,u)=>n+aiLandDefensePower(u),0),danger=dangerAt(a.location),destinationDanger=dangerAt(to);
  if(danger>defense*2.2&&destinationDanger<danger*.8)return false;
  return true;
 };

 const idsFor=msg=>[...new Set([...(Array.isArray(msg.armies)?msg.armies:[]),...(msg.army?[msg.army]:[]),...(msg.action==='retreat_battle'?Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='engaged'&&a.location===msg.province).map(a=>a.id):[])])];
 const isMarch=msg=>['march','march_group','march_sync'].includes(msg.action);
 const canDispatch=msg=>{
  const ids=idsFor(msg);if(ids.some(id=>orderedArmies.has(id)))return false;
  if(msg.action==='attack_formation'){
   if(!aiOnly||msg.mode!=='existing')return false;
   const a=game.armies[msg.army],obs=observeFormation(nation,msg.target);
   if(!a||a.nation!==nation||a.status!=='stationed'||!obs||!visible.has(obs.location)||!visible.has(obs.endpoint)||!nationWars(nation,obs.target.nation)||allied(nation,obs.target.nation)||protectedTreaty(nation,obs.target.nation))return false;
   const route=pursuitRoute(a,obs);
   return !!route&&route.length<=1&&(route.length===0?formationAtProvince(obs.target,a.location):canDispatch({action:'march',army:a.id,destination:route[0],attack:true}));
  }
  if(msg.action==='engage_army'){const a=game.armies[msg.army],e=game.armies[msg.target];return !!a&&a.nation===nation&&a.status==='stationed'&&game.provinces[a.location]?.controller===nation&&!!e&&e.location===a.location&&visible.has(e.location)&&nationWars(nation,e.nation)&&!allied(nation,e.nation)&&!protectedTreaty(nation,e.nation)&&e.troops>0;}
  if(msg.action==='join_allied_battle'){
   const a=game.armies[msg.army],b=game.battles?.[msg.province];if(!a||a.nation!==nation||a.status!=='stationed'||!b||!visible.has(b.province))return false;
   const role=compatibleBattleRole(b,nation);if(!role)return false;
   return a.location===b.province||canDispatch({action:'march',army:a.id,destination:b.province,attack:role==='attacker'});
  }
  if(!isMarch(msg))return true;
  const units=ids.map(id=>game.armies[id]),attack=msg.action==='march_sync'||msg.attack===true,to=msg.destination;
  if(!units.length||units.some(a=>!a||a.nation!==nation||a.status!=='stationed'||!aiScopedLandRoute(nation,a.location,to,attack,msg.waypoints)))return false;
  if(!attack&&units.some(a=>reverseBlocked(a,to,aiScopedLandRoute(nation,a.location,to,false,msg.waypoints))))return false;
  if(msg.action==='march_sync'&&units.some(a=>!landTravelEdge(a.location,to)))return false;
  for(const origin of new Set(units.map(a=>a.location))){
   const current=Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='stationed'&&a.location===origin),leaving=units.filter(a=>a.location===origin);
   const threat=byThreat.get(origin),targetThreat=byThreat.get(to),controlled=game.provinces[origin]?.controller===nation;
   const retreat=game.provinces[to]?.controller===nation&&!targetThreat&&!!threat&&(leaving.every(a=>a.morale<45)||current.reduce((n,a)=>n+aiLandDefensePower(a),0)*2.2<threat.power);
   if(!aiDonorAllowed({origin,destination:to,capital:CAPITALS[nation],controlled,departing:leaving.reduce((n,a)=>n+a.troops,0),stationed:current.reduce((n,a)=>n+a.troops,0),threat,attack,targetThreat,retreat}))return false;
  }return true;
 };
 const command=msg=>{const tracked=['march','march_group','march_sync','bombard','embark','engage_army','attack_formation','retreat_battle','join_allied_battle'].includes(msg.action),ids=idsFor(msg);if(tracked&&!canDispatch(msg))return false;try{
  const origins=isMarch(msg)?new Map(ids.map(id=>[id,game.armies[id]?.location])):null;
  order({nation,aiPlanner:true},msg);
  if(tracked)for(const id of ids)orderedArmies.add(id);
  if(isMarch(msg)||msg.action==='join_allied_battle'||msg.action==='attack_formation')for(const id of ids){
   const a=game.armies[id],from=origins?.get(id),dest=a?.route?.at(-1);if(dest)destinations.add(dest);
   if(!aiOnly||!isMarch(msg))continue;
   if(a&&dest&&msg.attack!==true&&msg.action!=='march_sync'&&game.provinces[from]?.controller===nation&&game.provinces[dest]?.controller===nation&&a.route.every(p=>game.provinces[p]?.controller===nation)){
    game.aiRedeployments??={};game.aiRedeployments[id]={from,to:dest,day,wars:warKey(),mapRevision:game.mapRevision,troops:a.troops,experience:experienceOf(a)};dirty();
   }else if(game.aiRedeployments?.[id]){delete game.aiRedeployments[id];dirty();}
  }return true}catch(e){return false}};
 return {orderedArmies,reliefBattles,destinations,canDispatch,command};
}
function aiCoordinateDefense(nation,observation,visible,land){
 const attempted=new Set();for(let turn=0;turn<2;turn++){
  let localEngaged=false;
  for(const t of observation.threats.filter(t=>t.direct&&!attempted.has(t.id)&&!game.battles?.[t.id])){
   const hostile=observation.hostiles.filter(e=>e.location===t.id&&!e.moving&&['stationed','routed'].includes(e.status)).sort((a,b)=>b.attack-a.attack||a.id.localeCompare(b.id));if(!hostile.length)continue;
   const lead=Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='stationed'&&a.location===t.id&&!land.orderedArmies.has(a.id)&&a.morale>=55).sort((a,b)=>aiLandAttackPower(b)-aiLandAttackPower(a)||a.id.localeCompare(b.id))[0];
   if(lead&&aiLandAttackPower(lead)>=hostile.reduce((n,e)=>n+e.attack,0)*1.35&&land.command({action:'engage_army',army:lead.id,target:hostile[0].id})){attempted.add(t.id);localEngaged=true;break;}
  }if(localEngaged)continue;
  const needs=aiLandNeeds(nation,observation).filter(t=>!attempted.has(t.id));if(!needs.length)break;
  let sent=false;
  for(const t of needs){
   attempted.add(t.id);
   const battle=game.battles?.[t.id],remaining=battle?Math.max(0,(battle.endsDay-game.elapsedDays)*DAY_SEC*1000):Infinity,need={...t,deadlineMs:Math.min(t.deadlineMs,remaining)};
   const candidates=Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='stationed'&&a.location!==t.id&&a.morale>=55&&a.troops>=4&&!land.orderedArmies.has(a.id)&&game.provinces[a.location]?.controller===nation).map(a=>{const route=aiScopedLandRoute(nation,a.location,t.id,false);if(!route||!land.canDispatch({action:'march',army:a.id,destination:t.id,attack:false}))return null;return {id:a.id,eta:aiLandEta(nation,a,route,visible),defense:aiLandDefensePower(a),donorRisk:observation.threats.find(x=>x.id===a.location)?.power||0};}).filter(Boolean);
   const choice=aiPickDefense(need,candidates,DAY_SEC*1000);if(choice&&land.command({action:'march',army:choice.id,destination:t.id,attack:false})){sent=true;break;}
  }if(!sent)break;
 }
}
// Immediate visible contact response is distinct from province conquest and
// scheduled battle reinforcement. Use the same one-leg pursuit order as a
// player, never a private enemy route or a new declaration of war.
function aiVisibleLocalContacts(nation,visible,units){
 // Reuse one fog projection per scan. The engine checks the exact live
 // target again at dispatch; only the observed first leg can be considered.
 const out=[];
 for(const e of units){
  if(!nationWars(nation,e.nation)||allied(nation,e.nation)||protectedTreaty(nation,e.nation)||e.troops<=0)continue;
  const location=physicallyVisitedJunction(e);if(!visible.has(location))continue;
  const moving=!!(e.status==='marching'&&e.route?.length),endpoint=moving?e.route[0]:e.location;
  if(!visible.has(endpoint))continue;
  if(e.status==='engaged'){const b=game.battles?.[e.location];if(!b||!canTargetBattleFormation(b,nation,e.nation))continue;}
  out.push({target:e,location,endpoint,moving});
 }
 return out;
}
function aiLocalContactResponse(nation,visible,land,now=Date.now(),contactsHint){
 if(humanControlsNation(nation)||game.supplyShortages?.[nation]||!game.wars.some(w=>w.includes(nation)))return false;
 const units=Object.values(game.armies),enemyOk=n=>nationWars(nation,n)&&!allied(nation,n)&&!protectedTreaty(nation,n);
 const contacts=contactsHint||aiVisibleLocalContacts(nation,visible,units);
 // Power is estimated from visible troop, morale and unit levels only; never
 // read a hostile commander's private attributes or a hidden route.
 const observedPower=(e,defense)=>e.troops*unitStats(e)[defense?'defense':'attack']*e.morale/100;
 const ready=units.filter(a=>a.nation===nation&&a.status==='stationed'&&!a.route?.length&&a.morale>=65&&a.troops>=8&&!a.shipType&&!a.fieldRetreat&&!a.routedWithdrawal&&!a.targetPursuit&&!a.battleJoin&&!a.allyDefenseSupport&&!a.bombardTarget&&!a.supportTarget&&!(a.transferUntil>now)&&!a.transfer&&!land.orderedArmies.has(a.id)&&game.provinces[a.location]?.controller===nation&&!game.battles?.[a.location]&&(!a.groupId||!units.some(u=>u.id!==a.id&&u.nation===nation&&u.groupId===a.groupId)));
 if(!contacts.length||!ready.length)return false;
 const battleDonor=a=>Object.values(game.battles||{}).some(b=>{
  if(!visible.has(b.province)||!landTravelEdge(a.location,b.province)||land.destinations.has(b.province))return false;
  const party=battlePartyInfo(b),role=party.attackers.includes(nation)?'attacker':party.defenders.includes(nation)?'defender':null;if(!party.compatible||!role)return false;
  const friends=role==='attacker'?party.attackers:party.defenders,enemies=role==='attacker'?party.defenders:party.attackers;
  if(!enemies.length||!enemies.every(enemyOk))return false;
  const remaining=(b.endsDay-game.elapsedDays)*DAY_SEC*1000,attack=role==='attacker';
  if(remaining<=0||!land.canDispatch({action:'march',army:a.id,destination:b.province,attack:true})||aiLandEta(nation,a,[b.province],visible)>=remaining)return false;
  const ground=units.filter(u=>u.status==='engaged'&&u.location===b.province);
  const factor=terrainDefense(b.province)*(1+.15*effectiveBuilding(game.provinces[b.province],'fort'));
  const ours=ground.filter(u=>friends.includes(u.nation)).reduce((sum,u)=>sum+observedPower(u,!attack),0)*(attack?1:factor);
  const theirs=ground.filter(u=>enemies.includes(u.nation)).reduce((sum,u)=>sum+observedPower(u,attack),0)*(attack?factor:1);
  return theirs>0&&ours<theirs*1.15;
 });
 const candidates=[];
 for(const a of ready)for(const obs of contacts){
  const e=obs.target,to=obs.endpoint,from=a.location;
  if(!['stationed','routed','marching'].includes(e.status)||e.fieldRetreat||e.routedWithdrawal||game.battles?.[to]||land.destinations.has(to))continue;
  if(from!==to&&!landTravelEdge(from,to)||from!==obs.location&&!landTravelEdge(from,obs.location))continue;
  // An incoming contact at the defended junction already meets normal
  // automatic combat. If there is a moving contact on the road, it must
  // actually be in physical contact range for a same-junction order.
  if(from===to&&!formationAtProvince(e,from,now))continue;
  const host=game.provinces[to]?.controller;if(host!==nation&&!enemyOk(host))continue;
  const route=pursuitRoute(a,obs);if(!route||route.length>1||from!==to&&route[0]!==to)continue;
  if(route.length&&battleDonor(a))continue;
  const resist=contacts.filter(o=>o.location===to||o.endpoint===to||o.target.id===e.id).reduce((sum,o)=>sum+Math.max(observedPower(o.target,true),observedPower(o.target,false)),0)*terrainDefense(to)*(1+.25*effectiveBuilding(game.provinces[to],'fort'));
  const power=aiLandAttackPower(a);if(power<Math.max(8,resist*1.35+3))continue;
  // Moving contact must be recent and accessible from our physical junction.
  // The engine's existing exact observation validation rechecks at dispatch.
  const observed=obs.moving?{nation:e.nation,moving:true,...armyPosition(e,now)}:{nation:e.nation,location:obs.location,endpoint:to,moving:false};
  const msg={action:'attack_formation',army:a.id,target:e.id,mode:'existing',route:obs.moving?[]:route,observed};
  if(!land.canDispatch(msg))continue;
  const eta=route.length?aiLandEta(nation,a,route,visible):0;
  if(!Number.isFinite(eta)||eta>DAY_SEC*1000)continue;
  candidates.push({msg,to,score:(game.provinces[to]?.owner===nation?30:0)+(host===nation?20:0)+(route.length?0:25)+Math.min(24,power-resist)-eta/(DAY_SEC*1000)*10});
 }
 candidates.sort((a,b)=>b.score-a.score||a.msg.army.localeCompare(b.msg.army)||a.msg.target.localeCompare(b.msg.target));
 for(const c of candidates)if(land.command(c.msg))return true;
 return false;
}
function aiReactiveLocalContacts(now){
 if(process.env.AI_ENABLED==='0'||game.winner||!Object.keys(game.players).length||!game.wars.length)return;
 // At most six scans per campaign day, never a scan per render/network tick.
 const bucket=Math.floor(game.elapsedDays*6);
 if(aiLocalContactClock.game!==game)aiLocalContactLedger(nations[0]);
 if(bucket<=aiLocalContactClock.sweep)return;aiLocalContactClock.sweep=bucket;
 const units=Object.values(game.armies),battles=Object.values(game.battles||{});
 for(const nation of nations){
  if(humanControlsNation(nation)||game.eliminated?.includes(nation)||!game.wars.some(w=>w.includes(nation)))continue;
  const ledger=aiLocalContactLedger(nation),ready=units.filter(a=>a.nation===nation&&a.status==='stationed'&&a.morale>=65&&a.troops>=6&&!ledger.has(a.id)&&!a.route?.length&&!(a.transferUntil>now));if(!ready.length)continue;
  const own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===nation);if(!own.length)continue;
  const partners=sharedSightPartners(nation),visible=formationVisibility(nation,partners),contacts=aiVisibleLocalContacts(nation,visible,units);
  const nearby=contacts.some(o=>ready.some(a=>a.troops>=8&&(a.location===o.endpoint||landTravelEdge(a.location,o.endpoint))&&(a.location===o.location||landTravelEdge(a.location,o.location))));
  const freshBattle=battles.some(b=>visible.has(b.province)&&!aiLocalContactReliefs(nation).has(b)&&units.some(a=>a.nation===nation&&a.status==='engaged'&&a.location===b.province));
  if(!nearby&&!freshBattle)continue;
  const knownArmies=()=>Object.values(game.armies).filter(a=>partners.has(a.nation)||visible.has(a.location)).map(a=>partners.has(a.nation)?a:{...a,route:[]});
  const obs=aiLandObservation(nation,own,knownArmies(),visible),land=aiLandCommandContext(nation,obs,visible,true);
  // Fresh visible battles also merit timely support between strategic turns.
  // A battle object can receive at most one new relief dispatch per nation/day.
  if(freshBattle)aiCoordinateBattleRelief(nation,obs,visible,knownArmies,land);
  if(nearby)aiLocalContactResponse(nation,visible,land,now,contacts);
 }
}
// Existing-battle relief is distinct from local pursuit. Use observed sides,
// timely known arrivals, legal route checks and the same donor garrisons as
// ordinary AI commands. A consolidated reserve may release only its surplus.
function aiCoordinateBattleRelief(nation,observation,visible,knownArmies,land){
 if(humanControlsNation(nation))return false;
 const now=Date.now(),dayMs=DAY_SEC*1000,known=knownArmies();
 const friendly=id=>game.provinces[id]?.controller===nation||passage(nation,game.provinces[id]?.controller);
 const opportunities=[];
 for(const b of Object.values(game.battles||{})){
  if(!visible.has(b.province)||land.reliefBattles?.has(b))continue;
  const units=known.filter(a=>a.location===b.province&&a.status==='engaged'&&a.troops>0);
  const info=battlePartyInfo(b,units);
  if(!info.compatible)continue;
  const role=info.attackers.includes(nation)?'attacker':info.defenders.includes(nation)?'defender':'';
  if(!role||!battleHostPermits(b,nation))continue;
  const friends=role==='attacker'?info.attackers:info.defenders,enemies=role==='attacker'?info.defenders:info.attackers;
  if(!enemies.length||!enemies.every(e=>nationWars(nation,e)&&!allied(nation,e)&&!protectedTreaty(nation,e)))continue;
  const ownEngaged=units.filter(a=>a.nation===nation);
  const power=role==='attacker'?aiLandAttackPower:aiLandDefensePower,enemyPower=role==='attacker'?aiLandDefensePower:aiLandAttackPower;
  const terrain=terrainDefense(b.province)*(1+.15*effectiveBuilding(game.provinces[b.province],'fort'));
  const ownFactor=role==='defender'?terrain:1,enemyFactor=role==='attacker'?terrain:1;
  const remaining=(b.endsDay-game.elapsedDays)*dayMs;
  if(remaining<=0)continue;
  const ours=units.filter(a=>friends.includes(a.nation)).reduce((v,a)=>v+power(a),0)*ownFactor;
  const theirs=units.filter(a=>enemies.includes(a.nation)).reduce((v,a)=>v+enemyPower(a),0)*enemyFactor;
  // Friendly courses are available only for our nation or shared ally intel.
  // Do not mistake a paused or too-late order for timely relief.
  const incoming=known.filter(a=>friends.includes(a.nation)&&(a.nation===nation||sharesCourse(nation,a.nation))&&a.status==='marching'&&!a.pausedAt&&a.route?.at(-1)===b.province&&Math.max(0,a.arriveAt-now)+aiLandEta(a.nation,{...a,location:a.route[0]},a.route.slice(1),visible)<remaining).reduce((v,a)=>v+power(a),0)*ownFactor;
  if(!ours||!theirs||ours+incoming>=theirs*1.15)continue;
  const attack=role==='attacker'&&!friendly(b.province);
  if(role==='defender'&&!friendly(b.province))continue;
  const allOwn=Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='stationed');
  for(const a of allOwn){
   if(a.troops<6||a.morale<65||a.transferUntil>now||a.fieldRetreat||a.routedWithdrawal||a.groupId||a.supportTarget||a.bombardTarget||land.orderedArmies.has(a.id)||game.battles?.[a.location]&&a.location!==b.province)continue;
   if(a.location===b.province){
    const target=units.find(e=>enemies.includes(e.nation)),msg={action:'engage_army',army:a.id,target:target?.id},contribution=power(a)*ownFactor;
    if(target&&land.canDispatch(msg)&&contribution>=Math.min(6,theirs*.15)&&ours+incoming+contribution>=theirs*.7)opportunities.push({a,b,msg,amount:a.troops,eta:0,local:[],hold:0,need:0,score:70+Math.min(theirs*1.15-ours-incoming,contribution)});
    continue;
   }
   const route=aiScopedLandRoute(nation,a.location,b.province,attack);
   if(!route||route.slice(0,-1).some(id=>!friendly(id)))continue;
   const eta=aiLandEta(nation,a,route,visible);
   // Require arrival while the fight is still live, rather than a
   // theoretical ETA coinciding with the expiry/resolution tick.
   if(eta+1000>=remaining)continue;
   const msg={action:'march',army:a.id,destination:b.province,attack};
   const local=allOwn.filter(g=>g.location===a.location),controlled=game.provinces[a.location]?.controller===nation;
   const t=observation.threats.find(t=>t.id===a.location),sector=observation.provinces.find(p=>p.id===a.location);
   const stationed=local.reduce((v,g)=>v+g.troops,0),defense=local.reduce((v,g)=>v+aiLandDefensePower(g),0);
   const perDefense=aiLandDefensePower(a)/a.troops,perPower=power(a)*ownFactor/a.troops;
   if(perPower<=0||perDefense<=0)continue;
   const hold=controlled?Math.max(a.location===CAPITALS[nation]?12:0,t?.power>0?(t.direct?12:8):0):0;
   const need=controlled?(t?.power||0)*1.15/(sector?.defenseFactor||1):0;
   const surplus=Math.max(0,Math.min(a.troops,stationed-hold,Math.floor((defense-need)/perDefense+1e-6)));
   // Retaining a visible-threat defense is an extra check, not permission
   // to relax the established donor floor.
   let amount=a.troops;
   if(surplus<a.troops||!land.canDispatch(msg)){
    if(!controlled||surplus<6||a.troops<7||game.supplyShortages?.[nation])continue;
    amount=Math.min(a.troops-1,surplus);
    if(!aiDonorAllowed({origin:a.location,destination:b.province,capital:CAPITALS[nation],controlled,departing:amount,stationed,threat:t,attack,targetThreat:observation.threats.find(t=>t.id===b.province),retreat:false}))continue;
   }
   const contribution=amount*perPower;
   if(contribution<Math.min(6,theirs*.15)||ours+incoming+contribution<theirs*.7)continue;
   opportunities.push({a,b,msg,amount,eta,local,hold,need,score:(role==='defender'?20:0)+(b.province===CAPITALS[nation]?25:0)+Math.min(theirs*1.15-ours-incoming,contribution)-eta/dayMs*8});
  }
  if(ours+incoming<theirs*.45&&ownEngaged.every(a=>a.morale<55)&&landTravelNeighbors(b.province).some(id=>game.provinces[id]?.controller===nation)&&!opportunities.some(x=>x.b===b))land.command({action:'retreat_battle',province:b.province});
 }
 opportunities.sort((a,b)=>b.score-a.score||a.eta-b.eta||a.b.province.localeCompare(b.b.province)||a.a.id.localeCompare(b.a.id));
 // Meaningful relief first; remaining forces can answer other local threats.
 for(const pick of opportunities){
  const {a,msg,amount}=pick;
  if(land.orderedArmies.has(a.id)||land.reliefBattles?.has(pick.b))continue;
  let mobile=a;
  if(amount<a.troops){
   const oldIds=new Set(Object.keys(game.armies));
   if(!land.command({action:'split_army',army:a.id,amount}))continue;
   mobile=Object.values(game.armies).find(u=>!oldIds.has(u.id)&&u.nation===nation&&u.location===a.location);
   if(!mobile)continue;
  }
  if(!land.command({...msg,army:mobile.id})){
   if(mobile!==a){land.command({action:'merge_armies',army:a.id,target:mobile.id});land.orderedArmies.add(a.id);}
   continue;
  }
  // Reserve the guards only this turn, so a later branch cannot remove the
  // defenders just retained to permit the reinforcement.
  let troops=pick.hold,defense=pick.need;
  for(const g of pick.local.filter(g=>g.id!==mobile.id).sort((x,y)=>y.troops-x.troops||x.id.localeCompare(y.id))){
   if(troops<=0&&defense<=0)break;
   land.orderedArmies.add(g.id);troops-=g.troops;defense-=aiLandDefensePower(g);
  }
  if(mobile!==a)land.orderedArmies.add(a.id);
  land.reliefBattles?.add(pick.b);
  return true;
 }
 return false;
}
// Make bilateral alliances materially useful without assuming passage, new
// wars, hidden enemy routes, or ownership of the ally's troops.
function aiCoordinateAlliedDefense(nation,observation,visible,knownArmies,land){
 if(humanControlsNation(nation)||game.supplyShortages?.[nation]||game.provinces[CAPITALS[nation]]?.controller!==nation||aiLandNeeds(nation,observation).length)return false;
 const allies=nations.filter(n=>allied(nation,n)&&!nationWars(nation,n)&&!game.eliminated?.includes(n));
 if(!allies.length||!game.wars.some(w=>w.includes(nation)))return false;
 const now=Date.now(),dayMs=DAY_SEC*1000,known=knownArmies(),targets=[];
 const enemyOk=n=>nationWars(nation,n)&&!allied(nation,n)&&!protectedTreaty(nation,n);
 const supportPower=(id,deadline,valid,power,battle=false)=>known.filter(a=>valid(a.nation)).reduce((sum,a)=>{
  if(a.location===id&&(battle?a.status==='engaged':['stationed','engaged'].includes(a.status)))return sum+power(a);
  // Only own and formal ally shared courses; no paused or too-late commitment.
  if(a.status==='marching'&&!a.pausedAt&&a.route?.at(-1)===id&&(a.nation===nation||sharesCourse(nation,a.nation))&&Math.max(0,marchEta(a)-now)<=deadline)return sum+power(a);
  return sum;
 },0);
 // Existing allied battles: use the same explicit join order as players.
 // The engine rechecks compatible side, passage and every opposing war,
 // including if diplomacy/battle identity changes while en route.
 for(const b of Object.values(game.battles||{})){
  if(!visible.has(b.province)||land.destinations.has(b.province))continue;
  const role=compatibleBattleRole(b,nation);if(!role)continue;
  const info=battlePartyInfo(b),friends=role==='defender'?info.defenders:info.attackers,enemies=role==='defender'?info.attackers:info.defenders;
  if(!friends.some(n=>allies.includes(n))||!enemies.every(enemyOk))continue;
  const deadline=(b.endsDay-game.elapsedDays)*dayMs;if(deadline<=0)continue;
  const power=role==='defender'?aiLandDefensePower:aiLandAttackPower,oppPower=role==='defender'?aiLandAttackPower:aiLandDefensePower;
  const homeFactor=terrainDefense(b.province)*(1+(game.provinces[b.province]?.fort||0)*.15);
  const friendlyFactor=role==='defender'?homeFactor:1,enemyFactor=role==='defender'?1:homeFactor;
  const valid=n=>friends.includes(n)||(n===nation||allies.includes(n))&&compatibleBattleRole(b,n)===role;
  const friendly=supportPower(b.province,deadline,valid,power,true)*friendlyFactor;
  const enemy=known.filter(e=>e.location===b.province&&e.status==='engaged'&&enemies.includes(e.nation)).reduce((sum,e)=>sum+oppPower(e),0)*enemyFactor;
  if(enemy>0&&friendly<enemy*1.15)targets.push({id:b.province,battle:true,role,deadline,power,friendlyFactor,friendly,enemy,priority:100+(role==='defender'?15:0)});
 }
 // Incoming visibly hostile formation threatening an allied-controlled province
 // where both countries already oppose the enemy and passage is granted.
 for(const ally of allies.filter(n=>passage(nation,n))){
  const own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===ally&&visible.has(id));
  if(!own.length)continue;
  const seen=known.filter(a=>enemyOk(a.nation)&&nationWars(ally,a.nation)&&!allied(ally,a.nation)&&!protectedTreaty(ally,a.nation));
  const obs=aiLandObservation(nation,own,seen,visible);
  for(const t of obs.threats.filter(x=>x.direct&&!game.battles?.[x.id]&&!land.destinations.has(x.id))){
   const p=obs.provinces.find(x=>x.id===t.id),enemies=[...new Set(t.enemies.map(id=>seen.find(a=>a.id===id)?.nation).filter(Boolean))];
   if(!p||!enemies.length)continue;
   const deadline=t.deadline+dayMs*1.5,factor=p.defenseFactor;
   const valid=n=>n===nation||n===ally||allies.includes(n)&&enemies.every(e=>nationWars(n,e)&&!allied(n,e)&&!protectedTreaty(n,e))&&!nationWars(n,ally);
   const friendly=supportPower(t.id,deadline,valid,aiLandDefensePower)*factor;
   if(friendly<t.power*1.15)targets.push({id:t.id,battle:false,role:'defender',deadline,power:aiLandDefensePower,friendlyFactor:factor,friendly,enemy:t.power,priority:50+(CAPITALS[ally]===t.id?25:0),ally,enemies});
  }
 }
 if(!targets.length)return false;
 // One meaningful support move per turn; home emergencies retain priority and
 // the existing donor/reserve authority still applies to every departure.
 const candidates=[],homeReady=Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='stationed'&&game.provinces[a.location]?.controller===nation).reduce((sum,a)=>sum+a.troops,0);
 for(const target of targets){
  for(const a of Object.values(game.armies)){
   if(a.nation!==nation||a.status!=='stationed'||a.troops<8||a.morale<65||a.transferUntil>now||land.orderedArmies.has(a.id)||game.provinces[a.location]?.controller!==nation&&!allies.includes(game.provinces[a.location]?.controller))continue;
   const origin=a.location,home=game.provinces[origin]?.controller===nation;
   if(home&&homeReady-a.troops<Math.max(12,Math.ceil(homeReady*.25)))continue;
   // A support detachment from an active frontier must leave local defenders;
   // don't allow a later same-turn attack branch to immediately remove them.
   const frontierHold=home&&(origin===CAPITALS[nation]||landTravelNeighbors(origin).some(id=>nationWars(nation,game.provinces[id]?.controller)))?(origin===CAPITALS[nation]?12:8):0;
   const localGuards=Object.values(game.armies).filter(g=>g.nation===nation&&g.id!==a.id&&g.location===origin&&g.status==='stationed').sort((g,h)=>g.troops-h.troops||g.id.localeCompare(h.id));
   if(frontierHold&&localGuards.reduce((sum,g)=>sum+g.troops,0)<frontierHold)continue;
   if(target.battle&&target.id===a.location){
    if(!land.canDispatch({action:'join_allied_battle',army:a.id,province:target.id}))continue;
   }else{
    if(a.location===target.id)continue;
    const attack=target.battle&&target.role==='attacker',route=aiScopedLandRoute(nation,a.location,target.id,attack);
    if(!route||route.slice(0,attack?-1:undefined).some(id=>game.provinces[id]?.controller!==nation&&!passage(nation,game.provinces[id]?.controller)))continue;
    if(!land.canDispatch({action:'march',army:a.id,destination:target.id,attack})||aiLandEta(nation,a,route,visible)>target.deadline)continue;
   }
   const power=target.power(a)*target.friendlyFactor;
   if(target.friendly+power<target.enemy*.85||power<Math.min(6,target.enemy*.15))continue;
   const route=a.location===target.id?[]:aiScopedLandRoute(nation,a.location,target.id,target.battle&&target.role==='attacker');
   const eta=aiLandEta(nation,a,route,visible);
   candidates.push({a,target,frontierHold,localGuards,score:target.priority+Math.min(target.enemy*1.15-target.friendly,power)-eta/dayMs*10,eta});
  }
 }
 candidates.sort((a,b)=>b.score-a.score||a.eta-b.eta||a.target.id.localeCompare(b.target.id)||a.a.id.localeCompare(b.a.id));
 for(const pick of candidates){
  const {a,target}=pick;
  const sent=target.battle?land.command({action:'join_allied_battle',army:a.id,province:target.id}):land.command({action:'march',army:a.id,destination:target.id,attack:false});
  if(!sent)continue;
  if(!target.battle){a.allyDefenseSupport={province:target.id,ally:target.ally,enemies:target.enemies};dirty();}
  let hold=pick.frontierHold;for(const g of pick.localGuards){if(hold<=0)break;land.orderedArmies.add(g.id);hold-=g.troops;}
  return true;
 }
 return false;
}
// A single consolidated capital army must not be permanently pinned by the
// whole-formation garrison rule. Detach a real reserve only when a visible,
// reachable homeland objective warrants it; never create extra troops.
function aiMobilizeCapitalSurplus(nation,observation,visible,land){
 const capital=CAPITALS[nation];
 if(!capital||game.provinces[capital]?.controller!==nation||game.supplyShortages?.[nation]||humanControlsNation(nation))return false;
 const defenders=Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='stationed'&&a.location===capital);
 const total=defenders.reduce((n,a)=>n+a.troops,0),cap=observation.provinces.find(p=>p.id===capital),pressure=observation.threats.find(t=>t.id===capital);
 if(!cap||game.battles?.[capital]||total<22||defenders.some(a=>land.orderedArmies.has(a.id)))return false;
 // Retain sufficient actual defensive power against observed pressure as
 // well as the ordinary 12-troop garrison; never detach from a routed army.
 const defense=defenders.reduce((n,a)=>n+aiLandDefensePower(a),0),required=(pressure?.power||0)*1.15/cap.defenseFactor;
 const objectives=WORLD.regions.filter(p=>game.provinces[p.id]?.owner===nation&&nationWars(nation,game.provinces[p.id]?.controller)&&visible.has(p.id)&&!land.destinations.has(p.id)&&!protectedTreaty(nation,game.provinces[p.id]?.controller)&&!allied(nation,game.provinces[p.id]?.controller)).map(p=>{
  const route=aiScopedLandRoute(nation,capital,p.id,true);
  // No multi-province offensive detour into unknown or occupied territory.
  if(!route||route.slice(0,-1).some(id=>game.provinces[id]?.controller!==nation))return null;
  const enemy=Object.values(game.armies).filter(a=>a.nation!==nation&&a.location===p.id&&visible.has(a.location)&&nationWars(nation,a.nation));
  const resist=enemy.reduce((n,a)=>n+aiLandDefensePower(a),0)*terrainDefense(p.id)*(1+(game.provinces[p.id]?.fort||0)*.25);
  return {id:p.id,route,resist,attack:true};
 }).filter(Boolean);
 // Cover a visible incoming attack at a nearby friendly province even
 // before any territory is lost; the same garrison floor still applies.
 for(const need of aiLandNeeds(nation,observation).filter(t=>t.direct&&t.id!==capital&&!land.destinations.has(t.id))){
  const route=aiScopedLandRoute(nation,capital,need.id,false);
  if(!route||route.some(id=>game.provinces[id]?.controller!==nation))continue;
  const battle=game.battles?.[need.id],remaining=battle?Math.max(0,(battle.endsDay-game.elapsedDays)*DAY_SEC*1000):Infinity;
  objectives.push({id:need.id,route,attack:false,gap:need.gap,deadline:Math.min(need.deadlineMs,remaining),factor:observation.provinces.find(p=>p.id===need.id)?.defenseFactor||1});
 }
 const options=[];
 for(const a of defenders.filter(a=>a.morale>=70&&a.troops>=11&&!a.groupId&&!(a.transferUntil>Date.now()))){
  const perDefense=aiLandDefensePower(a)/a.troops,perAttack=aiLandAttackPower(a)/a.troops;
  if(perDefense<=0||perAttack<=0)continue;
  const available=Math.min(a.troops-1,total-12,Math.floor((defense-required)/perDefense));
  if(available<10)continue;
  for(const t of objectives){
   if(t.attack&&available*perAttack<t.resist*1.35+8)continue;
   // Prefer a nearby recapture without throwing a smaller detachment at a
   // defending stack. The normal march order still validates all access.
   const eta=aiLandEta(nation,a,t.route,visible);
   if(!t.attack&&(eta>t.deadline||available*perDefense*t.factor<t.gap*.7))continue;
   options.push({a,t,amount:available,score:(t.attack?40-t.resist:50+Math.min(30,t.gap))-eta/(DAY_SEC*1000)*8});
  }
 }
 options.sort((x,y)=>y.score-x.score||x.t.id.localeCompare(y.t.id)||x.a.id.localeCompare(y.a.id));
 const pick=options[0];if(!pick)return false;
 // Existing split order enforces unit limits, preserves commander and
 // experience, and conserves troops. Identify the newly created unit only.
 const prior=new Set(Object.keys(game.armies));
 if(!land.command({action:'split_army',army:pick.a.id,amount:pick.amount}))return false;
 const mobile=Object.values(game.armies).find(a=>!prior.has(a.id)&&a.nation===nation&&a.location===capital);
 if(!mobile)return false;
 // Keep the remaining garrison out of further same-turn orders.
 land.orderedArmies.add(pick.a.id);
 return land.command({action:'march',army:mobile.id,destination:pick.t.id,attack:pick.t.attack});
}
// A sustained visible occupied homeland objective is a campaign, not a
// reflex attack. Gather a credible reserve-aware force with ordinary orders.
function aiHomeFoothold(nation,day,observation,visible,knownArmies,land,strategicPlan,doctrine){
 if(humanControlsNation(nation)||game.supplyShortages?.[nation]||game.provinces[CAPITALS[nation]]?.controller!==nation)return null;
 const id=strategicPlan?.objective,p=game.provinces[id],enemy=p?.controller;
 if(!id||!p||p.owner!==nation||enemy===nation||!visible.has(id)||game.battles?.[id]||land.destinations.has(id)||!nationWars(nation,enemy)||allied(nation,enemy)||protectedTreaty(nation,enemy))return null;
 const review=game.aiWarReviews?.[aiWarKey(nation,enemy)];
 if(!review||day-review.lastActivityDay<3)return null;
 // Do not divert resources or troops from a direct or unrelated emergency.
 if(aiLandNeeds(nation,observation).some(t=>t.direct||t.sources.some(s=>s!==id)))return null;
 const known=knownArmies(),defenders=known.filter(a=>a.location===id&&a.troops>0&&nationWars(nation,a.nation));
 if(!defenders.length||defenders.some(a=>!['stationed','routed'].includes(a.status)||allied(nation,a.nation)||protectedTreaty(nation,a.nation)))return null;
 const fronts=landTravelNeighbors(id).filter(x=>game.provinces[x]?.controller===nation&&game.provinces[x]?.owner===nation&&x!==CAPITALS[nation]&&!game.battles?.[x]&&!observation.threats.some(t=>t.id===x&&(t.direct||t.sources.some(s=>s!==id))));
 if(!fronts.length)return null;
 const resistance=defenders.reduce((v,a)=>v+aiLandDefensePower(a),0)*terrainDefense(id)*(1+(p.fort||0)*.25);
 const required=resistance*Math.max(1.5,doctrine.ratio)+8;
 const units=Object.values(game.armies).filter(a=>a.nation===nation),home=units.filter(a=>a.status==='stationed'&&game.provinces[a.location]?.controller===nation);
 const total=home.reduce((v,a)=>v+a.troops,0),reserve=Math.max(12,Math.ceil(units.reduce((v,a)=>v+a.troops,0)*doctrine.reserve));
 const ready=home.filter(a=>a.troops>=8&&a.morale>=75&&!a.route?.length&&!a.fieldRetreat&&!a.routedWithdrawal&&!a.battleJoin&&!a.allyDefenseSupport&&!a.targetPursuit&&!a.transfer&&!(a.transferUntil>Date.now())&&!a.bombardTarget&&!a.supportTarget&&!land.orderedArmies.has(a.id)&&!game.battles?.[a.location]);
 const attacks=ready.filter(a=>fronts.includes(a.location)&&land.canDispatch({action:'march',army:a.id,destination:id,attack:true})).map(a=>({a,attack:aiLandAttackPower(a),stage:a.location,front:true}));
 // Only existing legal own roads and surplus donors free of other front
 // threats can prepare at our staging area. No distant enemy private plans.
 const donors=[];
 for(const a of ready.filter(a=>!fronts.includes(a.location)&&!observation.threats.some(t=>t.id===a.location)&&(a.location===CAPITALS[nation]||!landTravelNeighbors(a.location).some(x=>nationWars(nation,game.provinces[x]?.controller)&&x!==id)))){
  // Rear, including a genuine whole surplus at the capital. Leave all
  // normal reserve checks in force; a partial split is unnecessary here.
  const options=fronts.map(stage=>{const route=aiScopedLandRoute(nation,a.location,stage,false);return route&&route.every(x=>game.provinces[x]?.controller===nation)&&land.canDispatch({action:'march',army:a.id,destination:stage,attack:false})?{stage,eta:aiLandEta(nation,a,route,visible)}:null;}).filter(Boolean).sort((a,b)=>a.eta-b.eta||a.stage.localeCompare(b.stage));
  if(options.length)donors.push({a,attack:aiLandAttackPower(a),...options[0],front:false});
 }
 const potential=[...attacks,...donors];
 // Compute optimistic upper bound only for deciding whether to rebuild
 // sustainable capacity, never for authorizing a march.
 let budget=Math.max(0,total-reserve),upper=0;for(const x of potential.slice().sort((a,b)=>b.attack/b.a.troops-a.attack/a.a.troops||a.a.id.localeCompare(b.a.id))){const n=Math.min(budget,x.a.troops);upper+=x.attack*n/x.a.troops;budget-=n;if(budget<=0)break;}
 return {id,fronts,required,attacks,donors,total,reserve,shortfall:Math.max(0,required-upper)};
}
function aiPickHomeMuster(options,required,legal){
 const sorted=options.slice().sort((x,y)=>y.attack-x.attack||Number(y.front)-Number(x.front)||x.a.id.localeCompare(y.a.id)).slice(0,12);
 // Restrict the home campaign to a small group. Search a bounded shortlist,
 // not every army in the world. A candidate must satisfy combined reserves.
 let checks=0;const maxChecks=256;
 for(let size=2;size<=6&&checks<maxChecks;size++){
  const search=(at,group,power)=>{
   if(checks>=maxChecks)return null;
   if(group.length===size){if(power<required)return null;checks++;return legal(group)?group:null;}
   const n=size-group.length;if(sorted.length-at<n||power+sorted.slice(at,at+n).reduce((v,x)=>v+x.attack,0)<required)return null;
   for(let i=at;i<=sorted.length-n&&checks<maxChecks;i++){const r=search(i+1,[...group,sorted[i]],power+sorted[i].attack);if(r)return r;}
   return null;
  };
  const found=search(0,[],0);if(found)return found;
 }
 return [];
}
function aiCoordinateHomeMuster(nation,muster,land){
 if(!muster)return false;
 const {id,attacks,donors,required,total,reserve}=muster;
 // Existing one-army assaults remain responsible for clearly sufficient
 // solitary formations; this function is specifically group preparation.
 if(attacks.some(x=>x.attack>=required&&total-x.a.troops>=reserve))return false;
 const attackMsg=group=>({action:new Set(group.map(x=>x.a.location)).size===1?'march_group':'march_sync',armies:group.map(x=>x.a.id),destination:id,attack:true});
 const legal=group=>{
  if(total-group.reduce((v,x)=>v+x.a.troops,0)<reserve)return false;
  const fronts=group.filter(x=>x.front);
  if(fronts.length&&!land.canDispatch(attackMsg(fronts)))return false;
  for(const origin of new Set(group.filter(x=>!x.front).map(x=>x.a.location))){
   const leaving=group.filter(x=>!x.front&&x.a.location===origin);
   // A cohort from one rear origin must depart legally together; cannot
   // accumulate individually permissible deployments beyond the reserve.
   if(new Set(leaving.map(x=>x.stage)).size!==1)return false;
   if(!land.canDispatch({action:'march_group',armies:leaving.map(x=>x.a.id),destination:leaving[0].stage,attack:false}))return false;
  }
  return true;
 };
 const actual=aiPickHomeMuster(attacks,required,legal);
 if(actual.length>=2&&land.command(attackMsg(actual)))return true;
 // Only stage when a presently real viable cohort exists, not because of
 // hypothetical future recruit payments. A subsequent day reassesses odds.
 const pending=new Set(Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='marching'&&a.route?.length&&!a.pausedAt).map(a=>a.route.at(-1)));
 const potential=aiPickHomeMuster([...attacks,...donors.filter(x=>!pending.has(x.stage))],required,legal);
 if(!potential.length)return false;
 const donor=potential.filter(x=>!x.front).sort((x,y)=>x.eta-y.eta||y.attack-x.attack||x.a.id.localeCompare(y.a.id))[0];
 if(!donor||!land.command({action:'march',army:donor.a.id,destination:donor.stage,attack:false}))return false;
 // Do not strip a promised cohort in the same daily pass. Next day and
 // tactical emergencies may reconsider, and a completed group is rechecked.
 for(const x of potential.filter(x=>x.front))land.orderedArmies.add(x.a.id);
 return true;
}
// A maritime war opens only after real troops have loaded and the normal
// sail order has committed an observed viable landing route. Timed loading
// itself occurs at peace, and a plan is revalidated from saved state.
function aiMaritimeOpening(nation,day,own,visible,knownArmies,land,strategicPlan,strength,rivalPower,prepare){
 const known=knownArmies(),now=Date.now(),ctx=navalContactContext(nation,now,visible);
 const ships=Object.values(game.fleets||{}),friendly=ships.filter(f=>f.nation===nation);
 const observed=ships.filter(f=>f.nation!==nation&&f.shipType!=='transport').map(f=>observedFleetContact(f,ctx)).filter(c=>c&&!c.moving);
 const safe=(target,id)=>!observed.some(c=>c.fleet.nation===target&&c.endpoint===id);
 const eligible=f=>!!f&&f.nation===nation&&f.shipType==='transport'&&(f.hp??SHIPS.transport.hp)>=SHIPS.transport.hp*.75&&!f.route.length&&!f.navalPursuit&&PORTS.has(f.location)&&game.provinces[f.location]?.controller===nation;
 const destination=(f,target,id,power,nationalStrength)=>{
  if(!target||target===nation||game.provinces[id]?.controller!==target||!PORTS.has(id)||!visible.has(id)||game.eliminated?.includes(target)||allied(nation,target)||protectedTreaty(nation,target)||aiPeaceCooling(nation,target,day)||relation(nation,target)>=20||(game.protectorates||[]).some(p=>p.overlord===nation&&p.subject===target))return null;
  if(!safe(target,id)||!safe(target,f.location)||landTravelNeighbors(f.location).some(p=>game.provinces[p]?.controller===target))return null;
  const opposition=rivalPower(target),ratio=relation(nation,target)<=-35?1.45:1.6;
  if(nationalStrength<opposition*ratio+12)return null;
  const route=initialNavalRoute(f.location,id);
  if(!route?.length)return null;
  const defenders=known.filter(a=>a.nation!==nation&&a.location===id&&a.troops>0&&visible.has(a.location));
  if(defenders.some(a=>a.nation!==target))return null;
  const resistance=defenders.reduce((n,a)=>n+aiLandDefensePower(a),0)*terrainDefense(id)*(1+(game.provinces[id]?.fort||0)*.25);
  return power>=resistance*1.6+8?{route,resistance}:null;
 };
 const stored=game.aiMaritimePlans?.[nation],clear=()=>{if(game.aiMaritimePlans?.[nation]){delete game.aiMaritimePlans[nation];dirty();}};
 if(stored){
  const f=game.fleets?.[stored.fleet],a=game.armies[stored.army];
  if(!eligible(f)||f.location!==stored.origin||game.wars.some(w=>w.includes(nation))||humanControlsNation(nation)||game.supplyShortages?.[nation]||strategicPlan.posture==='recovery'||!own.includes(CAPITALS[nation])||(game.protectorates||[]).some(p=>p.subject===nation)||day-stored.day>4){clear();return false;}
  const local=Object.values(game.armies).filter(a=>a.nation===nation&&a.location===f.location&&a.status==='stationed');
  const garrison=local.reduce((n,a)=>n+a.troops,0),floor=stored.floor;
  // Still loading: retain the peace plan only while the original route and
  // visible landing are viable and actual reserved troops leave the floor.
  if(f.transfer?.action==='embark'&&f.transfer.army===stored.army&&f.transfer.amount===stored.amount&&a&&a.troops>=stored.amount&&garrison-stored.amount>=floor&&destination(f,stored.target,stored.id,aiLandAttackPower(a)*stored.amount/a.troops,strength))return true;
  const cargo=cargoUnits(f),loaded=cargo.reduce((n,a)=>n+a.troops,0),power=cargo.reduce((n,a)=>n+aiLandAttackPower(a),0);
  if(f.transfer||loaded!==stored.amount||loaded<12||garrison<floor||!destination(f,stored.target,stored.id,power,strength+loaded)){clear();return false;}
  // At peace, sailing neutral waters is lawful; use it to commit the actual
  // already-loaded route first, so a failed sail never declares a war.
  const escort=friendly.find(e=>e.id!==f.id&&e.shipType!=='transport'&&(e.hp??SHIPS[e.shipType].hp)>=SHIPS[e.shipType].hp*.75&&e.location===f.location&&!e.cargo&&!e.route.length&&!e.transfer&&!e.navalPursuit);
  const sailed=(escort&&land.command({action:'escort_sail',fleet:f.id,escort:escort.id,destination:stored.id}))||land.command({action:'sail',fleet:f.id,destination:stored.id});
  clear();if(!sailed||!land.command({action:'declare_war',target:stored.target}))return false;
  strategicPlan.posture='offensive';strategicPlan.objective=stored.id;strategicPlan.reviewDay=day;
  return true;
 }
 if(!prepare)return false;
 const plans=[];
 for(const f of friendly.filter(f=>eligible(f)&&!f.cargo&&!f.transfer)){
  const local=Object.values(game.armies).filter(a=>a.nation===nation&&a.location===f.location&&a.status==='stationed'&&!a.transferUntil&&!land.orderedArmies.has(a.id));
  const garrison=local.reduce((n,a)=>n+a.troops,0),floor=f.location===CAPITALS[nation]?12:Math.max(10,Math.ceil(garrison*.25));
  if(garrison-floor<12)continue;
  for(const a of local.filter(a=>a.morale>=75&&!a.groupId)){
   const amount=Math.min(a.troops,freeBerths(f),garrison-floor);
   if(amount<12)continue;
   const actualCount=Object.values(game.armies).filter(u=>u.nation===nation).length+(game.queues||[]).filter(q=>q.nation===nation&&q.type==='recruit').length+friendly.flatMap(cargoUnits).length;
   if(amount<a.troops&&actualCount>=100)continue;
   const power=aiLandAttackPower(a)*amount/a.troops;
   for(const id of PORTS){
    const target=game.provinces[id]?.controller,d=destination(f,target,id,power,strength);
    if(!d)continue;
    const eta=d.route.reduce((ms,p,i)=>ms+seaLegTime(i?d.route[i-1]:f.location,p,SHIPS.transport.speed),0);
    plans.push({f,a,id,target,amount,floor,score:40-d.resistance*.5+(20-relation(nation,target))*.2-eta/(DAY_SEC*1000)*6});
   }
  }
 }
 const pick=plans.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)||a.f.id.localeCompare(b.f.id)||a.a.id.localeCompare(b.a.id))[0];
 if(!pick||!land.command({action:'embark',fleet:pick.f.id,army:pick.a.id,amount:pick.amount}))return false;
 game.aiMaritimePlans??={};game.aiMaritimePlans[nation]={fleet:pick.f.id,army:pick.a.id,target:pick.target,id:pick.id,origin:pick.f.location,amount:pick.amount,floor:pick.floor,day};dirty();
 return true;
}
// An autonomous declaration needs an actual opening campaign, not merely a
// favorable national troop count. Use visible border positions and the normal
// game orders; while unready, stage on owned territory instead of starting an
// abstract war. A capital detachment retains its garrison and actual troops.
function aiOffensiveInitiative(nation,day,own,visible,knownArmies,land,strategicPlan,strength,doctrine){
 let rivalObservation=null;const rivalPower=t=>Math.max(24,Object.values(game.provinces).filter(p=>p.controller===t).length*8,(rivalObservation??=knownArmies()).filter(a=>a.nation===t&&visible.has(a.location)).reduce((n,a)=>n+aiLandDefensePower(a),0));
 if(game.aiMaritimePlans?.[nation])return aiMaritimeOpening(nation,day,own,visible,knownArmies,land,strategicPlan,strength,rivalPower,false);
 if(humanControlsNation(nation)||strategicPlan.posture==='recovery'||day<10||day%10!==0||game.wars.some(w=>w.includes(nation))||strength<40||game.supplyShortages?.[nation]||!own.includes(CAPITALS[nation]))return false;
 if((game.protectorates||[]).some(p=>p.subject===nation))return false;
 const known=knownArmies(),owned=new Set(own),capital=CAPITALS[nation],now=Date.now();
 const all=Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='stationed'&&owned.has(a.location));
 const ready=all.filter(a=>!a.shipType&&a.morale>=75&&a.troops>=10&&!a.groupId&&!(a.transferUntil>now)&&!land.orderedArmies.has(a.id));
 const borders=new Map();
 for(const origin of own)for(const id of landTravelNeighbors(origin)){
  const target=game.provinces[id]?.controller;
  if(!target||target===nation||game.eliminated?.includes(target)||allied(nation,target)||protectedTreaty(nation,target)||aiPeaceCooling(nation,target,day)||relation(nation,target)>=20||!visible.has(id)||(game.protectorates||[]).some(p=>p.overlord===nation&&p.subject===target))continue;
  const list=borders.get(target)||[];list.push({origin,id});borders.set(target,list);
 }
 const plans=[];
 for(const [target,edges] of borders){
  const opposition=rivalPower(target);
  // Keep the customary national margin but allow an especially hostile
  // historical/organic rival a slightly less conservative threshold when
  // an observed local opening is actually strong enough.
  const nationalRatio=relation(nation,target)<=-35?1.45:1.6;
  if(strength<opposition*nationalRatio+12)continue;
  for(const {origin,id} of edges){
   const defenders=known.filter(a=>a.nation!==nation&&a.location===id&&visible.has(a.location)&&a.troops>0);
   if(defenders.some(a=>a.nation!==target))continue;
   const resist=defenders.reduce((n,a)=>n+aiLandDefensePower(a),0)*terrainDefense(id)*(1+(game.provinces[id]?.fort||0)*.25);
   const required=resist*Math.max(1.5,doctrine.ratio||1.6)+8;
   for(const a of ready){
    const route=a.location===origin?[]:shortestRoute(a.location,origin,x=>owned.has(x));
    if(!route||route.length>6||route.some(x=>!owned.has(x))||land.destinations.has(origin)&&route.length)continue;
    const local=all.filter(u=>u.location===a.location);
    const total=local.reduce((n,u)=>n+u.troops,0);
    // Preserve the capital floor and leave enough power to withstand other
    // visible prospective rival units near the donor. The intended target's
    // defending stack is already counted in required; other contacts matter.
    const borderPressure=known.filter(e=>e.nation===target&&visible.has(e.location)&&e.location!==id&&(e.location===a.location||landTravelEdge(a.location,e.location))).reduce((n,e)=>n+aiLandAttackPower(e),0);
    const defense=local.reduce((n,u)=>n+aiLandDefensePower(u),0),perDefense=aiLandDefensePower(a)/a.troops;
    if(!(perDefense>0))continue;
    const floor=a.location===capital?12:0;
    const keep=Math.max(floor,Math.ceil(borderPressure*1.15/(terrainDefense(a.location)*(1+(game.provinces[a.location]?.fort||0)*.25)*perDefense)));
    // Existing other troops count toward the floor, but not beyond actual
    // defensive power when the visible donor pressure is substantial.
    const amount=Math.min(a.troops,total-keep,Math.floor((defense-borderPressure*1.15/(terrainDefense(a.location)*(1+(game.provinces[a.location]?.fort||0)*.25)))/perDefense));
    if(amount<10||aiLandAttackPower(a)*amount/a.troops<required)continue;
    const split=amount<a.troops;
    if(split&&Object.values(game.armies).filter(u=>u.nation===nation).length>=100)continue;
    const eta=aiLandEta(nation,a,[...route,id],visible);
    if(!Number.isFinite(eta))continue;
    const immediate=!route.length;
    const score=(immediate?50:0)+(game.provinces[id].owner===nation?35:0)+(BYID.get(id).resource==='food'?8:0)+(PORTS.has(id)?5:0)-resist*.5+(20-relation(nation,target))*.2+(strength-opposition*nationalRatio)*.1-eta/(DAY_SEC*1000)*6;
    plans.push({a,target,id,origin,route,amount,split,immediate,score});
   }
  }
 }
 plans.sort((a,b)=>b.score-a.score||a.target.localeCompare(b.target)||a.id.localeCompare(b.id)||a.a.id.localeCompare(b.a.id));
 const pick=plans[0];if(!pick)return aiMaritimeOpening(nation,day,own,visible,knownArmies,land,strategicPlan,strength,rivalPower,true);
 // Stage inside our own country without a declaration until the army is
 // physically ready. Once the border army is ready, declare by the existing
 // diplomacy order and issue the actual attack in this same AI turn.
 let mobile=pick.a;
 if(pick.split){
  const before=new Set(Object.keys(game.armies));
  if(!land.command({action:'split_army',army:pick.a.id,amount:pick.amount}))return false;
  mobile=Object.values(game.armies).find(a=>a.nation===nation&&!before.has(a.id)&&a.location===pick.a.location);
  if(!mobile)return false;
  land.orderedArmies.add(pick.a.id);
 }
 if(!pick.immediate)return land.command({action:'march',army:mobile.id,destination:pick.origin,attack:false});
 if(!land.command({action:'declare_war',target:pick.target}))return false;
 strategicPlan.posture='offensive';strategicPlan.objective=pick.id;strategicPlan.reviewDay=day;
 return land.command({action:'march',army:mobile.id,destination:pick.id,attack:true});
}
function aiNavalTurn(nation,day,own,visible,knownArmies,command,orderedArmies,strategicPlan,cashReserve){
 // Only use public land visibility for prospective landings and public stationary maritime contacts for naval threats.
 const now=Date.now(),ctx=navalContactContext(nation,now,visible),fleets=Object.values(game.fleets||{}).filter(f=>f.nation===nation);
 const enemies=Object.values(game.fleets||{}).filter(f=>f.nation!==nation&&nationWars(nation,f.nation)&&!allied(nation,f.nation)&&!protectedTreaty(nation,f.nation)).map(f=>observedFleetContact(f,ctx)).filter(c=>c&&!c.moving).map(c=>({id:c.fleet.id,nation:c.fleet.nation,location:c.endpoint,shipType:c.fleet.shipType,hp:c.fleet.hp??SHIPS[c.fleet.shipType].hp}));
 const hostile=id=>{const owner=game.provinces[id]?.controller;return visible.has(id)&&owner&&nationWars(nation,owner)&&!allied(nation,owner)&&!protectedTreaty(nation,owner)};
 const ready=f=>game.fleets[f.id]&&!f.route.length&&!f.transfer&&!f.navalPursuit;
 const hull=f=>(f.hp??SHIPS[f.shipType].hp)/SHIPS[f.shipType].hp;
 const routeCache=new Map(),route=(from,to)=>{const k=from+':'+to;if(!routeCache.has(k)){const r=seaRoute(from,to);routeCache.set(k,r===null?null:{legs:r,ms:r.reduce((s,id,i)=>s+seaLegTime(i?r[i-1]:from,id),0)});}return routeCache.get(k)};
 const threatened=id=>enemies.some(e=>e.location===id&&e.shipType!=='transport');
 const safePort=f=>own.filter(id=>PORTS.has(id)&&!threatened(id)).map(id=>({id,r:route(f.location,id)})).filter(x=>x.r!==null).sort((a,b)=>a.r.ms-b.r.ms||a.id.localeCompare(b.id))[0]?.id;
 const targetPorts=(f,power)=>[...PORTS].filter(id=>hostile(id)&&!threatened(id)).map(id=>({id,r:route(f.location,id),defense:knownArmies().filter(a=>a.location===id&&a.nation!==nation&&a.status==='stationed').reduce((n,a)=>n+aiLandDefensePower(a),0)*(1+(game.provinces[id]?.fort||0)*.25)*terrainDefense(id)})).filter(x=>x.r!==null&&power>=x.defense*1.6+8).sort((a,b)=>a.r.ms-b.r.ms||a.id.localeCompare(b.id));
 const cargoPower=f=>cargoUnits(f).reduce((n,a)=>n+aiLandAttackPower(a),0);
 const reserved=new Set();
 // Low-hull vessels withdraw, and repair only using the normal paid order with a treasury floor.
 for(const f of fleets.filter(f=>ready(f)&&hull(f)<.75)){
  if(game.provinces[f.location]?.controller!==nation||threatened(f.location)){
   const id=safePort(f);if(id&&id!==f.location&&command({action:'sail',fleet:f.id,destination:id}))reserved.add(f.id);
  }else{
   const restored=Math.min(30,SHIPS[f.shipType].hp-(f.hp??SHIPS[f.shipType].hp));
   if(!blockadedPorts().includes(f.location)&&now>=(f.nextRepair||0)&&game.treasury[nation]>=cashReserve+Math.ceil(restored/3)&&stock(nation).timber>=Math.ceil(restored/5)&&stock(nation).iron>=Math.ceil(restored/10))command({action:'repair_ship',fleet:f.id});
  }
  reserved.add(f.id);
 }
 const atWar=game.wars.some(w=>w.includes(nation)),canOffend=atWar&&!game.supplyShortages?.[nation]&&strategicPlan.posture!=='recovery';
 // A home-port blockade is a defensive emergency, not an offensive raid.
 // Existing code only hunted ships at enemy-controlled ports, leaving an
 // observable blockade unchallenged even with a stronger nearby warship.
 const navalPower=f=>SHIPS[f.shipType].attack*hull(f);
 if(atWar){
  const blocked=own.filter(id=>PORTS.has(id)&&enemies.some(e=>e.location===id)).map(id=>{
   const hostilePower=enemies.filter(e=>e.location===id).reduce((n,e)=>n+navalPower(e),0);
   const committed=fleets.filter(f=>f.shipType!=='transport'&&(f.route?.at(-1)===id||!f.route.length&&f.location===id)).reduce((n,f)=>n+navalPower(f),0);
   return {id,need:hostilePower*1.15-committed};
  }).filter(p=>p.need>0).sort((a,b)=>Number(b.id===CAPITALS[nation])-Number(a.id===CAPITALS[nation])||b.need-a.need||a.id.localeCompare(b.id));
  for(const p of blocked){
   const relief=fleets.filter(f=>f.shipType!=='transport'&&!f.cargo&&!reserved.has(f.id)&&ready(f)&&hull(f)>=.75&&f.location!==p.id&&game.provinces[f.location]?.controller===nation&&!enemies.some(e=>e.location===f.location)&&navalPower(f)>=p.need).map(f=>({f,r:route(f.location,p.id)})).filter(x=>x.r?.legs.length).sort((a,b)=>a.r.ms-b.r.ms||navalPower(b.f)-navalPower(a.f)||a.f.id.localeCompare(b.f.id))[0];
   if(relief&&command({action:'sail',fleet:relief.f.id,destination:p.id}))reserved.add(relief.f.id);
  }
 }

 // Existing cargo is considered before empty ships; a peace treaty, shortage or lost contact returns cargo to friendly soil.
 for(const f of fleets.filter(f=>ready(f)&&f.cargo&&!reserved.has(f.id))){
  const target=canOffend?targetPorts(f,cargoPower(f))[0]:null;
  if(target){
   if(target.id===f.location)command({action:'disembark',fleet:f.id});
   else{
    const escort=fleets.find(e=>e.id!==f.id&&!reserved.has(e.id)&&ready(e)&&!e.cargo&&e.shipType!=='transport'&&hull(e)>=.75&&e.location===f.location);
    if(escort&&command({action:'escort_sail',fleet:f.id,escort:escort.id,destination:target.id}))reserved.add(escort.id);
    else command({action:'sail',fleet:f.id,destination:target.id});
   }
  }else if(game.provinces[f.location]?.controller===nation)command({action:'disembark',fleet:f.id});
  else{const id=safePort(f);if(id&&id!==f.location)command({action:'sail',fleet:f.id,destination:id});}
  reserved.add(f.id);
 }
 // Do not load or march soldiers to port just because a transport is waiting. A known adequate landing must exist.
 for(const f of fleets.filter(f=>ready(f)&&!f.cargo&&f.shipType==='transport'&&!reserved.has(f.id))){
  if(game.provinces[f.location]?.controller!==nation){const id=safePort(f);if(id&&id!==f.location)command({action:'sail',fleet:f.id,destination:id});continue;}
  if(!canOffend||threatened(f.location))continue;
  const local=Object.values(game.armies).filter(a=>a.nation===nation&&a.location===f.location&&a.status==='stationed');
  // Pending departures and transfers should not count toward remaining defenders.
  const departing=fleets.filter(e=>e.transfer?.action==='embark'&&e.location===f.location).reduce((n,e)=>n+(e.transfer.amount||0),0);
  const garrison=local.filter(a=>!orderedArmies.has(a.id)||a.transferUntil).reduce((n,a)=>n+a.troops,0)-departing;
  const floor=f.location===CAPITALS[nation]?12:Math.max(10,Math.ceil(garrison*.25));
  const frontier=landTravelNeighbors(f.location).some(id=>hostile(id));
  if(frontier)continue;
  const plans=local.filter(a=>a.troops>=12&&a.morale>=75&&!a.transferUntil&&!orderedArmies.has(a.id)).map(a=>{const amount=Math.min(freeBerths(f),a.troops,Math.max(0,garrison-floor));return {a,amount,target:amount>=12?targetPorts(f,aiLandAttackPower({...a,troops:amount})).find(x=>x.id!==f.location):null};}).filter(p=>p.target).sort((a,b)=>a.target.r.ms-b.target.r.ms||b.amount-a.amount||a.a.id.localeCompare(b.a.id));
  if(plans.length){const p=plans[0];command({action:'embark',fleet:f.id,army:p.a.id,amount:p.amount});}
 }
 // Warships never chase unobserved targets or send empty cargo transports on blockade duty.
 if(day%5===0&&canOffend)for(const f of fleets.filter(f=>ready(f)&&!f.cargo&&f.shipType!=='transport'&&!reserved.has(f.id)&&hull(f)>=.75)){
  const targets=enemies.filter(e=>e.location!==f.location&&hostile(e.location)&&route(f.location,e.location)?.legs.length&&SHIPS[f.shipType].attack*hull(f)>=SHIPS[e.shipType].attack*(e.hp/SHIPS[e.shipType].hp)).map(e=>({...e,r:route(f.location,e.location)})).sort((a,b)=>a.r.ms-b.r.ms||a.id.localeCompare(b.id));
  if(targets.length){command({action:'sail',fleet:f.id,destination:targets[0].location});continue;}
  // Preserve independent blockade duty, but avoid unobserved and battery-protected destinations.
  const claimed=new Set(fleets.filter(e=>e.id!==f.id&&e.shipType!=='transport').map(e=>e.route.at(-1)||e.location));
  const ports=[...PORTS].filter(id=>hostile(id)&&!claimed.has(id)&&!threatened(id)&&!(game.provinces[id]?.fort||0)).map(id=>({id,r:route(f.location,id)})).filter(x=>x.r!==null).map(x=>({...x,score:provinceYield(x.id,game.provinces[x.id])+(BYID.get(x.id).resource==='food'?12:0)+(game.provinces[x.id].tradingpost||0)*3-x.r.legs.length*3+(x.id===f.location?8:0)})).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  if(ports.length&&ports[0].id!==f.location)command({action:'sail',fleet:f.id,destination:ports[0].id});
 }
}
// Offer a small surplus parcel to a friendly computer-controlled trading partner.
// Public potential, not secret stock, infrastructure, troop strength or production.
// Static map resources plus visible territorial control imply likely trading needs only.
function aiPublicResourceMix(nation){
 const counts=Object.fromEntries(RESOURCES.map(k=>[k,0]));let total=0;
 for(const p of WORLD.regions){if(game.provinces[p.id]?.controller!==nation||!RESOURCES.includes(p.resource))continue;counts[p.resource]++;total++;}
 return {total,share:Object.fromEntries(RESOURCES.map(k=>[k,total?counts[k]/total:0]))};
}
function aiTradePactCount(nation,day){
 return (game.treaties||[]).filter(t=>t.type==='trade'&&[t.from,t.to].includes(nation)&&(t.endsDay==null||t.endsDay>day)).length;
}
function aiOfferComplementaryTreaty(nation,day,command){
 if(day<5||humanControlsNation(nation)||game.eliminated?.includes(nation)||aiTradePactCount(nation,day)>=2)return false;
 game.aiTradeTreatyDay??={};
 if(day-(game.aiTradeTreatyDay[nation]??-10)<10)return false;
 const pending=(game.treatyOffers||[]).filter(o=>o.type==='trade'&&[o.from,o.to].includes(nation));
 if(pending.length)return false;
 const mine=aiPublicResourceMix(nation);if(!mine.total)return false;
 const candidates=nations.filter(t=>t!==nation&&!humanControlsNation(t)&&!game.eliminated?.includes(t)&&!nationWars(nation,t)&&!allied(nation,t)&&reliability(t)>=55&&relation(nation,t)>=25&&!activeTradeTreaty(nation,t,day)).map(t=>{
  const partner=aiPublicResourceMix(t);const difference=RESOURCES.reduce((v,k)=>v+Math.abs(mine.share[k]-partner.share[k]),0)/2;
  return {t, difference,score:difference*60+relation(nation,t)+(reliability(t)-65)*.3,total:partner.total};
 }).filter(p=>p.total&&p.difference>=.5).sort((a,b)=>b.score-a.score||a.t.localeCompare(b.t));
 // No automatic agreement: normal recipient decision and treaty order remain authoritative.
 for(const p of candidates)if(command({action:'treaty_offer',target:p.t,type:'trade'})){game.aiTradeTreatyDay[nation]=day;dirty();return true;}
 return false;
}
// Historical commerce policy pilot: only NPC Morocco / Denmark–Norway.
// This changes ordinary parcel selection, never a resource yield, price, treaty,
// national stat, historical relation or player command.
function commercialPilotNation(n){return n==='MA'||n==='DK';}
function commercialPilotHarbors(nation){
 const legal=id=>PORTS.has(id)&&game.provinces[id]?.owner===nation&&game.provinces[id]?.controller===nation;
 // Own port blockade is available to the owner. Do not test foreign blockades.
 const own=[...PORTS].filter(legal),blocked=new Set(blockadedPorts()),roots=own.filter(id=>!blocked.has(id)&&SEA_LANES.some(p=>p.includes(id)));
 const reached=new Set(roots),queue=[...roots];
 // The maritime graph uses existing verified sea lanes. A neutral port node is
 // an offshore navigation waypoint, not permission to land troops. Hostile
 // controlled nodes are excluded, so there must be a peaceful route.
 for(let i=0;i<queue.length;i++)for(const pair of SEA_LANES){
  if(!pair.includes(queue[i]))continue;
  const next=pair.find(id=>id!==queue[i]),host=game.provinces[next]?.controller;
  if(!host||reached.has(next)||nationWars(nation,host)||own.includes(next)&&blocked.has(next))continue;
  reached.add(next);queue.push(next);
 }
 return reached;
}
function commercialPilotTarget(nation,target,reached){
 if(!commercialPilotNation(nation)||humanControlsNation(nation)||nation===target||game.eliminated?.includes(nation)||game.eliminated?.includes(target)||nationWars(nation,target)||relation(nation,target)<0||reliability(target)<65)return false;
 const mine=aiPublicResourceMix(nation),their=aiPublicResourceMix(target),difference=RESOURCES.reduce((v,k)=>v+Math.abs(mine.share[k]-their.share[k]),0)/2;
 return mine.total>0&&their.total>0&&difference>=.5&&[...reached].some(id=>game.provinces[id]?.owner===target&&game.provinces[id]?.controller===target);
}
function commercialParcelFloor(nation,resource){
 if(resource!=='food')return 60;
 const atWar=game.wars.some(w=>w.includes(nation));
 return Math.max(20,economyReport(nation).foodDemand*(atWar?8:5));
}
function commercialParcelValid(offer){
 if(!offer||offer.expires<=Math.floor(game.elapsedDays)||!commercialPilotNation(offer.from)||offer.amount!==10||!RESOURCES.includes(offer.resource)||humanControlsNation(offer.from))return false;
 if(!commercialPilotTarget(offer.from,offer.to,commercialPilotHarbors(offer.from)))return false;
 return stock(offer.from)[offer.resource]>=commercialParcelFloor(offer.from,offer.resource)+offer.amount;
}
function forgetCommercialParcel(id){
 if(!Object.hasOwn(game.aiCommercialParcelOffers||{},id))return;
 delete game.aiCommercialParcelOffers[id];if(!Object.keys(game.aiCommercialParcelOffers).length)delete game.aiCommercialParcelOffers;
}
function pruneCommercialParcels(){
 if(!game.aiCommercialParcelOffers)return;
 for(const id of Object.keys(game.aiCommercialParcelOffers)){
  const offer=(game.tradeOffers||[]).find(o=>o.id===id);
  if(!offer||offer.expires<=Math.floor(game.elapsedDays)||humanControlsNation(offer.from)||game.eliminated?.includes(offer.from)||game.eliminated?.includes(offer.to)||nationWars(offer.from,offer.to)){
   if(offer)game.tradeOffers=game.tradeOffers.filter(o=>o.id!==id);forgetCommercialParcel(id);dirty();
  }
 }
}
function aiOfferSurplusTrade(nation,day,foodTarget,command){
 if(day<5||humanControlsNation(nation)||game.eliminated?.includes(nation))return false;
 game.aiSurplusTradeDay??={};
 if(day-(game.aiSurplusTradeDay[nation]??-10)<10)return false;
 const pending=(game.tradeOffers||[]).filter(o=>o.from===nation&&o.expires>day);
 if(pending.length)return false;
 let partners=nations.filter(t=>t!==nation&&!humanControlsNation(t)&&!game.eliminated?.includes(t)&&Object.values(game.provinces).some(p=>p.controller===t)&&!nationWars(nation,t)&&(allied(nation,t)||activeTradeTreaty(nation,t,day))).sort((a,b)=>relation(nation,b)-relation(nation,a)||reliability(b)-reliability(a)||a.localeCompare(b));
 let pilot=false;
 if(!partners.length&&commercialPilotNation(nation)){
  const reached=commercialPilotHarbors(nation);
  partners=nations.filter(t=>!humanControlsNation(t)&&commercialPilotTarget(nation,t,reached));pilot=partners.length>0;
 }
 if(!partners.length)return false;
 const own=stock(nation),quotes=marketView();
 const available=RESOURCES.map(resource=>({resource,surplus:own[resource]-(resource==='food'?foodTarget:60)})).filter(o=>o.surplus>=20&&quotes[o.resource]?.buy>quotes[o.resource]?.sell&&quotes[o.resource]?.sell>=1);
 if(!available.length)return false;
 // Prefer an export the prospective recipient cannot readily produce from its
 // public territory mix. Actual need and affordability are decided only by it.
 const offers=partners.flatMap(target=>{const {share}=aiPublicResourceMix(target);return available.map(({resource,surplus})=>({target,resource,surplus,score:100*(1-share[resource])+relation(nation,target)*.2+Math.min(10,surplus/20)}));}).sort((a,b)=>b.score-a.score||b.surplus-a.surplus||a.target.localeCompare(b.target)||a.resource.localeCompare(b.resource));
 const {target,resource}=offers[0],amount=10,q=quotes[resource],price=Math.floor(amount*(q.buy+q.sell)/2);
 if(!command({action:'trade_offer',target,resource,amount,price}))return false;
 if(pilot){
  // This private marker comes only from the AI planner's successful normal
  // action, never from a user-provided trade payload or a public offer object.
  const actual=(game.tradeOffers||[]).find(o=>o.from===nation&&o.to===target&&o.resource===resource&&o.amount===amount&&o.price===price&&o.expires>day);
  if(actual){game.aiCommercialParcelOffers??={};game.aiCommercialParcelOffers[actual.id]=true;}
 }
 game.aiSurplusTradeDay[nation]=day;dirty();return true;
}
// Shared existing recipient policy: only the recipient's own shortage and budget can accept an offer.
function aiReviewTradeOffers(nation,foodTarget,reserves,command){
 for(const o of (game.tradeOffers||[]).filter(o=>o.to===nation)){const fair=marketView()[o.resource]?.buy||0;const need=o.resource==='food'?foodTarget:60;const shortage=Math.max(0,need-reserves[o.resource]);const useful=o.amount<=Math.max(shortage*2,10);const cashFloor=o.resource==='food'&&shortage>0?15:45;if(!nationWars(nation,o.from)&&shortage>0&&useful&&o.price<=fair*o.amount&&game.treasury[nation]-o.price>=cashFloor)command({action:'trade_accept',offer:o.id});else command({action:'trade_reject',offer:o.id});}
}
function activeTradeTreaty(a,b,day){return (game.treaties||[]).some(t=>t.type==='trade'&&((t.from===a&&t.to===b)||(t.from===b&&t.to===a))&&(t.endsDay==null||t.endsDay>day));}
// Peace intelligence uses only public ownership/control and encounters witnessed by both sides.
// Legacy saves start observing on the current day: never infer an earlier war duration.
const aiWarKey=(a,b)=>[a,b].sort().join(':');
function aiBilateralOccupation(a,b){return Object.values(game.provinces).some(p=>p.owner===a&&p.controller===b||p.owner===b&&p.controller===a);}
function aiWarContact(a,b){
 const involves=n=>n.includes(a)&&n.includes(b);
 return Object.values(game.battles||{}).some(battle=>involves(battlePartyInfo(battle,battleEngagedUnits(battle)).nations))||
 Object.values(game.roadEngagements||{}).some(e=>e.endsAt>Date.now()&&involves(e.nations||[]))||
 (game.navalBattles||[]).some(e=>e.expires>Date.now()&&involves(e.nations||[]));
}
function reviewAiWarStalls(day){
 game.aiWarReviews??={};const active=new Set();let changed=false;
 for(const pair of game.wars){const [a,b]=pair;if(!a||!b||game.eliminated?.includes(a)||game.eliminated?.includes(b))continue;
  const key=aiWarKey(a,b);if(active.has(key))continue;active.add(key);
  const territory=Object.entries(game.provinces).filter(([,p])=>[a,b].includes(p.owner)||[a,b].includes(p.controller)).sort((x,y)=>x[0].localeCompare(y[0])).map(([id,p])=>[id,p.owner,p.controller]);
  const signature=crypto.createHash('sha256').update(JSON.stringify(territory)).digest('hex');
  const prior=game.aiWarReviews[key];
  if(!prior||!Number.isSafeInteger(prior.firstDay)||!Number.isSafeInteger(prior.lastActivityDay)||prior.firstDay>day||prior.lastActivityDay>day){game.aiWarReviews[key]={firstDay:day,lastActivityDay:day,signature};changed=true;}
  else if(prior.signature!==signature||aiWarContact(a,b)){if(prior.lastActivityDay!==day||prior.signature!==signature){prior.lastActivityDay=day;prior.signature=signature;changed=true;}}
 }
 for(const key of Object.keys(game.aiWarReviews))if(!active.has(key)){delete game.aiWarReviews[key];changed=true;}
 for(const [key,until] of Object.entries(game.aiPeaceCooldown||{}))if(until<=day){delete game.aiPeaceCooldown[key];changed=true;}
 if(changed)dirty();
}
function aiStalemateObligations(a,b){
 // Do not split a linked allied/protectorate front or override an outstanding claimed settlement.
 // War relations, alliances, protectorates and bilateral offers are already public or party-owned.
 const linked=(n,e)=>nations.some(t=>t!==n&&t!==e&&nationWars(t,e)&&(allied(n,t)||(game.protectorates||[]).some(p=>p.subject===n&&p.overlord===t||p.overlord===n&&p.subject===t)));
 return linked(a,b)||linked(b,a)||(game.surrenderSettlements||[]).some(s=>[a,b].includes(s.winner)&&[a,b].includes(s.defeated))||
 (game.peaceOffers||[]).some(o=>[a,b].includes(o.from)&&[a,b].includes(o.to)&&!aiWhitePeace(o));
}
function aiStalemateReady(nation,enemy,day){
 const review=game.aiWarReviews?.[aiWarKey(nation,enemy)];
 if(!review||!nationWars(nation,enemy)||game.eliminated?.includes(enemy)||aiBilateralOccupation(nation,enemy)||aiWarContact(nation,enemy)||aiStalemateObligations(nation,enemy))return false;
 // Multiple wars or own supply/cash pressure make a fruitless front less valuable.
 const strained=game.wars.filter(w=>w.includes(nation)).length>1||game.supplyShortages?.[nation]||game.treasury[nation]<50;
 const wait=(strained?28:35)+(relation(nation,enemy)<=-90?7:0);
 return day-review.firstDay>=wait&&day-review.lastActivityDay>=wait;
}
function aiWhitePeace(offer){return !(offer.cede||[]).length&&!(offer.surrender||[]).length&&!(offer.dmz||[]).length&&!offer.protectorate&&Object.values(offer.reparations||{}).every(v=>v===0);}
function aiOfferStalematePeace(nation,enemy,day,command){
 const review=game.aiWarReviews?.[aiWarKey(nation,enemy)];
 if(humanControlsNation(nation)||!aiStalemateReady(nation,enemy,day)||day-(review.lastOfferDay??-14)<14||(game.peaceOffers||[]).some(o=>[nation,enemy].includes(o.from)&&[nation,enemy].includes(o.to)))return false;
 if(!command({action:'offer_peace',target:enemy}))return false;
 review.lastOfferDay=day;dirty();return true;
}
function rememberAiPeace(a,b){const key=aiWarKey(a,b);if(game.aiWarReviews)delete game.aiWarReviews[key];game.aiPeaceCooldown??={};game.aiPeaceCooldown[key]=Math.floor(game.elapsedDays)+21;}
function aiPeaceCooling(a,b,day){return (game.aiPeaceCooldown?.[aiWarKey(a,b)]??0)>day;}
function aiTurn(day){
 game.peaceOffers??=[];pruneCommercialParcels();
 if(process.env.AI_ENABLED==='0'||!Object.keys(game.players).length)return;
 for(const [n,p] of Object.entries(game.aiMaritimePlans||{}))if(humanControlsNation(n)||day-p.day>4){delete game.aiMaritimePlans[n];dirty();}
 for(const [id,m] of Object.entries(game.aiRedeployments||{}))if(!game.armies[id]||day-m.day>3||humanControlsNation(game.armies[id].nation)){delete game.aiRedeployments[id];dirty();}

 reviewAiWarStalls(day);
 const human=new Set(Object.values(game.players).filter(p=>isPlayableNation(p.nation)).map(p=>p.nation));
 for(const nation of nations){if(human.has(nation))continue;
 const own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===nation);
 if(!own.length)continue;
 const intelPartners=sharedSightPartners(nation),visible=formationVisibility(nation,intelPartners);
 const knownArmies=()=>Object.values(game.armies).filter(a=>intelPartners.has(a.nation)||visible.has(a.location)).map(a=>intelPartners.has(a.nation)?a:{...a,route:[]});
 const knownFleets=()=>Object.values(game.fleets||{}).filter(f=>intelPartners.has(f.nation)||visible.has(f.location)).map(f=>f.nation===nation?f:{...f,route:[],cargo:undefined});
 const landObservation=aiLandObservation(nation,own,knownArmies(),visible),land=aiLandCommandContext(nation,landObservation,visible,true),{command,orderedArmies}=land;
 aiCoordinateBattleRelief(nation,landObservation,visible,knownArmies,land);

 const armies=knownArmies().filter(a=>a.nation===nation);
 const year=1780+Math.floor(game.elapsedDays/365.2425);
 for(const [id,name,available,specialty] of HISTORICAL_COMMANDERS[nation]||[]){
 if(!commanderEligible(id,available))continue;
 let leader=game.commanders?.[id];
 if(!leader&&!commanderExit(id)&&activeCommanders(nation).length<MAX_ACTIVE_COMMANDERS&&game.treasury[nation]>=20&&own.includes(CAPITALS[nation])){command({action:'commander_recruit',commander:id});leader=game.commanders?.[id];}
 if(leader?.status!=='available')continue;
 const candidates=[...armies,...knownFleets().filter(f=>f.nation===nation)].filter(a=>a.location===leader.location&&!a.route?.length&&!a.commander&&(specialty==='naval'?!!a.shipType:!a.shipType)).sort((a,b)=>{const p=COMMANDER_PROFICIENCIES[id]||{};const score=u=>((p[u.shipType?'naval':u.unitType||'infantry']||0)*3+(u.unitType===specialty?.1:0))*(u.troops||u.hp||0);return score(b)-score(a)||(b.troops||b.hp||0)-(a.troops||a.hp||0);});
 if(candidates.length)command({action:'commander_assign',commander:id,army:candidates[0].id});
 }
 const strength=armies.reduce((n,a)=>n+a.troops,0);
 // Persistent strategic posture, reconsidered periodically or after major territorial losses.
 game.aiPlans??={};const previous=game.aiPlans[nation];const original=WORLD.regions.filter(p=>game.provinces[p.id]?.owner===nation);const lost=original.filter(p=>game.provinces[p.id]?.controller!==nation);const atWar=game.wars.some(w=>w.includes(nation));const capitalLost=!own.includes(CAPITALS[nation]);const deteriorating=previous&&day>previous.reviewDay&&(strength<previous.strength*.7||own.length<previous.landCount);const posture=capitalLost||lost.length>=Math.max(2,original.length*.3)||atWar&&(deteriorating||game.supplyShortages?.[nation]||strength<16||previous?.posture==='recovery'&&day-previous.reviewDay<7)?'recovery':atWar?'offensive':'development';
 const objectiveLegal=id=>!!id&&nationWars(nation,game.provinces[id]?.controller)&&!allied(nation,game.provinces[id]?.controller)&&!protectedTreaty(nation,game.provinces[id]?.controller)&&own.some(p=>landTravelEdge(p,id))&&(posture!=='recovery'||game.provinces[id]?.owner===nation);
 if(!previous||previous.posture!==posture||day-previous.reviewDay>=7||previous.objective&&!objectiveLegal(previous.objective)){
  const known=knownArmies(),reserved=new Set(previous?.reserveIds||[]);
  const ready=armies.filter(a=>a.status==='stationed'&&a.morale>=75&&a.troops>=8&&a.location!==CAPITALS[nation]&&!reserved.has(a.id)&&!orderedArmies.has(a.id)&&game.provinces[a.location]?.controller===nation);
  const targets=WORLD.regions.filter(p=>objectiveLegal(p.id)).map(p=>{
   const id=p.id,seen=visible.has(id),home=game.provinces[id]?.owner===nation,defense=seen?known.filter(e=>e.location===id&&nationWars(nation,e.nation)&&['stationed','engaged'].includes(e.status)).reduce((v,e)=>v+aiLandDefensePower(e),0)*terrainDefense(id)*(1+(game.provinces[id]?.fort||0)*.25):0;
   const near=ready.filter(a=>landTravelEdge(a.location,id)&&land.canDispatch({action:'march',army:a.id,destination:id,attack:true})).sort((a,b)=>aiLandAttackPower(b)-aiLandAttackPower(a)).slice(0,4);
   const committed=armies.some(a=>a.status==='marching'&&!a.pausedAt&&a.route?.at(-1)===id||a.status==='engaged'&&a.location===id);
   return {id,home,visible:seen,value:(home?40:0)+(id===CAPITALS[nation]?100:0)+(PORTS.has(id)?10:0)+(seen?(game.provinces[id]?.industry||0)*5:0)+(p.resource==='food'?8:0),ready:near.reduce((v,a)=>v+aiLandAttackPower(a),0),required:8+defense*1.6,committed};
  });
  const objective=aiPickCampaignObjective(targets,previous?.posture===posture?previous.objective:null,posture);
  game.aiPlans[nation]={posture,objective,reviewDay:day,strength,landCount:own.length,reserveIds:previous?.reserveIds||[]};
 }
 const strategicPlan=game.aiPlans[nation];
 // Proactive diplomacy with human nations, limited to one successful initiative per nation per ten days.
 game.aiDiplomacyDay??={};
 if(day>=5&&day-(game.aiDiplomacyDay[nation]??-10)>=10){
 const partners=[...human].filter(t=>!game.eliminated?.includes(t)).sort((a,b)=>relation(nation,b)-relation(nation,a));
 for(const t of partners){
 let proposal=null;
 if(!nationWars(nation,t)&&allied(nation,t)&&relation(nation,t)>=40){
 game.aidOffers??=[];game.aidOffers=game.aidOffers.filter(o=>o.expires>day);
 const enemy=game.wars.filter(w=>w.includes(nation)).map(w=>w.find(e=>e!==nation)).find(e=>e&&e!==t&&!nationWars(t,e)&&!allied(t,e)&&!protectedTreaty(t,e));
 if(enemy&&strategicPlan.posture==='recovery'&&!game.aidOffers.some(o=>o.from===nation&&o.to===t)){
 game.aidOffers.push({id:require('crypto').randomUUID(),from:nation,to:t,resource:'military',enemy,expires:day+5});game.aiDiplomacyDay[nation]=day;dirty();break;
 }
 const resource=stock(nation).food<50?'food':game.treasury[nation]<30?'treasury':null;
 if(resource&&!game.aidOffers.some(o=>o.from===nation&&o.to===t)){
 game.aidOffers.push({id:require('crypto').randomUUID(),from:nation,to:t,resource,amount:30,expires:day+5});game.aiDiplomacyDay[nation]=day;dirty();break;
 }
 }

 if(nationWars(nation,t)){
 if(strategicPlan.posture==='recovery'&&!(game.peaceOffers||[]).some(o=>[o.from,o.to].includes(nation)&&[o.from,o.to].includes(t)))proposal={action:'offer_peace',target:t};
 }else if(relation(nation,t)>=55&&!allied(nation,t)&&!(game.allianceOffers||[]).some(o=>[o.from,o.to].includes(nation)&&[o.from,o.to].includes(t))){
 if(game.wars.some(w=>w.includes(nation)&&w.some(e=>e!==nation&&nationWars(t,e))))proposal={action:'offer_alliance',target:t};
 }else if(relation(nation,t)>=35&&!(game.treaties||[]).concat(game.treatyOffers||[]).some(o=>o.type==='trade'&&[o.from,o.to].includes(nation)&&[o.from,o.to].includes(t)))proposal={action:'treaty_offer',target:t,type:'trade'};
 if(proposal&&command(proposal)){game.aiDiplomacyDay[nation]=day;dirty();break;}
 }
 }

 // An objective may become illegal during diplomacy; never proceed on stale consent.
 if(!objectiveLegal(strategicPlan.objective))strategicPlan.objective=null;
 const objective=strategicPlan.objective;
 const objectiveStaging=objective?landTravelNeighbors(objective).filter(id=>game.provinces[id]?.controller===nation):[];
 const objectivePriority=id=>id===objective?30:0;
 // Counter visible concentrations without reading enemy orders or hidden formations.
 const observedHostiles=knownArmies().filter(e=>nationWars(nation,e.nation));
 const hostilePowerAt=id=>observedHostiles.filter(e=>e.location===id).reduce((sum,e)=>sum+e.troops*unitStats(e).attack*e.morale/100,0);
 const counterRisk=id=>landTravelNeighbors(id).reduce((sum,n)=>sum+hostilePowerAt(n),0);
 const exposedTarget=id=>visible.has(id)&&hostilePowerAt(id)===0?Math.min(18,landTravelNeighbors(id).filter(n=>game.provinces[n]?.controller===game.provinces[id]?.controller).length*4):0;
 const doctrine=({GB:{port:20,reserve:.15,ratio:1.65},FR:{industry:9,reserve:.16,ratio:1.4},PR:{capital:12,reserve:.16,ratio:1.4},AT:{reserve:.26,ratio:1.75},RU:{food:14,reserve:.24,ratio:1.55},ES:{port:14,reserve:.22,ratio:1.65},OT:{food:10,reserve:.18,ratio:1.45},SW:{reserve:.24,ratio:1.65},PL:{food:8,reserve:.22,ratio:1.55},NL:{port:16,industry:8,reserve:.25,ratio:1.8},PT:{port:16,reserve:.25,ratio:1.8},IT:{reserve:.25,ratio:1.75}})[nation]||{reserve:.18,ratio:1.6};

 const reserves=stock(nation),budget=economyReport(nation),foodTarget=Math.max(20,budget.foodDemand*(atWar?8:5)),cashReserve=Math.max(25,budget.upkeep*(atWar?7:4));
 // Honor a fair incoming bilateral offer before buying any remaining shortfall on the market.
  aiReviewTradeOffers(nation,foodTarget,reserves,command);
 aiProvisionFood(nation,command,foodTarget,cashReserve,day,atWar);
 if(!game.supplyShortages?.[nation]&&game.treasury[nation]>=45){const weak=armies.filter(a=>a.status==='stationed'&&game.provinces[a.location]?.controller===nation&&a.troops<unitStats(a).count&&a.morale>=60&&(a.lastReinforceDay??-1)<day).sort((a,b)=>a.troops-b.troops);for(const a of weak){const stats=unitStats(a),amount=Math.min(100-a.troops,Math.ceil(stats.count/2)),cost=Math.ceil(stats.cost*.65*amount/Math.ceil(stats.count/2));if(amount>0&&reserves.food>=foodTarget+amount&&reserves.iron>=Math.ceil(amount/2)&&game.treasury[nation]>=cashReserve+cost&&command({action:'reinforce',army:a.id}))break;}}
 const peace=(game.peaceOffers||[]).find(o=>o.to===nation);
 if(peace){const enemy=peace.from,home=Object.entries(game.provinces).filter(([,p])=>p.owner===nation),lost=home.filter(([,p])=>p.controller===enemy).length,enemyStrength=Math.max(knownArmies().filter(a=>a.nation===enemy).reduce((sum,a)=>sum+a.troops,0),Object.values(game.provinces).filter(p=>p.controller===enemy).length*8),report=economyReport(nation),support=(game.alliances||[]).filter(a=>a.includes(nation)&&a.some(t=>t!==nation&&nationWars(t,enemy))).length;const pressure=55*lost/Math.max(1,home.length)+(!own.includes(CAPITALS[nation])?25:0)+Math.max(-20,Math.min(30,20*Math.log2((enemyStrength+20)/(strength+20))))+(game.supplyShortages?.[nation]?12:0)+(game.treasury[nation]<30?10:0)+Math.max(0,60-report.morale)*.3-support*8;const demands=peace.cede||[],cost=demands.reduce((sum,id)=>sum+12+(id===CAPITALS[nation]?35:0)+(PORTS.has(id)?5:0),0);if(Object.entries(peace.reparations||{}).every(([k,v])=>v<=(k==='treasury'?game.treasury[nation]:stock(nation)[k]))&&(aiWhitePeace(peace)&&aiStalemateReady(nation,enemy,day)||pressure>=Math.min(115,18+cost*.65-(peace.surrender||[]).reduce((sum,id)=>sum+8+(id===CAPITALS[enemy]?20:0),0)+(peace.dmz||[]).length*8+(peace.protectorate?55:0)+Object.entries(peace.reparations||{}).reduce((sum,[k,v])=>sum+25*v/Math.max(1,k==='treasury'?game.treasury[nation]:stock(nation)[k]),0))))command({action:'accept_peace',target:enemy});else if(command({action:'reject_peace',target:enemy})&&pressure>=22&&demands.length&&!(game.peaceOffers||[]).some(o=>o.from===nation&&o.to===enemy)){let budget=(pressure-18)/.65;const surrender=[];for(const id of [...demands].sort((a,b)=>(a===CAPITALS[nation]?35:0)-(b===CAPITALS[nation]?35:0))){const value=12+(id===CAPITALS[nation]?35:0)+(PORTS.has(id)?5:0);if(value<=budget&&game.provinces[id]?.owner===nation&&game.provinces[id]?.controller===enemy){surrender.push(id);budget-=value;}}command({action:'offer_peace',target:enemy,surrender});}}else if(day%7===0){for(const enemy of nations.filter(t=>t!==nation&&nationWars(nation,t))){if((game.peaceOffers||[]).some(o=>[nation,enemy].includes(o.from)&&[nation,enemy].includes(o.to)))continue;const home=Object.values(game.provinces).filter(p=>p.owner===nation),lost=home.filter(p=>p.controller===enemy).length;if(lost>=Math.max(2,home.length*.4)||(!own.includes(CAPITALS[nation])&&strength<60)){command({action:'offer_peace',target:enemy});break;}if(aiOfferStalematePeace(nation,enemy,day,command))break;}}
 for(const o of (game.marriageOffers||[]).filter(o=>o.to===nation)){const t=o.from;const acceptanceChance=marriageAcceptanceChance(nation,t);const capacity=[nation,t].every(n=>(game.marriages||[]).filter(m=>!m.ended&&(m.from===n||m.to===n)).length<3);const eligible=Array.isArray(o.spouses)&&o.spouses.length===2&&o.spouses.every(id=>royalRoster().some(c=>c[0]===id&&royalEligible(c)))&&dynasticPairAllowed(...o.spouses.map(id=>royalRoster().find(c=>c[0]===id)));if(nationWars(nation,t)||game.eliminated?.includes(t)){game.marriageOffers=game.marriageOffers.filter(p=>p!==o);continue;}command({action:Math.random()<acceptanceChance&&capacity&&eligible?'marriage_accept':'marriage_reject',target:t});}
 const royalDay=Math.floor(game.elapsedDays);game.royalDiplomacyDays??={};if(royalDay-(game.royalDiplomacyDays[nation]??-90)>=90){game.royalDiplomacyDays[nation]=royalDay;const available=royalRoster().filter(royalUnreserved),ownRoyals=available.filter(c=>c[1]===nation);const capacity=n=>(game.marriages||[]).filter(m=>!m.ended&&(m.from===n||m.to===n)).length<3;const targets=nations.filter(t=>t!==nation&&!game.eliminated?.includes(t)&&!nationWars(nation,t)&&capacity(t)&&relation(nation,t)>=45&&!(game.marriageOffers||[]).some(o=>[o.from,o.to].includes(nation)&&[o.from,o.to].includes(t))&&ownRoyals.some(c=>available.some(d=>d[1]===t&&dynasticPairAllowed(c,d)))).sort((a,b)=>(relation(nation,b)+nationalPrestige(b)*.2)-(relation(nation,a)+nationalPrestige(a)*.2));if(capacity(nation)&&targets.length)command({action:'marriage_offer',target:targets[0]});}
 // Balance expansion using public territorial control, not hidden troop counts.
 const expansionThreat=t=>{if(t===nation||game.eliminated?.includes(t))return 0;const lands=Object.values(game.provinces).filter(p=>p.controller===t);const occupied=lands.filter(p=>p.owner!==t).length;const adjacent=own.filter(id=>BYID.get(id).neighbors.some(p=>game.provinces[p]?.controller===t)).length;return occupied*3+Math.max(0,lands.length-own.length)+adjacent*2;};
 const commonThreat=t=>Math.max(0,...nations.filter(e=>e!==nation&&e!==t&&!allied(nation,e)&&!allied(t,e)).map(e=>Math.min(expansionThreat(e),Object.keys(game.provinces).filter(id=>game.provinces[id]?.controller===t&&BYID.get(id).neighbors.some(p=>game.provinces[p]?.controller===e)).length*5)));
 const alliance=(game.allianceOffers||[]).find(o=>o.to===nation);
 const partners=(game.alliances||[]).filter(p=>p.includes(nation)).length;
 const sharedEnemy=t=>nations.some(e=>e!==nation&&e!==t&&nationWars(nation,e)&&nationWars(t,e));
 for(const offer of (game.treatyOffers||[]).filter(o=>o.to===nation)){const t=offer.from;const score=relation(nation,t)+(sharedEnemy(t)?20:0)+(reliability(t)-65)*.35;const useful=!(offer.type==='trade'&&!humanControlsNation(t)&&aiTradePactCount(nation,day)>=2)&&!nationWars(nation,t)&&score>=({passage:35,trade:10,non_aggression:0}[offer.type]??100);command({action:useful?'treaty_accept':'treaty_reject',target:t,type:offer.type});}
 if(alliance){const t=alliance.from;const useful=!nationWars(nation,t)&&partners<2&&relation(nation,t)+(sharedEnemy(t)?25:0)+Math.min(20,commonThreat(t))+(strength<30?10:0)+(reliability(t)-65)*.4>=60;command({action:useful?'accept_alliance':'reject_alliance',target:t});}
 if(day>=5&&day%10===5&&partners<2){const candidate=nations.filter(t=>t!==nation&&!game.eliminated?.includes(t)&&!nationWars(nation,t)&&!allied(nation,t)&&(sharedEnemy(t)||commonThreat(t)>=10)&&relation(nation,t)>=35&&!(game.allianceOffers||[]).some(o=>o.from===nation&&o.to===t)).sort((a,b)=>(relation(nation,b)+commonThreat(b)+(sharedEnemy(b)?25:0))-(relation(nation,a)+commonThreat(a)+(sharedEnemy(a)?25:0)))[0];if(candidate)command({action:'offer_alliance',target:candidate});}
 aiOfferComplementaryTreaty(nation,day,command);
 aiDevelop(nation,day,own,knownArmies,atWar,command);
 aiOfferSurplusTrade(nation,day,foodTarget,command);
 aiOffensiveInitiative(nation,day,own,visible,knownArmies,land,strategicPlan,strength,doctrine);
 aiNavalTurn(nation,day,own,visible,knownArmies,command,orderedArmies,strategicPlan,cashReserve);
 // Emergency homeland defense: protect visible threats before reclaiming lost territory.
 if(atWar){
 aiCoordinateDefense(nation,landObservation,visible,land);
 aiCoordinateHomeMuster(nation,aiHomeFoothold(nation,day,landObservation,visible,knownArmies,land,strategicPlan,doctrine),land);
 const occupied=WORLD.regions.filter(p=>p.owner===nation&&nationWars(nation,game.provinces[p.id]?.controller));
 const enemies=knownArmies().filter(e=>nationWars(nation,e.nation)&&!allied(nation,e.nation));
 const committed=land.destinations;
 // Concentrate local forces against defended homeland objectives before issuing solo orders.
 for(const p of occupied.filter(p=>!committed.has(p.id))){
 const defense=enemies.filter(e=>e.location===p.id).reduce((v,e)=>v+e.troops*unitStats(e).defense*e.morale/100,0)*terrainDefense(p.id)*(1+(game.provinces[p.id]?.fort||0)*.25);
 if(!defense)continue;
 const ready=armies.filter(a=>a.status==='stationed'&&a.morale>=55&&a.troops>=4&&game.provinces[a.location]?.controller===nation);
 const power=a=>a.troops*unitStats(a).attack*a.morale/100;
 for(const origin of landTravelNeighbors(p.id).filter(id=>game.provinces[id]?.controller===nation)){
 const local=ready.filter(a=>a.location===origin&&a.status==='stationed').sort((a,b)=>power(b)-power(a)).slice(0,4);
 const total=local.reduce((v,a)=>v+power(a),0),required=defense*1.35+3;
 if(local.length>=2&&total>=required&&power(local[0])<required&&command({action:'march_group',armies:local.map(a=>a.id),destination:p.id,attack:true})){committed.add(p.id);break;}
 if(local.length&&total<required&&!committed.has(origin)){
 const support=ready.filter(a=>a.status==='stationed'&&a.location!==origin&&power(a)+total>=required).map(a=>({a,route:shortestRoute(a.location,origin,id=>game.provinces[id]?.controller===nation)})).filter(x=>x.route?.length).sort((a,b)=>a.route.length-b.route.length);
 if(support.length&&command({action:'march',army:support[0].a.id,destination:origin,attack:false})){committed.add(origin);break;}
 }
 }
 }
 for(const a of armies.filter(a=>a.status==='stationed'&&a.morale>=45&&a.troops>=4)){
 const power=a.troops*unitStats(a).attack*a.morale/100;
 const pursuit=occupied.filter(p=>!committed.has(p.id)&&enemies.some(e=>e.location===p.id));
 const options=occupied.filter(p=>!committed.has(p.id)).map(p=>{
 const route=shortestRoute(a.location,p.id,id=>game.provinces[id]?.controller===nation||id===p.id);
 const defense=enemies.filter(e=>e.location===p.id).reduce((v,e)=>v+e.troops*unitStats(e).defense*e.morale/100,0)*terrainDefense(p.id)*(1+(game.provinces[p.id]?.fort||0)*.25);
 return {id:p.id,route,defense,score:((p.id===CAPITALS[nation]?40:0)+(pursuit.some(t=>t.id===p.id)?32:0))-(route?.length||99)*8-defense*.3};
 }).filter(p=>p.route?.length&&power>=p.defense*1.15+2).sort((x,y)=>y.score-x.score);
 if(options.length&&command({action:'march',army:a.id,destination:options[0].id,attack:true})){committed.add(options[0].id);continue;}
 }
 }
 if(atWar)aiMobilizeCapitalSurplus(nation,landObservation,visible,land);
 if(atWar)aiCoordinateAlliedDefense(nation,landObservation,visible,knownArmies,land);
 if(day%2!==0&&!atWar)continue;
 const assigned=land.destinations;
 // Retain a mobile homeland reserve when the nation has sufficient formations.
 const reservePool=armies.filter(a=>a.status==='stationed'&&a.morale>=65&&game.provinces[a.location]?.controller===nation&&a.location!==CAPITALS[nation]&&!landTravelNeighbors(a.location).some(id=>nationWars(nation,game.provinces[id]?.controller))).sort((a,b)=>b.troops-a.troops);
 const reserveIds=new Set();let reserveStrength=0;const reserveTarget=armies.length>=3?strength*(strategicPlan.posture==='recovery'?Math.max(.3,doctrine.reserve):doctrine.reserve):0;
 // Preserve reserve assignments across turns while formations remain eligible.
 const priorReserves=new Set(strategicPlan.reserveIds||[]);
 reservePool.sort((a,b)=>Number(priorReserves.has(b.id))-Number(priorReserves.has(a.id))||b.troops-a.troops);
 for(const a of reservePool){if(reserveStrength>=reserveTarget)break;reserveIds.add(a.id);reserveStrength+=a.troops;}
 strategicPlan.reserveIds=[...reserveIds];

 // Recover original homeland provinces using reachable friendly staging areas.
 if(!game.supplyShortages?.[nation]){const lost=WORLD.regions.filter(p=>p.owner===nation&&nationWars(nation,game.provinces[p.id]?.controller)).sort((a,b)=>Number(b.id===CAPITALS[nation])-Number(a.id===CAPITALS[nation]));for(const objective of lost){if(assigned.has(objective.id))continue;const staging=landTravelNeighbors(objective.id).filter(id=>game.provinces[id]?.controller===nation);if(!staging.length)continue;const target=staging.sort((a,b)=>armies.filter(u=>u.location===b).reduce((v,u)=>v+u.troops,0)-armies.filter(u=>u.location===a).reduce((v,u)=>v+u.troops,0))[0];if(assigned.has(target))continue;const defense=knownArmies().filter(e=>e.location===objective.id&&nationWars(nation,e.nation)).reduce((v,e)=>v+e.troops*unitStats(e).defense*e.morale/100,0)*terrainDefense(objective.id)*(1+(game.provinces[objective.id]?.fort||0)*.25);const local=armies.filter(a=>a.location===target&&a.status==='stationed'&&a.morale>=70);const power=local.reduce((v,a)=>v+a.troops*unitStats(a).attack*a.morale/100,0);if(power>=defense*1.6+10)continue;const reserve=armies.filter(a=>a.status==='stationed'&&a.location!==target&&a.location!==CAPITALS[nation]&&a.morale>=70&&a.troops>=8&&game.provinces[a.location]?.controller===nation&&!landTravelNeighbors(a.location).some(id=>nationWars(nation,game.provinces[id]?.controller))).map(a=>({a,route:shortestRoute(a.location,target,id=>game.provinces[id]?.controller===nation)})).filter(v=>v.route?.length).sort((a,b)=>a.route.length-b.route.length||b.a.troops-a.a.troops)[0];if(reserve&&command({action:'march',army:reserve.a.id,destination:target,attack:false})){assigned.add(target);break;}}}

 // Strategic homeland response: mobilize reserves against deep incursions, not just border threats.
 if(!game.supplyShortages?.[nation]){
 const invaders=knownArmies().filter(e=>nationWars(nation,e.nation)&&game.provinces[e.location]?.controller===nation);
 const objectives=invaders.map(e=>({id:e.location,power:e.troops*unitStats(e).attack*e.morale/100})).sort((a,b)=>b.power-a.power);
 for(const obj of objectives){const local=armies.filter(a=>a.location===obj.id||a.route?.at(-1)===obj.id).reduce((v,a)=>v+a.troops*unitStats(a).defense*a.morale/100,0);if(local>=obj.power*1.5)continue;
 const reserve=armies.filter(a=>a.status==='stationed'&&a.location!==obj.id&&a.location!==CAPITALS[nation]&&a.morale>=65&&a.troops>=8&&game.provinces[a.location]?.controller===nation).map(a=>({a,route:shortestRoute(a.location,obj.id)})).filter(v=>v.route?.length&&v.route.every(id=>game.provinces[id]?.controller===nation)).sort((a,b)=>a.route.length-b.route.length||b.a.troops-a.a.troops)[0];if(reserve&&command({action:'march',army:reserve.a.id,destination:obj.id,attack:false}))assigned.add(obj.id);}
 }

 const threats=aiLandNeeds(nation,landObservation);
 // Assemble a persistent combined-arms task force after urgent homeland responses.
 if(!threats.length&&objective&&strategicPlan.posture==='offensive'&&!game.supplyShortages?.[nation]&&objectiveStaging.length){
 const ready=armies.filter(a=>a.status==='stationed'&&a.morale>=75&&a.troops>=8&&!reserveIds.has(a.id)&&a.location!==CAPITALS[nation]&&game.provinces[a.location]?.controller===nation&&!orderedArmies.has(a.id));
 const staging=objectiveStaging.slice().sort((x,y)=>ready.filter(a=>a.location===y).length-ready.filter(a=>a.location===x).length)[0];
 const local=ready.filter(a=>a.location===staging);
 const types=new Set(local.map(a=>a.unitType));
 const defense=knownArmies().filter(a=>a.location===objective&&nationWars(nation,a.nation)).reduce((v,a)=>v+a.troops*unitStats(a).defense*a.morale/100,0)*terrainDefense(objective)*(1+(game.provinces[objective]?.fort||0)*.25);
 const power=local.reduce((v,a)=>v+a.troops*unitStats(a).attack*a.morale/100,0);
 const incoming=armies.filter(a=>a.status==='marching'&&a.route?.at(-1)===staging&&a.morale>=65);
 const taskForce=local.slice().sort((x,y)=>y.troops*unitStats(y).attack-x.troops*unitStats(x).attack).slice(0,4);
 const taskPower=taskForce.reduce((v,a)=>v+a.troops*unitStats(a).attack*a.morale/100,0);
 const syncReady=ready.filter(a=>objectiveStaging.includes(a.location)).map(a=>({id:a.id,location:a.location,attack:aiLandAttackPower(a)}));
 const synced=!assigned.has(objective)&&!protectedTreaty(nation,game.provinces[objective]?.controller)?aiPickSynchronized(syncReady,defense*doctrine.ratio+8,forces=>land.canDispatch({action:'march_sync',armies:forces.map(x=>x.id),destination:objective,attack:true})):[];
 if(synced.length>=2&&command({action:'march_sync',armies:synced.map(x=>x.id),destination:objective,attack:true})){assigned.add(objective);}
 else if(taskForce.length>=2&&taskPower>=defense*doctrine.ratio+8&&!incoming.length&&!assigned.has(objective)&&!protectedTreaty(nation,game.provinces[objective]?.controller)){
 if(command({action:'march_group',armies:taskForce.map(a=>a.id),destination:objective,attack:true}))assigned.add(objective);
 }else if(incoming.length&&local.length&&power<defense*doctrine.ratio+8){
 for(const a of local)orderedArmies.add(a.id);
 }else if(!local.length&&!incoming.length&&!assigned.has(objective)){
 const stagingOptions=objectiveStaging.map(id=>({id,localCount:ready.filter(a=>a.location===id).length,incoming:armies.some(a=>a.status==='marching'&&a.route?.at(-1)===id),committed:assigned.has(id)}));
 const forces=ready.map(a=>({id:a.id,attack:aiLandAttackPower(a),routes:Object.fromEntries(stagingOptions.filter(p=>p.id!==a.location&&!p.localCount&&!p.incoming&&!p.committed).map(p=>{const route=aiScopedLandRoute(nation,a.location,p.id,false);return route&&land.canDispatch({action:'march',army:a.id,destination:p.id,attack:false})?[p.id,aiLandEta(nation,a,route,visible)]:null;}).filter(Boolean))}));
 const seed=aiChooseEmptyMuster(stagingOptions,forces,defense*doctrine.ratio+8,(id,group)=>land.canDispatch({action:'march_group',armies:group.map(x=>x.id),destination:id,attack:false}));if(seed&&command({action:'march',army:seed.id,destination:seed.destination,attack:false}))assigned.add(seed.destination);
  }else if(local.length&&local.length<4&&(types.size<2||power<defense*doctrine.ratio+8)){
 const support=ready.filter(a=>a.location!==staging&&!landTravelNeighbors(a.location).some(id=>nationWars(nation,game.provinces[id]?.controller))).map(a=>({a,route:shortestRoute(a.location,staging,id=>game.provinces[id]?.controller===nation)})).filter(x=>x.route?.length&&x.route.every(id=>game.provinces[id]?.controller===nation)).sort((x,y)=>Number(types.has(x.a.unitType))-Number(types.has(y.a.unitType))||x.route.length-y.route.length)[0];
 if(support&&command({action:'march',army:support.a.id,destination:staging,attack:false})){assigned.add(staging);for(const a of local)orderedArmies.add(a.id);}
 }
 }
 // Coordinate with allied armies already attacking a common enemy, without exposing home capitals.
 if(!game.supplyShortages?.[nation]){const alliedTargets=new Set(knownArmies().filter(a=>a.nation!==nation&&allied(nation,a.nation)&&a.route?.length).map(a=>a.route.at(-1)).filter(id=>nationWars(nation,game.provinces[id]?.controller)));for(const id of alliedTargets){if(assigned.has(id))continue;const candidates=armies.filter(a=>!reserveIds.has(a.id)&&strategicPlan.posture!=='recovery'&&a.status==='stationed'&&a.morale>=75&&a.troops>=12&&a.location!==CAPITALS[nation]&&landTravelEdge(a.location,id));const enemy=knownArmies().filter(a=>a.location===id&&nationWars(nation,a.nation)).reduce((v,a)=>v+a.troops*unitStats(a).defense*a.morale/100,0)*terrainDefense(id)*(1+(game.provinces[id]?.fort||0)*.25);const alliedPower=knownArmies().filter(a=>a.nation!==nation&&allied(nation,a.nation)&&a.route?.at(-1)===id).reduce((v,a)=>v+a.troops*unitStats(a).attack*a.morale/100,0);const lead=candidates.sort((a,b)=>b.troops-a.troops)[0];if(lead&&lead.troops*unitStats(lead).attack*lead.morale/100+alliedPower>=enemy*1.8+10&&lead.troops*unitStats(lead).attack*lead.morale/100>=enemy*.7&&command({action:'march',army:lead.id,destination:id,attack:true})){assigned.add(id);break;}}}

 // Stage mixed formations on safe friendly frontiers, preserving capital garrisons.
 if(!game.supplyShortages?.[nation]){const fronts=own.filter(id=>landTravelNeighbors(id).some(t=>nationWars(nation,game.provinces[t]?.controller))).sort((a,b)=>Number(objectiveStaging.includes(b))-Number(objectiveStaging.includes(a)));const ready=armies.filter(a=>a.status==='stationed'&&a.morale>=75&&a.troops>=8&&a.location!==CAPITALS[nation]&&game.provinces[a.location]?.controller===nation);for(const id of fronts){if(assigned.has(id))continue;const local=ready.filter(a=>a.location===id);if(!local.length||local.length>=3)continue;const types=new Set(local.map(a=>a.unitType));const support=ready.filter(a=>a.location!==id&&!reserveIds.has(a.id)&&!types.has(a.unitType)&&!fronts.includes(a.location)).map(a=>({a,route:shortestRoute(a.location,id)})).filter(x=>x.route?.length&&x.route.every(t=>game.provinces[t]?.controller===nation)).sort((a,b)=>a.route.length-b.route.length)[0];if(support&&command({action:'march',army:support.a.id,destination:id,attack:false})){assigned.add(id);break;}}}

 const hostilePower=id=>knownArmies().filter(e=>nationWars(nation,e.nation)&&(e.location===id||e.route?.at(-1)===id)).reduce((v,e)=>v+e.troops*unitStats(e).attack*e.morale/100,0);
 const friendlyPower=id=>armies.filter(a=>a.location===id&&a.status==='stationed').reduce((v,a)=>v+a.troops*unitStats(a).defense*a.morale/100,0);
 for(const a of armies.filter(a=>a.status==='stationed'&&game.provinces[a.location]?.controller===nation)){const adjacent=landTravelNeighbors(a.location);const danger=Math.max(hostilePower(a.location),...adjacent.map(hostilePower));if(a.morale>=45&&danger<=friendlyPower(a.location)*2.2)continue;if(a.location===CAPITALS[nation])continue;const safe=adjacent.filter(id=>game.provinces[id]?.controller===nation&&hostilePower(id)===0&&!adjacent.includes(undefined)).sort((x,y)=>Math.max(...landTravelNeighbors(x).map(hostilePower),0)-Math.max(...landTravelNeighbors(y).map(hostilePower),0));if(safe.length&&command({action:'march',army:a.id,destination:safe[0],attack:false}))assigned.add(safe[0]);}

 // Reinforce threatened home provinces with nearby reserves before offensive orders.
 // Track commitments by hostile nation so independent fronts can receive offensive attention.
 const frontCommitments=new Map();
 for(const a of armies){const dest=a.route?.at(-1);const t=game.provinces[dest]?.controller;if(t&&nationWars(nation,t))frontCommitments.set(t,(frontCommitments.get(t)||0)+a.troops);}

 // Concentrate two compatible formations at a friendly staging province before a difficult assault.
 if(!threats.length&&!game.supplyShortages?.[nation]){
 const ready=armies.filter(a=>a.status==='stationed'&&a.morale>=75&&a.troops>=8&&game.provinces[a.location]?.controller===nation);
 const fronts=ready.filter(a=>landTravelNeighbors(a.location).some(id=>nationWars(nation,game.provinces[id]?.controller)&&!allied(nation,game.provinces[id]?.controller)));
 for(const lead of fronts){const targets=landTravelNeighbors(lead.location).filter(id=>nationWars(nation,game.provinces[id]?.controller)&&!allied(nation,game.provinces[id]?.controller));const power=a=>a.troops*unitStats(a).attack*a.morale/100;const required=Math.min(...targets.map(id=>8+1.5*terrainDefense(id)*(1+(game.provinces[id].fort||0)*.25)*knownArmies().filter(e=>e.location===id&&e.status==='stationed'&&nationWars(nation,e.nation)).reduce((n,e)=>n+e.troops*unitStats(e).defense*e.morale/100*1.08,0)));if(power(lead)>=required||assigned.has(lead.location))continue;
 const support=ready.filter(a=>a.id!==lead.id&&a.location!==lead.location&&!reserveIds.has(a.id)&&a.unitType===lead.unitType&&a.troops+lead.troops<=100&&power(a)+power(lead)>=required&&!landTravelNeighbors(a.location).some(id=>nationWars(nation,game.provinces[id]?.controller))).map(a=>({a,route:shortestRoute(a.location,lead.location)})).filter(x=>x.route?.length&&x.route.every(id=>game.provinces[id]?.controller===nation)).sort((a,b)=>a.route.length-b.route.length)[0];
 if(support&&command({action:'march',army:support.a.id,destination:lead.location,attack:false,mergeOnArrival:true})){assigned.add(lead.location);break;}
 }
 }
 if(!threats.length&&!game.supplyShortages?.[nation]){const ready=armies.filter(a=>a.status==='stationed'&&a.morale>=75&&a.troops>=8&&game.provinces[a.location]?.controller===nation&&a.location!==CAPITALS[nation]);for(const origin of new Set(ready.map(a=>a.location))){const force=ready.filter(a=>a.location===origin&&!reserveIds.has(a.id)).slice(0,4);if(force.length<2)continue;const power=force.reduce((n,a)=>n+a.troops*unitStats(a).attack*a.morale/100,0);const targets=landTravelNeighbors(origin).filter(id=>nationWars(nation,game.provinces[id]?.controller)&&!protectedTreaty(nation,game.provinces[id]?.controller)&&!assigned.has(id)).map(id=>({id,defense:knownArmies().filter(e=>e.location===id&&e.status==='stationed'&&nationWars(nation,e.nation)).reduce((n,e)=>n+e.troops*unitStats(e).defense*e.morale/100*1.08,0)*terrainDefense(id)*(1+(game.provinces[id].fort||0)*.25)})).filter(t=>power>=t.defense*1.5+8&&force.every(a=>a.troops*unitStats(a).attack*a.morale/100<t.defense*1.5+8)) .sort((a,b)=>(objectivePriority(b.id)-b.defense)-(objectivePriority(a.id)-a.defense));if(targets.length&&command({action:'march_group',armies:force.map(a=>a.id),destination:targets[0].id,attack:true})){assigned.add(targets[0].id);break;}}}
 for(const army of armies.filter(a=>!reserveIds.has(a.id)&&a.status==='stationed'&&a.morale>=70&&a.troops*unitStats(a).attack>=10&&(a.location!==CAPITALS[nation]||armies.some(b=>b.id!==a.id&&b.location===a.location&&b.status==='stationed'&&b.troops>=12))).sort((a,b)=>b.troops*b.morale*unitStats(b).attack-a.troops*a.morale*unitStats(a).attack).slice(0,2)){
 const candidates=Object.keys(game.provinces).filter(id=>{const t=game.provinces[id].controller;if(t===nation||assigned.has(id)||!nationWars(nation,t)||allied(nation,t))return false;const route=shortestRoute(army.location,id);return route&&route.length===1;});
 const power=army.troops*unitStats(army).attack*army.morale/100;
 const ranked=candidates.map(id=>{const p=game.provinces[id],fort=p.fort||0;const defense=knownArmies().filter(a=>a.location===id&&a.nation!==nation&&a.status==='stationed').reduce((n,a)=>n+a.troops*unitStats(a).defense*a.morale/100*1.08*terrainDefense(id)*(1+fort*(army.unitType==='artillery'?.08:.25)),0);const value=(game.provinces[id]?.owner===nation?35:0)+(CAPITALS[nation]===id?65:0)+(CAPITALS[p.controller]===id?24:0)+(p.industry||0)*4+(PORTS.has(id)?5+(doctrine.port||0):0)+(BYID.get(id).resource==='food'?((reserves.food<foodTarget?8:0)+(doctrine.food||0)):0)+(p.industry||0)*(doctrine.industry||0)+(CAPITALS[p.controller]===id?(doctrine.capital||0):0);return {id,defense,score:value-defense+objectivePriority(id)+exposedTarget(id)-Math.min(35,counterRisk(id)*.3)-Math.min(24,(frontCommitments.get(p.controller)||0)*.35)};}).filter(p=>power>=p.defense*(strategicPlan.posture==='recovery'?Math.max(1.9,doctrine.ratio):doctrine.ratio)+8&&(strategicPlan.posture!=='recovery'||game.provinces[p.id]?.owner===nation)).sort((a,b)=>b.score-a.score);
 if(army.unitType==='artillery'&&army.troops>=3&&!game.supplyShortages?.[nation]&&game.treasury[nation]>=25){const siege=candidates.filter(id=>game.provinces[id].fort>0).sort((a,b)=>game.provinces[b].fort-game.provinces[a].fort)[0];if(siege&&command({action:'bombard',army:army.id,province:siege}))continue;const enemyTarget=candidates.filter(id=>hostilePower(id)>0).sort((a,b)=>hostilePower(b)-hostilePower(a))[0];if(enemyTarget&&command({action:'bombard',army:army.id,province:enemyTarget}))continue;}
 if(ranked.length&&!threats.length&&!game.supplyShortages?.[nation]){if(command({action:'march',army:army.id,destination:ranked[0].id,attack:true})){assigned.add(ranked[0].id);const t=game.provinces[ranked[0].id].controller;frontCommitments.set(t,(frontCommitments.get(t)||0)+army.troops);}continue;}
 const threatened=own.map(id=>({id,threat:knownArmies().filter(e=>e.nation!==nation&&nationWars(nation,e.nation)&&(e.route.includes(id)||shortestRoute(e.location,id)?.length===1)).reduce((n,e)=>n+e.troops,0),defense:armies.filter(a=>a.location===id||a.route?.at(-1)===id).reduce((n,a)=>n+a.troops*a.morale/100,0)})).filter(p=>p.id!==army.location&&!assigned.has(p.id)&&p.threat>p.defense&&shortestRoute(army.location,p.id)?.every(id=>game.provinces[id].controller===nation)).sort((a,b)=>(b.threat-b.defense)-(a.threat-a.defense));
 if(threatened.length&&!knownArmies().some(a=>a.nation!==nation&&nationWars(nation,a.nation)&&(a.route.includes(army.location)||shortestRoute(a.location,army.location)?.length===1))){if(command({action:'march',army:army.id,destination:threatened[0].id,attack:false}))assigned.add(threatened[0].id);}
 }
 }
}
const SHIPS={frigate:{hp:100,attack:18,speed:1.15,capacity:60},line:{hp:150,attack:32,speed:.95,capacity:100},transport:{hp:65,attack:8,speed:1.35,capacity:42}};
function coastalDefense(now){for(const f of Object.values(game.fleets||{})){const p=game.provinces[f.location];if(f.route.length||!p||!PORTS.has(f.location)||!p.fort||!nationWars(f.nation,p.controller)||allied(f.nation,p.controller)){delete f.coastalThreatPort;delete f.nextCoastalFire;continue;}if(f.coastalThreatPort!==f.location){f.coastalThreatPort=f.location;f.nextCoastalFire=now+Math.max(1000,10000*REALTIME_SCALE);event('Warning: '+NAMES[f.nation]+' ship exposed to coastal batteries at '+BYID.get(f.location).name+'.');dirty();continue;}if(now<(f.nextCoastalFire||0))continue;f.nextCoastalFire=now+Math.max(1000,30000*REALTIME_SCALE);const max=SHIPS[f.shipType].hp,before=f.hp??max,damage=Math.min(before,Math.round(effectiveBuilding(p,'fort')*2));f.hp=Math.max(0,before-damage);event(NAMES[p.controller]+' coastal batteries at '+BYID.get(f.location).name+' hit a '+NAMES[f.nation]+' '+f.shipType+' for '+damage+' hull damage. Hull remaining: '+f.hp+'/'+max+'.');if(before>max*.25&&f.hp<=max*.25&&f.hp>0)event('Critical hull warning: '+NAMES[f.nation]+' ship at '+BYID.get(f.location).name+' below 25% hull. Withdraw immediately.');if(!f.hp){delete game.fleets[f.id];event(NAMES[f.nation]+' ship sunk by coastal defenses.',{report:'battle',nations:[f.nation,p.controller]});}dirty();}}
function autoGroupFleets(){const ports=new Map();for(const f of Object.values(game.fleets||{})){if(f.route.length){delete f.detachedAtPort;continue;}if(f.transfer||f.navalPursuit||f.detachedAtPort===f.location)continue;const key=f.nation+':'+f.location;if(!ports.has(key))ports.set(key,[]);ports.get(key).push(f);}for(const ships of ports.values()){if(ships.length<2)continue;const id=ships.map(f=>f.id).sort()[0];for(const f of ships)if(f.fleetGroup!==id){f.fleetGroup=id;dirty();}}}
function routePosition(unit,now,duration){now=unit.pausedAt||now;const a=unit.shipType?BYID.get(unit.location):landAccessPoint(unit.location),b=unit.shipType?BYID.get(unit.route?.[0]):landAccessPoint(unit.route?.[0]);if(!a||!b)return a;if(!unit.shipType&&!landTravelEdge(unit.location,unit.route[0]))return {...a,progress:0};const t=Math.max(0,Math.min(1,1-(unit.arriveAt-now)/Math.max(1,duration)));const key=[unit.location,unit.route[0]].sort().join(':');const via=unit.shipType?[]:(atlasRouteRecord('land',key,atlasCampaignYear())?.waypoints||WORLD.landWaypoints?.[key]||[]);const pts=[a,...(unit.location===key.split(':')[0]?via:[...via].reverse()),b];const lengths=pts.slice(1).map((v,i)=>Math.hypot(v.x-pts[i].x,v.y-pts[i].y));let d=t*lengths.reduce((n,v)=>n+v,0);for(let i=0;i<lengths.length;i++){if(d<=lengths[i]||i===lengths.length-1){const f=lengths[i]?Math.max(0,Math.min(1,d/lengths[i])):0;return {x:pts[i].x+(pts[i+1].x-pts[i].x)*f,y:pts[i].y+(pts[i+1].y-pts[i].y)*f,progress:t};}d-=lengths[i];}return {x:b.x,y:b.y,progress:t};}
function armyPosition(a,now){return routePosition(a,now,a.route?.length?Math.max(1,a.arriveAt-(a.departAt||a.arriveAt-marchLegMs(a,a.location,a.route[0]))):1);}
const seaArcLengths=new WeakMap();
function seaArcPoint(points,progress){if(points.length<2)return points[0]||null;let c=seaArcLengths.get(points);if(!c){const d=[0];for(let i=1;i<points.length;i++)d.push(d.at(-1)+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));c={d,total:d.at(-1)};seaArcLengths.set(points,c);}const t=Math.max(0,Math.min(1,progress)),target=t*c.total;if(target<=0)return {x:points[0].x,y:points[0].y};if(target>=c.total)return {x:points.at(-1).x,y:points.at(-1).y};let lo=1,hi=c.d.length-1;while(lo<hi){const m=(lo+hi)>>1;if(c.d[m]<target)lo=m+1;else hi=m;}const i=lo-1,u=(target-c.d[i])/(c.d[i+1]-c.d[i]||1),a=points[i],b=points[i+1];return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u};}
function fleetPosition(f,now){const pos=routePosition(f,now,f.route?.length?seaLegTime(f.location,f.route[0],f.convoySpeed||SHIPS[f.shipType].speed):1);if(!f.route?.length){const approach=ROUTE_ATLAS.portApproaches?.[f.location],harbor=(WORLD.landAccessAnchors?.[f.location]||approach?.stationaryAtApproach===true)&&approach;return harbor?{...pos,x:harbor.x,y:harbor.y}:pos;}const record=atlasRouteRecord('sea',[f.location,f.route[0]].sort().join(':'),atlasCampaignYear());if(record?.arcLengthProgress){const p=seaArcPoint(record.points,f.location===record.from?pos.progress:1-pos.progress);return {...p,progress:pos.progress};}const pts=seaGeometry(f.location,f.route[0]);if(pts.length<2)return pos;const index=pos.progress*(pts.length-1),i=Math.min(pts.length-2,Math.floor(index)),t=index-i;return {x:pts[i].x+(pts[i+1].x-pts[i].x)*t,y:pts[i].y+(pts[i+1].y-pts[i].y)*t,progress:pos.progress};}
const NAVAL_SIGHT_RADIUS=135,COAST_CONTACT_RADIUS=35,MAX_NAVAL_PURSUIT_LEGS=12;
// Shared observation frame: one physical position per ship per quarter-second/revision, never cached private player views.
let navalPositionFrame=null;
function navalObservationPositions(now){const bucket=Math.floor(now/250);if(navalPositionFrame?.game===game&&navalPositionFrame.revision===game.revision&&navalPositionFrame.bucket===bucket)return navalPositionFrame.positions;const positions=new Map();for(const f of Object.values(game.fleets||{})){if(!SHIPS[f.shipType]||(f.hp??SHIPS[f.shipType].hp)<=0)continue;const p=fleetPosition(f,now);if(p)positions.set(f.id,p);}navalPositionFrame={game,revision:game.revision,bucket,positions};return positions;}
function navalContactContext(nation,now=Date.now(),landVisible=formationVisibility(nation)){const partners=sharedSightPartners(nation);const positions=nation?navalObservationPositions(now):new Map(),grid=new Map(),cell=NAVAL_SIGHT_RADIUS,key=p=>Math.floor(p.x/cell)+':'+Math.floor(p.y/cell);if(nation)for(const f of Object.values(game.fleets||{})){if(!partners.has(f.nation))continue;const p=positions.get(f.id);if(!p)continue;const k=key(p),list=grid.get(k)||[];list.push(p);grid.set(k,list);}const nearby=point=>{if(!point)return false;const x=Math.floor(point.x/cell),y=Math.floor(point.y/cell);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)if((grid.get((x+dx)+':'+(y+dy))||[]).some(p=>positionInRange(p,point,NAVAL_SIGHT_RADIUS)))return true;return false;};const knownPorts=new Map(),knownPort=id=>{if(!knownPorts.has(id))knownPorts.set(id,landVisible.has(id)||nearby(BYID.get(id)));return knownPorts.get(id);};const coastPorts=[...landVisible].filter(id=>PORTS.has(id)).map(id=>BYID.get(id)).filter(Boolean);return {nation,now,landVisible,nearby,knownPort,coastPorts,positions};}
function observedFleetContact(f,ctx){if(!ctx.nation||!f||!SHIPS[f.shipType]||(f.hp??SHIPS[f.shipType].hp)<=0)return null;const moving=!!f.route?.length,pos=ctx.positions.get(f.id);if(!pos)return null;const sea=ctx.nearby(pos),coast=moving?ctx.coastPorts.some(p=>positionInRange(p,pos,COAST_CONTACT_RADIUS)):ctx.landVisible.has(f.location);if(!sea&&!coast)return null;const endpoint=moving?(ctx.knownPort(f.route[0])?f.route[0]:null):f.location;return {fleet:f,position:pos,endpoint,moving,landVisible:!moving&&ctx.landVisible.has(f.location)};}
function fleetPursuitAccess(nation,id){return PORTS.has(id)&&pursuitAccess(nation,id);}
function fleetPursuitMembers(f){return Object.values(game.fleets||{}).filter(e=>e.nation===f.nation&&(e.id===f.id||f.fleetGroup&&e.fleetGroup===f.fleetGroup));}
function fleetTargetInRange(members,contact,now){return !!contact&&members.some(f=>positionInRange(fleetPosition(f,now),contact.position,FIRE_RANGES.naval[f.shipType]||0));}
function fleetPursuitPlan(members,contact,now){if(!contact||!members.length)return null;const f=members[0],moving=!!f.route?.length,anchor=moving?f.route[0]:f.location;if(moving&&!fleetPursuitAccess(f.nation,anchor))return null;const inRange=fleetTargetInRange(members,contact,now);if(inRange&&!contact.moving)return {route:[],anchor,inRange};if(!contact.endpoint)return inRange?{route:[],anchor,inRange}:null;if(!fleetPursuitAccess(f.nation,contact.endpoint))return inRange?{route:[],anchor,inRange}:null;const route=seaRoute(anchor,contact.endpoint,id=>fleetPursuitAccess(f.nation,id));if(!route||route.length>MAX_NAVAL_PURSUIT_LEGS)return inRange?{route:[],anchor,inRange}:null;return {route,anchor,inRange};}
function navalPursuitNotice(f,text){event(NAMES[f.nation]+' naval pursuit: '+text,{military:true,province:f.location,nations:[f.nation],art:'battle',report:'battle',courseNation:f.nation});}
function clearNavalPursuit(f){if(f.navalPursuit&&f.attackTarget===f.navalPursuit.id)delete f.attackTarget;delete f.navalPursuit;}
function interruptNavalPursuit(f,reason){const p=f.navalPursuit;if(!p)return;let changed=false;for(const x of Object.values(game.fleets||{})){if(x.navalPursuit?.operation!==p.operation)continue;if(!x.navalPursuit.interrupted){x.navalPursuit.interrupted=reason;changed=true;}if(x.route.length>1){x.route=x.route.slice(0,1);changed=true;}if(x.attackTarget===p.id){delete x.attackTarget;changed=true;}}if(changed)dirty();}
function overrideNavalPursuit(f){const p=f.navalPursuit;if(!p)return;for(const x of Object.values(game.fleets||{}))if(x.navalPursuit?.operation===p.operation)clearNavalPursuit(x);}
function beginNavalPursuit(user,msg){const f=game.fleets?.[msg.fleet];if(!f||f.nation!==user.nation||!SHIPS[f.shipType])throw Error('Choose your own ship or fleet.');const members=fleetPursuitMembers(f),moving=!!f.route.length,first=f.route[0];if(members.some(x=>x.forcedPace||x.transfer||x.pausedAt||x.location!==f.location||!!x.route.length!==moving||moving&&(x.route[0]!==first||x.arriveAt!==f.arriveAt)))throw Error('Fleet members must share a route and finish transfers or resume movement first.');const now=Date.now(),contact=observedFleetContact(game.fleets?.[msg.target],navalContactContext(f.nation,now));if(!contact||contact.fleet.nation===f.nation||msg.observed?.nation!==contact.fleet.nation||msg.observed?.moving!==contact.moving||(contact.moving?!currentContactSnapshot(msg.observed,contact.position)||msg.observed.endpoint!=null:msg.observed?.endpoint!==contact.endpoint))throw Error('Fleet contact is no longer visible at the selected position. Select it again.');if(!nationWars(f.nation,contact.fleet.nation)||allied(f.nation,contact.fleet.nation)||protectedTreaty(f.nation,contact.fleet.nation))throw Error('Target is not a hostile fleet at war. Declare war deliberately in Diplomacy first.');const plan=fleetPursuitPlan(members,contact,now);if(!plan||(contact.moving?!Array.isArray(msg.route)||msg.route.length!==0:!sameMarchRoute(plan.route,msg.route)))throw Error('No current lawful visible sea pursuit route. Select the contact again.');for(const x of members)overrideNavalPursuit(x);const operation=crypto.randomUUID(),speed=Math.min(...members.map(x=>SHIPS[x.shipType].speed));for(const x of members){x.navalPursuit={operation,id:contact.fleet.id,nation:contact.fleet.nation,endpoint:contact.endpoint,remaining:MAX_NAVAL_PURSUIT_LEGS-(moving||plan.route.length?1:0),waitUntil:now+Math.max(5000,30000*REALTIME_SCALE)};x.attackTarget=contact.fleet.id;if(moving){x.route=[first];x.navalPursuit.waitUntil=x.arriveAt+Math.max(5000,30000*REALTIME_SCALE);}else if(plan.route.length){x.route=[plan.route[0]];x.convoySpeed=speed;x.arriveAt=now+seaLegTime(x.location,x.route[0],speed);x.navalPursuit.waitUntil=x.arriveAt+Math.max(5000,30000*REALTIME_SCALE);}}navalPursuitNotice(f,'selected visible hostile '+NAMES[contact.fleet.nation]+' ship. Existing combat and sailing rules apply.');dirty();}
function updateNavalPursuits(now){const groups=new Map(),contexts=new Map();for(const f of Object.values(game.fleets||{}))if(f.navalPursuit){const p=f.navalPursuit,list=groups.get(p.operation)||[];list.push(f);groups.set(p.operation,list);}for(const members of groups.values()){const f=members[0],p=f.navalPursuit;if(!p)continue;const moving=members.some(x=>x.route.length);if(!humanControlsNation(f.nation)||members.some(x=>x.transfer)||!nationWars(f.nation,p.nation)||allied(f.nation,p.nation)||protectedTreaty(f.nation,p.nation))interruptNavalPursuit(f,'hostility or formation status changed.');if(!p.interrupted&&!contexts.has(f.nation))contexts.set(f.nation,navalContactContext(f.nation,now));const contact=p.interrupted?null:observedFleetContact(game.fleets?.[p.id],contexts.get(f.nation));if(!p.interrupted&&(!contact||contact.fleet.nation!==p.nation))interruptNavalPursuit(f,'contact lost.');if(!p.interrupted&&members.some(x=>x.route.length&&!fleetPursuitAccess(x.nation,x.route[0])))interruptNavalPursuit(f,'port permission changed.');if(p.interrupted){if(!moving){for(const x of members)clearNavalPursuit(x);navalPursuitNotice(f,p.interrupted+' Stopped at the reached port; select a visible target to resume.');dirty();}continue;}if(moving){if(!contact.endpoint&&!fleetTargetInRange(members,contact,now))interruptNavalPursuit(f,'course no longer visible.');continue;}if(members.some(x=>x.location!==f.location)){interruptNavalPursuit(f,'fleet members separated.');continue;}const plan=fleetPursuitPlan(members,contact,now);if(!plan||p.remaining<=0&&plan.route.length){interruptNavalPursuit(f,plan?'pursuit distance limit reached.':'no lawful visible route.');continue;}if(!plan.route.length){if(!plan.inRange&&now>=p.waitUntil)interruptNavalPursuit(f,'contact escaped beyond engagement.');continue;}const speed=Math.min(...members.map(x=>SHIPS[x.shipType].speed)),next=plan.route[0],arrival=now+seaLegTime(f.location,next,speed);for(const x of members){x.navalPursuit.endpoint=contact.endpoint;x.navalPursuit.remaining--;x.navalPursuit.waitUntil=arrival+Math.max(5000,30000*REALTIME_SCALE);x.route=[next];x.convoySpeed=speed;x.arriveAt=arrival;x.attackTarget=contact.fleet.id;}dirty();}}
function navalCombat(now){game.navalBattles=(game.navalBattles||[]).filter(b=>b.expires>now);const fleets=Object.values(game.fleets||{}),hits=new Map(),engagements=[];for(const f of fleets){const stats=SHIPS[f.shipType],pos=fleetPosition(f,now);if(!stats||!pos||now<(f.nextCombat||0))continue;const targets=fleets.filter(e=>e.id!==f.id&&SHIPS[e.shipType]&&nationWars(f.nation,e.nation)&&!allied(f.nation,e.nation)).map(e=>{const p=fleetPosition(e,now);return {e,d:p?Math.hypot(p.x-pos.x,p.y-pos.y):Infinity};}).filter(x=>x.d<=FIRE_RANGES.naval[f.shipType]).sort((a,b)=>Number(b.e.id===f.attackTarget)-Number(a.e.id===f.attackTarget)||a.d-b.d);if(!targets.length)continue;const e=targets[0].e;hits.set(e.id,(hits.get(e.id)||0)+stats.attack*formationBonus(f,'offense'));f.nextCombat=now+Math.max(1000,10000*REALTIME_SCALE);engagements.push([f,e]);}for(const [f,e] of engagements){if(f.navalPursuit&&f.navalPursuit.id!==e.id)interruptNavalPursuit(f,'intervening hostile naval combat.');if(e.navalPursuit&&e.navalPursuit.id!==f.id)interruptNavalPursuit(e,'intervening hostile naval combat.');}recordNavalExperience(engagements,now);for(const f of fleets)if(hits.has(f.id))f.hp=Math.max(0,(f.hp??SHIPS[f.shipType].hp)-hits.get(f.id));for(const [f,e] of engagements){const key=[f.id,e.id].sort().join(':');game.navalBattles=game.navalBattles.filter(b=>b.id!==key);const fp=fleetPosition(f,now),ep=fleetPosition(e,now);const position={x:Math.round((fp.x+ep.x)*50)/100,y:Math.round((fp.y+ep.y)*50)/100};game.navalBattles.push({id:key,position,from:f.location,to:f.route[0]||f.location,nations:[f.nation,e.nation],ships:[f,e].map(ship=>({nation:ship.nation,level:{transport:1,frigate:2,line:3}[ship.shipType],hp:Math.round(ship.hp??SHIPS[ship.shipType].hp),maxHp:SHIPS[ship.shipType].hp,troops:ship.cargo?.troops||0})),expires:f.nextCombat});}for(const f of fleets)if(f.hp<=0){delete game.fleets[f.id];event(NAMES[f.nation]+' ship sunk'+(f.cargo?' with '+f.cargo.troops+' embarked troops':'')+'.',{report:'battle',nations:[f.nation,...engagements.filter(([attacker,target])=>target.id===f.id).map(([attacker])=>attacker.nation)]});}settleNavalExperience(now,new Set(fleets.filter(f=>f.hp<=0&&hits.has(f.id)).map(f=>f.id)));if(engagements.length)dirty();}
// Same port order and authoritative bilateral war/alliance checks, one fleet pass.
function blockadedPorts(){const blocked=new Set();for(const f of Object.values(game.fleets||{})){const id=f.location;if(!PORTS.has(id)||blocked.has(id)||f.route.length)continue;const host=game.provinces[id].controller;if(nationWars(f.nation,host)&&!allied(f.nation,host))blocked.add(id);}return [...PORTS].filter(id=>blocked.has(id));}
const RESOURCES=['food','iron','timber'];
function stock(nation){game.resources??={};return game.resources[nation]??={food:100,iron:80,timber:80};}
function spendResources(nation,cost){const st=stock(nation);for(const [key,amount] of Object.entries(cost))if(st[key]<amount)throw Error('Need '+amount+' '+key+'.');for(const [key,amount] of Object.entries(cost))st[key]-=amount;}
function occupationFactor(p){return p.owner===p.controller?1:0.7;}
function territorialTax(n){const held=Object.entries(game.provinces).filter(([,p])=>p.controller===n),legal=weightedTerritoryCount(held.filter(([,p])=>p.owner===n),BYID),occupied=weightedTerritoryCount(held.filter(([,p])=>p.owner!==n),BYID);return ((legal?Math.max(1,Math.floor(legal/4)):0)+occupied*.6/4)*(NATIONAL_TRAITS[n]?.treasury||1)*(1+currentOfficeModifier(game,'treasury',n,dateLabel(),characterProfilesById));}
function effectiveBuilding(p,b){return Math.max(0,(p?.[b]||0)- (p?.[b]?1-(p.condition?.[b]??100)/100:0));}
function damageInfrastructure(p,power){const keys=['fort','industry','foundry','stables','barracks','farm','mine','lumbermill','tradingpost','roads','shipyard','recruitmentCenter'];p.condition??={};for(const b of keys){if(!p[b])continue;let hp=(p.condition[b]??100)-Math.max(1,Math.round(power*(b==='fort'?1:0.5)));while(hp<=0&&p[b]>0){p[b]--;hp+=100;}p.condition[b]=p[b]?hp:0;}dirty();}
function provinceYield(id,p){const base=baseProvinceYield(id,BYID);const specialization={food:'farm',iron:'mine',timber:'lumbermill'}[BYID.get(id)?.resource];return Math.max(1,Math.floor(base*(1+0.5*effectiveBuilding(p,'industry')+0.25*effectiveBuilding(p,specialization))*(p.morale??100)/100*occupationFactor(p)*(1+currentOfficeModifier(game,'administration',p.controller,dateLabel(),characterProfilesById))));}
const AUTO_RECRUIT_CAP=24,AUTO_RECRUIT_MORALE=65;
function autoRecruitPhase(entry){return Number.isInteger(entry?.phase)&&entry.phase>=0&&entry.phase<12?entry.phase:0;}
function autoRecruitTerms(entry){const phase=autoRecruitPhase(entry);return Object.fromEntries(Object.entries({treasury:22,food:6,iron:4}).map(([k,v])=>[k,Math.ceil((phase+1)*v/12)-Math.ceil(phase*v/12)]));}
function autoRecruitBlock(nation,id){const p=game.provinces[id];return p?.owner!==nation||p?.controller!==nation?'Ownership or control lost.':!humanControlsNation(nation)?'No human commander.':(game.demilitarized||[]).some(z=>z.province===id&&z.nation===nation&&z.endsDay>game.elapsedDays)?'Demilitarized territory.':!(p.recruitmentCenter>=1)||!(effectiveBuilding(p,'recruitmentCenter')>0)?'Requires a working Recruitment Center.':'';}
function autoRecruitObservation(nation,id,entry){
 const land=Object.values(game.armies).filter(a=>a.nation===nation&&a.location===id&&a.troops>0),troops=land.reduce((n,a)=>n+a.troops,0),blocked=autoRecruitBlock(nation,id);
 const cost=autoRecruitTerms(entry),reserve=game.resources?.[nation]||{food:100,iron:80,timber:80};
 const count=Object.values(game.armies).filter(a=>a.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='recruit').length+Object.values(game.fleets||{}).filter(f=>f.nation===nation).reduce((n,f)=>n+cargoUnits(f).length+(f.transfer?.action==='embark'?(f.transfer.items?.length||1):0),0);
 const target=land.filter(a=>a.status==='stationed'&&!a.route?.length&&!a.detached&&!a.commander&&!a.groupId&&!a.transferUntil&&!a.bombardTarget&&!a.supportTarget&&(a.unitType||'infantry')==='infantry'&&(a.unitLevel||1)===1).sort((a,b)=>a.id.localeCompare(b.id))[0];
 const temporary=game.battles?.[id]||Object.values(game.armies).some(a=>a.location===id&&a.troops>0&&nationWars(nation,a.nation))?'Battle in progress.':troops>=AUTO_RECRUIT_CAP?'Local troop cap reached.':count>=100?'Army limit reached.':game.queues.some(q=>q.province===id&&q.type==='recruit')?'Manual recruitment in progress.':game.supplyShortages?.[nation]?'Restore food supplies first.':(game.treasury[nation]||0)<cost.treasury||reserve.food<cost.food||reserve.iron<cost.iron?'Insufficient treasury or materials.':'';
 return {blocked,temporary,cap:AUTO_RECRUIT_CAP,troops,cost,target};}
function autoRecruitView(nation){if(!nation)return {};return Object.fromEntries(Object.entries(game.provinces).filter(([id,p])=>p.owner===nation&&p.controller===nation&&(p.recruitmentCenter||game.autoRecruit?.[nation]?.[id])).map(([id])=>{const entry=game.autoRecruit?.[nation]?.[id],o=autoRecruitObservation(nation,id,entry);return [id,{enabled:!!entry?.enabled,nextDay:entry?.enabled?entry.nextDay:null,cap:o.cap,troops:o.troops,cost:o.cost,reason:o.blocked||(entry?.enabled?o.temporary:'Paused'),canEnable:!o.blocked}];}));}
function setAutoRecruit(nation,msg,human){if(!human||!humanControlsNation(nation))throw Error('Only your human-controlled nation may change automatic recruitment.');const p=game.provinces[msg.province];if(!p||p.owner!==nation||p.controller!==nation||typeof msg.enabled!=='boolean')throw Error('Choose a legally owned and controlled territory.');const old=game.autoRecruit?.[nation]?.[msg.province],blocked=autoRecruitBlock(nation,msg.province);if(msg.enabled&&blocked)throw Error(blocked);if(!!old?.enabled===msg.enabled)return;
 game.autoRecruit??={};game.autoRecruit[nation]??={};game.autoRecruit[nation][msg.province]={enabled:msg.enabled,phase:autoRecruitPhase(old),nextDay:Math.floor(game.elapsedDays)+1};dirty();}
function processAutoRecruit(){const day=Math.floor(game.elapsedDays);for(const [nation,entries] of Object.entries(game.autoRecruit||{}))for(const [id,entry] of Object.entries(entries)){if(!entry.enabled)continue;
 if(autoRecruitBlock(nation,id)){entry.enabled=false;dirty();continue;}
 if(!Number.isSafeInteger(entry.nextDay)){entry.nextDay=day+1;dirty();continue;}if(day<entry.nextDay)continue;
 entry.nextDay=day+1;dirty();const o=autoRecruitObservation(nation,id,entry);if(o.temporary)continue;
 spendResources(nation,{food:o.cost.food,iron:o.cost.iron});game.treasury[nation]-=o.cost.treasury;entry.phase=(autoRecruitPhase(entry)+1)%12;
 if(o.target){const a=o.target;a.morale=(a.morale*a.troops+AUTO_RECRUIT_MORALE)/(a.troops+1);blendExperience(a,{},1);a.troops++;}
 else{const armyId=nation+'_'+crypto.randomBytes(8).toString('hex');game.armies[armyId]={id:armyId,nation,location:id,unitType:'infantry',unitLevel:1,troops:1,morale:AUTO_RECRUIT_MORALE,route:[],arriveAt:0,departAt:0,origin:null,status:'stationed'};}
 dirty();}}
function buildRecruitmentCenter(nation,msg,human){const id=msg.province,p=game.provinces[id];if(!human||!humanControlsNation(nation)||!p||p.owner!==nation||p.controller!==nation)throw Error('Choose your legally owned and controlled province.');if((game.demilitarized||[]).some(z=>z.province===id&&z.nation===nation&&z.endsDay>game.elapsedDays))throw Error('Recruitment Center prohibited by demilitarization treaty.');if(p.recruitmentCenter)throw Error('Recruitment Center already built.');if(game.queues.some(q=>q.province===id&&['building','fort','industry','repair'].includes(q.type)))throw Error('Infrastructure construction busy.');if(game.treasury[nation]<30)throw Error('Need 30 treasury.');spendResources(nation,{timber:10,iron:8});game.treasury[nation]-=30;game.queues.push({nation,province:id,type:'building',building:'recruitmentCenter',finishAt:Date.now()+32000*REALTIME_SCALE});dirty();}
function enableCompletedRecruitmentCenter(nation,id){if(!humanControlsNation(nation))return;game.autoRecruit??={};game.autoRecruit[nation]??={};const old=game.autoRecruit[nation][id];game.autoRecruit[nation][id]={enabled:true,phase:autoRecruitPhase(old),nextDay:Math.floor(game.elapsedDays)+1};dirty();}
function recruitmentCenterMilitaryJob(q){return q.type==='recruit'||q.type==='fort'||(q.type==='building'&&q.building==='recruitmentCenter');}
function marketView(){game.marketStock??={food:600,iron:600,timber:600};return Object.fromEntries(RESOURCES.map(k=>{const available=game.marketStock[k],base={food:2,iron:4,timber:3}[k],buy=Math.max(2,Math.min(base*3,Math.round(base*(1+(600-available)/900))));return [k,{available,buy,sell:buy-1}]}));}
function withdrawExpiredPassage(){for(const a of Object.values(game.armies)){if(a.routedWithdrawal)continue;const visited=physicallyVisitedJunction(a),host=game.provinces[visited]?.controller;if(!host||host===a.nation||passage(a.nation,host)||nationWars(a.nation,host))continue;const routes=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===a.nation).map(id=>shortestRoute(visited,id,p=>game.provinces[p]?.controller===host||game.provinces[p]?.controller===a.nation)).filter(r=>r&&r.length).sort((x,y)=>x.length-y.length);if(!routes.length)continue;delete a.bombardTarget;delete a.supportTarget;delete a.attackAuthorized;clearNeutralMarchConsent(a);delete a.mergeOnArrival;a.route=[];delete a.pausedAt;a.location=routes[0][routes[0].length-1];a.status='stationed';a.origin=null;a.arriveAt=0;a.departAt=0;if(!permanentArmy(a))delete a.groupId;event(NAMES[a.nation]+' withdrew troops after diplomatic access ended.');dirty();}}
const HISTORICAL_EVENTS=[{id:'armed-neutrality',year:1780,month:7,day:1,n:['RU','GB'],delta:-12,title:'Armed neutrality challenges British maritime policy',art:'naval'},{id:'french-revolution',year:1789,month:7,day:14,n:['FR','AT'],delta:-20,title:'Revolutionary unrest in France alarms European courts',art:'revolution'},{id:'polish-constitution',year:1791,month:5,day:3,n:['PL','RU'],delta:-15,title:'Polish constitutional reform strains relations with Russia',art:'parliament'},{id:'austrian-marriage',year:1810,month:4,day:2,n:['FR','AT'],delta:25,title:'A Franco-Austrian dynastic rapprochement becomes possible',art:'marriage',peace:true}];
HISTORICAL_EVENTS.push({id:'treaty-jassy',year:1792,month:1,day:9,n:['RU','OT'],delta:12,title:'Peace negotiations at Jassy offer a diplomatic opening',art:'parliament',peace:true},{id:'amiens',year:1802,month:3,day:25,n:['GB','FR'],delta:18,title:'The Peace of Amiens offers a respite from rivalry',art:'parliament',peace:true},{id:'tilsit',year:1807,month:7,day:7,n:['FR','RU'],delta:20,title:'The meeting at Tilsit opens a diplomatic opportunity',art:'parliament',peace:true},{id:'vienna',year:1815,month:6,day:9,n:['AT','GB'],delta:15,title:'The Congress of Vienna reshapes European diplomacy',art:'parliament',peace:true});
// The declaration of 1780 responded to interference with neutral commerce, not a fixed
// bilateral hostility: Library of Congress, Freedom of the Seas, pp. 44–45,
// https://tile.loc.gov/storage-services/public/gdc/a22001003/a22001003.pdf#page=58
// The game has no merchant seizure mechanic; an observed blockade is a conservative proxy.
function armedNeutralityPressure(day){
 if(process.env.AI_ENABLED==='0'||!Object.keys(game.players||{}).length||humanControlsNation('RU')||nationWars('RU','GB')||allied('RU','GB')||protectedTreaty('RU','GB')||relation('RU','GB')>=35)return false;
 const partners=['FR','ES'].filter(n=>nations.includes(n)&&!game.eliminated?.includes(n)&&nationWars('GB',n)&&!nationWars('RU',n)&&activeTradeTreaty('RU',n,day));
 if(!partners.length)return false;
 const ports=new Set(blockadedPorts().filter(id=>partners.includes(game.provinces[id]?.controller)));
 if(!ports.size)return false;
 const ctx=navalContactContext('RU');
 return Object.values(game.fleets||{}).some(f=>{
  if(f.nation!=='GB')return false;
  const contact=observedFleetContact(f,ctx);
  return !!contact&&!contact.moving&&ports.has(contact.endpoint)&&nationWars('GB',game.provinces[contact.endpoint]?.controller);
 });
}
function historicalEvents(day){
 game.historicalEventsSeen??=[];const now=Date.UTC(1780,0,1)+day*86400000;
 for(const e of HISTORICAL_EVENTS){
  if(now<Date.UTC(e.year,e.month-1,e.day)||game.historicalEventsSeen.includes(e.id))continue;
  const [a,b]=e.n;
  if(e.id==='armed-neutrality'){
   const expired=now>=Date.UTC(1781,0,1),unavailable=!nations.includes(a)||!nations.includes(b)||game.eliminated?.includes(a)||game.eliminated?.includes(b);
   if(expired||unavailable){game.historicalEventsSeen.push(e.id);dirty();continue;}
   if(!armedNeutralityPressure(day))continue;
   game.historicalEventsSeen.push(e.id);adjustRelation('RU','GB',-6);
   event('Russian neutrality concerns over disruption to neutral trade.',{historical:true,art:e.art,campaignDay:day});dirty();continue;
  }
  game.historicalEventsSeen.push(e.id);
  if(!nations.includes(a)||!nations.includes(b)||game.eliminated?.includes(a)||game.eliminated?.includes(b)||(e.peace&&nationWars(a,b)))continue;
  mutualRelation(a,b,e.delta);event(e.title+' — '+NAMES[a]+' / '+NAMES[b]+' relations '+(e.delta>0?'+':'')+e.delta+'.',{historical:true,art:e.art,campaignDay:day});
 }
}
function economyDay(){game.demilitarized=(game.demilitarized||[]).filter(z=>z.endsDay>game.elapsedDays&&game.provinces[z.province]?.owner===z.nation);for(const z of game.demilitarized){const forces=Object.values(game.armies).filter(a=>a.nation===z.nation&&a.location===z.province&&a.troops>0);if(!forces.length)continue;mutualRelation(z.nation,z.beneficiary,-2);changeReliability(z.nation,-1);if(z.lastViolationDay==null||Math.floor(game.elapsedDays)-z.lastViolationDay>=7){z.lastViolationDay=Math.floor(game.elapsedDays);event(NAMES[z.nation]+' violated demilitarization at '+BYID.get(z.province).name+'.');}for(const a of forces){if(a.status==='marching'&&a.route.length)continue;const safe=landTravelNeighbors(z.province).find(id=>game.provinces[id]?.controller===z.nation&&!game.demilitarized.some(v=>v.province===id&&v.nation===z.nation)&&!Object.values(game.armies).some(b=>b.location===id&&nationWars(a.nation,b.nation)&&b.troops>0));if(safe){a.route=[safe];delete a.attackAuthorized;clearNeutralMarchConsent(a);delete a.bombardTarget;delete a.supportTarget;startLeg(a,Date.now());}}}game.protectorates=(game.protectorates||[]).filter(p=>{const eliminated=game.eliminated||[];if(eliminated.includes(p.subject))return false;const home=Object.values(game.provinces).filter(v=>v.owner===p.overlord),held=home.filter(v=>v.controller===p.overlord).length;const weakened=home.length>0&&held/home.length<.5&&game.provinces[CAPITALS[p.overlord]]?.controller!==p.overlord; p.independencePressure=weakened?Math.min(100,(p.independencePressure||0)+10):Math.max(0,(p.independencePressure||0)-5);if(eliminated.includes(p.overlord)||p.independencePressure>=100){event('INDEPENDENCE: '+NAMES[p.subject]+' regained sovereignty from '+NAMES[p.overlord]+'.');mutualRelation(p.subject,p.overlord,-20);return false;}return true;});for(const p of game.protectorates||[]){if((game.eliminated||[]).some(n=>n===p.subject||n===p.overlord))continue;const tribute=Math.min(Math.max(0,game.treasury[p.subject]||0),territorialTax(p.subject)*p.tribute);game.treasury[p.subject]-=tribute;game.treasury[p.overlord]=(game.treasury[p.overlord]||0)+tribute;}const day=Math.floor(game.elapsedDays);historicalEvents(day);if(day%10===0&&game.lastRelationDay!==day){game.lastRelationDay=day;for(const a of nations)for(const b of nations){if(a===b||game.eliminated?.includes(a)||game.eliminated?.includes(b)||nationWars(a,b))continue;if(allied(a,b))adjustRelation(a,b,1);else if((game.treaties||[]).some(t=>[t.from,t.to].includes(a)&&[t.from,t.to].includes(b)))adjustRelation(a,b,1);else{const v=game.relationChanges?.[a+':'+b]||0;if(v)adjustRelation(a,b,-Math.sign(v));}}}marketView();for(const k of RESOURCES)game.marketStock[k]=game.marketStock[k]+Math.min(40,Math.max(0,600-game.marketStock[k]))-Math.min(40,Math.max(0,game.marketStock[k]-600));const treatyCount=(game.treaties||[]).length;game.treaties=(game.treaties||[]).filter(t=>t.endsDay==null||t.endsDay>game.elapsedDays);if(game.treaties.length<treatyCount)withdrawExpiredPassage();game.tradeOffers=(game.tradeOffers||[]).filter(o=>o.expires>Math.floor(game.elapsedDays));pruneCommercialParcels();const blocked=new Set(blockadedPorts());for(const n of nations){const st=stock(n);for(const [id,p] of Object.entries(game.provinces)){if(p.controller!==n)continue;if(p.owner!==n){const garrison=Object.values(game.armies).filter(a=>a.nation===n&&a.location===id&&a.status==='stationed').reduce((v,a)=>v+a.troops,0);p.unrest=Math.max(0,Math.min(100,(p.unrest??2)+(garrison>=20?-4:3)));if(p.unrest>=70)p.morale=Math.max(25,(p.morale??75)-4);if(p.unrest>=100&&garrison===0&&nationWars(n,p.owner)&&!(game.eliminated||[]).includes(p.owner)&&!Object.values(game.armies).some(a=>a.nation===n&&a.location===id&&a.troops>0)){const restored=p.owner;p.controller=restored;p.unrest=20;p.morale=45;game.queues=game.queues.filter(q=>q.province!==id);event('PROVINCIAL UPRISING: Resistance fighters in '+BYID.get(id).name+' expelled the occupation administration of '+NAMES[n]+' and restored control to '+NAMES[restored]+'.',{military:true,province:id,nations:[n,restored],art:'occupation'});continue;}}else p.unrest=Math.max(0,(p.unrest??2)-2);p.morale=Math.min(p.owner===n?100:75,(p.morale??100)+(game.supplyShortages?.[n]?-2:p.owner===n?3:1));p.morale=Math.max(25,p.morale);game.treasury[n]+=(Math.floor((p.tradingpost||0)*p.morale/100*(p.owner===n?1:0.6)))*(NATIONAL_TRAITS[n]?.trade||1);const resource=BYID.get(id).resource;if(RESOURCES.includes(resource)){const gross=blocked.has(id)?Math.floor(provinceYield(id,p)/2):provinceYield(id,p);const produced=(game.rebellionPenaltyUntil?.[n]||0)>day?Math.floor(gross*.75):gross;const protector=(game.protectorates||[]).find(v=>v.subject===n&&v.resourceTribute);let tribute=0;if(protector){const dest=stock(protector.overlord);tribute=Math.min(Math.floor(produced*protector.resourceTribute),Math.max(0,100000-dest[resource]));dest[resource]+=tribute;}st[resource]=Math.min(100000,st[resource]+produced-tribute);}}const troops=Object.values(game.armies).filter(a=>a.nation===n).reduce((sum,a)=>sum+a.troops,0)+Object.values(game.fleets||{}).filter(f=>f.nation===n).reduce((sum,f)=>sum+(f.cargo?.troops||0),0);const upkeep=Math.ceil(troops/60)+Object.values(game.fleets||{}).filter(f=>f.nation===n).length;const unpaid=game.treasury[n]<upkeep;game.treasury[n]=Math.max(0,game.treasury[n]-upkeep);game.upkeep??={};game.upkeep[n]={cost:upkeep,unpaid};if(unpaid){for(const a of [...Object.values(game.armies),...Object.values(game.fleets||{}).flatMap(cargoUnits).filter(Boolean)])if(a.nation===n)a.morale=Math.max(0,a.morale-4);}const demand=Math.ceil(troops/20/(NATIONAL_TRAITS[n]?.landSupply||1)),shortage=st.food<demand;st.food=Math.max(0,st.food-demand);game.supplyShortages??={};if(shortage&&!game.supplyShortages[n])event(NAMES[n]+' faces an army food shortage.');if(!shortage&&game.supplyShortages[n])event(NAMES[n]+' restored army food supplies.');game.supplyShortages[n]=shortage;if(shortage){for(const a of [...Object.values(game.armies),...Object.values(game.fleets||{}).flatMap(cargoUnits).filter(Boolean)])if(a.nation===n)a.morale=Math.max(0,a.morale-8);}}}
// Forced pace is opt-in for an already ordered route. All time accounting is in simulated active days.
const PACE_SPEED=1.25;
function settleForcedPace(u,now,delta){
 if(!u.forcedPace&&!u.paceFatigue&&!u.paceWear&&!u.paceAttrition)return;
 const since=Math.max(now-Math.max(0,delta),Math.min(now,u.paceLastAt??now-Math.max(0,delta)));
 const roadFight=!u.shipType&&Object.values(game.roadEngagements||{}).some(e=>e.units.includes(u.id)||e.reinforcements?.includes(u.id));
 const moving=!!u.route?.length&&(u.shipType||u.status==='marching')&&!u.fieldRetreat&&!u.routedWithdrawal&&!u.pausedAt&&!u.transfer&&!roadFight;
 const days=Math.max(0,Math.min(now,moving?u.arriveAt:now)-since)/(DAY_SEC*1000);
 if(moving&&u.forcedPace&&days>0){
  const before=u.paceFatigue||0;u.paceFatigue=Math.min(100,before+20*days);
  u.paceWear=(u.paceWear||0)+days*(u.shipType?2:4);const wear=Math.floor(u.paceWear);u.paceWear-=wear;
  if(wear){if(u.shipType)u.hp=Math.max(Math.min(1,u.hp??SHIPS[u.shipType].hp),(u.hp??SHIPS[u.shipType].hp)-wear);else u.morale=Math.max(0,u.morale-wear);}
  if(!u.shipType){const exhausted=Math.max(0,days-Math.max(0,(60-before)/20));u.paceAttrition=(u.paceAttrition||0)+exhausted*.5;const losses=Math.floor(u.paceAttrition);u.paceAttrition-=losses;if(losses)u.troops=Math.max(Math.min(1,u.troops),u.troops-losses);}
  dirty();
 }else if(!moving&&!roadFight&&!u.fieldRetreat&&!u.routedWithdrawal&&(u.shipType||u.status==='stationed'||u.pausedAt)&&!u.transfer&&days>0){
  const old=u.paceFatigue||0;u.paceFatigue=Math.max(0,old-20*days);if(old!==u.paceFatigue)dirty();
 }
 u.paceLastAt=now;
 if(!u.route?.length){delete u.forcedPace;delete u.paceBaseSpeed;}
}
function setMovementPace(user,msg){
 if(typeof msg.forced!=='boolean')throw Error('Choose normal or forced pace.');
 const naval=!!msg.fleet,units=naval?game.fleets:game.armies,u=units?.[naval?msg.fleet:msg.army];
 if(!u||u.nation!==user.nation||!u.route?.length||(!naval&&u.status!=='marching'))throw Error('Choose your moving formation.');
 const key=naval?'fleetGroup':'groupId',now=Date.now();
 const members=Object.values(units).filter(v=>v.nation===u.nation&&(v===u||(u[key]&&v[key]===u[key])));
 if(members.some(v=>!v.route?.length||v.location!==u.location||v.route[0]!==u.route[0]||!!v.forcedPace!==!!u.forcedPace||v.pausedAt!==u.pausedAt||v.transfer||v.transferUntil>now||v.fieldRetreat||v.routedWithdrawal||v.navalPursuit||v.targetPursuit||v.arriveAt<=(v.pausedAt||now)||(!naval&&v.status!=='marching')||(naval&&v.arriveAt!==u.arriveAt))||Object.values(game.roadEngagements||{}).some(e=>members.some(v=>e.units.includes(v.id)||e.reinforcements?.includes(v.id))))throw Error('Formation must share a safe active route, not pursue, retreat, transfer or fight.');
 if(!!u.forcedPace===msg.forced)return;
 const plans=members.map(v=>{const time=v.pausedAt||now,oldDuration=naval?seaLegTime(v.location,v.route[0],v.convoySpeed||SHIPS[v.shipType].speed):Math.max(1,v.arriveAt-v.departAt),progress=Math.max(0,Math.min(1,1-(v.arriveAt-time)/oldDuration));
 const base=naval?(v.paceBaseSpeed||v.convoySpeed||SHIPS[v.shipType].speed):null,speed=naval?base*(msg.forced?PACE_SPEED:1):null;
 const duration=naval?seaLegTime(v.location,v.route[0],speed):oldDuration*(msg.forced?1/PACE_SPEED:PACE_SPEED);
 return {v,time,progress,base,speed,duration};});
 for(const {v,time,progress,base,speed,duration} of plans){settleForcedPace(v,now,Math.max(0,Math.min(300000,now-lastTick)));if(msg.forced)v.forcedPace=true;else delete v.forcedPace;v.paceLastAt=now;
 if(naval){v.convoySpeed=speed;if(msg.forced)v.paceBaseSpeed=base;else delete v.paceBaseSpeed;}else v.departAt=time-progress*duration;
 v.arriveAt=time+(1-progress)*duration;}
 dirty();
}
// Report only actual dates from the active historical roster. The migration
// baseline does not invent catch-up notices for people long dead in old saves.
function recordCharacterMemorial(id,name,nation,role,birth,event,leader,spouses=[]){
 game.characterMemorials??={};if(game.characterMemorials[id])return;
 const experience=Number.isSafeInteger(leader?.completedBattleCount)&&leader.completedBattleCount>=0?leader.completedBattleCount:Number.isFinite(leader?.battleExperience)?Math.max(0,Math.floor(leader.battleExperience)):null;
 game.characterMemorials[id]={id,name,nation,role,birth:birth||null,death:dateLabel(),event,commands:Number.isSafeInteger(leader?.recordedCommands)?leader.recordedCommands:null,completedBattles:experience,spouses:[...spouses]};dirty();
}
function characterMemorialView(me){
 if(!me)return [];
 const records=Object.values(game.characterMemorials||{}).filter(m=>m.nation===me);
 // Old saves can identify the death state but cannot recover an unrecorded date.
 for(const l of Object.values(game.commanders||{}))if(l.nation===me&&['killed','deceased'].includes(l.status)&&!records.some(m=>m.id===l.id))records.push({id:l.id,name:l.name,nation:l.nation,role:'commander',birth:commanderProfilesById.get(l.id)?.birth||null,death:null,event:'Death recorded in older campaign; cause not recorded',commands:null,completedBattles:null,spouses:[]});
 return records;
}
function announceGazetteRosterDeaths(date){
 const prior=game.gazetteRosterDate||'1780-01-01';
 if(!game.gazetteRosterDate&&game.elapsedDays>1){game.gazetteRosterDate=date;dirty();return;}
 if(date<=prior)return;
 game.gazetteRosterDate=date;
 for(const c of ROYAL_CANDIDATES){
  if(c[7]?.includes('provisional'))continue;
  if(!(c[4]>prior&&c[4]<=date)||game.eliminated?.includes(c[1])||(game.marriages||[]).some(m=>!m.ended&&m.spouses?.includes(c[0])))continue;
  recordCharacterMemorial(c[0],c[2],c[1],'royal',c[3],'Historical lifespan reached; cause not recorded');event('ROYAL COURT: '+c[2]+' has died.',{art:'marriage',gazettePerson:{id:c[0],name:c[2]}});
 }
 // Historical reference only: not a scripted political outcome or a new game modifier.
 for(const c of gazetteHistoricalReferences)if(prior<c.death&&date>=c.death&&!game.eliminated?.includes(c.nation)){
  const when=new Date(c.death+'T00:00:00Z');
  event('Historical record: '+c.name+' died on '+when.toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'})+'. Reference only; campaign leadership rules are unchanged.',{historical:true,art:'parliament',campaignDay:(when.getTime()-Date.UTC(1780,0,1))/86400000,gazettePerson:{id:c.id,name:c.name},gazetteSource:c.sources[0]});
 }
 dirty();
}
function step(now){
 if(game.winner){lastTick=now;if(saveDirty&&now-lastSaved>4000)save();return;}
 // Integrate elapsed wall time on server; clamp at 5 minutes per tick after process suspension.
 const oldDay=Math.floor(game.elapsedDays),delta=Math.max(0,Math.min(300000,now-lastTick));lastTick=now;
 for(const u of [...Object.values(game.armies),...Object.values(game.fleets||{})])settleForcedPace(u,now,delta);
 revalidateGeographicLandRoutes(now);reconcileCommanders();for(const l of Object.values(game.commanders||{})){if(l.status!=='available'||!l.travel||now<l.travel.arriveAt)continue;const next=l.travel.route[0],owner=game.provinces[next]?.controller;if(!landTravelEdge(l.location,next)||!owner||(owner!==l.nation&&(nationWars(l.nation,owner)||!passage(l.nation,owner)))||Object.values(game.armies).some(a=>a.location===next&&a.troops>0&&nationWars(l.nation,a.nation))){delete l.travel;event(l.name+' halted: route is no longer safe.',{courseNation:l.nation});dirty();continue;}l.location=next;l.travel.route.shift();if(l.travel.route.length){l.travel.departAt=now;l.travel.arriveAt=now+legTime(next,l.travel.route[0])*1000;}else{const attach=l.travel.attachOnArrival===true;delete l.travel;event(l.name+' arrived at '+BYID.get(next).name+'.',{report:'arrival',nations:[l.nation],courseNation:l.nation});if(attach)attachLocalCommander(l);}dirty();}game.elapsedDays+=delta/(DAY_SEC*1000);reconcileRoyalReserves();const marriageDate=dateLabel();announceGazetteRosterDeaths(marriageDate);if(!game.royalEligibilityAnnouncements){game.royalEligibilityAnnouncements=Object.fromEntries(royalRoster().filter(royalEligible).map(c=>[c[0],true]));dirty();}else{for(const c of royalRoster().filter(royalEligible)){if(game.royalEligibilityAnnouncements[c[0]])continue;game.royalEligibilityAnnouncements[c[0]]=true;event('ROYAL COURT: '+c[2]+' of '+NAMES[c[1]]+' is now eligible for dynastic marriage negotiations.',{gazettePerson:{id:c[0],name:c[2]}});dirty();}}for(const m of game.marriages||[]){if(m.ended)continue;const deceased=royalRoster().find(c=>m.spouses?.includes(c[0])&&marriageDate>=c[4]);if(deceased){m.ended=marriageDate;recordCharacterMemorial(deceased[0],deceased[2],deceased[1],'royal',deceased[7]?.includes('provisional')?null:deceased[3],'Recorded dynastic marriage ended on death; specific cause not recorded',null,(m.names||[]).filter(n=>n!==deceased[2]));event('ROYAL COURT: '+deceased[2]+' has died; the dynastic marriage with '+(m.names||[]).filter(n=>n!==deceased[2]).join(' and ')+' has ended.',{gazettePerson:{id:deceased[0],name:deceased[2]}});dirty();}}game.marriageOffers=(game.marriageOffers||[]).filter(o=>o.spouses?.every(id=>royalRoster().some(c=>c[0]===id&&royalEligible(c)))&&Math.floor(game.elapsedDays)-o.day<30);
 game.commanderAnnouncements??={};
 for(const [nation,roster] of Object.entries(HISTORICAL_COMMANDERS)){
 if(game.eliminated?.includes(nation))continue;
 for(const [id,name,year] of roster){
 if(!commanderEligible(id,year)||game.commanderAnnouncements[id])continue;
 game.commanderAnnouncements[id]=true;
 if(!game.commanders?.[id])event(name+' is now available for recruitment in '+NAMES[nation]+'.');
 }
 }game.serverTime=now;
 const newDay=Math.floor(game.elapsedDays);
 if(newDay>oldDay){const n=Math.min(30,newDay-oldDay);for(let i=0;i<n;i++){for(const t of nations){const lands=Object.entries(game.provinces).filter(([,v])=>v.controller===t).length;game.treasury[t]=(game.treasury[t]||0)+territorialTax(t);}economyDay();}dirty()}
 for(const [province,b] of Object.entries(game.battles||{})){
  let units=battleEngagedUnits(b),party=battlePartyInfo(b,units);
  if((b.attackingAllies||[]).length){if(party.compatible)chooseBattlePrimary(b,party);const valid=party.attackers.filter(n=>battleHostPermits(b,n)&&party.defenders.every(d=>nationWars(n,d)&&!allied(n,d)&&!protectedTreaty(n,d))&&party.attackers.every(other=>!nationWars(n,other))),connected=new Set(valid.includes(b.attacker)?[b.attacker]:[]);for(let grew=true;grew;){grew=false;for(const n of valid)if(!connected.has(n)&&[...connected].some(other=>allied(n,other)&&!nationWars(n,other))){connected.add(n);grew=true;}}for(const a of units){if(a.nation===b.attacker||!(b.attackingAllies||[]).includes(a.nation)||connected.has(a.nation))continue;retreat(a,province);dirty();}units=battleEngagedUnits(b);party=battlePartyInfo(b,units);}
   if(battleCanContinue(b,units,party)){chooseBattlePrimary(b,party);for(const a of units){if(party.attackers.includes(a.nation)||party.defenders.includes(a.nation))continue;a.status='stationed';if(a.nation!==game.provinces[province].controller)retreat(a,province);dirty();}units=battleEngagedUnits(b);party=battlePartyInfo(b,units);}
  if(!battleHostPermits(b)||!nationWars(b.attacker,b.defender)||((b.attackingAllies||[]).length&&!party.compatible)){for(const a of units){a.status='stationed';if(a.nation!==game.provinces[province].controller)retreat(a,province);}delete game.battles[province];dirty();continue;}
  if(!units.some(a=>a.nation===b.attacker)||!units.some(a=>a.nation===b.defender))b.endsDay=game.elapsedDays;
  b.nextRound??=game.elapsedDays+1;
  if(game.elapsedDays<b.endsDay){
   if(game.elapsedDays>=b.nextRound){
    const attackers=units.filter(a=>party.compatible?party.attackers.includes(a.nation):a.nation===b.attacker),defenders=units.filter(a=>party.compatible?party.defenders.includes(a.nation):a.nation!==b.attacker&&nationWars(b.attacker,a.nation)||a.nation===b.defender);
    const choose=(side,enemy,defense)=>{const nation=side[0]?.nation;const chosen=b.formations?.[nation];if(chosen&&chosen!=='automatic')return chosen;const share=(list,type)=>list.reduce((n,a)=>n+((a.unitType||'infantry')===type?a.troops:0),0)/Math.max(1,list.reduce((n,a)=>n+a.troops,0));const terrain=terrainDefense(province),skill=type=>side.reduce((n,a)=>n+((a.unitType||'infantry')===type?a.troops*formationBonus(a,defense?'defense':'offense'):0),0)/Math.max(1,side.reduce((n,a)=>n+a.troops,0));return share(enemy,'cavalry')>.3?'square':defense?'defensive':terrain>1.15?'line':skill('cavalry')>.4?'flanking':skill('infantry')>.65?'line':'column';};
    const multi=party.compatible&&party.defenders.length>1,multiAttack=party.compatible&&party.attackers.length>1;const af=choose(multiAttack?attackers.filter(a=>a.nation===b.attacker):attackers,defenders,false),df=choose(multi?defenders.filter(a=>a.nation===b.defender):defenders,attackers,true);const attackerForms={[b.attacker]:af},defenderForms={[b.defender]:df};if(multiAttack)for(const nation of party.attackers)if(nation!==b.attacker)attackerForms[nation]=choose(attackers.filter(a=>a.nation===nation),defenders,false);if(multi)for(const nation of party.defenders)if(nation!==b.defender)defenderForms[nation]=choose(defenders.filter(a=>a.nation===nation),attackers,true);b.activeFormations={...attackerForms,...defenderForms};
    const modifier=(a,f,enemy,defense)=>{const type=a.unitType||'infantry';return f==='line'?(type==='infantry'?1.1:1)*(enemy==='flanking'?.9:1):f==='column'?(defense?.95:1.08)*(enemy==='line'?.95:1):f==='square'?(enemy==='flanking'?1.18:1)*(defense?1:.85):f==='defensive'?(defense?1.12:.88):f==='flanking'?(type==='cavalry'?1.15:1)*(enemy==='square'?.85:1):1;};
    const power=(side,defense)=>side.reduce((n,a)=>n+a.troops*a.morale/100*unitStats(a)[defense?'defense':'attack']*formationBonus(a,defense?'defense':'offense')*modifier(a,defense?(multi?defenderForms[a.nation]||df:df):(multiAttack?attackerForms[a.nation]||af:af),defense?af:df,defense),0);
    for(const nation of party.nations){if(Object.values(game.players).some(p=>p.nation===nation)&&!b.autoArtillery?.[nation])continue;const guns=Object.values(game.armies).filter(a=>a.nation===nation&&a.unitType==='artillery'&&a.troops>=3&&a.morale>=50&&((a.status==='engaged'&&a.location===province)||(a.status==='stationed'&&BYID.get(a.location)?.neighbors.includes(province))));for(const gun of guns){try{order({nation},{action:'battle_bombard',province,army:gun.id});break;}catch(e){}}}
    const ap=power(attackers,false),dp=power(defenders,true)*terrainDefense(province)*(1+.15*effectiveBuilding(game.provinces[province],'fort'));
    const attrit=(side,enemy)=>{const total=side.reduce((n,a)=>n+a.troops,0);if(!total||!enemy)return;for(const a of side){const loss=Math.min(Math.max(0,a.troops-1),Math.round(enemy*.035*a.troops/total));a.troops-=loss;a.morale=Math.max(0,a.morale-Math.min(5,Math.round(2+enemy/Math.max(1,total))));}};
    if(ap>0&&dp>0){b.veteranParticipants??={};for(const a of [...attackers,...defenders])recordExperienceParticipation(a,b.veteranParticipants);}attrit(attackers,dp);attrit(defenders,ap);b.rounds=(b.rounds||0)+1;b.nextRound=game.elapsedDays+1;dirty();
   }
   continue;
  }
  const attackers=units.filter(a=>party.compatible?party.attackers.includes(a.nation):a.nation===b.attacker).sort((a,c)=>Number(c.nation===b.attacker)-Number(a.nation===b.attacker));
  const experienced=Object.fromEntries(units.filter(a=>b.veteranParticipants?.[a.id]).map(a=>[a.id,b.veteranParticipants[a.id]]));if(attackers.length&&units.some(a=>!attackers.includes(a)&&nationWars(attackers[0].nation,a.nation)&&a.troops>0))for(const a of units)if(attackers.includes(a)||nationWars(attackers[0].nation,a.nation))recordExperienceParticipation(a,experienced);
  for(const a of units)a.status='stationed';
  delete game.battles[province];
  if(attackers.length){const won=occupation(attackers[0],province,attackers,true,now);if(!won)for(const a of attackers.slice(1))if(game.armies[a.id])retreat(a,province);}
  awardCompletedBattle(experienced);dirty();
 }
 for(const a of Object.values(game.armies))if(humanControlsNation(a.nation)&&a.status==='marching'&&!a.fieldRetreat&&!a.routedWithdrawal&&a.route?.length&&!landLegAllowed(a,a.route[0]))haltLandMarch(a,a.route[0]);
 for(const [key,e] of Object.entries(game.roadEngagements||{})){if(e.units.some(id=>!game.armies[id]?.route?.length)||!nationWars(...e.nations)){delete game.roadEngagements[key];for(const id of [...e.units,...(e.reinforcements||[])]){const u=game.armies[id];if(u?.pausedAt&&!Object.values(game.roadEngagements||{}).some(other=>other.units.includes(id)||other.reinforcements?.includes(id))){const delta=now-u.pausedAt;u.arriveAt+=delta;u.departAt+=delta;delete u.pausedAt;}}dirty();}}
 const roadMembership=new Map();for(const [key,e] of Object.entries(game.roadEngagements||{}))for(const id of e.units)roadMembership.set(id,key);for(const [key,e] of Object.entries(game.roadEngagements||{})){const original=e.reinforcements||[];e.reinforcements=original.filter(id=>!roadMembership.has(id));if(e.reinforcements.length!==original.length)dirty();for(const id of e.reinforcements)roadMembership.set(id,key);}
 const collectRoadReinforcements=e=>{e.reinforcements??=[];if(now>=e.endsAt)return;for(const u of Object.values(game.armies)){if(u.fieldRetreat||roadMembership.has(u.id)||u.status!=='marching'||!u.route?.length||!e.nations.includes(u.nation)||!([u.location,u.route[0]].includes(e.from)&&[u.location,u.route[0]].includes(e.to)))continue;if(!positionInRange(armyPosition(u,now),e,12))continue;if(u.targetPursuit)u.targetPursuit.interrupted=true;if(!u.pausedAt)u.pausedAt=now;e.reinforcements.push(u.id);roadMembership.set(u.id,e.id);dirty();}};for(const e of Object.values(game.roadEngagements||{}))collectRoadReinforcements(e);
 const moving=Object.values(game.armies).filter(a=>!a.fieldRetreat&&a.status==='marching'&&a.route?.length&&a.arriveAt>a.departAt&&a.troops>0);const engaged=new Set();for(let i=0;i<moving.length;i++){const a=moving[i];if(engaged.has(a.id)||!game.armies[a.id]||a.status!=='marching')continue;for(let j=i+1;j<moving.length;j++){const b=moving[j];if(engaged.has(b.id)||!game.armies[b.id]||b.status!=='marching'||!nationWars(a.nation,b.nation)||!((a.location===b.route[0]&&b.location===a.route[0])||(a.location===b.location&&a.route[0]===b.route[0])))continue;const da=a.arriveAt-a.departAt,db=b.arriveAt-b.departAt;const meet=(1+a.departAt/da+b.departAt/db)/(1/da+1/db);if(a.pausedAt||b.pausedAt||a.location===b.location){const ap=armyPosition(a,now),bp=armyPosition(b,now);if(!positionInRange(ap,bp,12))continue;}else if(meet>now||meet<Math.max(a.departAt,b.departAt)||meet>Math.min(a.arriveAt,b.arriveAt))continue;const key=[a.id,b.id].sort().join(':');if((roadMembership.has(a.id)&&roadMembership.get(a.id)!==key)||(roadMembership.has(b.id)&&roadMembership.get(b.id)!==key))continue;game.roadEngagements??={};const prior=game.roadEngagements[key];if(!prior){const ap=armyPosition(a,now),bp=armyPosition(b,now);game.roadEngagements[key]={id:key,units:[a.id,b.id],nations:[a.nation,b.nation],from:a.location,to:a.route[0],x:(ap.x+bp.x)/2,y:(ap.y+bp.y)/2,endsAt:now+Math.max(1000,10000*REALTIME_SCALE)};for(const u of [a,b]){if(u.targetPursuit)u.targetPursuit.interrupted=true;if(!u.pausedAt)u.pausedAt=now;roadMembership.set(u.id,key);}collectRoadReinforcements(game.roadEngagements[key]);dirty();engaged.add(a.id);engaged.add(b.id);break;}if(now<prior.endsAt){engaged.add(a.id);engaged.add(b.id);break;}delete game.roadEngagements[key];for(const id of prior.reinforcements||[]){const u=game.armies[id];if(u?.pausedAt){const delta=now-u.pausedAt;u.arriveAt+=delta;u.departAt+=delta;delete u.pausedAt;}}for(const u of [a,b]){if(u.pausedAt){const delta=now-u.pausedAt;u.arriveAt+=delta;u.departAt+=delta;delete u.pausedAt;}}const reserves=(prior.reinforcements||[]).map(id=>game.armies[id]).filter(u=>u&&u.troops>0),sideA=[a,...reserves.filter(u=>u.nation===a.nation)],sideB=[b,...reserves.filter(u=>u.nation===b.nation)];const screened=(u,units)=>u.unitType==='artillery'&&units.some(v=>v.id!==u.id&&(v.unitType||'infantry')==='infantry'&&v.troops>0&&v.morale>=35&&positionInRange(armyPosition(u,now),armyPosition(v,now),24));const power=units=>units.reduce((n,u)=>n+u.troops*unitStats(u).attack*u.morale/100*(u.unitType==='artillery'?(screened(u,units)?1:.75):1)*attachedCombatMultiplier(u,'offense')*veteranMultiplier(u),0),pa=power(sideA),pb=power(sideB);const experienced={};if(pa>0&&pb>0)for(const u of [...sideA,...sideB])recordExperienceParticipation(u,experienced);const winner=pa>=pb?a:b,loser=winner===a?b:a,winning=winner===a?sideA:sideB,losing=winner===a?sideB:sideA;const wp=Math.max(pa,pb),lp=Math.min(pa,pb);for(const [units,loss,morale,routed] of [[winning,lp*.36,8,false],[losing,wp*.43,25,true]]){const total=units.reduce((n,u)=>n+u.troops,0);for(const u of units){u.troops=Math.max(routed?0:1,u.troops-Math.ceil(loss*u.troops/Math.max(1,total)));u.morale=Math.max(0,u.morale-morale);engaged.add(u.id);if(routed){const progress=armyPosition(u,now)?.progress||0,from=u.location,to=u.route[0],duration=Math.max(1,u.arriveAt-u.departAt)*(u.forcedPace?PACE_SPEED:1);delete u.forcedPace;if(to&&progress>0){u.location=to;u.route=[from];u.departAt=now-(1-progress)*duration;u.arriveAt=now+progress*duration;u.origin=to;u.status='marching';u.fieldRetreat=true;}else{u.route=[];u.arriveAt=0;u.departAt=0;u.origin=null;u.status='routed';}delete u.pausedAt;if(!permanentArmy(u))delete u.groupId;delete u.attackAuthorized;clearNeutralMarchConsent(u);clearTargetPursuit(u);delete u.mergeOnArrival;}if(!u.troops)delete game.armies[u.id];}}awardCompletedBattle(experienced);engaged.add(a.id);engaged.add(b.id);event(NAMES[winner.nation]+' intercepted '+NAMES[loser.nation]+' on the road between '+BYID.get(a.location).name+' and '+BYID.get(b.location).name+'.',{report:'battle',nations:[winner.nation,loser.nation]});dirty();break;}}
 for(const army of Object.values(game.armies)){
  if(!game.armies[army.id])continue;if(army.troops<=0){delete game.armies[army.id];dirty();continue;}
  if(army.routedWithdrawal&&!army.fieldRetreat&&army.status!=='engaged'){if(army.status!=='marching'||!army.route?.length){finishRoutedWithdrawal(army);continue;}if(army.pausedAt)continue;const d=army.route[0],w=army.routedWithdrawal;if(!w.returning&&!routedWithdrawalSafe(army,d,now)){const duration=Math.max(1,army.arriveAt-army.departAt),fraction=Math.max(0,Math.min(1,(now-army.departAt)/duration)),from=army.location;army.courseOrigin??=from;army.location=d;army.route=[from];army.origin=d;army.departAt=now-(1-fraction)*duration;army.arriveAt=now+fraction*duration;w.returning=true;event(NAMES[army.nation]+' withdrawal turned back; destination no longer safe. No new war declared.',{courseNation:army.nation,nations:[army.nation],report:'movement'});dirty();}if(now>=army.arriveAt){army.location=army.route[0];finishRoutedWithdrawal(army);}continue;}
  if(newDay>oldDay&&!game.supplyShortages?.[army.nation]&&!game.upkeep?.[army.nation]?.unpaid&&['stationed','routed'].includes(army.status)&&game.provinces[army.location]?.controller===army.nation){const before=army.morale;army.morale=Math.min(100,army.morale+5*Math.min(30,newDay-oldDay)*commanderLoyaltyMultiplier(army));if(army.status==='routed'&&army.morale>=60){army.status='stationed';event(`${NAMES[army.nation]} army regrouped at ${BYID.get(army.location).name}.`);}if(before!==army.morale)dirty();}
  if(!army.fieldRetreat&&newDay>oldDay&&army.status==='marching'&&game.supplyShortages?.[army.nation]&&army.morale<35){for(const v of permanentArmyMembers(army).filter(v=>v.location===army.location&&v.status==='marching')){clearTargetPursuit(v);v.route=[];delete v.pausedAt;v.arriveAt=0;v.departAt=0;v.origin=null;v.status='routed';}event(NAMES[army.nation]+' army halted due to exhausted supplies and morale.',{courseNation:army.nation});}
  if(army.fieldRetreat){if(now>=army.arriveAt){army.location=army.route[0]||army.location;army.route=[];army.arriveAt=0;army.departAt=0;army.origin=null;army.status='routed';delete army.fieldRetreat;delete army.routedWithdrawal;delete army.courseOrigin;delete army.pausedAt;dirty();}continue;}if(army.pausedAt||army.status!=='marching'||!army.arriveAt)continue;
  let guard=0;
  while(army.status==='marching'&&army.route.length&&now>=army.arriveAt&&guard++<32){
   const arrivalAt=army.arriveAt;const next=army.route[0];if(army.allyDefenseSupport){const j=army.allyDefenseSupport,o=game.provinces[next]?.controller;if(game.provinces[j.province]?.controller!==j.ally||!allied(army.nation,j.ally)||!passage(army.nation,j.ally)||nationWars(army.nation,j.ally)||!j.enemies?.length||!j.enemies.every(e=>nationWars(army.nation,e)&&nationWars(j.ally,e)&&!allied(army.nation,e)&&!allied(j.ally,e)&&!protectedTreaty(army.nation,e)&&!protectedTreaty(j.ally,e))||o!==army.nation&&!passage(army.nation,o)){haltLandMarch(army,next,'Allied defense permissions or common war changed. No new war declared.');break;}}if(army.battleJoin){const j=army.battleJoin,b=game.battles?.[j.province],info=b&&battlePartyInfo(b),friends=info&&(j.role==='attacker'?info.attackers:info.defenders);if(!b||b.joinId!==j.id||compatibleBattleRole(b,army.nation)!==j.role||!friends.some(n=>allied(army.nation,n)&&!nationWars(army.nation,n))||army.aiPlannerRoute===true&&(j.role==='defender'||next!==j.province)&&game.provinces[next]?.controller!==army.nation&&!passage(army.nation,game.provinces[next]?.controller)){haltLandMarch(army,next,'Allied battle ended or diplomatic permissions changed. No new war declared.');break;}}if(!landTravelEdge(army.location,next)){haltLandMarch(army,next,blockedTravelReason(WORLD,army.location,next));break;}if(!landLegAllowed(army,next)){haltLandMarch(army,next);break;}const companions=Object.values(game.armies).filter(b=>b.id!==army.id&&b.nation===army.nation&&!b.fieldRetreat&&!b.pausedAt&&b.status==='marching'&&b.arriveAt===arrivalAt&&b.route[0]===next&&b.troops>0&&landTravelEdge(b.location,next)&&(samePermanentCourse(army,b)||!army.targetPursuit&&!b.targetPursuit&&!army.battleJoin&&!b.battleJoin&&!army.allyDefenseSupport&&!b.allyDefenseSupport&&((army.groupId&&b.groupId===army.groupId&&b.location===army.location)||(army.attackAuthorized&&b.attackAuthorized&&game.provinces[next]?.controller!==army.nation)))).filter(b=>{if(landLegAllowed(b,next))return true;haltLandMarch(b,next);return false;});enterApprovedNeutral(army,next);advanceConsent(army,next);const to=army.route.shift();army.location=to;delete army.courseOrigin;for(const b of companions){advanceConsent(b,to);b.route.shift();b.location=to;delete b.courseOrigin;}dirty();
   if(army.targetPursuit){const continuing=continueTargetPursuit(army,arrivalAt,now);if(permanentArmy(army))for(const b of companions.filter(v=>permanentArmy(v)&&v.groupId===army.groupId)){if(continuing){clearTargetPursuit(b);continue;}for(const k of ['status','location','origin','arriveAt','departAt','courseOrigin','pausedAt','attackAuthorized','forcedPace','mergeOnArrival']){if(army[k]===undefined)delete b[k];else b[k]=army[k];}b.route=[...army.route];if(army.targetPursuit)b.targetPursuit={...army.targetPursuit};else clearTargetPursuit(b);}
   if(!continuing)break;}
   const won=occupation(army,to,[army,...companions],false,now);if(won===null)break;for(const b of companions){if(!won){retreat(b,to);continue;}if(!game.armies[b.id]||b.troops<=0)continue;if(b.route.length)startLeg(b,arrivalAt);else{delete b.forcedPace;b.status='stationed';b.arriveAt=0;b.departAt=0;b.origin=null;delete b.attackAuthorized;clearNeutralMarchConsent(b);}}if(!won)break;
   if(army.route.length)startLeg(army,arrivalAt);
   else{delete army.forcedPace;delete army.battleJoin;delete army.allyDefenseSupport;army.status='stationed';army.arriveAt=0;army.departAt=0;army.origin=null;event(`${NAMES[army.nation]} army arrived at ${BYID.get(to).name}.`,{report:'arrival',nations:[army.nation],courseNation:army.nation});if(army.mergeOnArrival&&game.provinces[to]?.controller===army.nation){const partners=Object.values(game.armies).filter(b=>b.id!==army.id&&b.nation===army.nation&&b.location===to&&b.status==='stationed'&&b.troops>0&&(!b.groupId||b.groupId===army.groupId)&&(b.unitType||'infantry')===(army.unitType||'infantry')&&(b.unitLevel||1)===(army.unitLevel||1));for(const b of partners){if(army.troops+b.troops>100||(army.commander&&b.commander))continue;army.morale=Math.round((army.morale*army.troops+b.morale*b.troops)/(army.troops+b.troops));blendExperience(army,b);army.troops+=b.troops;for(const key of ['lastReinforceDay','lastBombardDay'])army[key]=Math.max(army[key]??-1,b[key]??-1);transferMergedCommander(b,army);delete game.armies[b.id];event(NAMES[army.nation]+' consolidated arriving formations.',{courseNation:army.nation});}}delete army.mergeOnArrival;delete army.attackAuthorized;clearNeutralMarchConsent(army);}
  }
 }
 for(const a of Object.values(game.armies)){if(!game.armies[a.id]||a.status!=='stationed'||game.provinces[a.location]?.controller!==a.nation)continue;const hostile=Object.values(game.armies).some(b=>formationAtProvince(b,a.location,now)&&nationWars(a.nation,b.nation));if(hostile){occupation(a,a.location,[a],false,now);dirty();}}
 processAutoRecruit();
 for(let i=game.queues.length-1;i>=0;i--){let job=game.queues[i];if(game.provinces[job.province]?.controller!==job.nation||(job.type==='building'&&job.building==='recruitmentCenter'&&game.provinces[job.province]?.owner!==job.nation)){game.queues.splice(i,1);event(`${NAMES[job.nation]} lost production at ${BYID.get(job.province).name} after occupation.`);continue;}if(recruitmentCenterMilitaryJob(job)&&(game.demilitarized||[]).some(z=>z.province===job.province&&z.nation===job.nation&&z.endsDay>game.elapsedDays)){game.queues.splice(i,1);event(NAMES[job.nation]+' canceled military production at '+BYID.get(job.province).name+' under demilitarization.');continue;}if(job.finishAt>now)continue;
  if(job.type==='repair'){const p=game.provinces[job.province];if(p[job.building]){p.condition??={};p.condition[job.building]=100;event(NAMES[job.nation]+' repaired '+job.building+' at '+BYID.get(job.province).name+'.',{report:'completion',nations:[job.nation]});}}
  if(['fort','industry','building'].includes(job.type)){const p=game.provinces[job.province],b=job.type==='building'?job.building:job.type;p.condition??={};p.condition[b]=100;}
  if(job.type==='fort'){game.provinces[job.province].fort=Math.min(3,(game.provinces[job.province].fort||0)+1);event(`${NAMES[job.nation]} completed fortifications at ${BYID.get(job.province).name}.`,{report:'completion',nations:[job.nation]});}
  if(job.type==='ship'){game.fleets??={};const id=job.nation+'_fleet_'+crypto.randomBytes(4).toString('hex');game.fleets[id]={id,nation:job.nation,shipType:job.shipType,location:job.province,hp:SHIPS[job.shipType]?.hp||65,route:[],arriveAt:0};event(NAMES[job.nation]+' completed a '+job.shipType+' ship.',{report:'completion',nations:[job.nation]});}
  if(job.type==='building'){const p=game.provinces[job.province];p[job.building]=job.building==='recruitmentCenter'?1:Math.min(3,(p[job.building]||0)+1);if(job.building==='recruitmentCenter')enableCompletedRecruitmentCenter(job.nation,job.province);event(NAMES[job.nation]+' upgraded '+(job.building==='recruitmentCenter'?'Recruitment Center':job.building)+' at '+BYID.get(job.province).name+'.',{report:'completion',nations:[job.nation]});}
  if(job.type==='industry'){game.provinces[job.province].industry++;event(`${NAMES[job.nation]} completed workshop at ${BYID.get(job.province).name}.`,{report:'completion',nations:[job.nation]})}
  if(job.type==='recruit'){const id=job.nation+'_'+crypto.randomBytes(3).toString('hex');game.armies[id]={id,nation:job.nation,location:job.province,unitType:job.unitType||'infantry',unitLevel:job.unitLevel||1,troops:unitStats(job).count,morale:100,route:[],arriveAt:0,departAt:0,origin:null,status:'stationed'};event(`${NAMES[job.nation]} recruited ${unitStats(job).count} ${job.unitType||'infantry'} at ${BYID.get(job.province).name}.`,{report:'completion',nations:[job.nation]})}
  game.queues.splice(i,1);dirty();
 }
 for(const fleet of Object.values(game.fleets||{})){if(fleet.pausedAt||!fleet.route.length||now<fleet.arriveAt)continue;fleet.location=fleet.route.shift();delete fleet.courseOrigin;fleet.arriveAt=fleet.route.length?now+seaLegTime(fleet.location,fleet.route[0],fleet.convoySpeed||SHIPS[fleet.shipType]?.speed||1):0;if(!fleet.route.length){delete fleet.convoySpeed;delete fleet.forcedPace;delete fleet.paceBaseSpeed;}dirty();if(!fleet.route.length&&!fleet.navalPursuit)event(NAMES[fleet.nation]+' fleet arrived near '+BYID.get(fleet.location).name+'.',{report:'arrival',nations:[fleet.nation],courseNation:fleet.nation});}
 // Logical grouping is separate from physical troop counts and marching orders.
 const assignments=provinceArmyAssignments(game.armies,true);
 for(const a of Object.values(game.armies)){const next=assignments.get(a.id);if(a.provinceArmyId!==next){if(next)a.provinceArmyId=next;else delete a.provinceArmyId;dirty();}}
 for(const a of Object.values(game.armies))if(a.transferUntil&&(!Object.values(game.fleets||{}).some(f=>f.transfer?.army===a.id||f.transfer?.items?.some(item=>item.army===a.id))||a.transferUntil<=now))delete a.transferUntil;
 for(const f of Object.values(game.fleets||{})){const t=f.transfer;if(!t)continue;
 let landing=null;if(t.action==='disembark'){try{landing=revalidateLanding(f,t);}catch(e){cancelLandingTransfer(f,e);continue;}}
 // Neutral authorization is not war yet. Preserve existing-amphibious defensive fire only for already hostile forces.
 if(t.action==='disembark'&&landing?.mode!=='neutral'&&!t.defenseResolved&&f.cargo){t.defenseResolved=true;const defenders=Object.values(game.armies).filter(e=>e.location===f.location&&e.troops>0&&e.status!=='routed'&&nationWars(f.nation,e.nation)&&!allied(f.nation,e.nation));if(defenders.length){const cargo=f.cargo;const attack=defenders.reduce((sum,e)=>sum+e.troops*unitStats(e).attack*(e.morale/100)*formationBonus(e,'offense'),0);const defense=Math.max(1,cargo.troops*unitStats(cargo).attack*(cargo.morale/100)*formationBonus(cargo,'defense')*.75);const losses=Math.min(cargo.troops,Math.max(1,Math.ceil(cargo.troops*Math.min(.35,.08*attack/defense))));let remainingLoss=losses;const units=cargoUnits(f);for(const u of units){const lost=Math.min(u.troops,remainingLoss);u.troops-=lost;remainingLoss-=lost;u.morale=Math.max(0,u.morale-5);}setCargo(f,units.filter(u=>u.troops>0));event(NAMES[f.nation]+' lost '+losses+' troops under enemy fire during disembarkation at '+BYID.get(f.location).name+'.');if(!f.cargo){delete f.cargo;delete f.transfer;dirty();continue;}}dirty();}
 if(t.until>now)continue;delete f.transfer;try{completingTransfer=true;if(t.action==='embark'&&t.items){for(const item of t.items)order({nation:f.nation},{action:'embark',...item,fleet:f.id});}else order({nation:f.nation},{...t,fleet:f.id});}catch(e){if(t.action==='disembark')cancelLandingTransfer(f,e,false);else event(NAMES[f.nation]+' troop transfer cancelled: '+e.message);}finally{completingTransfer=false;if(t.action==='embark')for(const item of t.items||[t]){const a=game.armies[item.army];if(a&&a.transferUntil===t.until)delete a.transferUntil;}dirty();}}
 updateNavalPursuits(now);autoGroupFleets();coastalDefense(now);navalCombat(now);
 checkVictory();
 if(newDay>oldDay&&!game.winner){for(const a of Object.values(game.armies)){if(!a.bombardTarget)continue;const p=game.provinces[a.bombardTarget];if(a.status!=='stationed'||!p||p.controller===a.nation||!nationWars(a.nation,p.controller)||allied(a.nation,p.controller)||!BYID.get(a.location)?.neighbors.includes(a.bombardTarget)){delete a.bombardTarget;continue;}try{order({nation:a.nation},{action:'bombard',army:a.id,province:a.bombardTarget});}catch(e){/* pause until supplies or readiness recover */}}aiTurn(newDay);}
 aiReactiveLocalContacts(now);
 if(saveDirty&&now-lastSaved>4000)save();
}
function rankings(blocked=new Set(blockadedPorts()),reportFor=nation=>economyReport(nation,blocked)){return nations.map(nation=>{const provinceEntries=Object.entries(game.provinces).filter(([,p])=>p.controller===nation),provinces=provinceEntries.map(([,p])=>p);const report=reportFor(nation);const troops=Object.values(game.armies).filter(a=>a.nation===nation).reduce((n,a)=>n+a.troops,0)+Object.values(game.fleets||{}).filter(f=>f.nation===nation).reduce((n,f)=>n+(f.cargo?.troops||0),0);const original=Object.values(game.provinces).filter(p=>p.owner===nation).length;return {nation,aiOnly:isMinorNation(nation),provinces:provinces.length,troops,production:Object.values(report.production).reduce((a,b)=>a+b,0),territorialGain:provinces.length-original,score:Math.round(weightedTerritoryCount(provinceEntries,BYID)*10+provinces.reduce((sum,p)=>sum+p.industry*2,0))};}).sort((a,b)=>b.score-a.score||a.nation.localeCompare(b.nation));}
function coalitionRankings(scores=rankings()){return (game.coalitions||[]).map(c=>({id:c.id,name:c.name,members:c.members,score:scores.filter(s=>c.members.includes(s.nation)).reduce((sum,s)=>sum+s.score,0),provinces:scores.filter(s=>c.members.includes(s.nation)).reduce((sum,s)=>sum+s.provinces,0)})).sort((a,b)=>b.score-a.score);}
function victoryStatus(){const total=Object.keys(game.provinces).length;return {solo:Math.ceil(total*.60),coalition:Math.ceil(total*.80),winner:game.winner||null};}
function applySurrenderReputation(nation,defeated,mode){const base={annex:-20,partial:-10,protectorate:-5,independence:15}[mode];for(const other of nations){if(other===nation||other===defeated||game.eliminated.includes(other))continue;const factor=allied(other,nation)?.5:nationWars(other,nation)?1.25:1;adjustRelation(other,nation,Math.round(base*factor));}event(NAMES[nation]+' settlement caused international relations changes (base '+(base>0?'+':'')+base+').');}
function checkEliminations(){game.eliminated??=[];const active=new Set(Object.values(game.provinces).map(p=>p.controller));for(const n of nations){if(active.has(n)||game.eliminated.includes(n))continue;game.eliminated.push(n);
// Until the interactive surrender settlement is available, finalize ownership for actual occupiers.
const captured=Object.values(game.provinces).filter(p=>p.owner===n&&p.controller!==n);
game.surrenderSettlements??=[];
const humanNations=new Set(Object.values(game.players).filter(p=>isPlayableNation(p.nation)).map(p=>p.nation));
const occupiers=[...new Set(captured.map(p=>p.controller))];
for(const winner of occupiers){if(!humanNations.has(winner))continue;const provinces=Object.entries(game.provinces).filter(([id,p])=>p.owner===n&&p.controller===winner).map(([id])=>id);game.surrenderSettlements.push({id:n+':'+winner,defeated:n,winner,provinces,createdDay:Math.floor(game.elapsedDays)});}

const shares=new Map();for(const p of captured){shares.set(p.controller,(shares.get(p.controller)||0)+1);if(!humanNations.has(p.controller))p.owner=p.controller;p.unrest=Math.max(0,p.unrest??2);}
for(const winner of occupiers)if(!humanNations.has(winner))applySurrenderReputation(winner,n,'annex');
if(captured.length){const reserves=stock(n),cash=Math.max(0,game.treasury[n]||0);for(const [winner,count] of shares){const fraction=count/captured.length;game.treasury[winner]=(game.treasury[winner]||0)+cash*fraction;const dest=stock(winner);for(const k of RESOURCES)dest[k]=Math.min(100000,(dest[k]||0)+(reserves[k]||0)*fraction);}game.treasury[n]=0;for(const k of RESOURCES)reserves[k]=0;}
for(const units of [game.armies,game.fleets||{}])for(const [id,u] of Object.entries(units))if(u.nation===n)delete units[id];game.queues=game.queues.filter(q=>q.nation!==n);game.wars=game.wars.filter(w=>!w.includes(n));for(const k of ['treaties','treatyOffers','allianceOffers','tradeOffers','peaceOffers','coalitionOffers'])if(Array.isArray(game[k]))game[k]=game[k].filter(o=>o.from!==n&&o.to!==n);for(const c of game.coalitions||[])c.members=c.members.filter(m=>m!==n);pruneCommercialParcels();event('EMPIRE FALLEN: '+NAMES[n]+' has lost its final territory and surrendered its remaining forces.');}}
// Most ticks cannot produce a victory. Territory counts alone prove those cases;
 // only if a threshold is possible run the unchanged scoring/tie-break ordering.
function checkVictory(){checkEliminations();if(game.winner||(game.surrenderSettlements||[]).length)return;const v=victoryStatus(),held=new Map();for(const p of Object.values(game.provinces))held.set(p.controller,(held.get(p.controller)||0)+1);const count=n=>held.get(n)||0;
 const possibleSolo=nations.some(n=>count(n)>=v.solo),possibleCoalition=(game.coalitions||[]).some(c=>c.members.length>=2&&nations.reduce((sum,n)=>sum+(c.members.includes(n)?count(n):0),0)>=v.coalition);
 if(!possibleSolo&&!possibleCoalition)return;
 const scores=rankings(),solo=scores.find(r=>r.provinces>=v.solo),coalition=coalitionRankings(scores).find(c=>c.members.length>=2&&c.provinces>=v.coalition);if(solo||coalition){game.winner=solo?{type:'solo',name:NAMES[solo.nation],nation:solo.nation}:{type:'coalition',name:coalition.name,members:coalition.members.slice()};event(game.winner.name+' won the campaign!');}}
function economyReport(n,blocked=new Set(blockadedPorts())){const production={food:0,iron:0,timber:0};let lands=0,morale=0,trade=0;for(const [id,p] of Object.entries(game.provinces)){if(p.controller!==n)continue;lands++;morale+=p.morale??100;trade+=Math.floor((p.tradingpost||0)*(p.morale??100)/100*(p.owner===n?1:0.6));const k=BYID.get(id).resource;if(RESOURCES.includes(k))production[k]+=blocked.has(id)?Math.floor(provinceYield(id,p)/2):provinceYield(id,p);}const fleets=Object.values(game.fleets||{}).filter(f=>f.nation===n),troops=Object.values(game.armies).filter(a=>a.nation===n).reduce((v,a)=>v+a.troops,0)+fleets.reduce((v,f)=>v+(f.cargo?.troops||0),0),income=territorialTax(n)+trade*(NATIONAL_TRAITS[n]?.trade||1),upkeep=Math.ceil(troops/60)+fleets.length;return {lands,morale:lands?Math.round(morale/lands):0,production,foodDemand:Math.ceil(troops/20/(NATIONAL_TRAITS[n]?.landSupply||1)),income:Math.round(income),upkeep:Math.round(upkeep),netIncome:Math.round(income-upkeep)};}
function chatChannelFor(message,nation){return message.coalition?'coalition:'+message.coalition:'private:'+(message.from===nation?message.to:message.from);}
function visibleChat(seat){if(!seat)return [];const me=seat.nation;return (game.messages||[]).filter(m=>m.recipients.includes(me)&&(Array.isArray(m.recipientSeats)?m.recipientSeats.includes(seat.chatScope):m.at>=(seat.joinedAt||0))&&(!m.coalition||(game.coalitions||[]).some(c=>c.id===m.coalition&&c.members.includes(me))));}
function chatUnreadFor(seat,messages){const counts={},seen={};if(!seat)return counts;for(const m of messages){const key=chatChannelFor(m,seat.nation),cursor=seat.chatRead?.[key];if(!(key in seen))seen[key]=!cursor||!messages.some(x=>x.id===cursor&&chatChannelFor(x,seat.nation)===key);if(m.id===cursor){seen[key]=true;continue;}if(seen[key]&&m.from!==seat.nation)counts[key]=(counts[key]||0)+1;}return counts;}
function acknowledgeChat(seat,msg){const channel=typeof msg.channel==='string'?msg.channel:'',messages=visibleChat(seat).filter(m=>chatChannelFor(m,seat.nation)===channel);const next=messages.findIndex(m=>m.id===msg.through);if(next<0)throw Error('Message is not available in this conversation.');const previous=messages.findIndex(m=>m.id===seat.chatRead?.[channel]);if(next>previous){seat.chatRead??={};seat.chatRead[channel]=msg.through;dirty();}}
function nationalReportFor(seat){if(!seat)return null;const events=game.nationalReports?.[seat.nation]||[];return {events,viewedThrough:seat.reportRead||0,lastViewedAt:seat.reportViewedAt||null};}
function acknowledgeReport(seat,msg){const events=game.nationalReports?.[seat.nation]||[];const through=msg.through;if(!Number.isSafeInteger(through)||through<0||(through!==0&&!events.some(e=>e.seq===through)))throw Error('Report is no longer available.');if(through>=(seat.reportRead||0)){seat.reportRead=through;seat.reportViewedAt=Date.now();dirty();}}
// One-hop formal sharing: use each eligible partner's actual sensors, never their partners' sensors.
function sharedSightPartners(me){
 const partners=new Set(me?[me]:[]);
 if(me)for(const other of nations)if(other!==me&&sharesCourse(me,other))partners.add(other);
 return partners;
}
function physicallyVisitedJunction(u){return u?.route?.length&&u.courseOrigin||u?.location;}
function formationVisibility(me,partners=sharedSightPartners(me)){const visible=new Set();if(me){const reveal=(id,range)=>{let frontier=[id];const seen=new Set();for(let d=0;d<=range;d++){const next=[];for(const p of frontier){if(seen.has(p)||!BYID.has(p))continue;seen.add(p);visible.add(p);next.push(...BYID.get(p).neighbors);}frontier=next;}};for(const [id,p] of Object.entries(game.provinces))if(partners.has(p.controller))reveal(id,1);for(const a of Object.values(game.armies))if(partners.has(a.nation))reveal(physicallyVisitedJunction(a),a.unitType==='cavalry'?2:1);for(const f of Object.values(game.fleets||{}))if(partners.has(f.nation))reveal(physicallyVisitedJunction(f),0);}return visible;}
function sharesCourse(me,nation){
 return !!me&&(nation===me||!game.eliminated?.includes(me)&&!game.eliminated?.includes(nation)&&!nationWars(me,nation)&&(allied(me,nation)||(game.coalitions||[]).some(c=>c.members.includes(me)&&c.members.includes(nation))));
}
function courseContact(a,now){
 const position=a.shipType?fleetPosition:armyPosition,p=position(a,now);
 const q=position(a,a.pausedAt?now:now+450);
 const dx=q.x-p.x,dy=q.y-p.y;
 return {x:Math.round(p.x*100)/100,y:Math.round(p.y*100)/100,moving:true,
  heading:Math.hypot(dx,dy)>.001?Math.round(Math.atan2(dy,dx)*180/Math.PI/15)*15:null};
}
function observedArmy(a,me,now){
 if(a.nation===me)return a;
 const {id,nation,location,status,troops,morale,unitType,unitLevel}=a;
 const unit={id,nation,location,status,troops,morale,unitType,unitLevel};
 if(sharesCourse(me,nation))return {...unit,route:a.route||[],origin:a.origin,arriveAt:a.arriveAt,departAt:a.departAt,pausedAt:a.pausedAt};
 return {...unit,location:physicallyVisitedJunction(a),route:[],origin:null,arriveAt:0,departAt:0,...(status==='marching'&&a.route?.length?{contact:courseContact(a,now)}:{})};
}
function visibleSeaCourse(f,c,me,now){
 if(!c.moving)return {location:f.location,route:[],arriveAt:0,contact:{x:c.position.x,y:c.position.y,moving:false,endpoint:f.location}};
 if(sharesCourse(me,f.nation))return {location:f.location,route:f.route,arriveAt:f.arriveAt,pausedAt:f.pausedAt,convoySpeed:f.convoySpeed};
 return {location:null,route:[],arriveAt:0,contact:{...courseContact(f,now),endpoint:null}};
}
function navalBattleView(b,me){const {from,to,position,...report}=b;const safePosition=Number.isFinite(position?.x)&&Number.isFinite(position?.y)?{position:{x:position.x,y:position.y}}:{};return {...report,...safePosition,...(sharesCourse(me,b.nations[0])?{from,to}:{})};}
function stateView(token){initializeGazette(game,NAMES);const currentGroups=provinceArmyAssignments(game.armies,true);const seat=humanCampaignSeat(game.players,token),me=seat?.nation,chatMessages=visibleChat(seat);const visible=formationVisibility(me);
 // All of these memoized observations are scoped to a single synchronous viewer response.
 // Never share private viewer output or reuse a report after an order/tick.
 const blocked=new Set(blockadedPorts()),reports=new Map(),prestiges=new Map(),chances=new Map(),reportFor=n=>{if(!reports.has(n))reports.set(n,economyReport(n,blocked));return reports.get(n);},prestigeFor=n=>{if(!prestiges.has(n))prestiges.set(n,nationalPrestige(n,reportFor(n)));return prestiges.get(n);},chanceFor=n=>{if(!chances.has(n))chances.set(n,marriageAcceptanceChance(n,me,reportFor(me),prestigeFor(me)));return chances.get(n);};
 const scores=rankings(blocked,reportFor),navalCtx=navalContactContext(me,Date.now(),visible);const ownOrVisible=a=>a.nation===me||visible.has(physicallyVisitedJunction(a));
 // A visible, physically co-located army may be represented as one contact.
 // Send only an ID of a currently visible member; no hidden route, future
 // destination, departure, ETA, private group ID or unseen membership.
 const visibleFormationIds=new Map(),observedGroups=new Map();
 for(const a of Object.values(game.armies||{})){
  if(!me||a.nation===me||!ownOrVisible(a)||a.troops<=0)continue;
  const key=a.status==='marching'&&a.groupId&&a.route?.length?JSON.stringify(['moving',a.nation,a.groupId,a.location,a.route[0],a.departAt,a.arriveAt,a.pausedAt||0]):a.status==='stationed'&&currentGroups.get(a.id)?'local:'+currentGroups.get(a.id):a.status==='routed'&&permanentArmy(a)?JSON.stringify(['routed',a.nation,a.location,a.groupId]):null;
  if(key){if(!observedGroups.has(key))observedGroups.set(key,[]);observedGroups.get(key).push(a.id);}
 }
 for(const members of observedGroups.values())if(members.length>1){members.sort();for(const id of members)visibleFormationIds.set(id,members[0]);}

 const filteredUnits=units=>Object.fromEntries(Object.entries(units).filter(([,a])=>ownOrVisible(a)).map(([id,a])=>{const commanderIds=Object.values(game.commanders||{}).filter(l=>l.status==='assigned'&&l.army===id&&(l.nation===me||(me&&visible.has(physicallyVisitedJunction(a))))).map(l=>l.id);const unit=observedArmy(a,me,Date.now());return [id,{...unit,commanderIds,hasCommander:commanderIds.length>0}];}));
 const fleetView=me?Object.fromEntries(Object.entries(game.fleets||{}).flatMap(([id,f])=>{if(f.nation===me)return Object.entries(filteredUnits({[id]:f}));const c=observedFleetContact(f,navalCtx);if(!c)return [];const commanderIds=c.landVisible?Object.values(game.commanders||{}).filter(l=>l.status==='assigned'&&l.army===id).map(l=>l.id):[];return [[id,{id,nation:f.nation,shipType:f.shipType,...visibleSeaCourse(f,c,me,Date.now()),...(c.landVisible?{hp:f.hp}:{}),commanderIds,hasCommander:commanderIds.length>0}]];})):{};
 const autoRecruit=autoRecruitView(me);return {characterMemorials:characterMemorialView(me),...(Object.keys(autoRecruit).length?{autoRecruit}:{}),officeResearch:me?[...startingGovernmentReview.candidates.filter(c=>c.nation===me).map(c=>({id:c.id,name:c.name,career:c.career,source:c.source,portrait:c.portrait||null})),...characterProfiles.filter(c=>c.nation===me&&c.officeEligible===false&&c.officeEntry).map(c=>({id:c.id,name:c.name,career:'Later historical office research · entry '+c.officeEntry,source:c.historical_evidence?.[0]?.source,portrait:c.portrait_paths?.[0]||null}))]:[],characterOffices:me?{...(game.characterOffices?.[me]||{})}:{},officeCandidates:me?characterProfiles.filter(p=>eligibleForOffice(p,me,dateLabel())).map(p=>({id:p.id,name:p.name,allowedOffices:p.allowedOffices||[],portrait:p.portrait_paths?.[0]||null,attributes:p.attribute_rating_status==='approved'?p.attributes:null})):[],commanders:Object.values(game.commanders||{}).filter(l=>l.nation===me||(me&&((l.status==='assigned'&&l.army&&visible.has(physicallyVisitedJunction(game.armies[l.army]||game.fleets?.[l.army])))||(l.status==='available'&&!l.travel&&visible.has(l.location))))).map(l=>{const {battleExperience,completedBattleCount,recordedCommands,...visible}=l;return {...visible,...(l.nation===me?{...(battleExperience!=null?{battleExperience}:{}),...(completedBattleCount!=null?{completedBattleCount}:{}),...(recordedCommands!=null?{recordedCommands}:{})}:{}),proficiencies:COMMANDER_PROFICIENCIES[l.id]};}),commanderRoster:me?(HISTORICAL_COMMANDERS[me]||[]).filter(row=>commanderEligible(row[0],row[2])).map(row=>[...row,COMMANDER_PROFICIENCIES[row[0]]]):[],nationalTraits:me?NATIONAL_TRAITS[me]:{},revision:game.revision,serverTime:Date.now(),date:dateLabel(),elapsedDays:game.elapsedDays,daySec:DAY_SEC,player:seat?{nation:seat.nation,name:seat.name}:null,players:Object.values(game.players).filter(x=>isPlayableNation(x.nation)).map(x=>({nation:x.nation,name:x.name})),provinces:Object.fromEntries(Object.entries(game.provinces).map(([id,p])=>[id,visible.has(id)?{...p,baseYield:provinceYield(id,{industry:0}),dailyYield:blocked.has(id)?Math.floor(provinceYield(id,p)/2):provinceYield(id,p)}:{owner:p.owner,controller:p.controller,industry:null,fort:null}])),visibleProvinces:[...visible],roadEngagements:Object.values(game.roadEngagements||{}).filter(e=>e.nations.includes(me)||visible.has(e.from)||visible.has(e.to)),battles:Object.values(game.battles||{}).map(battleView).filter(b=>visible.has(b.province)||b.participants.some(side=>side.nation===me)),armies:Object.fromEntries(Object.entries(filteredUnits(game.armies)).map(([id,a])=>[id,a.nation===me?{...a,provinceArmyId:currentGroups.get(id),marchComponentSpeed:marchComponentSpeed(a),finalArrivalAt:marchEta(a)}:visibleFormationIds.has(id)?{...a,visibleFormationId:visibleFormationIds.get(id)}:a])),treasury:me?{[me]:game.treasury[me]}:{},economy:me?reportFor(me):null,upkeep:me?game.upkeep?.[me]||{cost:0,unpaid:false}:null,market:marketView(),resources:me?{[me]:stock(me)}:{},supplyShortages:me?{[me]:!!game.supplyShortages?.[me]}:{},queues:game.queues.filter(q=>q.nation===me),navalBattles:(game.navalBattles||[]).filter(b=>b.expires>Date.now()&&me&&b.nations.includes(me)).map(b=>navalBattleView(b,me)),fleets:fleetView,navalSightRadius:NAVAL_SIGHT_RADIUS,ports:[...PORTS],blockadedPorts:[...blocked],seaLanes:SEA_LANES,navalTiming:{baseMs:30000*REALTIME_SCALE,speeds:Object.fromEntries(Object.entries(SHIPS).map(([k,v])=>[k,v.speed]))},victory:victoryStatus(),rankings:scores,coalitions:coalitionRankings(scores),coalitionOffers:(game.coalitionOffers||[]).filter(o=>seat&&(o.to===seat.nation||o.from===seat.nation)),messages:chatMessages.map(({recipients,recipientSeats,...m})=>m),chatUnread:chatUnreadFor(seat,chatMessages),nationalReport:nationalReportFor(seat),treaties:(game.treaties||[]).filter(t=>me&&(t.from===me||t.to===me)),surrenderSettlements:(game.surrenderSettlements||[]).filter(o=>o.winner===me),aidOffers:(game.aidOffers||[]).filter(o=>o.to===me&&o.expires>Math.floor(game.elapsedDays)),treatyOffers:(game.treatyOffers||[]).filter(t=>me&&(t.from===me||t.to===me)),reliability:Object.fromEntries(nations.map(n=>[n,reliability(n)])),prestige:Object.fromEntries(nations.filter(n=>!game.eliminated?.includes(n)).map(n=>[n,prestigeFor(n)])),royalCandidates:me?royalRoster().filter(royalUnreserved):[],dynasticMinorNations:['SA'],minorDynastyPairs:documentedPairs,marriageProspects:me?Object.fromEntries(nations.filter(n=>dynasticPolity(n,isPlayableNation)&&n!==me&&!game.eliminated?.includes(n)).map(n=>[n,nationWars(n,me)?'at war':chanceFor(n)<.25?'poor':chanceFor(n)<.5?'uncertain':chanceFor(n)<.75?'favorable':'strong'])):{},marriageAcceptanceEstimates:me?Object.fromEntries(nations.filter(n=>dynasticPolity(n,isPlayableNation)&&n!==me&&!game.eliminated?.includes(n)).map(n=>[n,nationWars(n,me)||[n,me].some(t=>(game.marriages||[]).filter(m=>!m.ended&&(m.from===t||m.to===t)).length>=3)||(game.marriageOffers||[]).some(o=>[o.from,o.to].includes(me)&&[o.from,o.to].includes(n))||(game.marriages||[]).some(o=>[o.from,o.to].includes(me)&&[o.from,o.to].includes(n)&&Math.floor(game.elapsedDays)-o.day<365)||!royalRoster().some(c=>c[1]===me&&royalUnreserved(c)&&royalRoster().some(d=>d[1]===n&&dynasticPairAllowed(c,d)&&royalUnreserved(d)))?null:Math.round(chanceFor(n)*100)])):{},marriageOffers:(game.marriageOffers||[]).filter(o=>o.from===me||o.to===me),marriages:(game.marriages||[]).filter(o=>o.from===me||o.to===me),relations:me?Object.fromEntries(nations.filter(n=>n!==me&&!game.eliminated?.includes(n)).map(n=>[n,relation(n,me)])):{},wars:game.wars,alliances:game.alliances||[],allianceOffers:(game.allianceOffers||[]).filter(o=>seat&&(o.from===seat.nation||o.to===seat.nation)),intel:seat?Object.fromEntries(Object.entries(game.intel?.[seat.nation]||{}).filter(([,v])=>v.expires>Math.floor(game.elapsedDays))):{},tradeOffers:(game.tradeOffers||[]).filter(o=>seat&&(o.from===seat.nation||o.to===seat.nation)),peaceOffers:(game.peaceOffers||[]).filter(o=>seat&&(o.from===seat.nation||o.to===seat.nation)),protectorates:game.protectorates||[],demilitarized:(game.demilitarized||[]).filter(z=>z.endsDay>game.elapsedDays),gazette:game.gazette,log:game.log.filter(e=>visibleCampaignLog(e,me,visible)).slice(0,40),eliminated:game.eliminated||[],nations:Object.fromEntries(Object.entries(NAMES).filter(([n])=>!game.eliminated?.includes(n))),playableNations:Object.fromEntries(playableNations.filter(n=>!game.eliminated?.includes(n)).map(n=>[n,NAMES[n]])),aiOnlyNations:WORLD.aiOnlyNations,polityNames:NAMES,colors:COLORS,accents:ACCENTS,worldVersion:WORLD_VERSION,worldNote:WORLD.note};}
// Movement plans and arrivals must not become a public intelligence side channel.
const LEGACY_COURSE_EVENT_PREFIXES=['issued a march to ','redirected marching formations toward ','ordered grouped formations to halt at ','ordered an army to halt at ','recalled an army to ','march halted at ','army arrived at ','fleet arrived near ','landed troops near ','historical migration halted an army before ','formation attack: ','naval pursuit: ',"fleet set sail.","dispatched a fleet of ","ordered a coordinated fleet attack.","ordered a fleet withdrawal.","ordered a naval attack.","ordered a naval withdrawal.","dispatched an escorted transport.","army halted due to exhausted supplies and morale.","consolidated arriving formations."];
const COURSE_EVENT_NATIONS=Object.entries(NAMES).map(([nation,name])=>[nation,name+' ']);
function routeLogOwner(e){
 if(Object.hasOwn(e,'courseNation'))return nations.includes(e.courseNation)?e.courseNation:'';
 if(e.report==='arrival'||e.report==='movement')return e.nations?.length===1&&nations.includes(e.nations[0])?e.nations[0]:'';
 if(typeof e.message==='string'){const marker=LEGACY_COURSE_EVENT_PREFIXES.find(text=>e.message.includes(' '+text));if(marker)return COURSE_EVENT_NATIONS.find(([,prefix])=>e.message.startsWith(prefix+marker))?.[0]||'';}
 return null;
}
function visibleCampaignLog(e,me,visible){const owner=routeLogOwner(e);if(owner!==null)return !!owner&&sharesCourse(me,owner);return !e.military||!!me&&(e.nations?.includes(me)||visible.has(e.province));}
function respond(res,status,obj){const body=JSON.stringify(obj);res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(body)}
function readBody(req){return new Promise((resolve,reject)=>{let data='';req.on('data',c=>{data+=c;if(data.length>16000){reject(Error('body too large'));req.destroy()}});req.on('end',()=>{try{resolve(JSON.parse(data||'{}'))}catch(e){reject(Error('invalid JSON'))}});req.on('error',reject)})}
let completingTransfer=false;
function cargoUnits(f){return f.cargo?.units||(f.cargo?[f.cargo]:[]);}
function setCargo(f,units){
 if(!units.length){delete f.cargo;return;}
 if(units.length===1){f.cargo=units[0];return;}
 f.cargo={...units[0],units,troops:units.reduce((s,a)=>s+a.troops,0)};
}
function freeBerths(f){return SHIPS[f.shipType].capacity-(f.cargo?.troops||0);}
function loadPlan(members,items,nation,port){
 if(!Array.isArray(items)||!items.length||items.length>100)throw Error('Select troops to load.');
 const ships=[...members].sort((a,b)=>freeBerths(b)-freeBerths(a)||a.id.localeCompare(b.id));
 const plan=new Map(),seen=new Set();let added=0;
 for(const item of items){
  const a=game.armies[item?.army];let left=item?.amount;
  if(!a||seen.has(a.id)||a.nation!==nation||a.location!==port||a.status!=='stationed'||a.transferUntil||!Number.isSafeInteger(left)||left<1||left>a.troops)throw Error('Choose available troops at this port.');
  const preserved=permanentArmy(a);
  if(preserved&&(permanentArmyMembers(a).length>1||left!==a.troops))throw Error('Split the merged army explicitly before loading a component or only part of it.');
  seen.add(a.id);if(left===a.troops)added--;
  // A whole, single-component merged formation fits one vessel or cannot be
  // loaded without an explicit split. Never divide it across multiple cargo records.
  if(preserved&&!ships.some(ship=>freeBerths(ship)-(plan.get(ship)?.amount||0)>=left))throw Error('The merged army does not fit on one ship. Split it explicitly to load parts.');
  for(const ship of ships){
   const batch=plan.get(ship)||{amount:0,items:[]};
   const n=Math.min(left,freeBerths(ship)-batch.amount);if(n<=0||preserved&&n!==left)continue;
   batch.items.push({army:a.id,amount:n});batch.amount+=n;added++;plan.set(ship,batch);left-=n;if(!left)break;
  }
  if(left)throw Error('Not enough free ship capacity.');
 }
 return {plan,added,seen};
}
// Amphibious orders bind the actual port, controller, legal owner and explicit neutral consent.
function landingPermission(nation,port){
 const p=game.provinces[port],host=p?.controller,owner=p?.owner,plan={port,host,owner};
 if(!p||!PORTS.has(port)||!host)return {...plan,mode:'blocked',reason:'Select a known maritime port.'};
 if(host===nation||passage(nation,host)||(allied(nation,host)&&!nationWars(nation,host)))return {...plan,mode:'friendly'};
 if(allied(nation,host)||protectedTreaty(nation,host))return {...plan,mode:'blocked',reason:'Cannot invade territory protected by diplomacy. Request passage or end the treaty first.'};
 if(nationWars(nation,host))return {...plan,mode:'existing'};
 const reason=declarationBlock(nation,host);
 return reason?{...plan,mode:'blocked',reason}:{...plan,mode:'neutral'};
}
function authorizeLanding(f,msg){
 const plan=landingPermission(f.nation,f.location),intent=msg.landingIntent;
 if(plan.mode==='blocked')throw Error(plan.reason);
 if(intent&&['port','host','owner','mode'].some(k=>intent[k]!==plan[k]))throw Error('Landing conditions changed. Review the actual port and nation before issuing a new order.');
 if(plan.mode==='neutral'&&(!intent||intent.confirmed!==true))throw Error('Explicit confirmation required: landing at '+BYID.get(plan.port).name+' declares war on '+NAMES[plan.host]+' only when the landing completes.');
 return {...plan,confirmed:plan.mode==='neutral'&&intent.confirmed===true};
}
function revalidateLanding(f,t){
 if(!t?.landing||!['friendly','existing','neutral'].includes(t.landing.mode)||f.location!==t.landing.port||f.route.length||!f.cargo)throw Error('Landing order no longer matches the ship, cargo or authorized port. Review and issue a new order.');
 const before=t.landing,now=landingPermission(f.nation,f.location);
 if(now.mode==='blocked')throw Error(now.reason);
 // A port that is now friendly can safely receive troops, including another ship of
 // the same operation after its first landing occupies the port. Never declare war.
 if(now.mode==='friendly')return now;
 if(now.host!==before.host||now.owner!==before.owner)throw Error('Port control or ownership changed. No invasion of a different host is authorized.');
 if(now.mode==='existing'&&(before.mode==='existing'||before.mode==='neutral'&&before.confirmed===true))return now;
 if(now.mode==='neutral'&&before.mode==='neutral'&&before.confirmed===true)return now;
 throw Error('Landing permission or war status changed. New explicit invasion confirmation required.');
}
function cancelLandingTransfer(f,e,preflight=true){
 delete f.transfer;event(NAMES[f.nation]+' landing cancelled at '+(BYID.get(f.location)?.name||f.location)+': '+e.message+(preflight?' Troops remain aboard; no new war declared.':' Review cargo and diplomacy before trying again.'),{military:true,province:f.location,nations:[f.nation],art:'battle',report:'battle'});dirty();
}
// Complete a halt at a real land junction. A road pause freezes position, not
// province presence; normal management is unlocked only after physical arrival.
function stopLandForOrders(user,msg){
 const nation=user.nation,a=game.armies[msg.army],now=Date.now(),target=msg.destination;
 if(!a||a.nation!==nation||a.status!=='marching'||!a.route?.length||a.shipType||a.location!==msg.from||a.route[0]!==msg.next)throw Error('The march changed. Select your moving army again.');
 const from=a.location,next=a.route[0],visited=physicallyVisitedJunction(a);
 const friendly=id=>{const host=game.provinces[id]?.controller;return !!host&&(host===nation||passage(nation,host));};
 if(![from,next].includes(target)||target!==next&&target!==visited||!friendly(target)||!landTravelEdge(from,next))throw Error('Choose a permitted junction on the current road; no hostile or new neutral entry is authorized by stopping.');
 const members=Object.values(game.armies).filter(v=>v.nation===nation&&(v===a||a.groupId&&v.groupId===a.groupId));
 if(members.some(v=>v.status!=='marching'||!v.route?.length||v.location!==from||v.route[0]!==next||v.departAt!==a.departAt||v.arriveAt!==a.arriveAt||v.pausedAt!==a.pausedAt||physicallyVisitedJunction(v)!==visited||v.troops<=0||v.shipType||v.fieldRetreat||v.routedWithdrawal||v.transferUntil>now)||Object.values(game.roadEngagements||{}).some(e=>e.endsAt>now&&members.some(v=>e.units.includes(v.id)||(e.reinforcements||[]).includes(v.id))))throw Error('Finish the road battle, retreat or transfer; all grouped formations must share the current leg.');
 const time=a.pausedAt||now,duration=a.arriveAt-a.departAt;
 if(!Number.isFinite(time)||!Number.isFinite(duration)||duration<=0||time>=a.arriveAt)throw Error('The formation reached the junction. Select it again.');
 const progress=Math.max(0,Math.min(1,(time-a.departAt)/duration)),reverse=target===from;
 // A cancelled departure is already at the visited province. Reversing later
 // retains the exact road position; it does not teleport to either endpoint.
 for(const v of members){
  settleForcedPace(v,now,Math.max(0,Math.min(300000,now-lastTick)));clearTargetPursuit(v);clearNeutralMarchConsent(v);for(const k of ['attackAuthorized','aiPlannerRoute','supportTarget','bombardTarget','mergeOnArrival','pausedAt'])delete v[k];
  if(reverse&&progress===0){v.route=[];v.status='stationed';v.arriveAt=0;v.departAt=0;v.origin=null;for(const k of ['courseOrigin','forcedPace','paceBaseSpeed'])delete v[k];}
  else if(reverse){v.courseOrigin??=from;v.location=next;v.origin=next;v.route=[target];v.departAt=now-(1-progress)*duration;v.arriveAt=now+progress*duration;}
  else{v.route=[target];v.departAt=now-progress*duration;v.arriveAt=now+(1-progress)*duration;}
 }
 event(NAMES[nation]+' ordered '+(members.length>1?'grouped formations':'an army')+' to stop at '+BYID.get(target).name+'; previous destination cancelled.',{courseNation:nation,nations:[nation],report:'movement'});dirty();
}
function order(user,msg,internalGroupLead=false){if(!user)throw Error('Choose a nation before issuing orders.');const nation=user.nation,human=Object.values(game.players||{}).includes(user);if(msg.action==='build_recruitment_center')return buildRecruitmentCenter(nation,msg,human);if(msg.action==='auto_recruit')return setAutoRecruit(nation,msg,human);if(msg.action==='chat_read'){acknowledgeChat(user,msg);return;}if(msg.action==='national_report_read'){acknowledgeReport(user,msg);return;}if(!completingTransfer&&(game.fleets?.[msg.fleet]?.transfer||game.armies?.[msg.army]?.transferUntil>Date.now()))throw Error('Wait until the troop transfer finishes.');if(game.eliminated?.includes(nation))throw Error('Your empire has fallen.');if(game.eliminated?.includes(msg.target)||game.eliminated?.includes(msg.enemy))throw Error('That empire no longer exists.');if(game.winner)throw Error('This campaign has ended.');
 if(msg.action==='appoint_office'||msg.action==='dismiss_office'){if(!Object.hasOwn(OFFICES,msg.office))throw Error('Unknown government office.');if(msg.action==='appoint_office'){const person=characterProfilesById.get(msg.character);appointOffice(game,msg.office,person,nation,dateLabel());event(person.name+' appointed to '+msg.office+' for '+NAMES[nation]+'.');}else{if(game.characterOffices?.[nation])delete game.characterOffices[nation][msg.office];}dirty();return;}
 const routed=game.armies[msg.army];if(routed?.nation===nation&&(routed.routedWithdrawal||routed.status==='routed')&&msg.action!=='withdraw_routed'&&msg.action!=='retreat_battle')throw Error('Routed formations may withdraw to a safe adjacent province or regroup at 60% morale.');
 if(msg.action==='withdraw_routed'){const a=routed,to=msg.destination,now=Date.now();if(!a||a.nation!==nation||a.status!=='routed'||a.route?.length||a.routedWithdrawal||a.fieldRetreat||a.shipType||a.troops<=0||!landTravelEdge(a.location,to)||!routedWithdrawalSafe(a,to,now))throw Error('Select a routed army and an adjacent friendly or permitted safe land province.');const members=permanentArmy(a)?permanentArmyMembers(a):[a];if(members.some(v=>v.status!=='routed'||v.location!==a.location||v.route?.length||v.routedWithdrawal||v.fieldRetreat||!routedWithdrawalSafe(v,to,now)))throw Error('Wait for the entire merged army to regroup or withdraw together.');
 for(const v of members){clearTargetPursuit(v);clearNeutralMarchConsent(v);for(const k of ['supportTarget','bombardTarget','mergeOnArrival','attackAuthorized','provinceArmyId','detached','courseOrigin','pausedAt','aiPlannerRoute','forcedPace','paceBaseSpeed'])delete v[k];if(!permanentArmy(v))delete v.groupId;const from=v.location;v.route=[to];v.origin=from;v.departAt=now;v.arriveAt=now+2*marchLegMs(v,from,to);v.status='marching';v.routedWithdrawal={returning:false};}dirty();event(NAMES[nation]+' withdrawing toward '+BYID.get(to).name+' at reduced speed.',{courseNation:nation,nations:[nation],report:'movement'});return;}
 if(msg.action==='stop_land_for_orders'){stopLandForOrders(user,msg);return;}
 if(msg.action==='set_movement_pace'){setMovementPace(user,msg);return;}
 if(['pause_movement','resume_movement'].includes(msg.action)){const naval=!!msg.fleet,units=naval?game.fleets:game.armies,u=units?.[naval?msg.fleet:msg.army];if(!u||u.nation!==nation||!u.route?.length||(!naval&&u.status!=='marching'))throw Error('Choose your moving formation.');const group=naval?'fleetGroup':'groupId',members=!naval&&permanentArmy(u)?requirePermanentCourse(u):Object.values(units).filter(v=>v.nation===nation&&v.route?.length&&(naval||v.status==='marching')&&(v.id===u.id||(u[group]&&v[group]===u[group]&&v.location===u.location)));const now=Date.now();if(msg.action==='resume_movement'&&Object.values(game.roadEngagements||{}).some(e=>e.endsAt>now&&members.some(v=>e.units.includes(v.id)||(e.reinforcements||[]).includes(v.id))))throw Error('Formation is engaged in a road battle.');for(const v of members){settleForcedPace(v,now,Math.max(0,Math.min(300000,now-lastTick)));if(msg.action==='pause_movement'){if(!v.pausedAt)v.pausedAt=now;}else if(v.pausedAt){const delta=now-v.pausedAt;v.arriveAt+=delta;if(v.departAt)v.departAt+=delta;delete v.pausedAt;}}dirty();return;}
 if(!['bombard','naval_bombard','artillery_fire_ship','redirect','naval_redirect','recall','naval_recall','append_course'].includes(msg.action)&&(game.armies?.[msg.army]?.pausedAt||game.fleets?.[msg.fleet]?.pausedAt))throw Error('Resume movement before issuing another order.');
 if(msg.action==='commander_attach_local'){const l=game.commanders?.[msg.commander];if(!l||l.nation!==nation||l.status!=='available'||l.army||l.travel||commanderExit(l.id)||l.location!==msg.province||game.provinces[l.location]?.controller!==nation||!commanderSafeProvince(nation,l.location))throw Error('Choose your available commander at a safe controlled province.');if(!attachLocalCommander(l,msg.army||null)&&msg.army)throw Error('That formation cannot receive a commander. Choose an uncommanded stationary land formation.');return;}
 if(msg.action==='commander_stop'||msg.action==='commander_redirect'){
 const l=game.commanders?.[msg.commander];if(!l||l.nation!==nation||l.status!=='available'||l.army||!l.travel?.route?.length||commanderExit(l.id))throw Error('Choose your travelling independent commander.');
 const next=l.travel.route[0];if(!landTravelEdge(l.location,next)||!commanderSafeProvince(nation,next))throw Error('The next province is no longer safe.');const dest=msg.action==='commander_stop'?next:msg.destination;
 const tail=dest===next?[]:shortestRoute(next,dest,id=>commanderSafeProvince(nation,id));if(!tail||!commanderSafeProvince(nation,dest))throw Error('Choose a reachable safe province.');l.travel.route=[next,...tail];l.travel.attachOnArrival=msg.attachOnArrival===true;dirty();return;
 }
 if(msg.action==='commander_move'||msg.action==='commander_retreat'){const l=game.commanders?.[msg.commander];if(!l||l.nation!==nation||!['available','assigned'].includes(l.status)||l.travel||commanderExit(l.id))throw Error('Choose an active stationary commander.');const host=l.army&&game.armies[l.army];if(l.army&&(!host||host.nation!==nation||host.commander!==l.id||host.route?.length||host.shipType||host.status!=='stationed'||host.transferUntil>Date.now()))throw Error('Commander must be on land and stationary.');const origin=host?.location||l.location;const safe=id=>commanderSafeProvince(nation,id);const dest=msg.destination;const route=shortestRoute(origin,dest,safe);if(!route?.length||!safe(dest))throw Error(!shortestRoute(origin,dest)?landRouteFailure(origin,dest):'Choose a reachable safe province.');if(msg.action==='commander_retreat'&&route.length!==1)throw Error('Retreat to a neighboring safe province.');if(host?.commander===l.id)delete host.commander;l.army=null;l.location=origin;l.status='available';const now=Date.now();l.travel={route,departAt:now,arriveAt:now+legTime(origin,route[0])*1000,...(msg.attachOnArrival===true?{attachOnArrival:true}:{})};dirty();return;}
 if(msg.action==='commander_detach'){const l=game.commanders?.[msg.commander];if(!l||l.nation!==nation||l.status!=='assigned')throw Error('Choose your assigned commander.');const host=game.armies[l.army]||game.fleets?.[l.army];if(!host||host.commander!==l.id||host.route?.length||host.shipType)throw Error('Detach from a stationary land formation.');delete host.commander;l.location=host.location;l.army=null;l.status='available';dirty();return;}
 if(['marriage_offer','marriage_accept','marriage_reject'].includes(msg.action)){const t=msg.target;if(!dynasticPolity(nation,isPlayableNation)||!dynasticPolity(t,isPlayableNation))throw Error('Dynastic marriages are not modeled for this AI-only polity.');if(!nations.includes(t)||t===nation||game.eliminated?.includes(t)||nationWars(nation,t))throw Error('Choose an active, peaceful foreign court.');game.marriageOffers??=[];game.marriages??=[];const day=Math.floor(game.elapsedDays);const pair=o=>[o.from,o.to].includes(nation)&&[o.from,o.to].includes(t);if(msg.action==='marriage_offer'){if([nation,t].some(n=>game.marriages.filter(o=>!o.ended&&(o.from===n||o.to===n)).length>=3))throw Error('Maximum three active dynastic marriages per nation.');if(game.marriageOffers.some(pair)||game.marriages.some(o=>pair(o)&&day-o.day<365))throw Error('A proposal or recent marriage already exists.');const available=royalRoster().filter(royalUnreserved);const first=available.find(c=>c[1]===nation&&(!msg.spouse||c[0]===msg.spouse)&&available.some(d=>d[1]===t&&dynasticPairAllowed(c,d)&&(!msg.partner||d[0]===msg.partner)));const second=first&&available.find(c=>c[1]===t&&dynasticPairAllowed(first,c)&&(!msg.partner||c[0]===msg.partner));if(!first||!second){if(!available.some(c=>c[1]===nation))throw Error('Your court has no eligible unmarried adult candidate.');if(!available.some(c=>c[1]===t))throw Error('The foreign court has no eligible unmarried adult candidate.');throw Error('No compatible historical marriage pair is currently available.');}if(game.marriageOffers.some(o=>o.spouses?.some(id=>id===first[0]||id===second[0])))throw Error('A candidate already has a pending proposal.');game.marriageOffers.push({from:nation,to:t,day,spouses:[first[0],second[0]],names:[first[2],second[2]]});event(first[2]+' proposed a dynastic marriage to '+second[2]+'.');}else{if(!game.marriageOffers.some(o=>o.from===t&&o.to===nation))throw Error('No incoming marriage proposal.');const proposal=game.marriageOffers.find(o=>o.from===t&&o.to===nation);if(msg.action==='marriage_accept'&&(!proposal.spouses||!proposal.spouses.every(id=>royalRoster().some(c=>c[0]===id&&royalEligible(c)))||!dynasticPairAllowed(...proposal.spouses.map(id=>royalRoster().find(c=>c[0]===id)))))throw Error('Marriage candidates are no longer eligible.');if(msg.action==='marriage_accept'&&[nation,t].some(n=>game.marriages.filter(o=>!o.ended&&(o.from===n||o.to===n)).length>=3))throw Error('Maximum three active dynastic marriages per nation.');game.marriageOffers=game.marriageOffers.filter(o=>!pair(o));if(msg.action==='marriage_accept'){game.marriages.push({from:t,to:nation,day,spouses:proposal.spouses,names:proposal.names});mutualRelation(nation,t,25);for(const p of Object.values(game.provinces))if([nation,t].includes(p.controller))p.morale=Math.min(100,(p.morale??100)+5);event('ROYAL MARRIAGE: '+proposal.names.join(' and ')+' celebrate a dynastic union between '+NAMES[t]+' and '+NAMES[nation]+'. Relations +25; provincial morale +5.');}else event('ROYAL COURT: '+NAMES[nation]+' declined the dynastic marriage proposal from '+NAMES[t]+'.');}dirty();return;}
 if(msg.action==='national_gift'){const t=msg.target,k=msg.resource,v=msg.amount;if(!nations.includes(t)||t===nation||nationWars(nation,t)||!['gold',...RESOURCES].includes(k)||!Number.isSafeInteger(v)||v<10||v>100)throw Error('Choose a peaceful nation and gift 10–100 units.');const day=Math.floor(game.elapsedDays),key=t+':'+nation;game.giftDays??={};if(day-(game.giftDays[key]??-10)<5)throw Error('Wait five campaign days between gifts to this nation.');const balance=k==='gold'?game.treasury[nation]:stock(nation)[k];if(balance<v)throw Error('Insufficient funds or resources.');if(k==='gold'){game.treasury[nation]-=v;game.treasury[t]+=v;}else{stock(nation)[k]-=v;stock(t)[k]+=v;}game.relationChanges??={};const gain=Math.max(1,Math.round(v/10*(1-Math.max(0,relation(t,nation))/120)));game.relationChanges[key]=Math.min(200,(game.relationChanges[key]||0)+gain);game.giftDays[key]=day;event(NAMES[nation]+' sent a national gift to '+NAMES[t]+' (relations +'+gain+').');dirty();return;}
 if(msg.action==='commander_recruit'||msg.action==='commander_assign'||msg.action==='commander_relieve'){
 game.commanders??={};
 const entry=(HISTORICAL_COMMANDERS[nation]||[]).find(r=>r[0]===msg.commander)|| ((msg.commander==='reserve_'+nation||msg.commander?.startsWith('reserve_'+nation+'_'))&&game.commanders[msg.commander]?.nation===nation? [msg.commander,'Reserve Staff Officer',1780,'defense',.05]:null);
 if(!entry)throw Error('Unknown commander.');
 const [id,name,year,specialty,bonus]=entry;
 if(!commanderEligible(id,year))throw Error('Commander is not available on this campaign date.');
 const capital=CAPITALS[nation];
 if(msg.action==='commander_relieve'){
 const leader=game.commanders[id];if(!leader||leader.nation!==nation||!['available','assigned'].includes(leader.status))throw Error('Choose an active commander.');
 const formation=game.armies[leader.army]||game.fleets?.[leader.army]||Object.values(game.fleets||{}).flatMap(cargoUnits).find(a=>a?.id===leader.army);
 if(formation?.commander===id)delete formation.commander;
 leader.army=null;leader.status='relieved';delete leader.travel;event(name+' has been relieved of command.');return;
 }
 if(msg.action==='commander_recruit'){
 if(activeCommanders(nation).length>=MAX_ACTIVE_COMMANDERS)throw Error('Maximum three active commanders. Relieve one before recruiting.');
 if(commanderExit(id))throw Error('Commander is no longer historically available.');
 if(game.commanders[id]&&game.commanders[id].status!=='relieved')throw Error('Commander already recruited or permanently unavailable.');
 if(game.provinces[capital]?.controller!==nation)throw Error('Control your capital first.');
 if(game.treasury[nation]<20)throw Error('Recruitment requires 20 treasury.');
 game.treasury[nation]-=20;
 game.commanders[id]={...game.commanders[id],id,name:game.commanders[id]?.name||name,nation,specialty,bonus,location:capital,army:null,status:'available'};
 event(name+' has entered service for '+NAMES[nation]+'.');return;
 }
 const leader=game.commanders[id],army=game.armies[msg.army]||game.fleets?.[msg.army];
 if(!leader||leader.nation!==nation||!['available','assigned'].includes(leader.status))throw Error('Recruit this commander first.');
 if(leader.travel||!army||army.nation!==nation||army.route?.length)throw Error('Choose a stationary friendly formation and commander.');
 const old=leader.army&&(game.armies[leader.army]||game.fleets?.[leader.army]);
 if(leader.army&&(!old||old.route?.length))throw Error('Commander cannot transfer while moving.');
 if(army.location!==(old?.location||leader.location))throw Error('Commander and formation must share a location.');
 if(Object.values(game.commanders).some(l=>l.id!==id&&l.army===army.id&&l.status==='assigned'))throw Error('Formation already has a commander.');
 if(old)delete old.commander;
 leader.army=army.id;leader.location=army.location;leader.status='assigned';army.commander=id;leader.recordedCommands=(leader.recordedCommands||0)+1;
 event(name+' assigned to '+NAMES[nation]+' formation.');return;
 }
 if(msg.action==='chat_send'){
 const body=typeof msg.text==='string'?msg.text.trim():'';if(!body||body.length>500)throw Error('Messages must contain 1–500 characters.');
 game.messages??=[];const last=game.messages.filter(m=>m.from===nation).at(-1);if(last&&Date.now()-last.at<1500)throw Error('Please wait before sending another message.');
 const coalition=msg.channel==='coalition'&&(game.coalitions||[]).find(c=>c.members.includes(nation));const target=msg.target;
 if(msg.channel==='coalition'&&!coalition)throw Error('Join a coalition first.');if(msg.channel!=='coalition'&&(msg.channel!=='private'||target===nation||!Object.values(game.players).some(p=>p.nation===target)))throw Error('Choose an active player.');
 const recipients=coalition?[...coalition.members]:[nation,target];const recipientSeats=Object.values(game.players).filter(p=>recipients.includes(p.nation)).map(p=>p.chatScope??=crypto.randomUUID());
 game.messages.push({id:crypto.randomUUID(),from:nation,to:coalition?null:target,coalition:coalition?coalition.id:null,recipients,recipientSeats,text:body,at:Date.now()});game.messages=game.messages.slice(-2000);dirty();return;
 }
 if(['treaty_offer','treaty_accept','treaty_reject','treaty_end'].includes(msg.action)){
 const target=msg.target,type=msg.type;if(!nations.includes(target)||target===nation||!['non_aggression','trade','passage'].includes(type))throw Error('Invalid treaty.');
 game.treaties??=[];game.treatyOffers??=[];const pair=t=>t.type===type&&((t.from===nation&&t.to===target)||(t.from===target&&t.to===nation));const incoming=t=>t.type===type&&t.from===target&&t.to===nation;
 if(msg.action==='treaty_offer'){if(nationWars(nation,target)||game.treaties.some(pair)||game.treatyOffers.some(pair))throw Error('Treaty unavailable or already pending.');game.treatyOffers.push({from:nation,to:target,type});}
 else if(msg.action==='treaty_accept'){if(nationWars(nation,target)||!game.treatyOffers.some(incoming))throw Error('No valid incoming treaty.');game.treatyOffers=game.treatyOffers.filter(t=>!pair(t));game.treaties.push({from:nation,to:target,type});mutualRelation(nation,target,4);if(type==='trade')event(NAMES[nation]+' accepted a trade agreement with '+NAMES[target]+'.');}
 else if(msg.action==='treaty_reject'){game.treatyOffers=game.treatyOffers.filter(t=>!pair(t));}
 else{const t=game.treaties.find(pair);if(!t)throw Error('No active treaty.');if(msg.immediate===true){const penalty={non_aggression:10,trade:5,passage:15}[type];for(const a of Object.values(game.armies))if(a.nation===nation)a.morale=Math.max(0,a.morale-penalty);game.treaties=game.treaties.filter(x=>!pair(x));if(type==='passage')withdrawExpiredPassage();event(NAMES[nation]+' broke '+type+' with '+NAMES[target]+'; army morale fell by '+penalty+' points.');}else{if(t.endsDay!=null)throw Error('Cancellation already pending.');t.endsDay=game.elapsedDays+1;event(NAMES[nation]+' gave notice to end '+type+' with '+NAMES[target]+'.');}}dirty();return;
 }

 if(msg.action==='group_armies'||msg.action==='ungroup_armies'){const selected=Array.isArray(msg.armies)?[...new Set(msg.armies)]:[],ids=human&&msg.action==='group_armies'?expandPermanentArmyIds(selected):selected;if(!ids.length||ids.length>100)throw Error('Select formations.');const units=ids.map(id=>game.armies[id]);if(units.some(a=>!a||a.nation!==nation||a.status!=='stationed'))throw Error('Select stationary friendly formations.');if(msg.action==='group_armies'&&(units.length<2||units.some(a=>a.location!==units[0].location)))throw Error('Group at least two formations at the same province.');const groupId=crypto.randomUUID();for(const a of units){if(msg.action==='group_armies'){a.groupId=groupId;a.combinedArmy=true;}else{delete a.groupId;delete a.combinedArmy;}}dirty();return;}
 if(msg.action==='merge_selected_army'){
  const selected=Array.isArray(msg.armies)?[...new Set(msg.armies)]:[],ids=human?expandPermanentArmyIds(selected):selected,units=ids.map(id=>game.armies[id]),lead=units[0];
  if(ids.length<2||ids.length>100||!lead||units.some(a=>!a||a.nation!==nation||a.status!=='stationed'||a.location!==lead.location||a.transferUntil>Date.now())||game.provinces[lead.location]?.controller!==nation)throw Error('Select at least two stationary friendly formations in the same controlled province.');
  const compatible=units.some((a,i)=>units.slice(i+1).some(b=>(a.unitType||'infantry')===(b.unitType||'infantry')&&(a.unitLevel||1)===(b.unitLevel||1)&&a.troops+b.troops<=100&&(!a.commander||!b.commander)));
  // Use the existing paid/experience-safe physical merge logic where legal.
  // Mixed types and separate commanders remain components of ONE explicit army.
  if(compatible)order(user,{action:'merge_many',armies:ids},true);
  const survivors=ids.map(id=>game.armies[id]).filter(Boolean),groupId=crypto.randomUUID();
  for(const a of survivors){a.groupId=groupId;a.combinedArmy=true;delete a.detached;}
  event(NAMES[nation]+' combined selected formations into one army.');dirty();return;
 }
 if(msg.action==='merge_many'){const ids=Array.isArray(msg.armies)?[...new Set(msg.armies)]:[];if(human&&!internalGroupLead&&ids.some(id=>permanentArmy(game.armies[id])))return order(user,{action:'merge_selected_army',armies:ids});if(ids.length<2||ids.length>100)throw Error('Select at least two formations.');const units=ids.map(id=>game.armies[id]),a=units[0];if(!a||units.some(b=>!b||b.nation!==nation||b.location!==a.location||b.status!=='stationed')||game.provinces[a.location]?.controller!==nation)throw Error('All formations must be stationary at the same controlled province.');const groups=new Map();for(const b of units){const type=(b.unitType||'infantry')+':'+(b.unitLevel||1);if(!groups.has(type))groups.set(type,[]);groups.get(type).push(b);}let merged=0;for(const group of groups.values()){for(const b of group){if(!game.armies[b.id])continue;const lead=group.find(c=>c!==b&&game.armies[c.id]&&c.troops+b.troops<=100&&(!c.commander||!b.commander));if(!lead)continue;lead.morale=Math.round((lead.morale*lead.troops+b.morale*b.troops)/(lead.troops+b.troops));blendExperience(lead,b);lead.troops+=b.troops;for(const key of ['lastReinforceDay','lastBombardDay'])lead[key]=Math.max(lead[key]??-1,b[key]??-1);transferMergedCommander(b,lead);delete game.armies[b.id];merged++;}}if(!merged)throw Error('No compatible formations can merge; different troop types remain separate for now.');event(NAMES[nation]+' consolidated '+merged+' formations.');dirty();return;}
 if(msg.action==='split_province_army'){
 const lead=game.armies[msg.army];
 if(!lead||lead.nation!==nation||lead.status!=='stationed'||game.provinces[lead.location]?.controller!==nation)throw Error('Select a stationary friendly army.');
 const assignments=provinceArmyAssignments(game.armies,true),key=assignments.get(lead.id);
 const units=Object.values(game.armies).filter(a=>a.id===lead.id||(key&&assignments.get(a.id)===key));
 const amounts=msg.amounts;
 if(!amounts||typeof amounts!=='object'||Array.isArray(amounts)||Object.keys(amounts).some(k=>!['infantry','cavalry','artillery'].includes(k)))throw Error('Invalid troop quantities.');
 const plan=[];
 for(const type of ['infantry','cavalry','artillery']){
  let remaining=amounts[type]??0;
  if(!Number.isSafeInteger(remaining)||remaining<0)throw Error('Invalid troop quantity.');
  const candidates=units.filter(a=>(a.unitType||'infantry')===type).sort((a,b)=>Number(!!a.commander)-Number(!!b.commander));
  for(const a of candidates){const take=Math.min(remaining,a.troops-(a.commander?1:0));if(take>0){plan.push({a,take});remaining-=take;}}
  if(remaining)throw Error('Not enough available troops; commanders retain at least one troop.');
 }
 const total=plan.reduce((n,p)=>n+p.take,0);
 if(!total||total>=units.reduce((n,a)=>n+a.troops,0))throw Error('Leave at least one troop in the original army.');
 const added=plan.filter(p=>p.take<p.a.troops).length;
 if(Object.values(game.armies).filter(a=>a.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='recruit').length+Object.values(game.fleets||{}).filter(f=>f.nation===nation).flatMap(cargoUnits).length+added>100)throw Error('Army limit reached.');
 const groupId=crypto.randomUUID(),day=Math.floor(game.elapsedDays);
 for(const {a,take} of plan){
  let b=a;
  if(take<a.troops){const id=nation+'_'+crypto.randomBytes(8).toString('hex');a.troops-=take;a.lastReinforceDay=day;a.lastBombardDay=day;b=game.armies[id]={...a,id,troops:take,commander:undefined};}
  b.detached=true;b.groupId=groupId;delete b.combinedArmy;delete b.provinceArmyId;delete b.bombardTarget;delete b.supportTarget;
 }
 event(NAMES[nation]+' detached '+total+' troops from an army.');dirty();return;
 }
 if(msg.action==='split_army'||msg.action==='merge_armies'){
 const a=game.armies[msg.army];if(!a||a.nation!==nation||a.status!=='stationed'||game.provinces[a.location]?.controller!==nation)throw Error('Select a stationary army in friendly territory.');
 if(msg.action==='split_army'){const amount=msg.amount;if(!Number.isSafeInteger(amount)||amount<1||amount>=a.troops)throw Error('Invalid split quantity.');if(Object.values(game.armies).filter(e=>e.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='recruit').length+Object.values(game.fleets||{}).filter(f=>f.nation===nation).flatMap(cargoUnits).length>=100)throw Error('Army limit reached.');const id=nation+'_'+crypto.randomBytes(8).toString('hex');const day=Math.floor(game.elapsedDays);a.lastReinforceDay=day;a.lastBombardDay=day;game.armies[id]={...a,id,troops:amount,route:[],groupId:undefined,combinedArmy:undefined,commander:undefined,detached:true,bombardTarget:undefined,supportTarget:undefined};a.troops-=amount;event(NAMES[nation]+' split an army.');return;}
 const b=game.armies[msg.target];if(!b||b.id===a.id||b.nation!==nation||b.location!==a.location||b.status!=='stationed'||(b.unitType||'infantry')!==(a.unitType||'infantry'))throw Error('Choose another stationary army of the same type at this province.');
 if((a.unitLevel||1)!==(b.unitLevel||1))throw Error('Different military levels must remain separate formations within an army group.');if(a.troops+b.troops>100)throw Error('Combined army cannot exceed 100 troops.');if(human&&(permanentArmy(a)||permanentArmy(b)))return order(user,{action:'merge_selected_army',armies:[a.id,b.id]});a.morale=Math.round((a.morale*a.troops+b.morale*b.troops)/(a.troops+b.troops));blendExperience(a,b);a.troops+=b.troops;for(const key of ['lastReinforceDay','lastBombardDay'])a[key]=Math.max(a[key]??-1,b[key]??-1);transferMergedCommander(b,a);delete game.armies[b.id];event(NAMES[nation]+' merged two armies.');return;
 }
 if(msg.action==='artillery_support'){const a=game.armies[msg.army];if(!a||a.nation!==nation||a.unitType!=='artillery'||a.status!=='stationed')throw Error('Select stationary friendly artillery.');if(msg.province==null){delete a.supportTarget;dirty();return;}if(!inFireRange(a.location,msg.province,artilleryRange(a))||!nationWars(nation,game.provinces[msg.province]?.controller))throw Error('Choose an adjacent enemy province at war.');a.supportTarget=msg.province;delete a.bombardTarget;dirty();return;}
 if(msg.action==='stop_bombard'){const a=game.armies[msg.army];if(!a||a.nation!==nation)throw Error('That army is not yours.');delete a.bombardTarget;return;}
 if(msg.action==='bombard_army'){
 const a=game.armies[msg.army],now=Date.now(),contact=barrageArmyContact(nation,msg,now),e=contact?.target;
 if(!a||a.nation!==nation||a.unitType!=='artillery'||a.status!=='stationed'||a.morale<50||a.troops<3||!e||!positionInRange(armyPosition(a,now),armyPosition(e,now),artilleryRange(a)))throw Error('Select ready artillery and a currently visible hostile formation within firing range.');
 const day=Math.floor(game.elapsedDays);if((a.lastBombardDay??-1)>=day)throw Error('Artillery can bombard once per game day.');if(game.supplyShortages?.[nation]||game.treasury[nation]<8)throw Error('Bombardment requires supplies and 8 treasury.');
 spendResources(nation,{iron:4});game.treasury[nation]-=8;a.lastBombardDay=day;delete a.bombardTarget;const damage=Math.min(e.troops,Math.max(1,Math.floor(a.troops/5*formationBonus(a,'offense')*LAND_TIERS.artillery[(a.unitLevel||1)-1])));e.troops-=damage;e.morale=Math.max(0,e.morale-5);if(e.troops<=0)delete game.armies[e.id];event(NAMES[nation]+' artillery inflicted '+damage+' troop losses near '+BYID.get(e.location).name+'.');return;
 }
 if(msg.action==='battle_bombard'){
 const b=game.battles?.[msg.province],a=game.armies[msg.army];if(!b||!battlePartyInfo(b).nations.includes(nation)||!a||a.nation!==nation||a.unitType!=='artillery'||a.troops<3||a.morale<50||!((a.status==='engaged'&&a.location===b.province)||(a.status==='stationed'&&inFireRange(a.location,b.province,artilleryRange(a)))))throw Error('Choose ready artillery in or adjacent to your battle.');
 const parties=battlePartyInfo(b),isAttacker=parties.compatible?parties.attackers.includes(nation):nation===b.attacker,opponents=parties.compatible?(isAttacker?parties.defenders:parties.attackers):(isAttacker?[b.defender]:[b.attacker]),enemy=msg.targetNation??opponents[0];if(!opponents.includes(enemy)||!nationWars(nation,enemy))throw Error('No hostile battle target.');
 const day=Math.floor(game.elapsedDays);if((a.lastBombardDay??-1)>=day)throw Error('Artillery can bombard once per game day.');if(game.supplyShortages?.[nation]||game.treasury[nation]<8)throw Error('Bombardment requires supplies and 8 treasury.');
 const targets=Object.values(game.armies).filter(e=>e.location===b.province&&e.nation===enemy&&e.status==='engaged');if(!targets.length)throw Error('No engaged enemy troops.');
 spendResources(nation,{iron:4});game.treasury[nation]-=8;a.lastBombardDay=day;const total=targets.reduce((n,e)=>n+e.troops,0),power=a.troops*formationBonus(a,'offense')*a.morale/100;for(const e of targets){e.troops-=Math.min(Math.max(0,e.troops-1),Math.round(power*.12*e.troops/Math.max(1,total)));e.morale=Math.max(0,e.morale-4);}event(NAMES[nation]+' artillery supported the battle at '+BYID.get(b.province).name+'.');dirty();return;
 }
 if(msg.action==='naval_bombard'){
 const f=game.fleets?.[msg.fleet],target=msg.province||f?.location,p=game.provinces[target],now=Date.now();if(!f||f.nation!==nation||(f.route.length&&!f.pausedAt)||!p||!PORTS.has(target)||!positionInRange(fleetPosition(f,now),BYID.get(target),FIRE_RANGES.naval[f.shipType])||!nationWars(nation,p.controller)||allied(nation,p.controller))throw Error('Choose a hostile coastal province within ship firing range.');
 const directed=msg.target!=null,contact=directed?barrageArmyContact(nation,msg,now):null;
 if(directed&&(!contact||contact.target.status!=='stationed'||contact.location!==target||!barrageHostile(nation,p.controller)))throw Error('Choose a currently visible stationary hostile formation at an eligible enemy coastal province.');
 const day=Math.floor(game.elapsedDays);if((f.lastCoastalBombardDay??-1)>=day)throw Error('Coastal bombardment available once per game day.');
 const basePower={transport:4,frigate:10,line:20}[f.shipType];if(!basePower)throw Error('Invalid ship class.');if(game.supplyShortages?.[nation])throw Error('Restore supplies first.');spendResources(nation,{iron:Math.ceil(basePower/4)});f.lastCoastalBombardDay=day;const power=Math.max(1,Math.round(basePower*attachedCombatMultiplier(f,'offense')*veteranMultiplier(f)));
 if(directed){contact.target.morale=Math.max(0,contact.target.morale-power);event(NAMES[nation]+' bombarded a selected hostile coastal formation at '+BYID.get(target).name+'.');return;}
 damageInfrastructure(p,power);
 for(const e of Object.values(game.armies))if(e.location===target&&nationWars(nation,e.nation)&&!allied(nation,e.nation)&&e.status==='stationed')e.morale=Math.max(0,e.morale-power);
 event(NAMES[nation]+' bombarded coastal defenses at '+BYID.get(target).name+'.');return;
 }
 if(msg.action==='artillery_fire_ship'){
 const a=game.armies[msg.army],now=Date.now(),contact=barrageShipContact(nation,msg,now),f=contact?.fleet;if(!a||a.nation!==nation||a.unitType!=='artillery'||(a.status!=='stationed'&&!a.pausedAt)||a.morale<50||a.troops<3||!f||!positionInRange(armyPosition(a,now),contact.position,artilleryRange(a)))throw Error('Choose ready coastal artillery and a currently visible hostile ship within firing range.');
 const day=Math.floor(game.elapsedDays);if((a.lastBombardDay??-1)>=day)throw Error('Artillery can bombard once per game day.');if(game.supplyShortages?.[nation]||game.treasury[nation]<8)throw Error('Bombardment requires supplies and 8 treasury.');spendResources(nation,{iron:4});game.treasury[nation]-=8;a.lastBombardDay=day;f.hp=Math.max(0,(f.hp??SHIPS[f.shipType].hp)-Math.min([25,35,46][(a.unitLevel||1)-1],Math.max(3,Math.round(a.troops/3*LAND_TIERS.artillery[(a.unitLevel||1)-1]*attachedCombatMultiplier(a,'offense')*veteranMultiplier(a)))));event(NAMES[nation]+' coastal artillery fired on a hostile ship.');if(f.hp===0){delete game.fleets[f.id];event(NAMES[f.nation]+' ship sunk by coastal artillery'+(f.cargo?' with '+f.cargo.troops+' embarked troops':'')+'.',{report:'battle',nations:[nation,f.nation]});}return;
 }
 if(msg.action==='bombard'){
 const a=game.armies[msg.army],id=msg.province,p=game.provinces[id];if(!a||a.nation!==nation||a.unitType!=='artillery'||(a.status!=='stationed'&&!a.pausedAt)||a.morale<50||a.troops<3||!p||!positionInRange(armyPosition(a,Date.now()),landAccessPoint(id),artilleryRange(a))||!nationWars(nation,p.controller)||allied(nation,p.controller))throw Error('Select ready artillery adjacent to an enemy province at war.');
 const day=Math.floor(game.elapsedDays);if((a.lastBombardDay??-1)>=day)throw Error('Artillery can bombard once per game day.');if(game.supplyShortages?.[nation]||game.treasury[nation]<8)throw Error('Bombardment requires supplies and 8 treasury.');
 spendResources(nation,{iron:4});game.treasury[nation]-=8;a.lastBombardDay=day;if(msg.repeat===true)a.bombardTarget=id;damageInfrastructure(p,Math.round(25*LAND_TIERS.artillery[(a.unitLevel||1)-1]*attachedCombatMultiplier(a,'offense')*veteranMultiplier(a)));if(!p.fort)for(const e of Object.values(game.armies))if(e.location===id&&e.nation===p.controller&&e.status==='stationed')e.morale=Math.max(0,e.morale-Math.round(5*LAND_TIERS.artillery[(a.unitLevel||1)-1]*attachedCombatMultiplier(a,'offense')*veteranMultiplier(a)));event(NAMES[nation]+' artillery bombarded '+BYID.get(id).name+'.');return;
 }
 if(msg.action==='reinforce'){
 const a=game.armies[msg.army];if(!a||a.nation!==nation||a.status!=='stationed'||game.provinces[a.location]?.controller!==nation)throw Error('Choose a stationary army in friendly territory.');
 if(game.supplyShortages?.[nation])throw Error('Restore food supplies first.');const day=Math.floor(game.elapsedDays);if((a.lastReinforceDay??-1)>=day)throw Error('Reinforcements available once per game day.');
 const stats=unitStats(a),amount=Math.min(100-a.troops,Math.ceil(stats.count/2));if(amount<=0)throw Error('Army is at full capacity.');const cost=Math.ceil(stats.cost*.65*amount/Math.ceil(stats.count/2));if(game.treasury[nation]<cost)throw Error('Insufficient treasury.');if(a.troops+amount>100)throw Error('Reinforcement would exceed 100 troops.');
 spendResources(nation,{food:amount,iron:Math.ceil(amount/2)});game.treasury[nation]-=cost;a.morale=Math.round((a.morale*a.troops+80*amount)/(a.troops+amount));blendExperience(a,{},amount);a.troops+=amount;a.lastReinforceDay=day;event(NAMES[nation]+' reinforced an army by '+amount+' troops at '+BYID.get(a.location).name+'.');return;
 }
 if(msg.action==='recon'){
 const id=msg.province,p=game.provinces[id];if(!p||p.controller===nation)throw Error('Choose a foreign province.');if(game.treasury[nation]<12)throw Error('Reconnaissance costs 12 treasury.');
 game.intel??={};game.intel[nation]??={};const previous=game.intel[nation][id];if(previous&&previous.expires>Math.floor(game.elapsedDays))throw Error('A current intelligence report already exists.');
 const forces=Object.values(game.armies).filter(a=>a.location===id&&a.nation!==nation);game.treasury[nation]-=12;game.intel[nation][id]={province:id,controller:p.controller,fort:p.fort||0,industry:p.industry||0,troops:forces.reduce((n,a)=>n+a.troops,0),armies:forces.length,day:Math.floor(game.elapsedDays),expires:Math.floor(game.elapsedDays)+3};dirty();return;
 }
 if(['request_intervention','request_mediation'].includes(msg.action)){
 const target=msg.target,enemy=msg.enemy,day=Math.floor(game.elapsedDays);
 if(!nations.includes(target)||!nations.includes(enemy)||new Set([nation,target,enemy]).size!==3||!nationWars(nation,enemy)||nationWars(nation,target))throw Error('Choose a peaceful partner and an active enemy.');
 if(Object.values(game.players).some(p=>p.nation===target))throw Error('Human support requests are not yet supported.');
 game.aidCooldown??={};const key=nation+':'+target+':'+msg.action;if((game.aidCooldown[key]??-10)+5>day)throw Error('Wait five game days before requesting support again.');
 game.aidCooldown[key]=day;
 const strength=n=>Object.values(game.armies).filter(a=>a.nation===n).reduce((sum,a)=>sum+a.troops,0);
 let accepted=false;
 if(msg.action==='request_intervention'&&allied(nation,target)&&!allied(target,enemy)&&!protectedTreaty(target,enemy)&&strength(target)>=Math.max(20,strength(enemy)*.5)&&game.treasury[target]>=50){
 if(!nationWars(target,enemy))order({nation:target},{action:'declare_war',target:enemy});accepted=true;
 }else if(msg.action==='request_mediation'&&!nationWars(target,enemy)&&!allied(target,enemy)&&!Object.values(game.players).some(p=>p.nation===enemy)&&strength(nation)>=strength(enemy)*.8){
 if(!(game.peaceOffers||[]).some(o=>o.from===enemy&&o.to===nation))order({nation:enemy},{action:'offer_peace',target:nation});accepted=true;
 }
 event(NAMES[target]+(accepted?' granted ':' declined ')+(msg.action==='request_intervention'?'military intervention':'mediation')+' requested by '+NAMES[nation]+'.');dirty();return {status:accepted?'Accepted':'Declined',message:NAMES[target]+(accepted?(msg.action==='request_intervention'?' is now at war with ':' secured a peace offer from ')+NAMES[enemy]: ' declined: '+(msg.action==='request_intervention'?[!allied(nation,target)?'an alliance is required':null,allied(target,enemy)?'the requested enemy is their ally':null,protectedTreaty(target,enemy)?'a treaty protects the enemy':null,strength(target)<Math.max(20,strength(enemy)*.5)?'insufficient military strength':null,game.treasury[target]<50?'treasury below 50':null]:[nationWars(target,enemy)?'the mediator is already at war with the enemy':null,allied(target,enemy)?'the mediator is allied with the enemy':null,Object.values(game.players).some(p=>p.nation===enemy)?'a human opponent must negotiate directly':null,strength(nation)<strength(enemy)*.8?'your military position is too weak':null]).filter(Boolean).join('; ')+'.')};
 }
 if(msg.action==='renounce_protectorate'){
 const p=(game.protectorates||[]).find(x=>x.subject===nation);if(!p)throw Error('Your nation is not a protectorate.');
 game.protectorates=game.protectorates.filter(x=>x!==p);game.rebellionPenaltyUntil??={};game.rebellionPenaltyUntil[nation]=Math.floor(game.elapsedDays)+30;
 for(const v of Object.values(game.provinces))if(v.controller===nation)v.morale=Math.max(25,Math.round((v.morale??100)*.75));
 for(const v of Object.values(game.armies))if(v.nation===nation)v.morale=Math.max(0,Math.round((v.morale??100)*.75));
 changeReliability(nation,-20);mutualRelation(nation,p.overlord,-40);for(const other of nations)if(other!==nation&&other!==p.overlord&&!game.eliminated.includes(other))adjustRelation(other,nation,-10);
 event('INDEPENDENCE: '+NAMES[nation]+' renounced allegiance to '+NAMES[p.overlord]+'. Production reduced 25% for 30 days.',{art:'parliament'});withdrawExpiredPassage();dirty();return;
 }
 if(msg.action==='settle_surrender'){
 const s=(game.surrenderSettlements||[]).find(o=>o.id===msg.settlement&&o.winner===nation);if(!s)throw Error('Settlement no longer available.');
 if(!['annex','partial','independence','protectorate'].includes(msg.mode))throw Error('Invalid settlement option.');
 const keep=new Set(msg.mode==='annex'?s.provinces:msg.mode==='partial'&&Array.isArray(msg.provinces)?msg.provinces:[]);
 if([...keep].some(id=>!s.provinces.includes(id)))throw Error('Choose only provinces in this settlement.');
 if(msg.mode==='partial'&&(!keep.size||keep.size===s.provinces.length))throw Error('Select some, but not all, provinces.');
 if(msg.mode==='protectorate'&&(game.protectorates||[]).some(p=>p.subject===s.defeated||p.subject===nation||p.overlord===s.defeated))throw Error('Existing protectorate obligations prevent this settlement.');let restored=0;for(const id of s.provinces){const p=game.provinces[id];if(p?.owner!==s.defeated||p.controller!==nation)throw Error('Territorial control changed; settlement requires review.');}
 for(const id of s.provinces){const p=game.provinces[id];if(keep.has(id))p.owner=nation;else{p.controller=s.defeated;restored++;}}
 if(restored){game.eliminated=game.eliminated.filter(n=>n!==s.defeated);mutualRelation(nation,s.defeated,15);}
 if(msg.mode==='protectorate'){game.protectorates??=[];if(game.protectorates.some(p=>p.subject===s.defeated))throw Error('Existing protectorate relationship.');game.protectorates.push({subject:s.defeated,overlord:nation,tribute:.25,resourceTribute:.25});event(NAMES[s.defeated]+' became a protectorate of '+NAMES[nation]+'.');}
 applySurrenderReputation(nation,s.defeated,msg.mode);


 game.surrenderSettlements=game.surrenderSettlements.filter(o=>o.id!==s.id);event(NAMES[nation]+' settled the surrender of '+NAMES[s.defeated]+': '+keep.size+' annexed, '+restored+' restored.');dirty();return;
 }
 if(['aid_accept','aid_reject'].includes(msg.action)){
 const o=(game.aidOffers||[]).find(o=>o.id===msg.offer&&o.to===nation&&o.expires>Math.floor(game.elapsedDays));if(!o||game.eliminated?.includes(o.from))throw Error('Aid request expired.');
 if(o.resource==='military'){if(msg.action==='aid_accept'){if(!nationWars(o.from,o.enemy)||nationWars(nation,o.from)||game.eliminated?.includes(o.enemy)||allied(nation,o.enemy)||protectedTreaty(nation,o.enemy))throw Error('Military intervention is no longer available.');if(!nationWars(nation,o.enemy))order(user,{action:'declare_war',target:o.enemy});}const delta=msg.action==='aid_accept'?(o.resource==='military'?12:6):-2;adjustRelation(o.from,nation,delta);game.aidOffers=game.aidOffers.filter(x=>x.id!==o.id);event(NAMES[nation]+(msg.action==='aid_accept'?' accepted ':' declined ')+'military intervention requested by '+NAMES[o.from]+' (relations '+(delta>0?'+':'')+delta+').');dirty();return;}
 if(msg.action==='aid_accept'){if(nationWars(nation,o.from))throw Error('Cannot assist an enemy.');const cash=o.resource==='treasury';const available=cash?game.treasury[nation]:stock(nation)[o.resource];if(available<o.amount||(!cash&&stock(o.from)[o.resource]+o.amount>100000))throw Error('Insufficient resources or recipient storage.');if(cash){game.treasury[nation]-=o.amount;game.treasury[o.from]+=o.amount;}else{stock(nation)[o.resource]-=o.amount;stock(o.from)[o.resource]+=o.amount;} }
 const delta=msg.action==='aid_accept'?(o.resource==='military'?12:6):-2;adjustRelation(o.from,nation,delta);game.aidOffers=game.aidOffers.filter(x=>x.id!==o.id);event(NAMES[nation]+(msg.action==='aid_accept'?' granted ':' declined ')+o.amount+' '+o.resource+' aid requested by '+NAMES[o.from]+' (relations '+(delta>0?'+':'')+delta+').');dirty();return;
 }
 if(msg.action==='request_aid'){
 const target=msg.target,resource=msg.resource,amount=msg.amount;
 if(!nations.includes(target)||target===nation||nationWars(nation,target)||![...RESOURCES,'treasury'].includes(resource)||!Number.isSafeInteger(amount)||amount<1||amount>100)throw Error('Invalid aid request.');
 if(Object.values(game.players).some(p=>p.nation===target))throw Error('Human aid requests are not yet supported.');
 game.aidCooldown??={};const key=nation+':'+target,day=Math.floor(game.elapsedDays);
 if((game.aidCooldown[key]??-10)+5>day)throw Error('Wait five game days before requesting aid again.');
 game.aidCooldown[key]=day;
 const reserve=resource==='treasury'?game.treasury[target]:stock(target)[resource],floor=resource==='treasury'?100:resource==='food'?Math.max(100,Math.ceil(Object.values(game.armies).filter(a=>a.nation===target).reduce((n,a)=>n+a.troops,0)/20)*10):100;
 const friendly=allied(nation,target)||(game.treaties||[]).some(t=>t.type==='trade'&&[t.from,t.to].includes(nation)&&[t.from,t.to].includes(target));
 const granted=friendly?Math.max(0,Math.min(amount,Math.floor(reserve-floor),resource==='treasury'?amount:100000-stock(nation)[resource])):0;
 if(granted>0){if(resource==='treasury'){game.treasury[target]-=granted;game.treasury[nation]+=granted;}else{stock(target)[resource]-=granted;stock(nation)[resource]+=granted;}}
 const status=granted===amount?'Accepted':granted>0?'Partially accepted':'Declined';
 const message=NAMES[target]+': '+status+'. Requested '+amount+' '+resource+'; granted '+granted+'.'+(!friendly?' Alliance or trade agreement required.':granted<amount?' '+[reserve-floor<amount?'Donor must retain '+Math.round(floor)+' '+resource+' in reserve.':'',resource!=='treasury'&&100000-stock(nation)[resource]+granted<amount?'Your stockpile lacks capacity.':''].filter(Boolean).join(' '):'');
 event(message);dirty();return {status,message,requested:amount,granted,resource};
 }
 if(msg.action==='trade_offer'||msg.action==='trade_accept'||msg.action==='trade_reject'||msg.action==='trade_cancel'){
 game.tradeOffers??=[];
 if(msg.action==='trade_offer'){const target=msg.target,resource=msg.resource,amount=msg.amount,price=msg.price;if(!nations.includes(target)||target===nation||game.eliminated?.includes(target)||nationWars(nation,target)||!RESOURCES.includes(resource)||!Number.isSafeInteger(amount)||amount<1||amount>100||!Number.isSafeInteger(price)||price<1||price>1000)throw Error('Invalid trade offer or hostile partner.');if(stock(nation)[resource]<amount)throw Error('Insufficient resources.');if(game.tradeOffers.filter(o=>o.from===nation).length>=10)throw Error('Too many open offers.');game.tradeOffers.push({id:require('crypto').randomUUID(),from:nation,to:target,resource,amount,price,expires:Math.floor(game.elapsedDays)+5});dirty();return;}
 const o=game.tradeOffers.find(o=>o.id===msg.offer);if(!o||o.expires<=Math.floor(game.elapsedDays))throw Error('Trade offer expired or unavailable.');
 if(msg.action==='trade_cancel'?o.from!==nation:o.to!==nation)throw Error('Not your trade offer.');
 if(msg.action==='trade_accept'){if(Object.hasOwn(game.aiCommercialParcelOffers||{},o.id)&&!commercialParcelValid(o)){game.tradeOffers=game.tradeOffers.filter(x=>x.id!==o.id);forgetCommercialParcel(o.id);dirty();throw Error('Trade cannot be completed.');}if(game.eliminated?.includes(o.from)||game.eliminated?.includes(o.to)||nationWars(o.from,o.to)||stock(o.from)[o.resource]<o.amount||stock(o.to)[o.resource]+o.amount>100000||game.treasury[o.to]<o.price)throw Error('Trade cannot be completed.');stock(o.from)[o.resource]-=o.amount;stock(o.to)[o.resource]+=o.amount;game.treasury[o.to]-=o.price;game.treasury[o.from]+=o.price;event(NAMES[o.from]+' traded '+o.amount+' '+o.resource+' with '+NAMES[o.to]+'.');}
 game.tradeOffers=game.tradeOffers.filter(x=>x.id!==o.id);forgetCommercialParcel(o.id);dirty();return;
 }
 if(msg.action==='market_buy'||msg.action==='market_sell'){
 const resource=msg.resource,amount=msg.amount;if(!RESOURCES.includes(resource)||!Number.isSafeInteger(amount)||amount<1||amount>100000)throw Error('Choose a resource and quantity from 1 to 100000.');
 const quote=marketView()[resource],st=stock(nation),buy=msg.action==='market_buy',price=buy?quote.buy:quote.sell,total=price*amount;if(buy&&amount>quote.available)throw Error('Market stock insufficient.');if(msg.price!=null&&msg.price!==price)throw Error('Market price changed. Refresh your quote.');
 if(buy){if(game.treasury[nation]<total)throw Error('Insufficient treasury.');if(st[resource]+amount>100000)throw Error('Stockpile full.');game.treasury[nation]-=total;st[resource]+=amount;}else{if(st[resource]<amount)throw Error('Insufficient resources.');st[resource]-=amount;game.treasury[nation]+=total;}
 game.marketStock[resource]+=buy?-amount:amount;dirty();event(NAMES[nation]+(buy?' bought ':' sold ')+amount+' '+resource+' for '+total+' treasury.');return;
 }
 if(['fleet_embark','fleet_disembark'].includes(msg.action)){
 const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||f.route.length)throw Error('Choose your stationary fleet.');
 const members=Object.values(game.fleets).filter(e=>e.nation===nation&&(e.id===f.id||(f.fleetGroup&&e.fleetGroup===f.fleetGroup)));
 if(members.some(e=>e.route.length||e.transfer||e.location!==f.location))throw Error('Wait until all ships are together and transfers finish.');if(members.some(e=>e.navalPursuit))throw Error('Cancel naval pursuit before troop transfers.');
 if(msg.action==='fleet_disembark'){const loaded=members.filter(e=>e.cargo);if(!loaded.length)throw Error('No troops aboard.');authorizeLanding(f,msg);for(const e of loaded)order(user,{action:'disembark',fleet:e.id,landingIntent:msg.landingIntent});return;}
 const {plan,added,seen}=loadPlan(members,msg.items??[{army:msg.army,amount:msg.amount}],nation,f.location);



 const count=Object.values(game.armies).filter(e=>e.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='recruit').length+Object.values(game.fleets).filter(e=>e.nation===nation).reduce((s,e)=>s+cargoUnits(e).length+(e.transfer?.action==='embark'?(e.transfer.items?.length||1):0),0);
 if(count+added>100)throw Error('Army limit reached.');
 const now=Date.now(),until=now+Math.max(...Array.from(plan.values(),b=>Math.ceil(b.amount/25)*2*DAY_SEC*1000/24));
 for(const [e,b] of plan)e.transfer={action:'embark',army:b.items[0].army,...b,startedAt:now,until};
 for(const id of seen)game.armies[id].transferUntil=until;dirty();return;
 }
 if(['embark','disembark'].includes(msg.action)){
 const transferFleet=game.fleets?.[msg.fleet];if(!transferFleet||transferFleet.nation!==nation||transferFleet.route.length)throw Error('Choose a stationary friendly ship.');
 if(transferFleet.transfer)throw Error('Troop transfer already in progress.');if(transferFleet.navalPursuit)throw Error('Cancel naval pursuit before troop transfers.');
 if(!completingTransfer){const army=msg.action==='embark'?game.armies[msg.army]:transferFleet.cargo;const amount=msg.amount??army?.troops;if(!army||army.nation!==nation||!Number.isSafeInteger(amount)||amount<1||amount>army.troops||amount>SHIPS[transferFleet.shipType].capacity)throw Error('Invalid troop transfer quantity.');if(msg.action==='embark'&&(amount>freeBerths(transferFleet)||army.location!==transferFleet.location||army.status!=='stationed'||army.transferUntil))throw Error('Choose available troops at this port.');if(msg.action==='embark'&&permanentArmy(army)&&(permanentArmyMembers(army).length>1||amount!==army.troops))throw Error('Split the merged army explicitly before loading a component or only part of it.');if(msg.action==='disembark'&&amount!==army.troops)throw Error('Unload the entire ship.');const until=Date.now()+Math.ceil(amount/25)*(msg.action==='embark'?2:3)*DAY_SEC*1000/24;const landing=msg.action==='disembark'?authorizeLanding(transferFleet,msg):null;transferFleet.transfer={action:msg.action,army:army.id,amount,startedAt:Date.now(),until,...(landing?{landing}:{})};if(msg.action==='embark')army.transferUntil=until;dirty();return;}

 const fleet=game.fleets?.[msg.fleet];if(!fleet||fleet.nation!==nation||!SHIPS[fleet.shipType]||fleet.route.length)throw Error('Choose a stationary friendly ship.');
 if(msg.action==='embark'){const army=game.armies[msg.army];if(!army||army.nation!==nation||army.location!==fleet.location||army.status!=='stationed')throw Error('Choose an available stationed army at the same port.');const amount=msg.amount??army.troops;if(!Number.isSafeInteger(amount)||amount<1||amount>freeBerths(fleet)||amount>army.troops)throw Error('Choose a whole troop quantity within ship capacity ('+SHIPS[fleet.shipType].capacity+').');const existing=cargoUnits(fleet);if(permanentArmy(army)&&(permanentArmyMembers(army).length>1||amount!==army.troops))throw Error('Split the merged army explicitly before loading a component or only part of it.');if(amount===army.troops){if(permanentArmy(army))army.wholeMergedCargo=true;fleet.cargo=army;delete game.armies[army.id];}else{if(Object.values(game.armies).filter(e=>e.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='recruit').length+Object.values(game.fleets||{}).filter(f=>f.nation===nation).flatMap(cargoUnits).length>=100)throw Error('Army limit reached.');const day=Math.floor(game.elapsedDays);army.lastReinforceDay=day;army.lastBombardDay=day;fleet.cargo={...army,id:nation+'_'+crypto.randomBytes(8).toString('hex'),troops:amount,route:[],groupId:undefined,provinceArmyId:undefined,commander:undefined,detached:true,bombardTarget:undefined,supportTarget:undefined};army.troops-=amount;}delete fleet.cargo.transferUntil;setCargo(fleet,[...existing,fleet.cargo]);event(NAMES[nation]+' embarked '+amount+' troops.');return;}
 if(!fleet.cargo)throw Error('Transport is empty.');const authorization=revalidateLanding(fleet,msg),owner=authorization.host;
 // Same rule as a confirmed neutral land march: war starts on the actual completed invasion, not sailing or transfer preparation.
 if(authorization.mode==='neutral'){game.wars.push([nation,owner]);event('Confirmed amphibious landing: '+NAMES[nation]+' entered '+NAMES[owner]+' at '+BYID.get(fleet.location).name+'. War declared.',{military:true,province:fleet.location,nations:[nation,owner],art:'battle'});}
 if(nationWars(nation,owner)&&!allied(nation,owner)){const day=Math.floor(game.elapsedDays);const support=Object.values(game.fleets).filter(f=>f.nation===nation&&f.location===fleet.location&&!f.route.length&&(f.id===fleet.id||(fleet.fleetGroup&&f.fleetGroup===fleet.fleetGroup))&&(f.lastCoastalBombardDay??-1)<day);let fire=0;for(const f of support){const power={transport:4,frigate:10,line:20}[f.shipType]||0,cost=Math.ceil(power/4);if(!power||game.supplyShortages?.[nation]||stock(nation).iron<cost)continue;spendResources(nation,{iron:cost});f.lastCoastalBombardDay=day;fire+=Math.round(power*(f.hp??SHIPS[f.shipType].hp)/SHIPS[f.shipType].hp);}if(fire){for(const e of Object.values(game.armies))if(e.location===fleet.location&&nationWars(nation,e.nation)&&!allied(nation,e.nation)&&e.status==='stationed')e.morale=Math.max(0,e.morale-Math.min(30,fire));event(NAMES[nation]+' provided naval fire support for an amphibious landing at '+BYID.get(fleet.location).name+'.');}}const landing=cargoUnits(fleet);delete fleet.cargo;for(const army of landing){army.location=fleet.location;army.origin=null;army.route=[];delete army.pausedAt;army.status='stationed';army.arriveAt=0;army.departAt=0;delete army.detached;if(!army.wholeMergedCargo)delete army.groupId;delete army.wholeMergedCargo;delete army.provinceArmyId;delete army.mergeOnArrival;delete army.attackAuthorized;clearNeutralMarchConsent(army);delete army.bombardTarget;delete army.supportTarget;game.armies[army.id]=army;if(!(allied(nation,owner)&&!passage(nation,owner)&&!nationWars(nation,owner)))occupation(army,fleet.location);event(NAMES[nation]+' landed troops near '+BYID.get(fleet.location).name+'.',{courseNation:nation});}return;
 }
 if(msg.action==='pursue_fleet'){if(!human)throw Error('Choose your human campaign fleet.');return beginNavalPursuit(user,msg);}
 if(msg.action==='cancel_fleet_pursuit'){const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||!f.navalPursuit)throw Error('Choose your fleet with an active pursuit.');interruptNavalPursuit(f,'cancelled by commander.');updateNavalPursuits(Date.now());return;}
 if(['fleet_merge','fleet_split','fleet_group_sail'].includes(msg.action)){
 const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||f.route.length)throw Error('Choose your stationary ship.');
 const members=()=>Object.values(game.fleets).filter(e=>e.nation===nation&&(e.id===f.id||(f.fleetGroup&&e.fleetGroup===f.fleetGroup)));
 if(msg.action==='fleet_split'){const all=members();if(all.some(e=>e.transfer))throw Error('Wait until troop transfers finish.');const type=msg.shipType||f.shipType,amount=msg.amount??1;if(!SHIPS[type]||!Number.isSafeInteger(amount)||amount<1)throw Error('Choose a ship class and whole quantity.');const eligible=all.filter(x=>x.shipType===type&&!x.route.length&&!x.transfer&&x.location===f.location).sort((a,b)=>Number(b.id===f.id)-Number(a.id===f.id)||a.id.localeCompare(b.id));if(eligible.length<amount||amount>=all.length)throw Error('Choose fewer ships than the entire fleet, excluding ships transferring troops.');for(const x of all)overrideNavalPursuit(x);const detached=eligible.slice(0,amount),id=detached[0].id+'_'+crypto.randomBytes(4).toString('hex');for(const x of detached){if(amount>1)x.fleetGroup=id;else delete x.fleetGroup;x.detachedAtPort=x.location;}dirty();return;}
 if(msg.action==='fleet_merge'){const e=game.fleets?.[msg.target];if(!e||e.id===f.id||e.nation!==nation||e.location!==f.location||e.route.length)throw Error('Choose another friendly stationary ship at this port.');
 const combined=[...new Set([...members(),...Object.values(game.fleets).filter(x=>x.nation===nation&&(x.id===e.id||(e.fleetGroup&&x.fleetGroup===e.fleetGroup)))])];if(combined.some(x=>x.transfer||x.route.length||x.location!==f.location))throw Error('All fleet members must be together in port and finish troop transfers.');for(const x of combined)overrideNavalPursuit(x);const id=f.fleetGroup||f.id;for(const x of combined){x.fleetGroup=id;delete x.detachedAtPort;}return;}
 const ships=members();if(ships.some(x=>x.transfer||x.route.length||x.location!==f.location))throw Error('All fleet members must be together in port.');const route=initialNavalRoute(f.location,msg.destination,msg.waypoints);if(!route?.length)throw Error('No maritime route.');const speed=Math.min(...ships.map(x=>SHIPS[x.shipType].speed));const arrival=Date.now()+seaLegTime(f.location,route[0],speed);for(const x of ships)overrideNavalPursuit(x);for(const x of ships){x.route=[...route];x.convoySpeed=speed;x.arriveAt=arrival;}event(NAMES[nation]+' dispatched a fleet of '+ships.length+' ships.',{courseNation:nation});return;
 }
 if(msg.action==='fleet_group_attack'||msg.action==='fleet_group_retreat'){
 const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||!f.fleetGroup)throw Error('Choose your grouped fleet.');
 const ships=Object.values(game.fleets).filter(x=>x.nation===nation&&x.fleetGroup===f.fleetGroup);if(ships.some(x=>x.transfer||x.route.length||x.location!==f.location))throw Error('All ships must be together and stationary; finish troop transfers.');
 if(msg.action==='fleet_group_attack'){const e=game.fleets?.[msg.target];if(!e||e.location!==f.location||e.route.length||!nationWars(nation,e.nation)||allied(nation,e.nation))throw Error('Choose a hostile ship at this port.');for(const x of ships)overrideNavalPursuit(x);for(const x of ships)x.attackTarget=e.id;event(NAMES[nation]+' ordered a coordinated fleet attack.',{courseNation:nation});return;}
 const destination=msg.destination;if(!PORTS.has(destination)||game.provinces[destination]?.controller!==nation||blockadedPorts().includes(destination))throw Error('Choose an unblocked friendly port.');const route=seaRoute(f.location,destination);if(!route?.length)throw Error('No maritime route.');const speed=Math.min(...ships.map(x=>SHIPS[x.shipType].speed)),arrival=Date.now()+seaLegTime(f.location,route[0],speed);for(const x of ships)overrideNavalPursuit(x);for(const x of ships){delete x.attackTarget;x.route=[...route];x.convoySpeed=speed;x.arriveAt=arrival;}event(NAMES[nation]+' ordered a fleet withdrawal.',{courseNation:nation});return;
 }
 if(msg.action==='naval_attack'||msg.action==='naval_retreat'){
 const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||!SHIPS[f.shipType])throw Error('Choose your own ship.');
 if(f.route.length)throw Error('Wait until the ship reaches its next port.');
 let destination=msg.destination;
 if(msg.action==='naval_attack'){const enemy=game.fleets?.[msg.target];if(!enemy||!nationWars(nation,enemy.nation)||allied(nation,enemy.nation))throw Error('Choose a hostile ship.');
 if(enemy.location!==f.location||enemy.route.length)throw Error('Direct attack requires a stationary hostile ship at the same port. Select a visible contact to pursue.');
 overrideNavalPursuit(f);f.attackTarget=enemy.id;event(NAMES[nation]+' ordered a naval attack.',{courseNation:nation});return;}
 if(!PORTS.has(destination)||game.provinces[destination]?.controller!==nation||blockadedPorts().includes(destination))throw Error('Choose an unblocked friendly port.');
 const route=seaRoute(f.location,destination);if(!route?.length)throw Error('Choose another reachable port.');
 overrideNavalPursuit(f);delete f.attackTarget;delete f.convoySpeed;f.route=route;f.arriveAt=Date.now()+seaLegTime(f.location,route[0],SHIPS[f.shipType].speed);event(NAMES[nation]+' ordered a naval withdrawal.',{courseNation:nation});return;
 }
 if(msg.action==='escort_sail'){
 const transport=game.fleets?.[msg.fleet],escort=game.fleets?.[msg.escort];if(!transport||!escort||transport.nation!==nation||escort.nation!==nation||transport.id===escort.id||!SHIPS[transport.shipType]||!SHIPS[escort.shipType]||transport.location!==escort.location||transport.route.length||escort.route.length||transport.transfer||escort.transfer)throw Error('Choose two different stationary friendly ships at the same port; finish troop transfers.');
 const route=initialNavalRoute(transport.location,msg.destination,msg.waypoints);if(!route?.length)throw Error('No maritime route.');
 const speed=Math.min(SHIPS[transport.shipType].speed,SHIPS[escort.shipType].speed),arrival=Date.now()+seaLegTime(transport.location,route[0],speed);for(const f of [transport,escort])overrideNavalPursuit(f);const convoyId=transport.id+'_'+crypto.randomBytes(4).toString('hex');for(const f of [transport,escort]){f.fleetGroup=convoyId;delete f.attackTarget;f.route=[...route];f.convoySpeed=speed;f.arriveAt=arrival;}event(NAMES[nation]+' dispatched an escorted transport.',{courseNation:nation});return;
 }
 if(msg.action==='repair_fleet'){
 const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||!PORTS.has(f.location)||game.provinces[f.location]?.controller!==nation||blockadedPorts().includes(f.location))throw Error('Repairs require an unblocked friendly port.');
 const members=Object.values(game.fleets).filter(e=>e.nation===nation&&(e.id===f.id||(f.fleetGroup&&e.fleetGroup===f.fleetGroup)));
 if(members.some(e=>e.route.length||e.transfer||e.location!==f.location))throw Error('Wait until all ships are stationary and transfers finish.');
 const plan=members.filter(e=>Date.now()>=(e.nextRepair||0)).map(e=>[e,Math.min(30,SHIPS[e.shipType].hp-(e.hp??SHIPS[e.shipType].hp))]).filter(([e,n])=>n>0);
 if(!plan.length)throw Error('No ships ready for repair.');
 const cost=plan.reduce((n,[e,v])=>n+Math.ceil(v/3),0),timber=plan.reduce((n,[e,v])=>n+Math.ceil(v/5),0),iron=plan.reduce((n,[e,v])=>n+Math.ceil(v/10),0);
 if(game.treasury[nation]<cost||stock(nation).timber<timber||stock(nation).iron<iron)throw Error('Insufficient resources for fleet repairs.');
 for(const [e] of plan)order(user,{action:'repair_ship',fleet:e.id});return;
 }
 if(msg.action==='repair_ship'){
 const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||f.route.length||game.provinces[f.location]?.controller!==nation||!PORTS.has(f.location))throw Error('Repairs require a stationary ship at a friendly port.');
 if(blockadedPorts().includes(f.location))throw Error('Cannot repair at a blockaded port.');if(Date.now()<(f.nextRepair||0))throw Error('Repair crews are still recovering.');
 const max=SHIPS[f.shipType].hp,missing=max-(f.hp??max);if(missing<=0)throw Error('Ship already at full strength.');
 const restored=Math.min(30,missing),cost=Math.ceil(restored/3);if(game.treasury[nation]<cost)throw Error('Insufficient treasury.');
 spendResources(nation,{timber:Math.ceil(restored/5),iron:Math.ceil(restored/10)});game.treasury[nation]-=cost;f.hp=(f.hp??max)+restored;f.nextRepair=Date.now()+30000*REALTIME_SCALE;event(NAMES[nation]+' repaired a '+f.shipType+' at '+BYID.get(f.location).name+'.');return;
 }
 if(['build_ship','sail'].includes(msg.action)){
 game.fleets??={};
 if(msg.action==='build_ship'){const port=msg.province;const types={frigate:60,line:110,transport:40};if(!PORTS.has(port)||game.provinces[port]?.controller!==nation)throw Error('Choose a controlled port.');if(game.provinces[port].owner!==nation)throw Error('Ship construction requires legal ownership.');if(blockadedPorts().includes(port))throw Error('Cannot build ships at a blockaded port.');if(!Object.hasOwn(types,msg.shipType))throw Error('Unknown ship type.');const requiredLevel={transport:1,frigate:2,line:3}[msg.shipType];if((game.provinces[port].shipyard||0)<requiredLevel)throw Error('Requires a level '+requiredLevel+' shipyard.');if(Object.values(game.fleets||{}).filter(f=>f.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='ship').length>=50)throw Error('Fleet limit reached.');const cost=types[msg.shipType];if(game.treasury[nation]<cost)throw Error('Insufficient treasury.');if(game.queues.some(q=>q.province===port&&q.type==='ship'))throw Error('Naval construction busy.');spendResources(nation,msg.shipType==='line'?{timber:35,iron:20}:msg.shipType==='frigate'?{timber:20,iron:10}:{timber:15,iron:4});game.treasury[nation]-=cost;game.queues.push({nation,province:port,type:'ship',shipType:msg.shipType,finishAt:Date.now()+60000*requiredLevel*(1-0.15*Math.min(3,effectiveBuilding(game.provinces[port],'shipyard')))*REALTIME_SCALE});event(NAMES[nation]+' began ship construction.');return;}
 const fleet=game.fleets[msg.fleet];if(!fleet||fleet.nation!==nation||fleet.route.length)throw Error('Choose an available fleet.');const route=initialNavalRoute(fleet.location,msg.destination,msg.waypoints);if(!route?.length)throw Error('No maritime route.');overrideNavalPursuit(fleet);fleet.route=route;fleet.arriveAt=Date.now()+seaLegTime(fleet.location,route[0],SHIPS[fleet.shipType]?.speed||1);event(NAMES[nation]+' fleet set sail.',{courseNation:nation});return;
 }
 if(['create_coalition','invite_coalition','join_coalition','leave_coalition'].includes(msg.action)){
 game.coalitions??=[];game.coalitionOffers??=[];const current=game.coalitions.find(c=>c.members.includes(nation));
 if(msg.action==='create_coalition'){if(current)throw Error('Already in a coalition.');const name=String(msg.name||'').trim();if(!/^[A-Za-z0-9 -]{3,32}$/.test(name))throw Error('Use a coalition name of 3–32 letters, numbers or spaces.');if(game.coalitions.some(c=>c.name.toLowerCase()===name.toLowerCase()))throw Error('Name already taken.');game.coalitions.push({id:crypto.randomBytes(6).toString('hex'),name,members:[nation]});event(NAMES[nation]+' founded '+name+'.');return;}
 if(msg.action==='leave_coalition'){if(!current)throw Error('Not in a coalition.');current.members=current.members.filter(n=>n!==nation);game.coalitions=game.coalitions.filter(c=>c.members.length);game.coalitionOffers=game.coalitionOffers.filter(o=>o.from!==nation&&game.coalitions.some(c=>c.id===o.id));event(NAMES[nation]+' left '+current.name+'.');return;}
 if(msg.action==='invite_coalition'){const target=msg.target;if(!current||!nations.includes(target)||target===nation||!allied(nation,target)||current.members.length>=3||game.coalitions.some(c=>c.members.includes(target)))throw Error('Invite an eligible allied nation; maximum three members.');if(game.coalitionOffers.some(o=>o.id===current.id&&o.to===target))throw Error('Invitation already pending.');game.coalitionOffers.push({id:current.id,from:nation,to:target});event(NAMES[nation]+' issued a coalition invitation.');return;}
 const invite=game.coalitionOffers.find(o=>o.id===msg.coalition&&o.to===nation);const c=game.coalitions.find(c=>c.id===msg.coalition);if(current||!invite||!c||c.members.length>=3||!c.members.every(n=>allied(nation,n)))throw Error('Invitation unavailable; all members must be allies.');c.members.push(nation);game.coalitionOffers=game.coalitionOffers.filter(o=>o.to!==nation);event(NAMES[nation]+' joined '+c.name+'.');return;
 }
 if(['offer_alliance','accept_alliance','reject_alliance','leave_alliance'].includes(msg.action)){
 const target=msg.target;if(!nations.includes(target)||target===nation)throw Error('Choose another nation.');game.alliances??=[];game.allianceOffers??=[];
 if(msg.action==='leave_alliance'){if((game.coalitions||[]).some(c=>c.members.includes(nation)&&c.members.includes(target)))throw Error('Leave the coalition before ending this alliance.');if(!allied(nation,target))throw Error('No alliance exists.');game.alliances=game.alliances.filter(p=>!(p.includes(nation)&&p.includes(target)));adjustRelation(target,nation,-20);changeReliability(nation,-8);event(`${NAMES[nation]} ended its alliance with ${NAMES[target]}.`);return;}
 if(nationWars(nation,target)||allied(nation,target))throw Error('Alliance unavailable.');
 if(msg.action==='offer_alliance'){if(game.allianceOffers.some(o=>o.from===nation&&o.to===target))throw Error('Alliance offer pending.');game.allianceOffers.push({from:nation,to:target});event(`${NAMES[nation]} proposed an alliance to ${NAMES[target]}.`);return;}
 if(!game.allianceOffers.some(o=>o.from===target&&o.to===nation))throw Error('No incoming alliance offer.');game.allianceOffers=game.allianceOffers.filter(o=>!(o.from===target&&o.to===nation));
 if(msg.action==='accept_alliance'){game.alliances.push([nation,target]);mutualRelation(nation,target,12);game.allianceOffers=game.allianceOffers.filter(o=>!(o.from===nation&&o.to===target));event(`${NAMES[nation]} allied with ${NAMES[target]}.`);}else event(`${NAMES[nation]} rejected an alliance proposal.`);return;
 }
 if(['offer_peace','accept_peace','reject_peace','declare_war'].includes(msg.action)){
  const target=msg.target;if(!nations.includes(target)||target===nation)throw Error('Choose another nation.');
  game.peaceOffers??=[];
  if(msg.action==='declare_war'){if((game.protectorates||[]).some(p=>p.subject===nation||p.overlord===nation&&p.subject===target))throw Error('Protectorate obligations prohibit this declaration of war.');if((game.treaties||[]).some(t=>['non_aggression','passage','trade'].includes(t.type)&&[t.from,t.to].includes(nation)&&[t.from,t.to].includes(target)))throw Error('End active treaties before declaring war.');game.treaties=(game.treaties||[]).filter(t=>!(t.type==='trade'&&[t.from,t.to].includes(nation)&&[t.from,t.to].includes(target)));if(allied(nation,target))throw Error('End the alliance before declaring war.');game.allianceOffers=(game.allianceOffers||[]).filter(o=>!([nation,target].includes(o.from)&&[nation,target].includes(o.to)));if(nationWars(nation,target))throw Error('Already at war.');game.wars.push([nation,target]);for(const p of game.protectorates||[]){if(p.overlord!==nation||p.subject===target||game.eliminated.includes(p.subject)||nationWars(p.subject,target))continue;if(allied(p.subject,target)||protectedTreaty(p.subject,target))continue;game.wars.push([p.subject,target]);event(NAMES[p.subject]+' joined the war in allegiance to '+NAMES[nation]+'.');}mutualRelation(nation,target,-35);changeReliability(nation,-4);event(`War declared: ${NAMES[nation]} and ${NAMES[target]}.`);return;}
  if(!nationWars(nation,target))throw Error('These nations are not at war.');
  if(msg.action==='offer_peace'){game.peaceOffers??=[];if(game.peaceOffers.some(o=>o.from===nation&&o.to===target))throw Error('Peace offer already pending.');const cede=msg.cede??[];if(!Array.isArray(cede)||new Set(cede).size!==cede.length||cede.some(id=>game.provinces[id]?.owner!==target||game.provinces[id]?.controller!==nation))throw Error('Select only occupied provinces legally owned by the opposing nation.');const surrender=msg.surrender??[];if(!Array.isArray(surrender)||new Set(surrender).size!==surrender.length||surrender.some(id=>game.provinces[id]?.owner!==nation||game.provinces[id]?.controller!==target))throw Error('Invalid offered territorial concessions.');const reparations=msg.reparations??{};if(!reparations||typeof reparations!=='object'||Array.isArray(reparations)||Object.entries(reparations).some(([k,v])=>!['treasury',...RESOURCES].includes(k)||!Number.isSafeInteger(v)||v<0||v>100000))throw Error('Invalid reparations.');const protectorate=msg.protectorate===true;if(protectorate&&((game.protectorates||[]).some(p=>[nation,target].includes(p.subject)||p.overlord===target)))throw Error('Existing protectorate relationships prevent this treaty.');const dmz=msg.dmz??[];if(!Array.isArray(dmz)||new Set(dmz).size!==dmz.length||dmz.some(id=>game.provinces[id]?.owner!==target||cede.includes(id)))throw Error('Invalid demilitarized territories.');game.peaceOffers.push({from:nation,to:target,cede,surrender,reparations,protectorate,dmz,at:Date.now()});event(`${NAMES[nation]} offered peace to ${NAMES[target]}.`);return;}
  const offer=game.peaceOffers.find(o=>o.from===target&&o.to===nation);if(!offer)throw Error('No incoming peace offer.');if(msg.action==='accept_peace'&&(offer.cede||[]).some(id=>game.provinces[id]?.owner!==nation||game.provinces[id]?.controller!==target))throw Error('Territorial terms are no longer valid; reject and renegotiate.');if(msg.action==='accept_peace'&&(offer.surrender||[]).some(id=>game.provinces[id]?.owner!==target||game.provinces[id]?.controller!==nation))throw Error('Offered concessions are no longer valid.');
  if(msg.action==='accept_peace'){if((offer.dmz||[]).some(id=>game.provinces[id]?.owner!==nation||(offer.cede||[]).includes(id)))throw Error('Demilitarization terms no longer valid.');if(offer.protectorate&&(game.protectorates||[]).some(p=>[nation,target].includes(p.subject)||p.overlord===nation))throw Error('Protectorate terms no longer valid.');for(const [k,v] of Object.entries(offer.reparations||{})){if((k==='treasury'?game.treasury[nation]:stock(nation)[k])<v)throw Error('Cannot afford treaty reparations.');}}game.peaceOffers=game.peaceOffers.filter(o=>!(o.from===target&&o.to===nation));
  if(msg.action==='accept_peace'){for(const [k,v] of Object.entries(offer.reparations||{})){if(k==='treasury'){game.treasury[nation]-=v;game.treasury[target]+=v;}else{stock(nation)[k]-=v;stock(target)[k]+=v;}if(v)event(NAMES[nation]+' paid '+v+' '+k+' to '+NAMES[target]+' in peace reparations.');}for(const id of offer.surrender||[]){game.provinces[id].owner=nation;event(NAMES[target]+' ceded '+BYID.get(id).name+' to '+NAMES[nation]+' under the peace treaty.');}for(const id of offer.cede||[]){const p=game.provinces[id];p.owner=target;event(NAMES[nation]+' ceded '+BYID.get(id).name+' to '+NAMES[target]+' under the peace treaty.',{art:'parliament'});}for(const p of Object.values(game.provinces)){if(p.owner===nation&&p.controller===target||p.owner===target&&p.controller===nation)p.controller=p.owner;}game.wars=game.wars.filter(w=>!(w.includes(nation)&&w.includes(target)));rememberAiPeace(nation,target);game.peaceOffers=game.peaceOffers.filter(o=>!(o.from===nation&&o.to===target));for(const army of Object.values(game.armies)){if(![nation,target].includes(army.nation)||army.status!=='marching')continue;const other=army.nation===nation?target:nation;if(army.route.some(id=>game.provinces[id]?.controller===other)){army.route=[];delete army.pausedAt;army.arriveAt=0;army.departAt=0;army.origin=null;army.status='stationed';}}for(const id of offer.dmz||[]){game.demilitarized??=[];game.demilitarized=game.demilitarized.filter(z=>z.province!==id);game.demilitarized.push({province:id,nation,beneficiary:target,endsDay:game.elapsedDays+90});game.queues=game.queues.filter(q=>q.province!==id||q.nation!==nation||!recruitmentCenterMilitaryJob(q));event(BYID.get(id).name+' designated a demilitarized territory for 90 days.');}if(offer.protectorate){game.protectorates??=[];game.protectorates.push({subject:nation,overlord:target,tribute:.15});event(NAMES[nation]+' became a protectorate of '+NAMES[target]+'.');}withdrawExpiredPassage();mutualRelation(nation,target,15);changeReliability(nation,2);changeReliability(target,2);event(`Peace agreed between ${NAMES[nation]} and ${NAMES[target]}.`);}
  else event(`${NAMES[nation]} rejected a peace offer from ${NAMES[target]}.`);return;
 }
 if(msg.action==='battle_auto_artillery'){const b=game.battles?.[msg.province];if(!b||!battlePartyInfo(b).nations.includes(nation)||!Object.values(game.armies).some(a=>a.nation===nation&&a.location===b.province&&a.status==='engaged'))throw Error('No battle under your command.');b.autoArtillery||={};b.autoArtillery[nation]=msg.enabled===true;dirty();return;}
 if(msg.action==='battle_formation'){const b=game.battles?.[msg.province];if(!b||!battlePartyInfo(b).nations.includes(nation)||!Object.values(game.armies).some(a=>a.nation===nation&&a.location===b.province&&a.status==='engaged'))throw Error('No battle under your command.');if(!['automatic','line','column','square','defensive','flanking'].includes(msg.formation))throw Error('Invalid formation.');b.formations||={};b.formations[nation]=msg.formation;dirty();return;}
 if(msg.action==='retreat_road_battle'){
  const e=game.roadEngagements?.[msg.engagement];if(!e||!e.nations.includes(nation))throw Error('No road battle under your command.');
  const participants=[...new Set([...e.units,...(e.reinforcements||[])])].map(id=>game.armies[id]).filter(Boolean);
  const withdrawing=participants.filter(u=>u.nation===nation&&u.route?.length&&!u.fieldRetreat);if(!withdrawing.length)throw Error('No formations available to withdraw.');
  const now=Date.now();
  for(const u of withdrawing){const progress=Math.max(0,Math.min(1,armyPosition(u,now)?.progress||0)),from=u.location,to=u.route[0],duration=Math.max(1,u.arriveAt-u.departAt)*(u.forcedPace?PACE_SPEED:1);delete u.forcedPace;u.morale=Math.max(0,u.morale-10);u.troops=Math.max(1,u.troops-Math.floor(u.troops*.05));delete u.pausedAt;if(!permanentArmy(u))delete u.groupId;delete u.attackAuthorized;clearNeutralMarchConsent(u);clearTargetPursuit(u);delete u.mergeOnArrival;if(progress>0){u.location=to;u.route=[from];u.departAt=now-(1-progress)*duration;u.arriveAt=now+progress*duration;u.origin=to;u.status='marching';u.fieldRetreat=true;}else{u.route=[];u.arriveAt=0;u.departAt=0;u.origin=null;u.status='routed';}}
  for(const u of participants.filter(u=>u.nation!==nation)){if(u.pausedAt){const delta=now-u.pausedAt;u.arriveAt+=delta;u.departAt+=delta;delete u.pausedAt;}}
  delete game.roadEngagements[msg.engagement];event(NAMES[nation]+' voluntarily withdrew from a road battle.',{report:'battle',nations:[...(e.nations||[nation])]});dirty();return;
 }
 if(msg.action==='retreat_battle'){const b=game.battles?.[msg.province];if(!b)throw Error('No active battle.');const units=Object.values(game.armies).filter(a=>a.nation===nation&&a.location===b.province&&a.status==='engaged');if(!units.length)throw Error('No engaged formations under your command.');const before=battlePartyInfo(b);for(const a of units){a.morale=Math.max(0,a.morale-10);retreat(a,b.province);}const remaining=battleEngagedUnits(b),after=battlePartyInfo(b,remaining);if(before.compatible&&battleCanContinue(b,remaining,after))chooseBattlePrimary(b,after);else b.endsDay=game.elapsedDays;dirty();return;}
 if(msg.action==='attack_formation'){
  if(human)return beginFormationAttack(user,msg);
  // Only an internal AI-planner identity can use the same ordinary at-war
  // pursuit validation. Browser orders cannot supply this server identity.
  if(user.aiPlanner!==true||humanControlsNation(nation)||msg.mode!=='existing')throw Error('Choose a human campaign nation.');
  const plan=validateFormationAttack(user,msg);
  if(plan.route.length>1)throw Error('AI tactical contact pursuit is limited to one adjacent junction.');
  beginFormationAttack(user,msg);
  if(plan.a.targetPursuit){plan.a.targetPursuit.remaining=1;plan.a.aiPlannerRoute=true;dirty();}
  return;
 }
 if(msg.action==='attack_formation_group'){if(!human)throw Error('Choose a human campaign nation.');return beginFormationGroupAttack(user,msg);}
 if(msg.action==='engage_army'){const a=game.armies[msg.army],b=game.armies[msg.target];if(!a||a.nation!==nation||a.status!=='stationed'||!b||!nationWars(nation,b.nation)||!formationAtProvince(b,a.location))throw Error('Select a hostile army in the same province.');const host=game.provinces[a.location]?.controller;if(human&&host&&host!==nation&&!passage(nation,host)&&!nationWars(nation,host))throw Error('This province is neutral. Request passage or declare war deliberately before engaging here.');if(permanentArmy(a))engagePermanentAtProvince(a);else occupation(a,a.location);dirty();return;}
 if(msg.action==='march_sync'){const selected=Array.isArray(msg.armies)?[...new Set(msg.armies)]:[],ids=human?expandPermanentArmyIds(selected):selected,units=ids.map(id=>game.armies[id]),to=msg.destination,owner=game.provinces[to]?.controller;if(ids.length<2||ids.length>100||!owner||!nationWars(nation,owner)||protectedTreaty(nation,owner)||allied(nation,owner)||units.some(a=>!a||a.nation!==nation||a.status!=='stationed'||!landTravelEdge(a.location,to)))throw Error('Select stationary friendly armies adjacent to an enemy province at war.');const now=Date.now();for(const a of units){if(!permanentArmy(a))delete a.groupId;delete a.bombardTarget;delete a.supportTarget;a.route=[to];clearNeutralMarchConsent(a);a.attackAuthorized=true;if(!human&&user.aiPlanner===true)a.aiPlannerRoute=true;else delete a.aiPlannerRoute;a.mergeOnArrival=false;startLeg(a,now);}const arrival=Math.max(...units.map(a=>a.arriveAt));for(const a of units){const duration=a.arriveAt-a.departAt;a.departAt=arrival-duration;a.arriveAt=arrival;}dirty();return;}
 if(msg.action==='march_province_army'){
 const lead=game.armies[msg.army];
 if(!lead||lead.nation!==nation||lead.status!=='stationed')throw Error('Select a stationary friendly army.');
 const assignments=provinceArmyAssignments(game.armies,true),group=assignments.get(lead.id);
 const ids=group?[...assignments].filter(([id,key])=>key===group&&game.armies[id].nation===nation).map(([id])=>id):[lead.id];
 if(ids.length===1)return order(user,{...msg,action:'march',army:lead.id});
 return order(user,{...msg,action:'march_group',armies:ids});
 }
 if(msg.action==='march_group'){const selected=Array.isArray(msg.armies)?[...new Set(msg.armies)]:[],ids=human?expandPermanentArmyIds(selected):selected;const units=ids.map(id=>game.armies[id]);if(ids.length<2||ids.length>100||units.some(a=>!a||a.nation!==nation||a.status!=='stationed'||a.location!==units[0]?.location))throw Error('Select stationary friendly formations at one province.');const lead=units[0],combined=!!lead.groupId&&units.every(a=>a.combinedArmy===true&&a.groupId===lead.groupId),permanentIds=new Map(units.filter(permanentArmy).map(a=>[a.id,a.groupId]));if(human&&units.some(a=>a.transferUntil>Date.now()))throw Error('Wait until troop transfers finish.');order(user,{...msg,action:'march',army:lead.id,mergeOnArrival:false},true);const now=lead.departAt,route=[...lead.route],consent=lead.neutralWarLegs?.map(l=>({...l})),consented=lead.consentedRoute?[...lead.consentedRoute]:null;const groupId=crypto.randomUUID();for(const a of units){delete a.forcedPace;delete a.detached;a.groupId=permanentIds.get(a.id)||groupId;if(combined||permanentIds.has(a.id))a.combinedArmy=true;else delete a.combinedArmy;a.route=[...route];clearNeutralMarchConsent(a);if(consent?.length&&consented){a.neutralWarLegs=consent.map(l=>({...l}));a.consentedRoute=[...consented];}a.attackAuthorized=msg.attack===true;if(!human&&user.aiPlanner===true)a.aiPlannerRoute=true;else delete a.aiPlannerRoute;a.mergeOnArrival=msg.mergeOnArrival===true;delete a.bombardTarget;delete a.supportTarget;}for(const a of units)startLeg(a,now);dirty();return;}
 // Append a destination without replacing the active physical leg or exposing another nation's course.
 if(msg.action==='append_course'){
  if(!human||!!msg.army===!!msg.fleet)throw Error('Choose one of your moving formations.');
  const sea=!!msg.fleet,lead=sea?game.fleets?.[msg.fleet]:game.armies[msg.army],now=Date.now(),to=msg.destination;
  if(!lead||lead.nation!==nation||!Array.isArray(lead.route)||!lead.route.length||msg.origin!==lead.location||!sameMarchRoute(msg.prefix,lead.route))throw Error('The route changed. Select your formation again.');
  const prefix=[...lead.route],end=prefix.at(-1);
  if(to===end||typeof to!=='string'||!BYID.has(to))throw Error('Choose a different destination.');
  const members=sea?fleetPursuitMembers(lead):Object.values(game.armies).filter(a=>a.nation===nation&&(a.id===lead.id||lead.groupId&&a.groupId===lead.groupId));
  if(members.some(a=>a.location!==lead.location||!sameMarchRoute(a.route,prefix)||!!a.pausedAt!==!!lead.pausedAt||!Number.isFinite(a.arriveAt)||(a.pausedAt||now)>=a.arriveAt))throw Error('Formation members must share the active course. Select again after the next junction.');
  let tail;
  if(sea){
   if(members.some(a=>!SHIPS[a.shipType]||a.transfer||a.navalPursuit||a.attackTarget||a.arriveAt!==lead.arriveAt||a.pausedAt!==lead.pausedAt)||!PORTS.has(to))throw Error('Finish transfers or engagements and select a marked port.');
   let at=lead.location;for(const id of prefix){if(!PORTS.has(id)||!SEA_LANES.some(pair=>pair.includes(at)&&pair.includes(id)))throw Error('Current sea course changed.');at=id;}
   tail=seaRoute(end,to);
  }else{
   if(members.some(a=>a.status!=='marching'||a.shipType||a.troops<=0||a.fieldRetreat||a.routedWithdrawal||a.targetPursuit||a.battleJoin||a.allyDefenseSupport||a.bombardTarget||a.supportTarget||a.transferUntil>now)||Object.values(game.roadEngagements||{}).some(e=>e.endsAt>now&&members.some(a=>e.units.includes(a.id)||(e.reinforcements||[]).includes(a.id))))throw Error('Finish the battle, retreat, pursuit or transfer before adding a destination.');
   const friendly=id=>{const owner=game.provinces[id]?.controller;return !!owner&&(owner===nation||passage(nation,owner));},atWar=id=>{const owner=game.provinces[id]?.controller;return !!owner&&nationWars(nation,owner)&&!allied(nation,owner)&&!protectedTreaty(nation,owner);};
   for(const a of members){let at=a.location;const consent=sameMarchRoute(a.consentedRoute,prefix);for(const id of prefix){const neutral=consent&&(a.neutralWarLegs||[]).some(l=>l.province===id&&l.owner===game.provinces[id]?.controller)&&!allied(nation,game.provinces[id]?.controller)&&!protectedTreaty(nation,game.provinces[id]?.controller);if(!landTravelEdge(at,id)||!friendly(id)&&!atWar(id)&&!neutral)throw Error('Current route or passage changed. Review the original order first.');at=id;}}
   tail=shortestRoute(end,to,friendly)||(msg.attack===true?shortestRoute(end,to,id=>friendly(id)||atWar(id)):null);
   if(!tail?.length)throw Error('No permitted appended land route. Arrange passage or declare war before adding this destination.');
  }
  if(!tail?.length||prefix.length+tail.length>24)throw Error('Choose a connected destination within 24 remaining route legs.');
  if(!sameMarchRoute(msg.tail,tail))throw Error('The proposed next route changed. Review it again.');
  for(const a of members){const consent=!sea&&sameMarchRoute(a.consentedRoute,prefix);a.route=[...prefix,...tail];if(consent)a.consentedRoute=[...a.route];}
  event(NAMES[nation]+' added a destination to an existing '+(sea?'sea course':'land march')+'.',{courseNation:nation});dirty();return;
 }
 if(msg.action==='naval_recall'){const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||!f.route?.length)throw Error('Select your moving ship.');const visited=physicallyVisitedJunction(f);if(visited!==f.location&&visited!==f.route[0])throw Error('Select a valid visited port.');const stopped=!!f.pausedAt;order(user,{action:'naval_redirect',fleet:f.id,destination:visited,direction:visited===f.location?'reverse':'forward'});if(stopped)order(user,{action:'resume_movement',fleet:f.id});return;}
 if(msg.action==='naval_redirect'){
  const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||!f.route?.length||!PORTS.has(msg.destination))throw Error('Select your moving ship and a destination port.');
  const members=fleetPursuitMembers(f),first=f.route[0],now=Date.now();
  if(members.some(x=>x.transfer||!x.route?.length||x.location!==f.location||x.route[0]!==first||x.arriveAt!==f.arriveAt||x.pausedAt!==f.pausedAt))throw Error('Fleet members must share the current sea leg and finish transfers.');
  if(!SEA_LANES.some(pair=>pair.includes(f.location)&&pair.includes(first)))throw Error('Current maritime leg is unavailable.');
  if(!['forward','reverse'].includes(msg.direction))throw Error('Review the route direction again.');
  const reverse=msg.direction==='reverse',junction=reverse?f.location:first,tail=seaRoute(junction,msg.destination);
  if(!tail)throw Error('No maritime route from the selected junction.');
  const plans=members.map(x=>{const time=x.pausedAt||now,duration=seaLegTime(x.location,first,x.convoySpeed||SHIPS[x.shipType].speed);if(time>=x.arriveAt)throw Error('Fleet reached its next port; select the new course again.');const fraction=Math.max(0,Math.min(1,1-(x.arriveAt-time)/duration));return {x,arriveAt:reverse?time+fraction*duration:x.arriveAt,location:reverse?first:x.location};});
  for(const {x} of plans){overrideNavalPursuit(x);delete x.attackTarget;}
  for(const {x,location,arriveAt} of plans){if(reverse)x.courseOrigin??=x.location;x.location=location;x.arriveAt=arriveAt;x.route=[junction,...tail];if(msg.startMovement===true&&x.pausedAt){const delta=now-x.pausedAt;x.arriveAt+=delta;if(x.departAt)x.departAt+=delta;delete x.pausedAt;}}
  event(NAMES[nation]+' changed fleet course toward '+BYID.get(msg.destination).name+'.',{courseNation:nation});dirty();return;
 }
 if(msg.action==='redirect'||msg.action==='halt_group'){
  const lead=game.armies[msg.army];if(!lead||lead.nation!==nation||lead.status!=='marching'||!lead.route?.length)throw Error('Select a marching friendly army.');
  const units=permanentArmy(lead)?requirePermanentCourse(lead):msg.group===true||msg.action==='halt_group'?Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='marching'&&(a.id===lead.id||(lead.groupId&&a.groupId===lead.groupId))):[lead];
  const friendly=id=>game.provinces[id]?.controller===nation||passage(nation,game.provinces[id]?.controller),now=Date.now();
  if(msg.action==='redirect'&&(units.some(a=>a.fieldRetreat||a.transferUntil>now)||Object.values(game.roadEngagements||{}).some(e=>e.endsAt>now&&units.some(a=>e.units.includes(a.id)||(e.reinforcements||[]).includes(a.id)))))throw Error('Formation is engaged in a road battle or completing a retreat or transfer.');
  if(msg.action==='redirect'&&msg.direction!==undefined&&!['forward','reverse'].includes(msg.direction))throw Error('Review the route direction again.');
  const plans=units.map(a=>{const next=a.route[0];if(!next)throw Error('Formation has no active route.');if(msg.action==='halt_group')return {route:[next]};const reverse=msg.direction==='reverse',junction=reverse?a.location:next;
   const allowed=id=>friendly(id)||msg.attack===true&&nationWars(nation,game.provinces[id]?.controller)&&!protectedTreaty(nation,game.provinces[id]?.controller)&&!allied(nation,game.provinces[id]?.controller);if(!allowed(junction)||!allowed(msg.destination))throw Error('Redirect requires permitted territory or existing war; arrange passage or declare war before selecting a hostile destination.');
   if(!landTravelEdge(a.location,next))throw Error('Current road is unavailable.');
   const tail=shortestRoute(junction,msg.destination,friendly)||(msg.attack===true?shortestRoute(junction,msg.destination,allowed):null);if(!tail||tail.length>23)throw Error(!shortestRoute(junction,msg.destination)?landRouteFailure(junction,msg.destination):'No permitted redirect route.');
   const time=a.pausedAt||now;if(time>=a.arriveAt)throw Error('Formation reached its next province; select the new route again.');
   const fraction=Math.max(0,Math.min(1,(time-a.departAt)/Math.max(1,a.arriveAt-a.departAt))),reverseDuration=marchLegMs(a,next,a.location);
   return {route:[junction,...tail],...(reverse?{location:next,departAt:time-(1-fraction)*reverseDuration,arriveAt:time+fraction*reverseDuration}: {})};});
  units.forEach((a,i)=>{const p=plans[i];if(msg.action==='halt_group'&&permanentArmy(a)){delete a.battleJoin;delete a.allyDefenseSupport;}if(msg.action==='halt_group'&&a.targetPursuit)a.targetPursuit.interrupted=true;else clearTargetPursuit(a);if(msg.action==='halt_group'&&sameMarchRoute(a.consentedRoute,a.route)){a.consentedRoute=[p.route[0]];a.neutralWarLegs=(a.neutralWarLegs||[]).filter(l=>l.province===p.route[0]);}else clearNeutralMarchConsent(a);a.route=p.route;a.mergeOnArrival=false;if(msg.action==='redirect'){delete a.attackAuthorized;if(msg.attack===true&&p.route.some(id=>!friendly(id)))a.attackAuthorized=true;delete a.aiPlannerRoute;delete a.bombardTarget;delete a.supportTarget;if(p.location){a.courseOrigin??=a.location;a.location=p.location;a.origin=p.location;a.departAt=p.departAt;a.arriveAt=p.arriveAt;}if(msg.group!==true&&!permanentArmy(a))delete a.groupId;if(msg.startMovement===true&&a.pausedAt){const delta=now-a.pausedAt;a.arriveAt+=delta;if(a.departAt)a.departAt+=delta;delete a.pausedAt;}}});
  event(NAMES[nation]+(msg.action==='redirect'?' redirected marching formations toward '+BYID.get(msg.destination).name: ' ordered grouped formations to halt at their next provinces')+'.',{courseNation:nation});dirty();return;
 }
 if(msg.action==='join_allied_battle'){
  const a=game.armies[msg.army],b=game.battles?.[msg.province];if(!(human||user.aiPlanner===true&&!humanControlsNation(nation))||!a||a.nation!==nation||a.status!=='stationed'||a.troops<=0||!b||!formationVisibility(nation).has(b.province))throw Error('Select your stationary army and a visible allied battle.');
  const role=compatibleBattleRole(b,nation),info=battlePartyInfo(b),friends=role==='attacker'?info.attackers:info.defenders;if(!role||!friends.some(n=>allied(nation,n)&&!nationWars(nation,n)))throw Error('Arrange passage if needed and declare war deliberately against all opposing nations before joining an ally.');
  if(a.location===b.province){if(permanentArmy(a))engagePermanentAtProvince(a);else occupation(a,b.province);dirty();return;}
  const plan=human?humanLandMarchPlan(nation,a.location,b.province,true):{route:aiScopedLandRoute(nation,a.location,b.province,role==='attacker'),neutralLegs:[]};if(!plan.route?.length||plan.neutralLegs.length)throw Error('No lawful route to this allied battle without a new war.');
  order(user,{action:'march',army:a.id,destination:b.province,attack:human||role==='attacker'});b.joinId??=crypto.randomBytes(8).toString('hex');for(const v of permanentArmyMembers(a))if(v.location===a.location&&sameMarchRoute(v.route,a.route))v.battleJoin={province:b.province,id:b.joinId,role};dirty();return;
 }
 if(msg.action==='march'||msg.action==='march_fastest_domestic'||msg.action==='recall'||msg.action==='halt'){
  const army=game.armies[msg.army],to=msg.destination;
  if(!army||army.nation!==nation)throw Error('That army is not yours.');
  if(human&&permanentArmy(army)&&permanentArmyMembers(army).length>1&&!internalGroupLead){
   if(msg.action==='halt')return order(user,{...msg,action:'halt_group'});
   if(msg.action==='march_fastest_domestic')throw Error('Use the ordinary route command for your entire merged army.');
   if(msg.action==='march')return order(user,{...msg,action:'march_group',armies:permanentArmyMembers(army).map(a=>a.id)});
  }
  if(msg.action==='halt'){delete army.battleJoin;delete army.allyDefenseSupport;if(army.status!=='marching'||!army.route?.length)throw Error('Army is not marching.');if(army.targetPursuit)army.targetPursuit.interrupted=true;if(sameMarchRoute(army.consentedRoute,army.route)){army.consentedRoute=army.route.slice(0,1);army.neutralWarLegs=(army.neutralWarLegs||[]).filter(l=>l.province===army.route[0]);}else clearNeutralMarchConsent(army);army.route=army.route.slice(0,1);army.mergeOnArrival=false;event(NAMES[nation]+' ordered an army to halt at '+BYID.get(army.route[0]).name+'.',{courseNation:nation});dirty();return;}
   if(msg.action==='recall'){if(army.status!=='marching'||!army.route?.length)throw Error('Army is not marching.');const visited=physicallyVisitedJunction(army);if(visited!==army.location&&visited!==army.route[0])throw Error('Select a valid visited province.');const stopped=!!army.pausedAt;order(user,{action:'redirect',army:army.id,destination:visited,direction:visited===army.location?'reverse':'forward'});if(stopped)order(user,{action:'resume_movement',army:army.id});return;}
  if(army.status!=='stationed')throw Error('Wait until the army arrives before changing orders.');
  if(typeof to!=='string'||!BYID.has(to)||!game.provinces[to])throw Error('Select a valid destination province.');
  if(army.shipType)throw Error('Use naval movement orders for ships.');
  const friendly=id=>game.provinces[id]?.controller===nation||passage(nation,game.provinces[id]?.controller);let route,neutralLegs=[];
  if(msg.action==='march_fastest_domestic'&&!human)throw Error('Fastest domestic movement requires a human campaign nation.');
  if(human){const plan=msg.action==='march_fastest_domestic'?validatedFastestDomesticMarch(nation,army,to,msg):humanLandMarchPlan(nation,army.location,to,msg.attack===true,msg.waypoints);route=plan.route;neutralLegs=plan.neutralLegs;if(!route?.length)throw Error(plan.reason||'No permitted land route.');const consent=msg.warConsent;if(neutralLegs.length||consent!==undefined){if(!consent||!sameMarchRoute(consent.route,route)||!Array.isArray(consent.legs)||consent.legs.length>route.length||consent.legs.some(l=>!l||!route.includes(l.province)||game.provinces[l.province]?.controller!==l.owner)||!neutralLegs.every(l=>consent.legs.some(c=>c.province===l.province&&c.owner===l.owner)))throw Error(neutralLegs.length?'Explicit war confirmation required for '+[...new Set(neutralLegs.map(l=>NAMES[l.owner]||l.owner))].join(', ')+'. Review the route again.':'Route changed. Review your order again.');}}
  else if(user.aiPlanner===true){route=aiScopedLandRoute(nation,army.location,to,msg.attack===true,msg.waypoints);}
  else{const ownDestination=friendly(to);route=shortestRoute(army.location,to,friendly)||(!ownDestination&&msg.attack?shortestRoute(army.location,to,id=>friendly(id)||(!allied(nation,game.provinces[id]?.controller)&&!protectedTreaty(nation,game.provinces[id]?.controller))):null);if(msg.waypoints!==undefined){if(!Array.isArray(msg.waypoints)||msg.waypoints.length>8||msg.waypoints.some(id=>typeof id!=='string'||!BYID.has(id))||!BYID.has(to))throw Error('Invalid waypoints.');route=[];let from=army.location;const allowed=id=>friendly(id)||(msg.attack===true&&!allied(nation,game.provinces[id]?.controller)&&!protectedTreaty(nation,game.provinces[id]?.controller));for(const dest of [...msg.waypoints,to]){if(dest===from)continue;const segment=shortestRoute(from,dest,friendly)||(msg.attack===true?shortestRoute(from,dest,allowed):null);if(!segment?.length)throw Error('No permitted route through waypoint.');route.push(...segment);from=dest;}}
  }if(!route||!route.length)throw Error(!shortestRoute(army.location,to)?landRouteFailure(army.location,to):'No permitted land route to destination. Friendly marches must remain in your territory; attacks cannot cross allied territory.');
  if(route.length>24)throw Error('Route exceeds 24 provinces.');
  if(route.some(id=>!friendly(id)&&allied(nation,game.provinces[id]?.controller)))throw Error('Route crosses allied territory; choose another destination.');
  const hostileLegs=route.filter(id=>!friendly(id));
  if(hostileLegs.length&&msg.attack!==true)throw Error('This route crosses hostile territory; confirm an attack order.');
  if(hostileLegs.some(id=>protectedTreaty(nation,game.provinces[id]?.controller)))throw Error('Route crosses territory protected by a treaty.');
  clearTargetPursuit(army);delete army.forcedPace;delete army.detached;if(!permanentArmy(army))delete army.groupId;delete army.bombardTarget;delete army.supportTarget;army.mergeOnArrival=msg.mergeOnArrival===true;army.attackAuthorized=msg.attack===true;army.route=route;if(!human&&user.aiPlanner===true)army.aiPlannerRoute=true;else delete army.aiPlannerRoute;clearNeutralMarchConsent(army);if(human&&neutralLegs.length){army.neutralWarLegs=neutralLegs.map(l=>({...l}));army.consentedRoute=[...route];}startLeg(army,Date.now());event(`${NAMES[nation]} issued a march to ${BYID.get(to).name} (${travelTime(army.location,route)} s estimated).`,{courseNation:nation});return;
 }
 if(msg.action==='repair_building'){const p=game.provinces[msg.province],b=msg.building;if(!p||p.controller!==nation||!['fort','industry','foundry','stables','barracks','farm','mine','lumbermill','tradingpost','roads','shipyard','recruitmentCenter'].includes(b)||!p[b])throw Error('Choose an existing controlled building.');const damage=100-(p.condition?.[b]??100);if(damage<=0)throw Error('Building is undamaged.');if(game.queues.some(q=>q.province===msg.province&&['building','fort','industry','repair'].includes(q.type)))throw Error('Infrastructure queue busy.');const cost=Math.ceil(damage/4);if(game.treasury[nation]<cost)throw Error('Insufficient treasury.');spendResources(nation,{timber:Math.ceil(damage/10),iron:Math.ceil(damage/15)});game.treasury[nation]-=cost;game.queues.push({nation,province:msg.province,type:'repair',building:b,finishAt:Date.now()+Math.max(1000,damage*400*REALTIME_SCALE)});dirty();return;}
 if(msg.action==='upgrade_building'){const p=game.provinces[msg.province],b=msg.building;if(!p||p.controller!==nation||!['foundry','stables','barracks','farm','mine','lumbermill','tradingpost','roads','shipyard'].includes(b))throw Error('Invalid building or province.');if(p.owner!==nation)throw Error('Permanent construction requires legal ownership.');if(b==='shipyard'&&!PORTS.has(msg.province))throw Error('Shipyards require a port.');const required={farm:'food',mine:'iron',lumbermill:'timber'}[b];if(required&&BYID.get(msg.province)?.resource!==required)throw Error('Building requires a matching provincial resource.');const level=p[b]||0;if(level>=3)throw Error('Maximum building level reached.');if(game.queues.some(q=>q.province===msg.province&&['building','fort','industry','repair'].includes(q.type)))throw Error('Infrastructure construction busy.');const cost=30+level*15;if(game.treasury[nation]<cost)throw Error('Insufficient treasury.');spendResources(nation,{timber:10+level*5,iron:8+level*4});game.treasury[nation]-=cost;game.queues.push({nation,province:msg.province,type:'building',building:b,finishAt:Date.now()+(32000+level*12000)*REALTIME_SCALE});dirty();return;}
 if(msg.action==='build'||msg.action==='recruit'||msg.action==='fortify'){
  const p=game.provinces[msg.province];if(!p||p.controller!==nation)throw Error('Only controlled provinces can produce for your nation.');if(p.owner!==nation&&msg.action!=='fortify')throw Error('Recruitment and permanent construction require legal ownership.');
  const unitType=msg.unitType||'infantry';if(['recruit','fortify'].includes(msg.action)&&(game.demilitarized||[]).some(z=>z.province===msg.province&&z.nation===nation&&z.endsDay>game.elapsedDays))throw Error('Military production prohibited by demilitarization treaty.');if(msg.action==='recruit'&&Object.values(game.armies).filter(a=>a.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='recruit').length+Object.values(game.fleets||{}).filter(f=>f.nation===nation).flatMap(cargoUnits).length>=100)throw Error('Army limit reached.');if(msg.action==='recruit'&&!Object.hasOwn(UNIT_TYPES,unitType))throw Error('Unknown unit type.');if(msg.action==='fortify'&&(p.fort||0)>=3)throw Error('Maximum fortification level reached.');if(msg.action==='build'&&(p.industry||0)>=3)throw Error('Maximum workshop level reached.');const unitLevel=msg.unitLevel??1;if(msg.action==='recruit'&&(!Number.isInteger(unitLevel)||unitLevel<1||unitLevel>3))throw Error('Invalid military level.');const facility={infantry:'barracks',cavalry:'stables',artillery:'foundry'}[unitType];if(msg.action==='recruit'&&(p[facility]||0)<unitLevel)throw Error('Requires '+facility+' level '+unitLevel);const tierStats=unitStats({unitType,unitLevel});const cost=msg.action==='fortify'?45:msg.action==='build'?35:tierStats.cost;if(game.treasury[nation]<cost)throw Error(`Need ${cost} treasury.`);
  if(game.queues.some(q=>q.province===msg.province&&(msg.action==='recruit'?q.type==='recruit':['building','fort','industry','repair'].includes(q.type))))throw Error('This production queue is already running.');
  spendResources(nation,msg.action==='build'?{timber:12,iron:5}:msg.action==='fortify'?{timber:10,iron:12}:unitType==='artillery'?{iron:16,food:6}:unitType==='cavalry'?{iron:6,food:12}:{iron:4,food:6});game.treasury[nation]-=cost;game.queues.push({nation,province:msg.province,type:msg.action==='fortify'?'fort':msg.action==='build'?'industry':'recruit',unitType:msg.action==='recruit'?unitType:undefined,unitLevel:msg.action==='recruit'?unitLevel:undefined,finishAt:Date.now()+(msg.action==='fortify'?45000:msg.action==='build'?32000:tierStats.time/(NATIONAL_TRAITS[nation]?.recruitment||1)*(1-0.15*Math.min(3,effectiveBuilding(p,facility))))*REALTIME_SCALE});event(`${NAMES[nation]} started ${msg.action==='fortify'?'fortifications':msg.action==='build'?'a workshop':'recruitment'} at ${BYID.get(msg.province).name}.`);return;
 }
 throw Error('Unknown order.');
}
const server=http.createServer(async(req,res)=>{
 let url;try{url=new URL(req.url,'http://local.invalid')}catch(e){respond(res,400,{error:'Bad URL'});return}
 const p=url.pathname,token=req.headers.authorization?.replace(/^Bearer\s+/i,'')||url.searchParams.get('token')||'';
 if(req.method==='GET'&&p==='/health'){respond(res,200,{ok:true,revision:game.revision,players:Object.keys(game.players).length,persistence:{mode:REDIS_URL?'remote':'local',remoteSynced:REDIS_URL?remoteRevision===game.revision:null}});return}
 if(req.method==='GET'&&p==='/api/world'){const exact=url.searchParams.get('version')===WORLD_VERSION,gzip=acceptsGzip(req),etag='"'+WORLD_VERSION+(gzip?'-gzip':'')+'"',cache=exact?'public,max-age=31536000,immutable':'no-store';if(exact&&req.headers['if-none-match']===etag){res.writeHead(304,{'cache-control':cache,etag,vary:'Accept-Encoding'});res.end();return;}const body=gzip?WORLD_GZIP:WORLD_DOCUMENT;res.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':cache,etag,vary:'Accept-Encoding','content-length':Buffer.byteLength(body),...(gzip?{'content-encoding':'gzip'}:{}),'x-content-type-options':'nosniff'});res.end(body);return;}
 if(req.method==='GET'&&p==='/api/state'){respond(res,200,stateView(token));return}
 if(req.method==='GET'&&p==='/api/events'){
  res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache, no-transform','connection':'keep-alive','x-accel-buffering':'no'});
  res.write('retry: 2200\n\n');const client={res,token,compact:url.searchParams.get('delta')==='1'};listeners.add(client);
  req.on('close',()=>listeners.delete(client));sendStateFrame(client,JSON.stringify(stateView(token)));return;
 }
 if(req.method==='POST'&&p==='/api/quit'){
  try{const msg=await readBody(req);if(msg.confirm!==true)throw Error('Confirm leaving the campaign.');const seat=humanCampaignSeat(game.players,token);if(!seat)throw Error('No active campaign seat.');
   delete game.players[token];for(const e of Object.values(game.autoRecruit?.[seat.nation]||{}))e.enabled=false;event(NAMES[seat.nation]+' returned to AI control.');
   if(!Object.keys(game.players).length){const revision=game.revision;game=fresh();game.revision=revision+1;lastTick=Date.now();saveDirty=true;ensureStartingCommanders();}
   save();respond(res,200,{ok:true,reset:!Object.keys(game.players).length});}
  catch(e){respond(res,400,{error:e.message})}return;
 }
 if(req.method==='POST'&&p==='/api/join'){
  try{const msg=await readBody(req);const selected=String(msg.nation||'');const name=String(msg.name||'Commander').trim().slice(0,24);
   if(!nations.includes(selected))throw Error('Unknown nation.');
   if(!isPlayableNation(selected))throw Error('This minor polity is AI-only and cannot be claimed by a human.');
   // A random client-held retry proof handles an interrupted join response. Only its hash is stored.
   // It never authorizes a different nation, and no name-based claim recovery is permitted.
   const proof=msg.joinProof;
   if(proof!=null&&(typeof proof!=='string'||!/^[0-9a-f]{64}$/.test(proof)))throw Error('Invalid saved join proof.');
   const proofHash=proof?crypto.createHash('sha256').update(proof,'utf8').digest('hex'):null;
   if(proofHash){const existing=Object.entries(game.players).find(([,seat])=>seat.joinProofHash===proofHash);if(existing){const [id,seat]=existing;if(seat.nation!==selected)throw Error('Saved join belongs to a different nation.');respond(res,200,{token:id,nation:seat.nation,recovered:true,state:stateView(id)});return;}}
   if(Object.values(game.players).some(x=>x.nation===selected))throw Error('Nation already claimed; return to your original campaign browser or choose an unclaimed nation.');
   const id=crypto.randomBytes(20).toString('hex');game.players[id]={nation:selected,name:name||'Commander',joinedAt:Date.now(),...(proofHash?{joinProofHash:proofHash}:{})};pruneCommercialParcels();event(`${name} took command of ${NAMES[selected]}.`);respond(res,200,{token:id,nation:selected,state:stateView(id)});save();}
  catch(e){respond(res,400,{error:e.message})}return;
 }
 if(req.method==='POST'&&p==='/api/order'){
  try{const body=await readBody(req);const result=order(humanCampaignSeat(game.players,token),body);respond(res,200,{ok:true,revision:game.revision,result});save()}
  catch(e){respond(res,400,{error:e.message})}return;
 }
 // Host the local-play preview separately; never expose repository files or campaign saves.
 if(req.method==='GET'){
  const root=path.resolve(__dirname,'..');
  const asset=p==='/playable-preview/'||p==='/playable-preview/index.html'?'playable-preview/index.html':
   /^(?:\/terrain-v94\/map-lod\.js|\/terrain-v94\/overview\.webp|\/terrain-v94\/tiles\/[0-3]-[0-2]\.webp|\/terrain-grid\/brenner-campaign-link\.js|\/historical-data\/world_1783_simplified\.geojson)$/.test(p)?p.slice(1):null;
  if(p==='/playable-preview'){res.writeHead(302,{location:'/playable-preview/'});res.end();return}
  if(asset){
   const file=path.join(root,asset);
   const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.geojson':'application/geo+json'};
   try{const data=fs.readFileSync(file);res.writeHead(200,{'content-type':types[path.extname(file)],'cache-control':'no-cache','x-content-type-options':'nosniff'});res.end(data)}
   catch(e){respond(res,404,{error:'Preview asset unavailable'})}return;
  }
 }
 if(['GET','HEAD'].includes(req.method)&&/^\/assets\/flags\/(?:PR|AT|RU|ES|OT|PL|PT|IT|MA|MT|SA|CH|RG|DK)\.webp$|^\/assets\/flags\/credits\.html$/.test(p)){
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1)));res.writeHead(200,{'content-type':p.endsWith('.webp')?'image/webp':'text/html; charset=utf-8','content-length':data.length,'cache-control':'no-cache','x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data)}catch(e){respond(res,404,{error:'Historical flag asset unavailable'})}return;
 }
 if(req.method==='GET'&&/^\/assets\/naval\/(transport|frigate|line)\.webp$/.test(p)){
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+crypto.createHash('sha256').update(data).digest('hex')+'"',cache='no-cache';if(req.headers['if-none-match']===etag){res.writeHead(304,{'cache-control':cache,etag});res.end();return;}res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':cache,etag,'x-content-type-options':'nosniff'});res.end(data)}catch(e){respond(res,404,{error:'Naval asset unavailable'})}return;
 }
 if(['GET','HEAD'].includes(req.method)&&['/assets/history/ruler_dk.webp','/assets/history/dk_wilhelm_von_huth.webp','/assets/history/ruler_sa.webp','/assets/history/ruler_mt.webp','/assets/history/sa_victor_emmanuel.webp','/assets/history/sa_carlo_felice.webp','/assets/history/ruler_ma.webp','/assets/history/ch_niklaus_friedrich_von_steiger.webp','/assets/history/rg_rudjer_boscovich.webp','/assets/history/ruler_nl.webp','/assets/history/zoutman.webp','/assets/history/ruler_sw.webp','/assets/history/ehrensvard.webp','/assets/history/ruler_pt.webp','/assets/history/forbes.webp'].includes(p)){
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+crypto.createHash('sha256').update(data).digest('hex')+'"',cache='public,max-age=3600';if(req.headers['if-none-match']===etag){res.writeHead(304,{'cache-control':cache,etag});res.end();return;}res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':cache,etag,'x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data)}catch(e){respond(res,404,{error:'Historical portrait unavailable'})}return;
 }
 // Immutable versioned Gazette thumbnails are intentionally loaded only by news cards.
 if(['GET','HEAD'].includes(req.method)&&/^\/assets\/gazette\/(?:war|occupation|peace|commerce|naval|court)-v1\.webp$/.test(p)){
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+crypto.createHash('sha256').update(data).digest('hex')+'"',cache='public,max-age=31536000,immutable';if(req.headers['if-none-match']===etag){res.writeHead(304,{'cache-control':cache,etag});res.end();return;}res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':cache,etag,'x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data)}catch(e){respond(res,404,{error:'Gazette illustration unavailable'})}return;
 }
 if(['GET','HEAD'].includes(req.method)&&p.startsWith('/assets/portraits/')){
  const atlas=p.slice('/assets/portraits/'.length);
  if(!portraitAtlasNames.has(atlas)){respond(res,404,{error:'Portrait asset unavailable'});return;}
  try{
   const data=Buffer.from(fs.readFileSync(path.join(__dirname,'portrait-transfer',atlas.replace(/\.webp$/,'.b64')),'utf8').trim(),'base64');
   const etag='"'+crypto.createHash('sha256').update(data).digest('hex')+'"';
   const headers={'content-type':'image/webp','content-length':data.length,'cache-control':'no-cache','etag':etag,'x-content-type-options':'nosniff'};
   if(req.headers['if-none-match']===etag){res.writeHead(304,{'etag':etag,'cache-control':'no-cache'});res.end();return;}
   res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:data);
  }catch(e){respond(res,404,{error:'Portrait asset unavailable'})}return;
 }
 // Content-versioned original canopy tiles are fetched only by detailed atlas rendering.
 if(['GET','HEAD'].includes(req.method)&&p.startsWith('/assets/map/woodland-canopy-')){
  const canopy={"/assets/map/woodland-canopy-2-0-1780.webp":"afb71162ba032c3bac0a2e8ff532da4b0c104b40c54530da539d0fbe2f48311d","/assets/map/woodland-canopy-3-0-1780.webp":"802eb8bfadb91663a68275670ad98c6f1fa82607905c675e4a78928ae6092d59","/assets/map/woodland-canopy-4-0-1780.webp":"f40907bfc3cfcd71b11cd01d28225e6c82ec385b9fe8c817e8ab5c5aed379084","/assets/map/woodland-canopy-5-0-1780.webp":"e734c209cc2c20366da50200a40f9acaa988c131fd2d48e5e4914cc247bef872","/assets/map/woodland-canopy-1-1-1780.webp":"6a6c33a20581fcefe2d06691df31d1c2e5ca838f5d53b1a76b51a6d31b0aa63f","/assets/map/woodland-canopy-2-1-1780.webp":"76b8e6fe4432c69ea3227070cb3ba2ab1efd7b25c874eeb09f1d5fa95e3e3663","/assets/map/woodland-canopy-3-1-1780.webp":"ec4e43406cff61b2970a4b99b9e861a411cb42dfd0f3cc27b7f1970dc0be5a8d","/assets/map/woodland-canopy-4-1-1780.webp":"cddec8a647ddd63aee83e6d46c690d5cf06ac88afcfb91fee5f0e33a27a91aa9","/assets/map/woodland-canopy-5-1-1780.webp":"d9da1622d6fd7bb47b54b8b41961f245928f3b2a6ad5aeb92241bdf7aa090b8e","/assets/map/woodland-canopy-1-2-1780.webp":"fbf2b6b08fa107cded064d89a76463e419d7489c01f260b85ff530eb33e44ecf","/assets/map/woodland-canopy-2-2-1780.webp":"75562ab9b0eda9ca17993c2426de929aa42237628fe33a1cae9c4617360a2ed9","/assets/map/woodland-canopy-3-2-1780.webp":"0f57e98c13d9314fa478923b5ced965f6d7e5d42802add8ebccbbd50397676b7","/assets/map/woodland-canopy-4-2-1780.webp":"402161572501c8fc97a425bbd1e66e57aeb0f5d8ef4d0fee5ef95a8509f40322","/assets/map/woodland-canopy-5-2-1780.webp":"4d766e0aae8da1db12c805e908e452b001ebc1e163652e17e41916831f97f2a8","/assets/map/woodland-canopy-3-3-1780.webp":"60cb5aeb7a1b0c44a0e4d306c43c0fd8b22ac7ab44ee2406eb03ad773aa6f8f0","/assets/map/woodland-canopy-4-3-1780.webp":"3dc855f2c1ed2c45aa5ab4941f6443dd19fa1eb4666f9894100209bff5522ec2","/assets/map/woodland-canopy-5-3-1780.webp":"ea7e989d6828479e09b9386fbcf0bda3de60837a5bdb77b275715e5e8479f030","/assets/map/woodland-canopy-5-4-1780.webp":"3677adeb61fc9f87b09d8a3454280879e5014ba98dc3c572e8921aa4837bcff6"};
  const digest=canopy[p];if(!digest){respond(res,404,{error:'Map canopy unavailable'});return;}
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+digest+'"',cache=url.searchParams.get('v')===digest?'public,max-age=31536000,immutable':'no-cache';if(req.headers['if-none-match']===etag){res.writeHead(304,{'etag':etag,'cache-control':cache});res.end();return;}
   res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':cache,etag,'x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);
  }catch(e){respond(res,404,{error:'Map canopy unavailable'})}return;
 }
 // Content-versioned pictorial grove tiles are fetched only by detailed atlas rendering.
 if(['GET','HEAD'].includes(req.method)&&p.startsWith('/assets/map/woodland-groves-')){
  const canopy={"/assets/map/woodland-groves-2-0-1780.webp":"9abe02ab662ba5429d197277db2c5a6dde11ceb6e35e9b77b78d0c6087443a21","/assets/map/woodland-groves-3-0-1780.webp":"1d91a2b5862ad8c475b682fff20cc1108fd4e9c43dd33af3f82a5dba2b5ae4db","/assets/map/woodland-groves-4-0-1780.webp":"f509807c428885578c1cf97de964d81c90d4d73f2a75f01c9c4e6de7f9601cf2","/assets/map/woodland-groves-5-0-1780.webp":"53ea3d42609459a87965834d67cb01fb3fb88d5332aa8fd3b0fc01198c4db87c","/assets/map/woodland-groves-2-1-1780.webp":"4528baceaa858a5cc81fac750ed8630ddca0b7d4ad7cedd6278e662d3c71917d","/assets/map/woodland-groves-3-1-1780.webp":"05ff819bf4680159a2ab8df6ac921770b100a595f3a25e81decded40b07c6fba","/assets/map/woodland-groves-4-1-1780.webp":"2f4ce2da7a7b96c752a9c740f529b0c5864b71a1199bf1b584813bf2ae550ede","/assets/map/woodland-groves-5-1-1780.webp":"e6c332dc63ea0a07bba87ef0f7a5798892ac105e25da50633b4faf39a77214fc","/assets/map/woodland-groves-2-2-1780.webp":"168c677ca7c9ca488277fe1fe407ed1a33d12632bda20fd412f8d860ef6e89c8","/assets/map/woodland-groves-3-2-1780.webp":"bbba72ac2bf0db39d528a9c6387ddb2961e0d5d12035d119c4903f09b1987df1","/assets/map/woodland-groves-4-2-1780.webp":"7b58af3546cb4c27e098634cbc1d5dc43152d7b9bb2cfe7bf0202bfb7a738562","/assets/map/woodland-groves-5-2-1780.webp":"bcbd0d4fd6d54dc374980e7f62b160c4cbab7b69be08c2f429b32d3be0b3f78a","/assets/map/woodland-groves-3-3-1780.webp":"5b5bf5089c11926b24978b7526eafa13962fdfce3e102a414f0c7e9e251683ad","/assets/map/woodland-groves-4-3-1780.webp":"342b2c0690c9cdfc6d5e2b6d59b811bb3ed4a514b44c775b44ed4194eba15d54","/assets/map/woodland-groves-5-3-1780.webp":"834206bd3d838f4ffb9bbf64872f3591a64ca04599fbd3cc4e4341ecdf0541da","/assets/map/woodland-groves-5-4-1780.webp":"85dcce2c2be5edfe56ed24f4d5d2efb34a2320b8282362f8c936d3a8effbb610"};
  const digest=canopy[p];if(!digest){respond(res,404,{error:'Map grove unavailable'});return;}
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+digest+'"',cache=url.searchParams.get('v')===digest?'public,max-age=31536000,immutable':'no-cache';if(req.headers['if-none-match']===etag){res.writeHead(304,{'etag':etag,'cache-control':cache});res.end();return;}
   res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':cache,etag,'x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);
  }catch(e){respond(res,404,{error:'Map grove unavailable'})}return;
 }
 // Combined Channel-coast dry-mask Cassini illustration, separately versioned.
 if(['GET','HEAD'].includes(req.method)&&p==='/assets/map/period-baked-western-cassini-channel-landscape-1780.webp'){
  const digest='6fc5150be8094c276ee9a68ad88349b5a113df907fbbbcc038f79f90032820e4';
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+digest+'"',cache=url.searchParams.get('v')===digest.slice(0,16)?'public,max-age=31536000,immutable':'no-cache';if(req.headers['if-none-match']===etag){res.writeHead(304,{'etag':etag,'cache-control':cache});res.end();return;}
   res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':cache,etag,'x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);
  }catch(e){respond(res,404,{error:'Combined landscape unavailable'})}return;
 }
 // Cassini-survey-informed alternative western landscape ornament.
 if(['GET','HEAD'].includes(req.method)&&p==='/assets/map/period-baked-western-cassini-landscape-1780.webp'){
  const digest='ec9c54ee7ffe4c89bf06cfc5023c31a0f4f1518d3862a1598268c66f4b3043a0';
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+digest+'"',cache=url.searchParams.get('v')===digest.slice(0,16)?'public,max-age=31536000,immutable':'no-cache';if(req.headers['if-none-match']===etag){res.writeHead(304,{'etag':etag,'cache-control':cache});res.end();return;}
   res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':cache,etag,'x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);
  }catch(e){respond(res,404,{error:'Cassini landscape unavailable'})}return;
 }
 // Additional western landscape ornament. Content-versioned and locally served.
 if(['GET','HEAD'].includes(req.method)&&p==='/assets/map/period-baked-western-landscape-1780.webp'){
  const digest='defdd06255db272b74410dfac9bd4d90474f96818c16ba1a938d07abff8d2cbf';
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+digest+'"',cache=url.searchParams.get('v')===digest.slice(0,16)?'public,max-age=31536000,immutable':'no-cache';if(req.headers['if-none-match']===etag){res.writeHead(304,{'etag':etag,'cache-control':cache});res.end();return;}
   res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':cache,etag,'x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);
  }catch(e){respond(res,404,{error:'Western landscape unavailable'})}return;
 }
 // Historical Brandenburg woodland: independent source-derived, content-versioned graphic.
 if(['GET','HEAD'].includes(req.method)&&p==='/assets/map/period-baked-brandenburg-woodland-1780.webp'){
  const digest='616087dd8c1372adb48a4a5068b292d3f88402a2949d1078a51768340792c257';
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+digest+'"',cache=url.searchParams.get('v')===digest.slice(0,16)?'public,max-age=31536000,immutable':'no-cache';if(req.headers['if-none-match']===etag){res.writeHead(304,{'etag':etag,'cache-control':cache});res.end();return;}
   res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':cache,etag,'x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);
  }catch(e){respond(res,404,{error:'Historical woodland unavailable'})}return;
 }
 // Content-versioned baked period atlas pigments are fetched only by detailed atlas rendering.
 if(['GET','HEAD'].includes(req.method)&&p.startsWith('/assets/map/period-baked-')){
  const canopy={"/assets/map/period-baked-atlas-relief-1780.webp":"d23b96334f989a49ca237f25952070ee5296ebf5521773976a52545a886b155d","/assets/map/period-baked-north-scandinavia-context.webp":"ce5e0e57dc3ab0bb120df92e3984195c491b8944f9580cd0050e345736e7c109","/assets/map/period-baked-scotland-relief-pilot.webp":"7a0cec51e67cc54e6dcc41a7f8cfbcc6e5975e1b7fab0a0ca2abb09161178f22","/assets/map/period-baked-iceland-relief-1780.webp":"5a50638288d3090f1bbec34301f25025ad49f0937945772edf0120f69c51b0db","/assets/map/period-baked-faroe-relief-1780.webp":"f051c0542c317a3be71af6330a8264924b8902e36b17c2bbaa9b25856757189c","/assets/map/period-baked-iberian-continuous-west-1780.webp":"11c13ce5b91f0092709d18db1ed30f068daf2c377920a1b05de302bd28e5d032","/assets/map/period-baked-alpine-corridor-relief-1780.webp":"d43772d0cf2add5acd279f1f12e1fb11de6de81fc917c7d417b89aa9071ffbdd","/assets/map/period-baked-bohemian-moravian-highlands-1780.webp":"ca7eb2681fed392d952c64415eb0c26e24339bf1cbd5cd4e7b059f8c1441fd63","/assets/map/period-baked-carpathian-danube-relief-1780.webp":"5441e5b2cbdbf10116c5e6ab5749ef6e2aa6b432662ca5a15b8e9a0b76552185","/assets/map/period-baked-maghreb-atlas-relief-1780.webp":"e83a86723dff1a731a9f2b14de77b5bdefa54143e94c615f451ccffd6e76b4d0","/assets/map/period-baked-iberian-continuous-central-1780.webp":"7368a8abd2bbc25191bd50de9d6e7a697694e8cafd2def7eacc034e8c7031ba2","/assets/map/period-baked-nordic-baltic-relief-11-1780.webp":"3d0bcc4fc88860c6919a921b54572ab418fd8d6811a6bb243674daf279d01d0c","/assets/map/period-baked-nordic-baltic-relief-12-1780.webp":"16d1961aacd4d7c43d21c8465fd0f29f0c1f49582c384afa16d7a7c0fe7839ac","/assets/map/period-baked-nordic-baltic-relief-13-1780.webp":"7656aa2e982cae33e34ff6fe04d002eb01c1292a99b85f73f33704b6aa527ffa","/assets/map/period-baked-nordic-baltic-relief-21-1780.webp":"2bcdc313b16f352c962bab4e84e15a11adddde9e916f231462bef526cd9c6cc9","/assets/map/period-baked-nordic-baltic-relief-22-1780.webp":"4361f1b9f1d0bfff696c90aed723f66b4b559c8da2bb02a5e806f08e8795bee7","/assets/map/period-baked-nordic-baltic-relief-23-1780.webp":"95c33e34653af66b5068a3900aa186d3147be71522129f0bf40337bc6e084913","/assets/map/period-baked-western-europe-relief-11-1780.webp":"5f526ba542abf4a3a9e7625c7edf6b143ecdfeb5088bae5988ade0b7309ae116","/assets/map/period-baked-western-europe-relief-12-1780.webp":"76059f43afa2a1d5ed25400b2964d3c4183f8b1861c62701ec17a514c96cead1","/assets/map/period-baked-western-europe-relief-13-1780.webp":"0db4cad073d8cbe76c3799be16605d459f94ac45ebc268dc32f8af0d279bd5dc","/assets/map/period-baked-western-europe-relief-21-1780.webp":"97be02c84829264d268e61bad1c99be88432f7df96e4919ef671dabffe1f141d","/assets/map/period-baked-western-europe-relief-22-1780.webp":"ee4b702361aba296ad8b380b4fdcfed5e741e72b1f32c8da0d71ed286e794488","/assets/map/period-baked-western-europe-relief-23-1780.webp":"cb691cf6c4db8f4ae36b4189a55ce282000155b79c7850aadf2be1ccf2cf9bef","/assets/map/period-baked-central-eastern-relief-northwest-russia-1780.webp":"6c648dbfdb4ac1bcbc49d3c65b4bedac548002bd85ec138c7389a21576e047e8","/assets/map/period-baked-central-eastern-relief-northeast-russia-1780.webp":"298da81cb53eb106de2dcc6e231128c37ec7601fb1f4d0a64b6941d54f08e36d","/assets/map/period-baked-central-eastern-relief-upper-volga-1780.webp":"d1befb9df4a032cfaad4f1b129d7357edcd2b665ec73800133280ba658fd5546","/assets/map/period-baked-central-eastern-relief-east-russia-1780.webp":"9383f7d7393825b7beffae68f2c4ef0d7c6237bc6424bfb96e780a3416ce392f","/assets/map/period-baked-central-eastern-relief-north-germany-1780.webp":"fea4f3fa52e78b9f443a2e37e1857284f40cacc7d93b249f63c240d743cbfe9c","/assets/map/period-baked-central-eastern-relief-north-poland-1780.webp":"78a8925965270baa34546d64d2520da756a8653943637a93e46539febc02d9e2","/assets/map/period-baked-central-eastern-relief-central-germany-1780.webp":"9bdee5b46c4a7780a126c3eda909976b0eed6599d93e93982ea704c9df2ea9c8","/assets/map/period-baked-central-eastern-relief-southern-poland-1780.webp":"57a839965d8b4b92adba4b7e418424d4147d25209f948fe44ab487b60a652da1","/assets/map/period-baked-central-eastern-relief-western-ukraine-1780.webp":"23d242bd8e4b8182f12bf7b3c5ea4d2cdd38a69521ec1ddf650df613d98556fc","/assets/map/period-baked-central-eastern-relief-eastern-ukraine-1780.webp":"a9a494563f7c8756170a3b29a9a511313c4ffb1a025b86ee183226665ded36b7","/assets/map/period-baked-central-eastern-relief-italy-1780.webp":"bc7e59febe5c8b1d03e15f0ab3bf02f77b5c19abdb2fe4a3340ee952a6191876","/assets/map/period-baked-central-eastern-relief-upper-adriatic-1780.webp":"c4ddd3f8ad6870f99e7089d8a671042a0ad43f1fad066bb375341cba19600b0d","/assets/map/period-baked-central-eastern-relief-balkans-1780.webp":"28fe62a127daef01577fdd92add2f99f0239ff0222c0ff71867c5edea3bc1d0b","/assets/map/period-baked-central-eastern-relief-greece-1780.webp":"9377b10101139951bffb2dea9c45e8cf1313c85e456f670ab5a0262f044edaba","/assets/map/period-baked-central-eastern-relief-southern-adriatic-1780.webp":"2bd48af6a523ebc524810d6cba7e7a140b5d64c2e79c3bf58e12ea14a0e982b5","/assets/map/period-baked-central-eastern-relief-western-anatolia-1780.webp":"0bc161522c6b8ed8cfb3feced848cb30a7211b985a8d703ab9d057db712dde6f","/assets/map/period-baked-central-eastern-relief-eastern-anatolia-1780.webp":"2b0741d902e0a44dd63ec90fb7762ebcd4f53cdf8c131a7890269affb68faa6a","/assets/map/period-baked-central-eastern-relief-southwestern-europe-1780.webp":"e1528fff00ef8c20d9fd551580838c2e7b7fd67e8cc926034a816b6cf8776985","/assets/map/period-baked-donegal-relief-gap-1780.webp":"b0c2afdd4232518a460c4a0975405fd5302991ab9d2b9c6fae6a37506ab2d7d8","/assets/map/period-baked-eastern-britain-relief-gap-1780.webp":"3c79feb40bcf65069a6ea70c04642964f8f7fca928eccc9fcf19e5df21d47c82","/assets/map/period-baked-woodland-groves-2-0-1780.webp":"192212e4e93e0a19dcc3e49b60d8168bb2fc6f76d35e0c86c4726686fc8ad745","/assets/map/period-baked-woodland-groves-3-0-1780.webp":"56af01b8f1205c17274b31df23061b5914cc3a87a695845601ad5689d0547cdf","/assets/map/period-baked-woodland-groves-4-0-1780.webp":"5ea945dec32a6b8784742f060968ff83c363f2336f2d5fb4ce334f70b14f48c6","/assets/map/period-baked-woodland-groves-5-0-1780.webp":"06799892c313b0c80d02de467342cb8178e132517d5dd550ebd0431ee6f1ed3f","/assets/map/period-baked-woodland-groves-2-1-1780.webp":"0b8174482b1e8ab024d52403d5becba3b1e941afc66ae28ea7498f45cbab0fd8","/assets/map/period-baked-woodland-groves-3-1-1780.webp":"acffd355121bcb332415ee824cb8a47fcd4da46fc538f7b821e161951cd900a1","/assets/map/period-baked-woodland-groves-4-1-1780.webp":"55c51b3bdb58d7ee006b9e6ebb13fb0070e8cdb915ab3674595f98f93e4308a5","/assets/map/period-baked-woodland-groves-5-1-1780.webp":"395f83d1019929bf2718f4907a87de2ee9f1040ed866a8a2e1b44ded3cc4fd0c","/assets/map/period-baked-woodland-groves-2-2-1780.webp":"5bc5ca468dc66f141bbbcf47effb26e015b8f506272afdf30545857666022657","/assets/map/period-baked-woodland-groves-3-2-1780.webp":"80ddcb891931ed7063e643bd95c719c51047c182086f2cf4763dad28100d22bd","/assets/map/period-baked-woodland-groves-4-2-1780.webp":"748ada69d03a652b3fa3b2a27f0171f8356840dc31496ac64eec2d82fd76fefe","/assets/map/period-baked-woodland-groves-5-2-1780.webp":"5a6d13c91a0d72d28c9b9983d30ed804c451a982067b68f27e97348237d5978e","/assets/map/period-baked-woodland-groves-3-3-1780.webp":"16b73e6c9fe391bbfb8d380239f99a9c0a8b36079bda3f1f2b2d60f7a2401bba","/assets/map/period-baked-woodland-groves-4-3-1780.webp":"ed68a53de6f19207ee0010ba9cf36d2bcda81937b7961eb758422bb7cb04b5ea","/assets/map/period-baked-woodland-groves-5-3-1780.webp":"eb314dbdef633816551ffe5b6fe4c7dc67c743f88e3ee8c8b2c0d1515ecf7fec","/assets/map/period-baked-woodland-groves-5-4-1780.webp":"ba7853ea4b43fa03d5c1a7ff17c46ab484cd0f7a31724e57028e7f9d7062c6bf"};
  const digest=canopy[p];if(!digest){respond(res,404,{error:'Map period art unavailable'});return;}
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+digest+'"',cache=url.searchParams.get('v')===digest.slice(0,16)?'public,max-age=31536000,immutable':'no-cache';if(req.headers['if-none-match']===etag){res.writeHead(304,{'etag':etag,'cache-control':cache});res.end();return;}
   res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':cache,etag,'x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);
  }catch(e){respond(res,404,{error:'Map period art unavailable'})}return;
 }
 if(['GET','HEAD'].includes(req.method)&&['/assets/map/atlas-relief-1780.webp','/assets/map/scotland-relief-pilot.webp','/assets/map/douro-upland-relief-1780.webp','/assets/map/alpine-corridor-relief-1780.webp','/assets/map/bohemian-moravian-highlands-1780.webp','/assets/map/carpathian-danube-relief-1780.webp','/assets/map/maghreb-atlas-relief-1780.webp','/assets/map/iberian-central-uplands-1780.webp','/assets/map/iberian-continuous-west-1780.webp','/assets/map/iberian-continuous-central-1780.webp','/assets/map/donegal-relief-gap-1780.webp','/assets/map/eastern-britain-relief-gap-1780.webp','/assets/map/nordic-baltic-relief-11-1780.webp','/assets/map/nordic-baltic-relief-12-1780.webp','/assets/map/nordic-baltic-relief-13-1780.webp','/assets/map/nordic-baltic-relief-21-1780.webp','/assets/map/nordic-baltic-relief-22-1780.webp','/assets/map/nordic-baltic-relief-23-1780.webp','/assets/map/western-europe-relief-11-1780.webp','/assets/map/western-europe-relief-12-1780.webp','/assets/map/western-europe-relief-13-1780.webp','/assets/map/western-europe-relief-21-1780.webp','/assets/map/western-europe-relief-22-1780.webp','/assets/map/western-europe-relief-23-1780.webp','/assets/map/central-eastern-relief-northwest-russia-1780.webp','/assets/map/central-eastern-relief-northeast-russia-1780.webp','/assets/map/central-eastern-relief-upper-volga-1780.webp','/assets/map/central-eastern-relief-east-russia-1780.webp','/assets/map/central-eastern-relief-north-germany-1780.webp','/assets/map/central-eastern-relief-north-poland-1780.webp','/assets/map/central-eastern-relief-central-germany-1780.webp','/assets/map/central-eastern-relief-southern-poland-1780.webp','/assets/map/central-eastern-relief-western-ukraine-1780.webp','/assets/map/central-eastern-relief-eastern-ukraine-1780.webp','/assets/map/central-eastern-relief-italy-1780.webp','/assets/map/central-eastern-relief-upper-adriatic-1780.webp','/assets/map/central-eastern-relief-balkans-1780.webp','/assets/map/central-eastern-relief-greece-1780.webp','/assets/map/central-eastern-relief-southern-adriatic-1780.webp','/assets/map/central-eastern-relief-western-anatolia-1780.webp','/assets/map/central-eastern-relief-eastern-anatolia-1780.webp','/assets/map/central-eastern-relief-southwestern-europe-1780.webp','/assets/map/north-scandinavia-context.webp','/assets/map/iceland-relief-1780.webp','/assets/map/faroe-relief-1780.webp'].includes(p)){
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1)));const etag='\"'+crypto.createHash('sha256').update(data).digest('hex')+'\"';if(req.headers['if-none-match']===etag){res.writeHead(304,{'etag':etag,'cache-control':'public,max-age=3600'});res.end();return;}res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':'public,max-age=3600','etag':etag,'x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);}catch(e){respond(res,404,{error:'Map relief unavailable'})}return;
 }
 if(['GET','HEAD'].includes(req.method)&&/^\/assets\/land\/fallback\/(?:infantry|cavalry|artillery|(?:infantry|cavalry)-(?:PR|FR|GB|AT|RU|ES|OT))\.webp$/.test(p)){
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+crypto.createHash('sha256').update(data).digest('hex')+'"';if(req.headers['if-none-match']===etag){res.writeHead(304,{'cache-control':'public,max-age=3600',etag});res.end();return;}res.writeHead(200,{'content-type':'image/webp','content-length':data.length,'cache-control':'public,max-age=3600',etag,'x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);}catch{respond(res,404,{error:'Land formation artwork unavailable'});}return;
 }
 if(req.method==='GET'&&['/assets/land/land-units-atlas.webp','/assets/land/land-units-atlas.json','/assets/land/land-units-DK.webp','/assets/land/land-units-SA.webp','/assets/land/land-units-CH.webp','/assets/land/land-units-MA.webp','/assets/land/land-units-MT.webp','/assets/land/land-units-RG.webp'].includes(p)){
  try{const data=fs.readFileSync(path.join(__dirname,'public',p.slice(1))),etag='"'+crypto.createHash('sha256').update(data).digest('hex')+'"',cache='no-cache';if(req.headers['if-none-match']===etag){res.writeHead(304,{'cache-control':cache,etag});res.end();return;}res.writeHead(200,{'content-type':p.endsWith('.webp')?'image/webp':'application/json; charset=utf-8','content-length':data.length,'cache-control':cache,etag,'x-content-type-options':'nosniff'});res.end(data)}catch(e){respond(res,404,{error:'Land atlas unavailable'})}return;
 }
 if(req.method==='GET'&&['/','/index.html'].includes(p)){
  // This is public availability as of this HTML response, never an authenticated state or credential.
  const active=Object.fromEntries(Object.entries(NAMES).filter(([n])=>!game.eliminated?.includes(n))),playable=Object.fromEntries(playableNations.filter(n=>Object.hasOwn(active,n)).map(n=>[n,NAMES[n]]));
  const roster={revision:game.revision,date:dateLabel(),worldVersion:WORLD_VERSION,nations:active,playableNations:playable,aiOnlyNations:WORLD.aiOnlyNations,colors:COLORS,players:Object.values(game.players).map(({nation})=>({nation}))};
  const safe=JSON.stringify(roster).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  const file=GAME_HTML_TEMPLATE.replace('<script type="application/json" id="publicLobbyBootstrap">{}</script>','<script type="application/json" id="publicLobbyBootstrap">'+safe+'</script>');
  const gzip=acceptsGzip(req),body=gzip?gzipSync(file,{level:1}):file;res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store',vary:'Accept-Encoding','content-length':Buffer.byteLength(body),...(gzip?{'content-encoding':'gzip'}:{}),'x-content-type-options':'nosniff'});res.end(body);return;
 }
 respond(res,404,{error:'Not found'});
});
// Compact frames are negotiated explicitly; older clients keep complete frames.
function sendStateFrame(c,payload){
 if(c.res.writableLength>262144){listeners.delete(c);c.res.destroy();return;}
 if(!c.compact){c.res.write('event: state\ndata: '+payload+'\n\n');return;}
 const next=encodeStateFrame(payload,c.previous,c.sequence);
 c.res.write(next.wire);c.previous=next.current;c.sequence=next.sequence;
}
// Serialize only response frames that have recipients. Keep the same event cadence,
// token-specific state, and shared anonymous frame; never cache across ticks.
function broadcastStateFrame(){
 // Preserve the previous lazy default-market initialization even in the absence of viewers.
 if(!game.marketStock)marketView();
 if(!listeners.size)return;
 let anonymous;
 for(const c of listeners){try{const payload=c.token?JSON.stringify(stateView(c.token)):(anonymous??=JSON.stringify(stateView('')));sendStateFrame(c,payload)}catch(e){listeners.delete(c)}}
}
let timer;
async function boot(){if(Boolean(REDIS_URL)!==Boolean(REDIS_TOKEN))throw Error('Incomplete remote storage configuration');if(REDIS_URL){const stored=await redis(['GET',SAVE_KEY]);if(stored!==null){const restored=JSON.parse(stored);if(restored.version!==1||!restored.armies||!restored.players||!restored.provinces)throw Error('Invalid remote campaign');game=restored;remoteRevision=game.revision;}else{await redis(['SET',SAVE_KEY,JSON.stringify(game)]);remoteRevision=game.revision;}}
 const danishPrior=!game.majorRosterInitialized?.includes('DK')?snapshotDanishParents(game,WORLD):null;const migrated=migrateTerritoryState(game,WORLD);const newMinorPolities=initializeMinorPolities(game);if(newMinorPolities.length)dirty();const dkMigration=initializeDenmarkNorway(game,WORLD,danishPrior);if(dkMigration.added){const newlyDanish=[...dkMigration.transferred,...dkMigration.newDanishCells];for(const a of Object.values(game.armies)){const halted=restrictDanishMigrationRoute(a,newlyDanish,id=>game.provinces[id]?.controller,(nation,host)=>!!host&&(nation===host||passage(nation,host)||(nationWars(nation,host)&&!protectedTreaty(nation,host)&&!allied(nation,host))));if(halted)event(NAMES[a.nation]+' historical migration halted an army before '+BYID.get(halted.stopBefore).name+': the new Danish sovereign border requires diplomatic passage or declared war.',{military:true,nations:[a.nation],province:halted.stopBefore,courseNation:a.nation});}for(const id of dkMigration.leftForeign){const a=game.armies[id];if(a)event('Your Swedish formation remains intact at '+BYID.get(a.location).name+' after the historical border correction; arrange lawful withdrawal through diplomacy or transport.',{military:true,nations:['SW'],province:a.location});}for(const id of dkMigration.withdrawn)event('A stationary Swedish formation withdrew safely from Christiania to Gothenburg after the historical border correction.',{military:true,nations:['SW'],province:'gothenburg'});dirty();}if(migrated.modified){const now=Date.now();const restricted=restrictMigratedBerneRoutes(game,migrated,(nation,host,kind)=>!!host&&(nation===host||passage(nation,host)||(kind==='army'&&nationWars(nation,host)&&!protectedTreaty(nation,host)&&!allied(nation,host))));for(const r of restricted){const subject=r.kind==='commander'?'Commander':'Formation';const message=r.blocked?(subject+(r.remaining?' route shortened before':' march halted at the new route to')+' Berne: lawful passage is required'+(r.kind==='army'?' or an existing war':'')+'.'):'Formation route through Berne updated: old generic attack authorization cleared; lawful passage and existing wars retained.';event(message,{report:'movement',military:true,nations:[r.nation],courseNation:r.nation});}for(const id of migrated.restartedArmies){const a=game.armies[id];if(!a||!a.route.length)continue;const clock=a.pausedAt||now,fraction=Math.max(0,Math.min(.99,(clock-(a.departAt||clock))/Math.max(1,(a.arriveAt||clock)-(a.departAt||clock)))),duration=marchLegMs(a,a.location,a.route[0]);a.departAt=clock-duration*fraction;a.arriveAt=a.departAt+duration;}for(const id of migrated.restartedCommanders){const c=game.commanders[id];if(c?.travel?.route.length)c.travel.arriveAt=now+legTime(c.location,c.travel.route[0])*1000;}dirty();if(migrated.changed.length)console.log('Migrated strategic territories: '+migrated.changed.join(', '));}
 ensureStartingCommanders();revalidateGeographicLandRoutes(Date.now());lastTick=Date.now();
 timer=setInterval(()=>{step(Date.now());broadcastStateFrame();},1000).unref();
 setInterval(()=>{void remoteSave()},15000).unref();
 server.listen(PORT,'0.0.0.0',()=>console.log(`Century multiplayer alpha listening on ${PORT}; ${WORLD.regions.length} regions, ${DAY_SEC}s/day`));}
async function shutdown(){clearInterval(timer);save();if(remotePending)await remotePending;await remoteSave();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),3000).unref();}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
boot().catch(e=>{console.error('Campaign startup failed:',e.message);process.exit(1)});
