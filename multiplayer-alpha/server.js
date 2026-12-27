// Century of Empires: first truly networked vertical slice. Node 22, zero external dependencies.
// Internet exposure requires a real HTTPS host and production security hardening (see README).
'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {provinceArmyAssignments}=require('./army-consolidation.cjs');
const {URL}=require('node:url');
const PORT=Number(process.env.PORT||8787);
const DAY_SEC=Number(process.env.DAY_SEC||45);
const REALTIME_SCALE=Math.max(.02,Math.min(10,Number(process.env.REALTIME_SCALE||1))); // 1 normally; accelerate deterministic integration tests
const DATA=path.resolve(process.env.SAVE_FILE||path.join(__dirname,'data','campaign.json'));
const WORLD=JSON.parse(fs.readFileSync(path.join(__dirname,'data','world.json'),'utf8'));
// Remove abstract sea crossings from the shared land graph.
const seaOnly=[['bristol','dublin'],['manchester','dublin'],['plymouth','dublin'],['bristol','nantes'],['plymouth','nantes'],['marseille','palermo'],['barcelona','palermo'],['naples','palermo'],['sarajevo','naples'],['berlin','copenhagen'],['potsdam','copenhagen'],['stettin','copenhagen'],['magdeburg','copenhagen'],['munster','copenhagen'],['munster','gothenburg'],['stettin','stockholm'],['stockholm','copenhagen'],['gothenburg','copenhagen'],['koenigsberg','helsinki'],['smolensk','ankara'],['kaluga','ankara'],['tula','ankara'],['ryazan','ankara'],['izmir','salonika'],['izmir','sofia'],['izmir','bucharest']];
const blockedLand=new Set(seaOnly.map(pair=>pair.sort().join(':')));
for(const p of WORLD.regions)p.neighbors=p.neighbors.filter(id=>!blockedLand.has([p.id,id].sort().join(':')));
const BYID=new Map(WORLD.regions.map(p=>[p.id,p]));
// Northern mainland route skirts the Gulf of Bothnia, not a Baltic sea crossing.
WORLD.landWaypoints={'helsinki:stockholm':[{x:960,y:100},{x:810,y:100}]};
const CAPITALS={GB:'london',FR:'paris',PR:'berlin',AT:'vienna',RU:'moscow',ES:'madrid',OT:'constantinople',SW:'stockholm',PL:'warsaw',NL:'amsterdam',PT:'lisbon',IT:'rome'};
const NAMES={GB:'Great Britain',FR:'France',PR:'Prussia',AT:'Austria',RU:'Russia',ES:'Spain',OT:'Ottomans',SW:'Sweden',PL:'Poland',NL:'Netherlands',PT:'Portugal',IT:'Italian States'};
const COLORS={GB:'#9b6060',FR:'#6d879c',PR:'#6f7890',AT:'#a59469',RU:'#739180',ES:'#b38b59',OT:'#668e87',SW:'#8d91a5',PL:'#a7808b',NL:'#9b846b',PT:'#879b6f',IT:'#a38d76'};
const ACCENTS={GB:'#d99c95',FR:'#a4c6d5',PR:'#aab5db',AT:'#ddc78a',RU:'#a6d5b5',ES:'#e4c18b',OT:'#a3d1c7',SW:'#b8c1e0',PL:'#e4bdcd',NL:'#dec6a7',PT:'#c8d7a7',IT:'#d9c4a8'};
const nations=Object.keys(CAPITALS);
// Historical campaign roster: provisional gameplay eligibility years, not appointment dates.
const HISTORICAL_COMMANDERS={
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
const COMMANDER_MORALE_BONUS=5;
function commanderCombatMultiplier(commander,unitType,context){
 if(!commander)return 1;
 const specialty=commander.specialty;
 const matches=specialty===unitType||specialty===context;
 const ratings=COMMANDER_PROFICIENCIES[commander.id];
 return 1+COMMANDER_GENERAL_BONUS+(ratings?Number(ratings[unitType]||0)+(context!==unitType?Number(ratings[context]||0):0):(matches?Number(commander.bonus||0):0));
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
  if(!game.commanders[id]&&activeCommanders(nation).length<MAX_ACTIVE_COMMANDERS){
   game.commanders[id]={id,name,nation,specialty,bonus,location,army:null,status:'available'};
   event(name+' is available to command '+NAMES[nation]+' at no recruitment cost.');
  }
  const leader=game.commanders[id];
  if(leader?.status==='available'&&!leader.army){
   const formation=Object.values(game.armies).find(a=>a.nation===nation&&a.location===leader.location&&!a.route?.length&&!a.commander);
   if(formation){leader.army=formation.id;leader.status='assigned';formation.commander=id;event(name+' assumes command of '+NAMES[nation]+' troops.');}
  }
 }
}
// Verified historical exit dates; extend only with reviewed sources.
// Provisional historical death-year limits: year-end is a gameplay approximation,
// not a claim about the exact date of death. Refine against historical sources.
const COMMANDER_DEATH_YEARS={"rodney":1792,"nelson":1805,"rochambeau":1807,"bonaparte":1821,"brunswick":1806,"mollendorff":1816,"blucher":1819,"laudon":1790,"charles":1847,"suvorov":1800,"kutuzov":1813,"galvez":1786,"gravina":1806,"cezayirli":1790,"kucuk":1803,"ehrensvard":1800,"döbeln":1820,"branicki":1819,"kosciuszko":1817,"zoutman":1793,"dewinter":1812,"forbes":1808,"gomes":1817,"colli":1806,"provera":1804};
const COMMANDER_EXIT=Object.fromEntries(Object.entries(COMMANDER_DEATH_YEARS).map(([id,year])=>[id,{date:year+'-12-31',status:'deceased'}]));
COMMANDER_EXIT.frederick={date:'1786-08-17',status:'deceased'};
function commanderExit(id){const exit=COMMANDER_EXIT[id]||(game.commanders?.[id]?.retireYear?{date:game.commanders[id].retireYear+'-01-01',status:'retired'}:null);return exit&&dateLabel()>=exit.date?exit:null;}
const ROYAL_CANDIDATES=[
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
function marriageAcceptanceChance(nation,t){const report=economyReport(t);const standing=relation(nation,t);const sharedEnemies=nations.filter(e=>e!==nation&&e!==t&&nationWars(nation,e)&&nationWars(t,e)).length;const score=standing+(allied(nation,t)?12:0)+(nationalPrestige(t)-50)*.25+(report.morale-60)*.15+Math.min(8,Math.max(0,report.netIncome))+(reliability(t)-50)*.3+Math.min(12,sharedEnemies*6);const acceptanceChance=Math.max(.02,Math.min(.95,1/(1+Math.exp(-(score-65)/12))));return acceptanceChance;}
function royalRoster(){return [...ROYAL_CANDIDATES,...(game.royalReserves||[])];}
function royalUnreserved(c){return royalEligible(c)&&!(game.marriageOffers||[]).some(o=>o.spouses?.includes(c[0]));}
function reconcileRoyalReserves(){game.royalReserves??=[];const year=Number(dateLabel().slice(0,4));for(const nation of nations){if(game.eliminated?.includes(nation)||(game.marriages||[]).filter(m=>!m.ended&&(m.from===nation||m.to===nation)).length>=3)continue;for(const sex of ['M','F']){if(royalRoster().some(c=>c[1]===nation&&c[6]===sex&&royalUnreserved(c)))continue;const serial=game.royalReserves.filter(c=>c[1]===nation&&c[6]===sex).length+1;const name=(sex==='M'?'Count':'Countess')+' of the '+NAMES[nation]+' Court '+serial;game.royalReserves.push(['royal_reserve_'+nation+'_'+sex+'_'+serial,nation,name,(year-24)+'-01-01',(year+42)+'-01-01',null,sex,'Fictional alternate-history noble from the national court, introduced to maintain dynastic diplomacy when historical candidates are unavailable.']);dirty();}}}
function royalEligible(c){if(game.eliminated?.includes(c[1]))return false;const date=dateLabel(),adult=String(Number(c[3].slice(0,4))+18)+c[3].slice(4);return date>=adult&&(!c[8]||date>=c[8])&&date<c[4]&&(!c[5]||date<c[5])&&!(game.marriages||[]).some(m=>m.spouses?.includes(c[0])&&!m.ended);}
const MAX_ACTIVE_COMMANDERS=3;
function activeCommanders(nation){return Object.values(game.commanders||{}).filter(l=>l.nation===nation&&['available','assigned'].includes(l.status)&&!commanderExit(l.id));}
function reconcileCommanders(){
 game.commanderAnnouncements??={};
 for(const leader of Object.values(game.commanders||{})){if(leader.id.startsWith('reserve_')&&!leader.retireYear)leader.retireYear=Number(dateLabel().slice(0,4))+25;}
 for(const [nation,roster] of Object.entries(HISTORICAL_COMMANDERS)){
 if(game.eliminated?.includes(nation))continue;
 for(const [id,name,year] of roster){if(year<=1780||dateLabel()<year+'-01-01'||commanderExit(id)||game.commanderAnnouncements[id])continue;game.commanderAnnouncements[id]=true;event(name+' is now eligible for recruitment by '+NAMES[nation]+'.');}
 }
 for(const leader of Object.values(game.commanders||{})){
 if(['available','assigned','relieved'].includes(leader.status)&&commanderExit(leader.id)){
 const exit=commanderExit(leader.id);
 const formation=game.armies[leader.army]||game.fleets?.[leader.army]||Object.values(game.fleets||{}).map(f=>f.cargo).find(a=>a?.id===leader.army);
 if(formation?.commander===leader.id)delete formation.commander;
 leader.status=exit.status;leader.army=null;event(leader.name+(exit.status==='retired'?' has retired':' has died')+'; their command is now vacant.');continue;
 }
 if(leader.status==='available'){const controller=game.provinces[leader.location]?.controller;if(controller&&controller!==leader.nation&&nationWars(leader.nation,controller)){leader.status='captured';leader.capturedBy=controller;delete leader.travel;event(leader.name+' was captured by '+NAMES[controller]+' after the loss of '+(BYID.get(leader.location)?.name||leader.location)+'.');dirty();}continue;}
 if(leader.status!=='assigned')continue;
 const formation=game.armies[leader.army]||game.fleets?.[leader.army]||Object.values(game.fleets||{}).map(f=>f.cargo).find(a=>a?.id===leader.army);
 if(formation){leader.location=formation.location;continue;}
 leader.status='killed';leader.army=null;event(leader.name+' was lost with their formation.');
 }
 for(const nation of nations){if(game.eliminated?.includes(nation)||activeCommanders(nation).length)continue;const location=Object.keys(game.provinces).find(id=>game.provinces[id].controller===nation);if(!location)continue;game.commanders??={};const roster=HISTORICAL_COMMANDERS[nation]||[];const year=Number(dateLabel().slice(0,4));let candidate=roster.find(([id,name,start])=>start<=year&&!commanderExit(id)&&(!game.commanders[id]||game.commanders[id].status==='relieved'));if(!candidate){let serial=1;while(game.commanders['reserve_'+nation+'_'+serial])serial++;candidate=['reserve_'+nation+'_'+serial,'Reserve Staff Officer '+serial,year,'defense',.05];}if(candidate){const [id,name,start,specialty,bonus]=candidate;game.commanders[id]={id,name,nation,specialty,bonus,location,army:null,status:'available',...(id.startsWith('reserve_')?{retireYear:year+25}:{})};event(name+' has assumed emergency command for '+NAMES[nation]+'.');}}
}
function formationBonus(a,context){
 const type=a.unitType||(a.shipType?'naval':'infantry');
 const active=Object.values(game.commanders||{}).filter(l=>{if(l.nation!==a.nation)return false;if(l.status==='available')return l.location===a.location&&!l.travel&&a.status!=='marching';if(l.status!=='assigned')return false;const host=game.armies[l.army]||game.fleets?.[l.army];return host&&host.commander===l.id&&host.nation===a.nation&&host.location===a.location&&host.troops>0&&host.status!=='marching'&&host.status!=='routed'&&(a.status!=='marching'||host.id===a.id);}).sort((l,r)=>commanderCombatMultiplier(r,type,context)-commanderCombatMultiplier(l,type,context))[0]||null;
 const traits=NATIONAL_TRAITS[a.nation]||{};
 return (a.transferUntil>Date.now()?.75:1)*commanderCombatMultiplier(active,type,context)*(traits[type]||1)*(context==='defense'&&type!=='defense'?(traits.defense||1):1);
}
const NATIONAL_TRAITS={GB:{naval:1.15,landSupply:.95},FR:{artillery:1.10,treasury:.95},PR:{infantry:1.15,recruitment:.90},AT:{defense:1.10,march:.95},RU:{recruitment:1.15,march:.90},ES:{naval:1.08,treasury:.95},OT:{cavalry:1.10,artillery:.95},SW:{infantry:1.10,recruitment:.90},PL:{cavalry:1.15,treasury:.95},NL:{trade:1.15,recruitment:.90},PT:{trade:1.10,recruitment:.90},IT:{defense:1.08,recruitment:.95}};

const fresh=()=>({version:1,revision:0,serverTime:Date.now(),elapsedDays:0,provinces:Object.fromEntries(WORLD.regions.map(p=>[p.id,{owner:p.owner,controller:p.owner,industry:0,fort:0,unrest:2}])),players:{},armies:Object.fromEntries(nations.map(t=>[t+'_1',{id:t+'_1',nation:t,location:CAPITALS[t],troops:t==='GB'?24:t==='RU'?42:32,morale:100,route:[],arriveAt:0,departAt:0,origin:null,status:'stationed'}])),treasury:Object.fromEntries(nations.map(t=>[t,140])),queues:[],wars:[],log:[{message:'1780 · European campaign opened.',at:Date.now()}]});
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
function event(message,details={}){game.log.unshift({at:Date.now(),message,...details});game.log=game.log.slice(0,40);dirty()}
function save(){if(!saveDirty)return;fs.mkdirSync(path.dirname(DATA),{recursive:true});const temp=DATA+'.tmp';fs.writeFileSync(temp,JSON.stringify(game));fs.renameSync(temp,DATA);saveDirty=false;lastSaved=Date.now()}
// Explicit port-to-port maritime lanes; separate from land pathfinding.
const SEA_LANES=[['plymouth','nantes'],['bristol','dublin'],['naples','palermo'],['marseille','palermo'],['stettin','stockholm'],['stockholm','helsinki'],['gothenburg','copenhagen'],['stettin','copenhagen'],['izmir','salonika'],['constantinople','izmir'],['london','amsterdam'],['london','plymouth'],['plymouth','dublin'],['plymouth','lisbon'],['amsterdam','copenhagen'],['copenhagen','stockholm'],['copenhagen','oslo'],['lisbon','barcelona'],['barcelona','marseille'],['marseille','naples'],['naples','venice'],['naples','constantinople'],['plymouth','bordeaux'],['bordeaux','bilbao'],['bilbao','porto'],['porto','lisbon'],['lisbon','seville'],['seville','valencia'],['valencia','barcelona'],['nantes','bordeaux'],['plymouth','rouen'],['rouen','london'],['london','norwich'],['norwich','edinburgh'],['edinburgh','oslo'],['dublin','glasgow'],['amsterdam','rotterdam'],['rotterdam','london'],['oslo','gothenburg'],['copenhagen','koenigsberg'],['stettin','koenigsberg'],['koenigsberg','helsinki'],['helsinki','st_petersburg'],['stockholm','st_petersburg'],['naples','salonika'],['salonika','constantinople'],['palermo','izmir']].filter(pair=>pair.every(id=>BYID.has(id)));
const PORTS=new Set(SEA_LANES.flat());
function seaDistance(from,to){const a=BYID.get(from),b=BYID.get(to);return Math.max(30,Math.hypot(a.x-b.x,a.y-b.y));}
function seaLegTime(from,to,speed=1){return Math.max(1000,30000*REALTIME_SCALE*seaDistance(from,to)/120/speed);}
function seaRoute(origin,destination){if(!PORTS.has(origin)||!PORTS.has(destination))return null;const dist=new Map([[origin,0]]),routes=new Map([[origin,[]]]),pending=new Set(PORTS);while(pending.size){const id=[...pending].sort((a,b)=>(dist.get(a)??Infinity)-(dist.get(b)??Infinity))[0];if(!dist.has(id))break;pending.delete(id);if(id===destination)return routes.get(id);for(const pair of SEA_LANES){if(!pair.includes(id))continue;const next=pair.find(p=>p!==id);if(!pending.has(next))continue;const cost=dist.get(id)+seaDistance(id,next);if(cost<(dist.get(next)??Infinity)){dist.set(next,cost);routes.set(next,[...routes.get(id),next]);}}}return null;}
function shortestRoute(origin,destination,allowed=()=>true){
 if(!BYID.has(origin)||!BYID.has(destination))return null;
 if(origin===destination)return [];
 const parents=new Map([[origin,null]]),queue=[origin];
 for(let i=0;i<queue.length;i++){
  const p=BYID.get(queue[i]);for(const n of p.neighbors){if(!BYID.has(n)||parents.has(n)||!allowed(n))continue;parents.set(n,p.id);queue.push(n);if(n===destination){const result=[];let cur=n;while(cur!==origin){result.unshift(cur);cur=parents.get(cur)}return result;}}}
 return null;
}
function legTime(from,to){const area=BYID.get(to);const dx=area.x-BYID.get(from).x,dy=area.y-BYID.get(from).y;
 return Math.max(.15,Math.round(([from,to].sort().join(':')==='helsinki:stockholm'?60:Math.max(7,Math.min(30,Math.hypot(dx,dy)*.10+4)))*(area.terrain==='hills'?1.22:area.terrain==='forest'?1.17:1)*REALTIME_SCALE*100)/100);}
function travelTime(from,route){let t=0,p=from;for(const dest of route){t+=legTime(p,dest);p=dest;}return t;}
function dateLabel(){const date=new Date(Date.UTC(1780,0,1)+Math.floor(game.elapsedDays)*86400000);return date.toISOString().slice(0,10)}
function nationWars(a,b){return a!==b&&game.wars.some(w=>w.includes(a)&&w.includes(b))}
function retreat(army,province){
 delete army.supportTarget;delete army.bombardTarget;delete army.mergeOnArrival;delete army.attackAuthorized;const safe=BYID.get(province).neighbors.filter(id=>game.provinces[id]?.controller===army.nation&&!Object.values(game.armies).some(a=>a.nation!==army.nation&&!allied(army.nation,a.nation)&&a.location===id&&a.troops>0));
 const destination=safe.includes(army.origin)?army.origin:safe[0];
 army.route=[];army.arriveAt=0;army.departAt=0;army.origin=null;
 if(!army.troops||!destination){delete game.armies[army.id];event(`${NAMES[army.nation]} army destroyed or surrendered near ${BYID.get(province).name}.`,{military:true,province,nations:[army.nation],art:'surrender'});return;}
 army.location=destination;army.status='routed';delete army.detached;delete army.groupId;delete army.provinceArmyId;event(`${NAMES[army.nation]} army retreated to ${BYID.get(destination).name}.`,{military:true,province,nations:[army.nation],art:'retreat'});
}
function protectedTreaty(a,b){return (game.treaties||[]).some(t=>['non_aggression','trade','passage'].includes(t.type)&&[t.from,t.to].includes(a)&&[t.from,t.to].includes(b));}
function passage(a,b){return a!==b&&!nationWars(a,b)&&((game.protectorates||[]).some(p=>p.overlord===a&&p.subject===b)||(game.treaties||[]).some(t=>t.type==='passage'&&[t.from,t.to].includes(a)&&[t.from,t.to].includes(b)));}
function allied(a,b){return a!==b&&(game.alliances||[]).some(pair=>pair.includes(a)&&pair.includes(b));}
const UNIT_TYPES={infantry:{cost:22,count:12,speed:1,attack:1,defense:1,time:22000},cavalry:{cost:32,count:8,speed:1.65,attack:1.35,defense:.8,time:30000},artillery:{cost:48,count:6,speed:.65,attack:2.1,defense:1.35,time:42000}};
const unitStats=a=>UNIT_TYPES[a.unitType]||UNIT_TYPES.infantry;
function terrainDefense(id){return ({mountains:1.35,hills:1.2,forest:1.15})[BYID.get(id)?.terrain]||1;}
function occupation(army,province,attackers=[army],resolve=false){const owner=game.provinces[province].controller;
 if(owner!==army.nation&&!passage(army.nation,owner)&&(protectedTreaty(army.nation,owner)||allied(army.nation,owner))){retreat(army,province);return false;}const defenders=Object.values(game.armies).filter(a=>a.nation!==army.nation&&(nationWars(army.nation,a.nation)||(owner!==army.nation&&a.nation===owner&&!passage(army.nation,owner)))&&a.location===province&&['stationed','routed','marching','engaged'].includes(a.status)&&a.troops>0);
  if(defenders.length&&!resolve){
   game.battles??={};
   const existing=game.battles[province];
   if(existing&&existing.attacker!==army.nation&&existing.defender!==army.nation){retreat(army,province);return false;}
   if(existing){for(const a of attackers){a.status='engaged';a.route=[];a.arriveAt=0;a.departAt=0;}dirty();return null;}
   for(const enemy of new Set(defenders.map(a=>a.nation))){if(!nationWars(army.nation,enemy)){game.wars.push([army.nation,enemy]);event(`War declared: ${NAMES[army.nation]} and ${NAMES[enemy]}.`);}}
   const total=[...attackers,...defenders].reduce((n,a)=>n+a.troops,0);
   const duration=total<30?2:total<=100?3:total<=250?4:total<=500?5:7;
   const battle=existing||{province,attacker:army.nation,defender:defenders[0].nation,endsDay:game.elapsedDays+duration,nextRound:game.elapsedDays+1,rounds:0};
   game.battles[province]=battle;
   for(const a of [...attackers,...defenders]){a.status='engaged';a.route=[];a.arriveAt=0;a.departAt=0;}
   if(!existing)event('Battle begins near '+BYID.get(province).name+'.',{military:true,province,nations:[battle.attacker,battle.defender],art:'battle'});
   dirty();return null;
  }
  if(defenders.length){const support=Object.values(game.armies).filter(a=>a.nation===army.nation&&a.unitType==='artillery'&&a.status==='stationed'&&a.morale>=50&&a.troops>=3&&a.supportTarget===province&&BYID.get(a.location)?.neighbors.includes(province)&&!attackers.includes(a));for(const gun of support){try{order({nation:army.nation},{action:'bombard',army:gun.id,province});}catch(e){/* unavailable support does not block the assault */}}const fort=game.provinces[province].fort||0;const atk=attackers.reduce((sum,a)=>sum+Math.max(1,Math.floor(a.troops*(a.morale/100)*unitStats(a).attack*formationBonus(a,'offense'))),0);const def=defenders.reduce((sum,e)=>sum+Math.max(1,Math.floor(e.troops*(e.morale/100)*1.08*terrainDefense(province)*unitStats(e).defense*formationBonus(e,'defense')*(1+fort*(attackers.some(a=>a.unitType==='artillery')?.08:.25)))),0);
   const total=defenders.reduce((sum,e)=>sum+e.troops,0),before=attackers.reduce((n,a)=>n+a.troops,0);
   if(atk<=def){for(const a of attackers){a.troops=Math.max(0,a.troops-Math.ceil(atk*(resolve?.12:.43)*a.troops/before));a.morale=Math.max(0,a.morale-25);}for(const e of defenders){const loss=Math.min(e.troops-1,Math.floor(atk*(resolve?.08:.26)*e.troops/total));e.troops-=loss;e.morale=Math.max(0,e.morale-Math.min(12,Math.round(4+8*atk/def)));}retreat(army,province);event(NAMES[army.nation]+' repelled at '+BYID.get(province).name+': attacker losses '+(before-attackers.reduce((n,a)=>n+a.troops,0))+', defender losses '+(total-defenders.reduce((n,e)=>n+e.troops,0))+'.',{military:true,province,nations:[army.nation,...new Set(defenders.map(e=>e.nation))],art:'battle'});return false;}
   for(const a of attackers){a.troops=Math.max(1,a.troops-Math.ceil(def*(resolve?.10:.36)*a.troops/before));a.morale=Math.max(0,a.morale-Math.max(5,Math.min(15,Math.round(15*def/atk))));}for(const e of defenders){e.troops=Math.max(0,e.troops-Math.ceil(atk*(resolve?.18:.67)*e.troops/total));retreat(e,province);}event(NAMES[army.nation]+' victorious near '+BYID.get(province).name+': attacker losses '+(before-attackers.reduce((n,a)=>n+a.troops,0))+', defender losses '+(total-defenders.reduce((n,e)=>n+e.troops,0))+'.',{military:true,province,nations:[army.nation,...new Set(defenders.map(e=>e.nation))],art:'battle'});
  }
  if(owner!==army.nation&&!passage(army.nation,owner)){if(!nationWars(army.nation,owner)){game.wars.push([army.nation,owner]);event(`War declared: ${NAMES[army.nation]} and ${NAMES[owner]}.`)}
  game.provinces[province].fort=Math.max(0,(game.provinces[province].fort||0)-1);game.provinces[province].controller=army.nation;game.provinces[province].morale=Math.min(50,game.provinces[province].morale??100);if(CAPITALS[owner]===province){for(const unit of Object.values(game.armies)){if(unit.nation===owner)unit.morale=Math.max(0,unit.morale-12);else if(unit.nation===army.nation)unit.morale=Math.min(100,unit.morale+5);}event(`${NAMES[owner]} loses its capital: national army morale falls by 12; capturing army morale rises by 5 nationwide.`);}event(`${NAMES[army.nation]} occupies ${BYID.get(province).name}. Legal ownership unchanged until peace.`,{military:true,province,nations:[army.nation,owner],art:'occupation'});
 }
 return true;
}
function formationSpeed(army){if(!army.groupId)return unitStats(army).speed;return Math.min(unitStats(army).speed,...Object.values(game.armies).filter(a=>a.nation===army.nation&&a.groupId===army.groupId).map(a=>unitStats(a).speed));}
function marchLegMs(army,from,to){return legTime(from,to)*1000/formationSpeed(army)/(NATIONAL_TRAITS[army.nation]?.march||1)*(1-0.1*Math.min(3,game.provinces[from]?.roads||0,game.provinces[to]?.roads||0))*(game.supplyShortages?.[army.nation]?1.35:1);}
function marchEta(army){if(army.status!=='marching'||!army.route?.length)return null;let eta=army.arriveAt;for(let i=1;i<army.route.length;i++)eta+=marchLegMs(army,army.route[i-1],army.route[i]);return eta;}
function startLeg(army,now){if(!army.route.length){army.status='stationed';army.arriveAt=0;return}
 army.origin=army.location;army.departAt=now;army.arriveAt=now+marchLegMs(army,army.location,army.route[0]);army.status='marching';dirty()}
const HISTORICAL_RELATIONS={'FR:GB':-65,'ES:FR':55,'GB:PT':75,'AT:PR':-55,'PL:RU':-65,'OT:RU':-80,'RU:SW':-45,'AT:RU':30,'FR:PL':35,'FR:RU':-15,'GB:NL':-35,'ES:PT':-25,'AT:FR':40,'PL:PR':-55,'AT:PL':-40,'AT:OT':-45};
function reliability(n){return Math.max(0,Math.min(100,game.reliability?.[n]??65));}
function changeReliability(n,delta){game.reliability??={};game.reliability[n]=Math.max(0,Math.min(100,reliability(n)+delta));}
function nationalPrestige(n){const report=economyReport(n);const capital=game.provinces[CAPITALS[n]]?.controller===n;const marriages=(game.marriages||[]).filter(o=>!o.ended&&(o.from===n||o.to===n)).length;return Math.max(0,Math.min(100,Math.round(20+Math.min(25,report.lands*2)+(capital?10:-15)+(report.morale-60)*.35+Math.max(-10,Math.min(10,report.netIncome))+Math.min(10,marriages*3))));}
function adjustRelation(a,b,delta){if(a===b||!nations.includes(a)||!nations.includes(b)||!Number.isFinite(delta))return;game.relationChanges??={};const k=a+':'+b,base=HISTORICAL_RELATIONS[[a,b].sort().join(':')]??0;const current=Math.max(-100-base,Math.min(100-base,game.relationChanges[k]||0));game.relationChanges[k]=Math.max(-100-base,Math.min(100-base,current+delta));}
function mutualRelation(a,b,delta){adjustRelation(a,b,delta);adjustRelation(b,a,delta);}
function relation(a,b){const key=[a,b].sort().join(':');const base=HISTORICAL_RELATIONS[key]??0;return Math.max(-100,Math.min(100,base+(game.relationChanges?.[a+':'+b]||0)+(allied(a,b)?15:0)-(nationWars(a,b)?70:0)));}
function aiTurn(day){
 game.peaceOffers??=[];
 if(process.env.AI_ENABLED==='0'||!Object.keys(game.players).length)return;
 const human=new Set(Object.values(game.players).map(p=>p.nation));
 for(const nation of nations){if(human.has(nation))continue;
 const orderedArmies=new Set();const command=msg=>{const ids=[...(Array.isArray(msg.armies)?msg.armies:[]),...(msg.army?[msg.army]:[])];const movement=['march','march_group','bombard','embark'].includes(msg.action);if(movement&&ids.some(id=>orderedArmies.has(id)))return false;try{order({nation},msg);if(movement)for(const id of ids)orderedArmies.add(id);return true}catch(e){return false}};
 const own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===nation);
 if(!own.length)continue;
 for(const b of Object.values(game.battles||{})){if(![b.attacker,b.defender].includes(nation))continue;const enemy=nation===b.attacker?b.defender:b.attacker;const units=Object.values(game.armies).filter(a=>a.location===b.province&&a.status==='engaged');const friendly=units.filter(a=>a.nation===nation),hostile=units.filter(a=>a.nation===enemy);if(!friendly.length||!hostile.length)continue;const power=list=>list.reduce((n,a)=>n+a.troops*a.morale/100*formationBonus(a,'offense'),0);const ours=power(friendly),theirs=power(hostile);const reserves=Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='stationed'&&a.troops>=8&&a.morale>=65&&a.location!==CAPITALS[nation]&&BYID.get(a.location)?.neighbors.includes(b.province)).sort((a,c)=>c.troops-a.troops);if(ours<theirs*1.15&&b.endsDay-game.elapsedDays>1&&reserves.length){command({action:'march',army:reserves[0].id,destination:b.province,attack:true});}else if(ours<theirs*.45&&friendly.every(a=>a.morale<55)&&BYID.get(b.province)?.neighbors.some(id=>game.provinces[id]?.controller===nation)){command({action:'retreat_battle',province:b.province});}}
 const intelPartners=new Set([nation]);for(const c of game.coalitions||[])if(c.members.includes(nation))for(const n of c.members)intelPartners.add(n);
 const visible=new Set();const reveal=(id,range)=>{let frontier=[id];const seen=new Set();for(let d=0;d<=range;d++){const next=[];for(const p of frontier){if(seen.has(p)||!BYID.has(p))continue;seen.add(p);visible.add(p);next.push(...BYID.get(p).neighbors);}frontier=next;}};
 for(const id of Object.keys(game.provinces))if(intelPartners.has(game.provinces[id].controller))reveal(id,1);
 for(const a of Object.values(game.armies))if(intelPartners.has(a.nation))reveal(a.location,a.unitType==='cavalry'?2:1);
 for(const f of Object.values(game.fleets||{}))if(intelPartners.has(f.nation))reveal(f.location,0);
 const knownArmies=()=>Object.values(game.armies).filter(a=>intelPartners.has(a.nation)||visible.has(a.location)).map(a=>intelPartners.has(a.nation)?a:{...a,route:[]});
 const knownFleets=()=>Object.values(game.fleets||{}).filter(f=>intelPartners.has(f.nation)||visible.has(f.location)).map(f=>f.nation===nation?f:{...f,route:[],cargo:undefined});
 const armies=knownArmies().filter(a=>a.nation===nation);
 const year=1780+Math.floor(game.elapsedDays/365.2425);
 for(const [id,name,available,specialty] of HISTORICAL_COMMANDERS[nation]||[]){
 if(year<available)continue;
 let leader=game.commanders?.[id];
 if(!leader&&!commanderExit(id)&&activeCommanders(nation).length<MAX_ACTIVE_COMMANDERS&&game.treasury[nation]>=20&&own.includes(CAPITALS[nation])){command({action:'commander_recruit',commander:id});leader=game.commanders?.[id];}
 if(leader?.status!=='available')continue;
 const candidates=[...armies,...knownFleets().filter(f=>f.nation===nation)].filter(a=>a.location===leader.location&&!a.route?.length&&!a.commander&&(specialty==='naval'?!!a.shipType:!a.shipType)).sort((a,b)=>{const p=COMMANDER_PROFICIENCIES[id]||{};const score=u=>((p[u.shipType?'naval':u.unitType||'infantry']||0)*3+(u.unitType===specialty?.1:0))*(u.troops||u.hp||0);return score(b)-score(a)||(b.troops||b.hp||0)-(a.troops||a.hp||0);});
 if(candidates.length)command({action:'commander_assign',commander:id,army:candidates[0].id});
 }
 const strength=armies.reduce((n,a)=>n+a.troops,0);
 // Persistent strategic posture, reconsidered periodically or after major territorial losses.
 game.aiPlans??={};const previous=game.aiPlans[nation];const original=WORLD.regions.filter(p=>game.provinces[p.id]?.owner===nation);const lost=original.filter(p=>game.provinces[p.id]?.controller!==nation);const atWar=game.wars.some(w=>w.includes(nation));const capitalLost=!own.includes(CAPITALS[nation]);const deteriorating=previous&&day>previous.reviewDay&&(strength<previous.strength*.7||own.length<previous.landCount);const posture=capitalLost||lost.length>=Math.max(2,original.length*.3)||atWar&&(deteriorating||game.supplyShortages?.[nation]||strength<16||previous?.posture==='recovery'&&day-previous.reviewDay<7)?'recovery':atWar?'offensive':'development';
 if(!previous||previous.posture!==posture||day-previous.reviewDay>=7){const targets=WORLD.regions.filter(p=>nationWars(nation,game.provinces[p.id]?.controller)&&own.some(id=>BYID.get(id).neighbors.includes(p.id))).map(p=>({id:p.id,score:(p.owner===nation?40:0)+(p.id===CAPITALS[nation]?100:0)+(PORTS.has(p.id)?10:0)+(game.provinces[p.id]?.industry||0)*5+(p.resource==='food'?8:0)})).sort((a,b)=>b.score-a.score);game.aiPlans[nation]={posture,objective:targets[0]?.id??null,reviewDay:day,strength,landCount:own.length,reserveIds:previous?.reserveIds||[]};}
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

 // Keep a viable campaign objective across periodic posture reviews.
 const viableObjective=id=>!!id&&nationWars(nation,game.provinces[id]?.controller)&&own.some(p=>BYID.get(p).neighbors.includes(id))&&(strategicPlan.posture!=='recovery'||game.provinces[id]?.owner===nation);
 if(previous?.posture===strategicPlan.posture&&viableObjective(previous.objective))strategicPlan.objective=previous.objective;
 if(!viableObjective(strategicPlan.objective))strategicPlan.objective=null;
 const objective=strategicPlan.objective;
 const objectiveStaging=objective?BYID.get(objective).neighbors.filter(id=>game.provinces[id]?.controller===nation):[];
 const objectivePriority=id=>id===objective?30:0;
 // Counter visible concentrations without reading enemy orders or hidden formations.
 const observedHostiles=knownArmies().filter(e=>nationWars(nation,e.nation));
 const hostilePowerAt=id=>observedHostiles.filter(e=>e.location===id).reduce((sum,e)=>sum+e.troops*unitStats(e).attack*e.morale/100,0);
 const counterRisk=id=>BYID.get(id).neighbors.reduce((sum,n)=>sum+hostilePowerAt(n),0);
 const exposedTarget=id=>visible.has(id)&&hostilePowerAt(id)===0?Math.min(18,BYID.get(id).neighbors.filter(n=>game.provinces[n]?.controller===game.provinces[id]?.controller).length*4):0;
 // Identify friendly chokepoints whose loss would disconnect territory from the capital.
 const capital=CAPITALS[nation];const reachableWithout=blocked=>{const seen=new Set();const queue=own.includes(capital)&&capital!==blocked?[capital]:[];for(let i=0;i<queue.length;i++){const id=queue[i];if(seen.has(id))continue;seen.add(id);for(const next of BYID.get(id).neighbors)if(next!==blocked&&!seen.has(next)&&game.provinces[next]?.controller===nation)queue.push(next);}return seen.size;};
 const connected=reachableWithout(null);const corridorValue=new Map(own.filter(id=>id!==capital&&BYID.get(id).neighbors.some(t=>nationWars(nation,game.provinces[t]?.controller))).map(id=>[id,Math.max(0,connected-1-reachableWithout(id))]));
 const doctrine=({GB:{port:20,reserve:.15,ratio:1.65},FR:{industry:9,reserve:.16,ratio:1.4},PR:{capital:12,reserve:.16,ratio:1.4},AT:{reserve:.26,ratio:1.75},RU:{food:14,reserve:.24,ratio:1.55},ES:{port:14,reserve:.22,ratio:1.65},OT:{food:10,reserve:.18,ratio:1.45},SW:{reserve:.24,ratio:1.65},PL:{food:8,reserve:.22,ratio:1.55},NL:{port:16,industry:8,reserve:.25,ratio:1.8},PT:{port:16,reserve:.25,ratio:1.8},IT:{reserve:.25,ratio:1.75}})[nation]||{reserve:.18,ratio:1.6};

 const reserves=stock(nation),budget=economyReport(nation),foodTarget=Math.max(20,budget.foodDemand*(atWar?8:5)),cashReserve=Math.max(25,budget.upkeep*(atWar?7:4));
 if(reserves.food<foodTarget){const amount=Math.min(100,foodTarget-reserves.food,marketView().food.available,Math.floor(Math.max(0,game.treasury[nation]-15)/marketView().food.buy));if(amount>0)command({action:'market_buy',resource:'food',amount});}
 if(day%3===0){for(const resource of RESOURCES){const reserveFloor=resource==='food'?Math.max(160,foodTarget*2):160;const surplus=Math.min(100,Math.floor(reserves[resource]-reserveFloor));if(surplus>0&&game.treasury[nation]<100)command({action:'market_sell',resource,amount:surplus});}}
 for(const o of (game.tradeOffers||[]).filter(o=>o.to===nation)){const fair=marketView()[o.resource]?.buy||0;const need=o.resource==='food'?foodTarget:60;const shortage=Math.max(0,need-reserves[o.resource]);const useful=o.amount<=Math.max(shortage*2,10);const cashFloor=o.resource==='food'&&shortage>0?15:45;if(!nationWars(nation,o.from)&&shortage>0&&useful&&o.price<=fair*o.amount&&game.treasury[nation]-o.price>=cashFloor)command({action:'trade_accept',offer:o.id});else command({action:'trade_reject',offer:o.id});}
 if(!game.supplyShortages?.[nation]&&game.treasury[nation]>=45){const weak=armies.filter(a=>a.status==='stationed'&&game.provinces[a.location]?.controller===nation&&a.troops<unitStats(a).count&&a.morale>=60).sort((a,b)=>a.troops-b.troops)[0];if(weak)command({action:'reinforce',army:weak.id});}
 const peace=(game.peaceOffers||[]).find(o=>o.to===nation);
 if(peace){const enemy=peace.from,home=Object.entries(game.provinces).filter(([,p])=>p.owner===nation),lost=home.filter(([,p])=>p.controller===enemy).length,enemyStrength=Math.max(knownArmies().filter(a=>a.nation===enemy).reduce((sum,a)=>sum+a.troops,0),Object.values(game.provinces).filter(p=>p.controller===enemy).length*8),report=economyReport(nation),support=(game.alliances||[]).filter(a=>a.includes(nation)&&a.some(t=>t!==nation&&nationWars(t,enemy))).length;const pressure=55*lost/Math.max(1,home.length)+(!own.includes(CAPITALS[nation])?25:0)+Math.max(-20,Math.min(30,20*Math.log2((enemyStrength+20)/(strength+20))))+(game.supplyShortages?.[nation]?12:0)+(game.treasury[nation]<30?10:0)+Math.max(0,60-report.morale)*.3-support*8;const demands=peace.cede||[],cost=demands.reduce((sum,id)=>sum+12+(id===CAPITALS[nation]?35:0)+(PORTS.has(id)?5:0),0);if(Object.entries(peace.reparations||{}).every(([k,v])=>v<=(k==='treasury'?game.treasury[nation]:stock(nation)[k]))&&pressure>=Math.min(115,18+cost*.65-(peace.surrender||[]).reduce((sum,id)=>sum+8+(id===CAPITALS[enemy]?20:0),0)+(peace.dmz||[]).length*8+(peace.protectorate?55:0)+Object.entries(peace.reparations||{}).reduce((sum,[k,v])=>sum+25*v/Math.max(1,k==='treasury'?game.treasury[nation]:stock(nation)[k]),0)))command({action:'accept_peace',target:enemy});else if(command({action:'reject_peace',target:enemy})&&pressure>=22&&demands.length&&!(game.peaceOffers||[]).some(o=>o.from===nation&&o.to===enemy)){let budget=(pressure-18)/.65;const surrender=[];for(const id of [...demands].sort((a,b)=>(a===CAPITALS[nation]?35:0)-(b===CAPITALS[nation]?35:0))){const value=12+(id===CAPITALS[nation]?35:0)+(PORTS.has(id)?5:0);if(value<=budget&&game.provinces[id]?.owner===nation&&game.provinces[id]?.controller===enemy){surrender.push(id);budget-=value;}}command({action:'offer_peace',target:enemy,surrender});}}else if(day%7===0){for(const enemy of nations.filter(t=>t!==nation&&nationWars(nation,t))){if((game.peaceOffers||[]).some(o=>[nation,enemy].includes(o.from)&&[nation,enemy].includes(o.to)))continue;const home=Object.values(game.provinces).filter(p=>p.owner===nation),lost=home.filter(p=>p.controller===enemy).length;if(lost>=Math.max(2,home.length*.4)||(!own.includes(CAPITALS[nation])&&strength<60)){command({action:'offer_peace',target:enemy});break;}}}
 for(const o of (game.marriageOffers||[]).filter(o=>o.to===nation)){const t=o.from;const acceptanceChance=marriageAcceptanceChance(nation,t);const capacity=[nation,t].every(n=>(game.marriages||[]).filter(m=>!m.ended&&(m.from===n||m.to===n)).length<3);const eligible=Array.isArray(o.spouses)&&o.spouses.length===2&&o.spouses.every(id=>royalRoster().some(c=>c[0]===id&&royalEligible(c)));if(nationWars(nation,t)||game.eliminated?.includes(t)){game.marriageOffers=game.marriageOffers.filter(p=>p!==o);continue;}command({action:Math.random()<acceptanceChance&&capacity&&eligible?'marriage_accept':'marriage_reject',target:t});}
 const royalDay=Math.floor(game.elapsedDays);game.royalDiplomacyDays??={};if(royalDay-(game.royalDiplomacyDays[nation]??-90)>=90){game.royalDiplomacyDays[nation]=royalDay;const available=royalRoster().filter(royalUnreserved),ownRoyals=available.filter(c=>c[1]===nation);const capacity=n=>(game.marriages||[]).filter(m=>!m.ended&&(m.from===n||m.to===n)).length<3;const targets=nations.filter(t=>t!==nation&&!game.eliminated?.includes(t)&&!nationWars(nation,t)&&capacity(t)&&relation(nation,t)>=45&&!(game.marriageOffers||[]).some(o=>[o.from,o.to].includes(nation)&&[o.from,o.to].includes(t))&&ownRoyals.some(c=>available.some(d=>d[1]===t&&d[6]!==c[6]))).sort((a,b)=>(relation(nation,b)+nationalPrestige(b)*.2)-(relation(nation,a)+nationalPrestige(a)*.2));if(capacity(nation)&&targets.length)command({action:'marriage_offer',target:targets[0]});}
 // Balance expansion using public territorial control, not hidden troop counts.
 const expansionThreat=t=>{if(t===nation||game.eliminated?.includes(t))return 0;const lands=Object.values(game.provinces).filter(p=>p.controller===t);const occupied=lands.filter(p=>p.owner!==t).length;const adjacent=own.filter(id=>BYID.get(id).neighbors.some(p=>game.provinces[p]?.controller===t)).length;return occupied*3+Math.max(0,lands.length-own.length)+adjacent*2;};
 const commonThreat=t=>Math.max(0,...nations.filter(e=>e!==nation&&e!==t&&!allied(nation,e)&&!allied(t,e)).map(e=>Math.min(expansionThreat(e),Object.keys(game.provinces).filter(id=>game.provinces[id]?.controller===t&&BYID.get(id).neighbors.some(p=>game.provinces[p]?.controller===e)).length*5)));
 const alliance=(game.allianceOffers||[]).find(o=>o.to===nation);
 const partners=(game.alliances||[]).filter(p=>p.includes(nation)).length;
 const sharedEnemy=t=>nations.some(e=>e!==nation&&e!==t&&nationWars(nation,e)&&nationWars(t,e));
 const neighborNation=t=>own.some(id=>BYID.get(id).neighbors.some(n=>game.provinces[n]?.controller===t));
 for(const offer of (game.treatyOffers||[]).filter(o=>o.to===nation)){const t=offer.from;const score=relation(nation,t)+(sharedEnemy(t)?20:0)+(reliability(t)-65)*.35;const useful=!nationWars(nation,t)&&score>=({passage:35,trade:10,non_aggression:0}[offer.type]??100);command({action:useful?'treaty_accept':'treaty_reject',target:t,type:offer.type});}
 if(alliance){const t=alliance.from;const useful=!nationWars(nation,t)&&partners<2&&relation(nation,t)+(sharedEnemy(t)?25:0)+Math.min(20,commonThreat(t))+(strength<30?10:0)+(reliability(t)-65)*.4>=60;command({action:useful?'accept_alliance':'reject_alliance',target:t});}
 if(day>=5&&day%10===5&&partners<2){const candidate=nations.filter(t=>t!==nation&&!game.eliminated?.includes(t)&&!nationWars(nation,t)&&!allied(nation,t)&&(sharedEnemy(t)||commonThreat(t)>=10)&&relation(nation,t)>=35&&!(game.allianceOffers||[]).some(o=>o.from===nation&&o.to===t)).sort((a,b)=>(relation(nation,b)+commonThreat(b)+(sharedEnemy(b)?25:0))-(relation(nation,a)+commonThreat(a)+(sharedEnemy(a)?25:0)))[0];if(candidate)command({action:'offer_alliance',target:candidate});}
 const available=own.filter(id=>game.provinces[id]?.owner===nation&&!game.queues.some(q=>q.province===id));const militaryAvailable=available.filter(id=>!(game.demilitarized||[]).some(z=>z.province===id&&z.nation===nation&&z.endsDay>game.elapsedDays));
 const recruitmentScore=id=>{const enemies=BYID.get(id).neighbors.filter(n=>nationWars(nation,game.provinces[n]?.controller));const nearby=knownArmies().filter(a=>a.nation===nation&&a.location===id&&a.status==='stationed').reduce((sum,a)=>sum+a.troops,0);return (id===CAPITALS[nation]?12:0)+enemies.length*8-Math.min(nearby,60)*.3;};const base=[...militaryAvailable].sort((a,b)=>recruitmentScore(b)-recruitmentScore(a))[0];
 // Mobilization scales with sustainable income, food and wartime needs, including queued troops.
 const mobilization=economyReport(nation),pending=game.queues.filter(q=>q.nation===nation&&q.type==='recruit');
 const mix=({GB:[.72,.12,.16],FR:[.55,.20,.25],PR:[.65,.20,.15],AT:[.65,.15,.20],RU:[.65,.20,.15],ES:[.70,.15,.15],OT:[.55,.30,.15],SW:[.70,.15,.15],PL:[.50,.35,.15],NL:[.70,.10,.20],PT:[.75,.10,.15],IT:[.70,.15,.15]})[nation]||[.65,.20,.15];const composition=[...armies,...pending];const recruitType=['infantry','cavalry','artillery'].filter(t=>t==='infantry'||(t==='artillery'?reserves.iron>=16:reserves.food>=12)).sort((a,b)=>{const deficit=t=>mix[['infantry','cavalry','artillery'].indexOf(t)]*(composition.length+1)-composition.filter(u=>u.unitType===t).length;return deficit(b)-deficit(a);})[0];
 const projectedTroops=strength+knownFleets().filter(f=>f.nation===nation).reduce((n,f)=>n+(f.cargo?.troops||0),0)+pending.reduce((n,q)=>n+unitStats(q).count,0)+unitStats({unitType:recruitType}).count;
 const foodCapacity=Math.floor((mobilization.production.food+Math.max(0,reserves.food-foodTarget)/14)*20*(NATIONAL_TRAITS[nation]?.landSupply||1));
 const cashCapacity=Math.max(0,Math.floor(mobilization.income-knownFleets().filter(f=>f.nation===nation).length))*60;
 const troopTarget=Math.min(foodCapacity,cashCapacity,own.reduce((sum,id)=>sum+(game.provinces[id]?.owner===nation?1:.35),0)*(atWar?24:16)+48);
 const formationLimit=Math.min(100,Math.max(4,Math.ceil(troopTarget/12)));
 if(base&&day%(atWar?2:3)===0&&armies.length+pending.length<formationLimit&&projectedTroops<=troopTarget&&game.treasury[nation]>=unitStats({unitType:recruitType}).cost+cashReserve&&mobilization.netIncome>=0&&!game.supplyShortages?.[nation]&&reserves.food>=foodTarget)command({action:'recruit',province:base,unitType:recruitType});
 else if(day%5===0&&game.treasury[nation]>=85+cashReserve){const investment=available.filter(id=>game.provinces[id].industry<3&&!BYID.get(id).neighbors.some(n=>nationWars(nation,game.provinces[n]?.controller))).map(id=>{const resource=BYID.get(id).resource;const target=resource==='food'?foodTarget:80;return {id,score:(RESOURCES.includes(resource)?Math.max(0,target-reserves[resource]):0)+(resource==='food'?10+Math.max(0,budget.foodDemand-budget.production.food)*5:0)+(id===CAPITALS[nation]?3:0)-(game.provinces[id].industry||0)*5};}).sort((a,b)=>b.score-a.score)[0];if(investment){const id=investment.id,p=game.provinces[id],resource=BYID.get(id).resource,b={food:'farm',iron:'mine',timber:'lumbermill'}[resource];const report=economyReport(nation);if(report.netIncome<2&&report.production.food>=report.foodDemand&&(p.tradingpost||0)<3)command({action:'upgrade_building',province:id,building:'tradingpost'});else if(b&&(p[b]||0)<3&&(p.industry||0)>=1)command({action:'upgrade_building',province:id,building:b});else command({action:'build',province:id});}}
 if(strategicPlan.posture!=='recovery'&&day>=10&&day%10===0&&!game.wars.some(w=>w.includes(nation))&&strength>=40&&!game.supplyShortages?.[nation]){
 const borders=new Set(own.flatMap(id=>BYID.get(id).neighbors).map(id=>game.provinces[id]?.controller).filter(t=>t&&t!==nation&&!allied(nation,t)&&!protectedTreaty(nation,t)));
 const rivals=[...borders].map(t=>({nation:t,strength:Math.max(24,Object.values(game.provinces).filter(p=>p.controller===t).length*8,knownArmies().filter(a=>a.nation===t).reduce((sum,a)=>sum+a.troops*unitStats(a).defense,0))})).filter(t=>relation(nation,t.nation)<20&&strength>=t.strength*1.6+12).sort((a,b)=>a.strength-b.strength);
 if(rivals.length)command({action:'declare_war',target:rivals[0].nation});
 }
 if(day%5===0){const port=available.find(id=>PORTS.has(id)&&!blockadedPorts().includes(id));const fleets=knownFleets().filter(f=>f.nation===nation);if(port&&fleets.length<3&&!game.queues.some(q=>q.province===port)){const level=game.provinces[port].shipyard||0;const target=fleets.length>=2?3:fleets.length===1?2:1;if(level<target&&game.treasury[nation]>=80&&reserves.timber>=20&&reserves.iron>=16)command({action:'upgrade_building',province:port,building:'shipyard'});else if(level>=target&&game.treasury[nation]>=120&&reserves.timber>=35&&reserves.iron>=20)command({action:'build_ship',province:port,shipType:['transport','frigate','line'][target-1]});}for(const f of fleets.filter(f=>!f.route.length&&!f.cargo&&(f.hp??SHIPS[f.shipType].hp)>=SHIPS[f.shipType].hp*.6)){const targets=knownFleets().filter(e=>nationWars(nation,e.nation)&&!e.route.length&&e.location!==f.location&&seaRoute(f.location,e.location)?.length&&SHIPS[f.shipType].attack>=SHIPS[e.shipType].attack).sort((a,b)=>seaRoute(f.location,a.location).length-seaRoute(f.location,b.location).length);if(targets.length){command({action:'sail',fleet:f.id,destination:targets[0].location});}else if(!game.supplyShortages?.[nation]&&strategicPlan.posture!=='recovery'){const occupied=new Set(fleets.filter(e=>e.id!==f.id&&e.shipType!=='transport').map(e=>e.route?.at(-1)||e.location));const ports=[...PORTS].filter(id=>nationWars(nation,game.provinces[id]?.controller)&&!occupied.has(id)&&seaRoute(f.location,id)!==null&&!knownFleets().some(e=>nationWars(nation,e.nation)&&e.location===id&&e.shipType!=='transport')).map(id=>({id,score:provinceYield(id,game.provinces[id])+(BYID.get(id).resource==='food'?12:0)+(game.provinces[id].tradingpost||0)*3-seaRoute(f.location,id).length*3+(id===f.location?8:0)})).sort((a,b)=>b.score-a.score);if(ports.length&&ports[0].id!==f.location)command({action:'sail',fleet:f.id,destination:ports[0].id});}}}
 // AI amphibious operations: one transport, only during an existing war.
 if(game.wars.some(w=>w.includes(nation))&&!game.supplyShortages?.[nation]){
 const transports=knownFleets().filter(f=>f.nation===nation&&(f.cargo||f.shipType==='transport'));
 const port=available.find(id=>PORTS.has(id)&&!blockadedPorts().includes(id));
 if(!transports.length&&port&&day%5===0&&game.treasury[nation]>=100&&!game.queues.some(q=>q.nation===nation&&q.type==='ship'))command({action:'build_ship',province:port,shipType:'transport'});
 for(const f of transports.filter(f=>!f.route.length)){
 if(f.cargo){const hostile=id=>nationWars(nation,game.provinces[id]?.controller)&&!allied(nation,game.provinces[id]?.controller);const defense=id=>knownArmies().filter(a=>a.location===id&&a.nation!==nation&&a.status==='stationed').reduce((sum,a)=>sum+a.troops*unitStats(a).defense*a.morale/100,0)*(1+(game.provinces[id]?.fort||0)*.25);const power=f.cargo.troops*unitStats(f.cargo).attack*f.cargo.morale/100;
 const targets=[...PORTS].filter(id=>hostile(id)&&visible.has(id)&&seaRoute(f.location,id)!==null&&power>=defense(id)*1.6+8&&!knownFleets().some(e=>e.location===id&&nationWars(nation,e.nation)&&e.shipType!=='transport')).sort((a,b)=>seaRoute(f.location,a).length-seaRoute(f.location,b).length);
 if(targets.length){if(targets[0]===f.location)command({action:'disembark',fleet:f.id});else command({action:'sail',fleet:f.id,destination:targets[0]});}else if(game.provinces[f.location]?.controller===nation)command({action:'disembark',fleet:f.id});else{const safe=own.find(id=>PORTS.has(id)&&seaRoute(f.location,id)?.length);if(safe)command({action:'sail',fleet:f.id,destination:safe});}
 }else if(game.provinces[f.location]?.controller===nation){const ready=armies.find(a=>a.location===f.location&&a.status==='stationed'&&a.troops>=12&&a.morale>=75);if(ready)command({action:'embark',fleet:f.id,army:ready.id,amount:Math.min(SHIPS[f.shipType].capacity,ready.troops)});else{const candidate=armies.find(a=>a.status==='stationed'&&a.troops>=12&&a.morale>=75&&shortestRoute(a.location,f.location)?.every(id=>game.provinces[id].controller===nation));if(candidate)command({action:'march',army:candidate.id,destination:f.location,attack:false});}}
 else{const safe=own.find(id=>PORTS.has(id)&&seaRoute(f.location,id)?.length);if(safe)command({action:'sail',fleet:f.id,destination:safe});}
 }
 }
 // Defensive investment: protect threatened strategic provinces before expanding.
 if(day%3===0&&game.treasury[nation]>=100&&reserves.timber>=10&&reserves.iron>=12){const threatened=available.filter(id=>(game.provinces[id].fort||0)<3).map(id=>({id,score:(id===CAPITALS[nation]?8:0)+(PORTS.has(id)?3:0)+BYID.get(id).neighbors.filter(n=>nationWars(nation,game.provinces[n]?.controller)).length*5})).filter(p=>p.score>=8).sort((a,b)=>b.score-a.score);if(threatened.length)command({action:'fortify',province:threatened[0].id});}
 // Repair damaged AI warships at safe home ports.
 for(const f of knownFleets()){if(f.nation===nation&&!f.route.length&&game.provinces[f.location]?.controller===nation&&f.hp<SHIPS[f.shipType].hp*.75&&game.treasury[nation]>=35)command({action:'repair_ship',fleet:f.id});}
 // Emergency homeland defense: a lone capital army must not watch its country disappear.
 if(atWar){
 const occupied=WORLD.regions.filter(p=>p.owner===nation&&nationWars(nation,game.provinces[p.id]?.controller));
 const enemies=knownArmies().filter(e=>nationWars(nation,e.nation)&&!allied(nation,e.nation));
 const committed=new Set(armies.map(a=>a.route?.at(-1)).filter(Boolean));
 // Emergency recruitment uses ordinary production orders and actual national resources.
 if(occupied.length&&pending.length<2&&strength+pending.reduce((v,q)=>v+unitStats(q).count,0)<Math.max(36,own.length*16)){
 const emergencyBases=militaryAvailable.filter(id=>!game.queues.some(q=>q.province===id)).sort((a,b)=>recruitmentScore(b)-recruitmentScore(a));
 for(const id of emergencyBases.slice(0,2-pending.length)){
 if(game.treasury[nation]<UNIT_TYPES.infantry.cost+5||reserves.food<foodTarget+6||reserves.iron<4)break;
 command({action:'recruit',province:id,unitType:'infantry'});
 }
 }
 // Concentrate local forces against defended homeland objectives before issuing solo orders.
 for(const p of occupied.filter(p=>!committed.has(p.id))){
 const defense=enemies.filter(e=>e.location===p.id).reduce((v,e)=>v+e.troops*unitStats(e).defense*e.morale/100,0)*terrainDefense(p.id)*(1+(game.provinces[p.id]?.fort||0)*.25);
 if(!defense)continue;
 const ready=armies.filter(a=>a.status==='stationed'&&a.morale>=55&&a.troops>=4&&game.provinces[a.location]?.controller===nation);
 const power=a=>a.troops*unitStats(a).attack*a.morale/100;
 for(const origin of p.neighbors.filter(id=>game.provinces[id]?.controller===nation)){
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
 const threatened=own.filter(id=>id!==a.location&&!committed.has(id)).map(id=>{
 const route=shortestRoute(a.location,id,p=>game.provinces[p]?.controller===nation);
 const nearby=enemies.filter(e=>BYID.get(id).neighbors.includes(e.location));
 const threat=nearby.reduce((v,e)=>v+e.troops*unitStats(e).attack*e.morale/100,0);
 const defenders=armies.filter(b=>b.id!==a.id&&(b.location===id&&b.status==='stationed'||b.route?.at(-1)===id)).reduce((v,b)=>v+b.troops*unitStats(b).defense*b.morale/100,0);
 const strategic=(id===CAPITALS[nation]?25:0)+(PORTS.has(id)?5:0)+(game.provinces[id]?.industry||0)*4;
 const enemyETA=nearby.length?Math.min(...nearby.map(e=>legTime(e.location,id)/unitStats(e).speed)):Infinity;
 const ownETA=route?.length?travelTime(a.location,route)/unitStats(a).speed:Infinity;
 return {id,route,threat,score:Math.min(threat,power)*2+strategic-defenders*2-ownETA*.4+(ownETA<=enemyETA?18:0)};
 }).filter(p=>p.route?.length&&p.threat>0&&p.score>0).sort((x,y)=>y.score-x.score);
 if(threatened.length&&command({action:'march',army:a.id,destination:threatened[0].id,attack:false}))committed.add(threatened[0].id);
 }
 }
 if(day%2!==0&&!atWar)continue;
 const assigned=new Set(armies.flatMap(a=>a.route||[]));
 // Retain a mobile homeland reserve when the nation has sufficient formations.
 const reservePool=armies.filter(a=>a.status==='stationed'&&a.morale>=65&&game.provinces[a.location]?.controller===nation&&a.location!==CAPITALS[nation]&&!BYID.get(a.location).neighbors.some(id=>nationWars(nation,game.provinces[id]?.controller))).sort((a,b)=>b.troops-a.troops);
 const reserveIds=new Set();let reserveStrength=0;const reserveTarget=armies.length>=3?strength*(strategicPlan.posture==='recovery'?Math.max(.3,doctrine.reserve):doctrine.reserve):0;
 // Preserve reserve assignments across turns while formations remain eligible.
 const priorReserves=new Set(strategicPlan.reserveIds||[]);
 reservePool.sort((a,b)=>Number(priorReserves.has(b.id))-Number(priorReserves.has(a.id))||b.troops-a.troops);
 for(const a of reservePool){if(reserveStrength>=reserveTarget)break;reserveIds.add(a.id);reserveStrength+=a.troops;}
 strategicPlan.reserveIds=[...reserveIds];

 // Recover original homeland provinces using reachable friendly staging areas.
 if(!game.supplyShortages?.[nation]){const lost=WORLD.regions.filter(p=>p.owner===nation&&nationWars(nation,game.provinces[p.id]?.controller)).sort((a,b)=>Number(b.id===CAPITALS[nation])-Number(a.id===CAPITALS[nation]));for(const objective of lost){if(assigned.has(objective.id))continue;const staging=objective.neighbors.filter(id=>game.provinces[id]?.controller===nation);if(!staging.length)continue;const target=staging.sort((a,b)=>armies.filter(u=>u.location===b).reduce((v,u)=>v+u.troops,0)-armies.filter(u=>u.location===a).reduce((v,u)=>v+u.troops,0))[0];if(assigned.has(target))continue;const defense=knownArmies().filter(e=>e.location===objective.id&&nationWars(nation,e.nation)).reduce((v,e)=>v+e.troops*unitStats(e).defense*e.morale/100,0)*terrainDefense(objective.id)*(1+(game.provinces[objective.id]?.fort||0)*.25);const local=armies.filter(a=>a.location===target&&a.status==='stationed'&&a.morale>=70);const power=local.reduce((v,a)=>v+a.troops*unitStats(a).attack*a.morale/100,0);if(power>=defense*1.6+10)continue;const reserve=armies.filter(a=>a.status==='stationed'&&a.location!==target&&a.location!==CAPITALS[nation]&&a.morale>=70&&a.troops>=8&&game.provinces[a.location]?.controller===nation&&!BYID.get(a.location).neighbors.some(id=>nationWars(nation,game.provinces[id]?.controller))).map(a=>({a,route:shortestRoute(a.location,target,id=>game.provinces[id]?.controller===nation)})).filter(v=>v.route?.length).sort((a,b)=>a.route.length-b.route.length||b.a.troops-a.a.troops)[0];if(reserve&&command({action:'march',army:reserve.a.id,destination:target,attack:false})){assigned.add(target);break;}}}

 // Strategic homeland response: mobilize reserves against deep incursions, not just border threats.
 if(!game.supplyShortages?.[nation]){
 const invaders=knownArmies().filter(e=>nationWars(nation,e.nation)&&game.provinces[e.location]?.controller===nation);
 const objectives=invaders.map(e=>({id:e.location,power:e.troops*unitStats(e).attack*e.morale/100})).sort((a,b)=>b.power-a.power);
 for(const obj of objectives){const local=armies.filter(a=>a.location===obj.id||a.route?.at(-1)===obj.id).reduce((v,a)=>v+a.troops*unitStats(a).defense*a.morale/100,0);if(local>=obj.power*1.5)continue;
 const reserve=armies.filter(a=>a.status==='stationed'&&a.location!==obj.id&&a.location!==CAPITALS[nation]&&a.morale>=65&&a.troops>=8&&game.provinces[a.location]?.controller===nation).map(a=>({a,route:shortestRoute(a.location,obj.id)})).filter(v=>v.route?.length&&v.route.every(id=>game.provinces[id]?.controller===nation)).sort((a,b)=>a.route.length-b.route.length||b.a.troops-a.a.troops)[0];if(reserve&&command({action:'march',army:reserve.a.id,destination:obj.id,attack:false}))assigned.add(obj.id);}
 }

 const threats=own.map(id=>{const adjacent=BYID.get(id).neighbors;const enemy=knownArmies().filter(e=>nationWars(nation,e.nation)&&!allied(nation,e.nation)&&(e.route?.includes(id)|| (adjacent.includes(e.location)))).reduce((sum,e)=>sum+e.troops*unitStats(e).attack*e.morale/100,0);const defense=armies.filter(a=>(a.location===id&&a.status==='stationed')||a.route?.at(-1)===id).reduce((sum,a)=>sum+a.troops*unitStats(a).defense*a.morale/100,0)*(1+(game.provinces[id]?.fort||0)*.25)*terrainDefense(id);return {id,enemy,defense,score:enemy-defense+(id===CAPITALS[nation]?20:0)+(PORTS.has(id)?5:0)+provinceYield(id,game.provinces[id])*2+Math.min(40,(corridorValue.get(id)||0)*8)};}).filter(t=>t.enemy>0&&t.enemy>t.defense*1.25&&!assigned.has(t.id)).sort((a,b)=>b.score-a.score);
 if(threats.length){const target=threats[0].id;const reservesReady=armies.filter(a=>a.status==='stationed'&&a.location!==target&&a.morale>=65&&a.troops>=8&&(a.location!==CAPITALS[nation]||armies.some(b=>b.id!==a.id&&b.location===a.location&&b.status==='stationed'&&b.troops>=12))&&!BYID.get(a.location).neighbors.some(id=>nationWars(nation,game.provinces[id]?.controller))).map(a=>({a,route:shortestRoute(a.location,target,id=>game.provinces[id]?.controller===nation)})).filter(x=>x.route?.length).sort((a,b)=>Number(reserveIds.has(b.a.id))-Number(reserveIds.has(a.a.id))||a.route.length-b.route.length||b.a.troops-a.a.troops);if(reservesReady.length&&command({action:'march',army:reservesReady[0].a.id,destination:target,attack:false}))assigned.add(target);}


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
 if(taskForce.length>=2&&taskPower>=defense*doctrine.ratio+8&&!incoming.length&&!assigned.has(objective)&&!protectedTreaty(nation,game.provinces[objective]?.controller)){
 if(command({action:'march_group',armies:taskForce.map(a=>a.id),destination:objective,attack:true}))assigned.add(objective);
 }else if(incoming.length&&local.length&&power<defense*doctrine.ratio+8){
 for(const a of local)orderedArmies.add(a.id);
 }else if(local.length&&local.length<4&&(types.size<2||power<defense*doctrine.ratio+8)){
 const support=ready.filter(a=>a.location!==staging&&!BYID.get(a.location).neighbors.some(id=>nationWars(nation,game.provinces[id]?.controller))).map(a=>({a,route:shortestRoute(a.location,staging,id=>game.provinces[id]?.controller===nation)})).filter(x=>x.route?.length&&x.route.every(id=>game.provinces[id]?.controller===nation)).sort((x,y)=>Number(types.has(x.a.unitType))-Number(types.has(y.a.unitType))||x.route.length-y.route.length)[0];
 if(support&&command({action:'march',army:support.a.id,destination:staging,attack:false})){assigned.add(staging);for(const a of local)orderedArmies.add(a.id);}
 }
 }
 // Coordinate with allied armies already attacking a common enemy, without exposing home capitals.
 if(!game.supplyShortages?.[nation]){const alliedTargets=new Set(knownArmies().filter(a=>a.nation!==nation&&allied(nation,a.nation)&&a.route?.length).map(a=>a.route.at(-1)).filter(id=>nationWars(nation,game.provinces[id]?.controller)));for(const id of alliedTargets){if(assigned.has(id))continue;const candidates=armies.filter(a=>!reserveIds.has(a.id)&&strategicPlan.posture!=='recovery'&&a.status==='stationed'&&a.morale>=75&&a.troops>=12&&a.location!==CAPITALS[nation]&&BYID.get(a.location).neighbors.includes(id));const enemy=knownArmies().filter(a=>a.location===id&&nationWars(nation,a.nation)).reduce((v,a)=>v+a.troops*unitStats(a).defense*a.morale/100,0)*terrainDefense(id)*(1+(game.provinces[id]?.fort||0)*.25);const alliedPower=knownArmies().filter(a=>a.nation!==nation&&allied(nation,a.nation)&&a.route?.at(-1)===id).reduce((v,a)=>v+a.troops*unitStats(a).attack*a.morale/100,0);const lead=candidates.sort((a,b)=>b.troops-a.troops)[0];if(lead&&lead.troops*unitStats(lead).attack*lead.morale/100+alliedPower>=enemy*1.8+10&&lead.troops*unitStats(lead).attack*lead.morale/100>=enemy*.7&&command({action:'march',army:lead.id,destination:id,attack:true})){assigned.add(id);break;}}}

 // Stage mixed formations on safe friendly frontiers, preserving capital garrisons.
 if(!game.supplyShortages?.[nation]){const fronts=own.filter(id=>BYID.get(id).neighbors.some(t=>nationWars(nation,game.provinces[t]?.controller))).sort((a,b)=>Number(objectiveStaging.includes(b))-Number(objectiveStaging.includes(a)));const ready=armies.filter(a=>a.status==='stationed'&&a.morale>=75&&a.troops>=8&&a.location!==CAPITALS[nation]&&game.provinces[a.location]?.controller===nation);for(const id of fronts){if(assigned.has(id))continue;const local=ready.filter(a=>a.location===id);if(!local.length||local.length>=3)continue;const types=new Set(local.map(a=>a.unitType));const support=ready.filter(a=>a.location!==id&&!reserveIds.has(a.id)&&!types.has(a.unitType)&&!fronts.includes(a.location)).map(a=>({a,route:shortestRoute(a.location,id)})).filter(x=>x.route?.length&&x.route.every(t=>game.provinces[t]?.controller===nation)).sort((a,b)=>a.route.length-b.route.length)[0];if(support&&command({action:'march',army:support.a.id,destination:id,attack:false})){assigned.add(id);break;}}}

 const hostilePower=id=>knownArmies().filter(e=>nationWars(nation,e.nation)&&(e.location===id||e.route?.at(-1)===id)).reduce((v,e)=>v+e.troops*unitStats(e).attack*e.morale/100,0);
 const friendlyPower=id=>armies.filter(a=>a.location===id&&a.status==='stationed').reduce((v,a)=>v+a.troops*unitStats(a).defense*a.morale/100,0);
 for(const a of armies.filter(a=>a.status==='stationed'&&game.provinces[a.location]?.controller===nation)){const adjacent=BYID.get(a.location).neighbors;const danger=Math.max(hostilePower(a.location),...adjacent.map(hostilePower));if(a.morale>=45&&danger<=friendlyPower(a.location)*2.2)continue;if(a.location===CAPITALS[nation])continue;const safe=adjacent.filter(id=>game.provinces[id]?.controller===nation&&hostilePower(id)===0&&!adjacent.includes(undefined)).sort((x,y)=>Math.max(...BYID.get(x).neighbors.map(hostilePower),0)-Math.max(...BYID.get(y).neighbors.map(hostilePower),0));if(safe.length&&command({action:'march',army:a.id,destination:safe[0],attack:false}))assigned.add(safe[0]);}

 // Reinforce threatened home provinces with nearby reserves before offensive orders.
 // Track commitments by hostile nation so independent fronts can receive offensive attention.
 const frontCommitments=new Map();
 for(const a of armies){const dest=a.route?.at(-1);const t=game.provinces[dest]?.controller;if(t&&nationWars(nation,t))frontCommitments.set(t,(frontCommitments.get(t)||0)+a.troops);}

 // Concentrate two compatible formations at a friendly staging province before a difficult assault.
 if(!threats.length&&!game.supplyShortages?.[nation]){
 const ready=armies.filter(a=>a.status==='stationed'&&a.morale>=75&&a.troops>=8&&game.provinces[a.location]?.controller===nation);
 const fronts=ready.filter(a=>BYID.get(a.location).neighbors.some(id=>nationWars(nation,game.provinces[id]?.controller)&&!allied(nation,game.provinces[id]?.controller)));
 for(const lead of fronts){const targets=BYID.get(lead.location).neighbors.filter(id=>nationWars(nation,game.provinces[id]?.controller)&&!allied(nation,game.provinces[id]?.controller));const power=a=>a.troops*unitStats(a).attack*a.morale/100;const required=Math.min(...targets.map(id=>8+1.5*terrainDefense(id)*(1+(game.provinces[id].fort||0)*.25)*knownArmies().filter(e=>e.location===id&&e.status==='stationed'&&nationWars(nation,e.nation)).reduce((n,e)=>n+e.troops*unitStats(e).defense*e.morale/100*1.08,0)));if(power(lead)>=required||assigned.has(lead.location))continue;
 const support=ready.filter(a=>a.id!==lead.id&&a.location!==lead.location&&!reserveIds.has(a.id)&&a.unitType===lead.unitType&&a.troops+lead.troops<=100&&power(a)+power(lead)>=required&&!BYID.get(a.location).neighbors.some(id=>nationWars(nation,game.provinces[id]?.controller))).map(a=>({a,route:shortestRoute(a.location,lead.location)})).filter(x=>x.route?.length&&x.route.every(id=>game.provinces[id]?.controller===nation)).sort((a,b)=>a.route.length-b.route.length)[0];
 if(support&&command({action:'march',army:support.a.id,destination:lead.location,attack:false,mergeOnArrival:true})){assigned.add(lead.location);break;}
 }
 }
 if(!threats.length&&!game.supplyShortages?.[nation]){const ready=armies.filter(a=>a.status==='stationed'&&a.morale>=75&&a.troops>=8&&game.provinces[a.location]?.controller===nation&&a.location!==CAPITALS[nation]);for(const origin of new Set(ready.map(a=>a.location))){const force=ready.filter(a=>a.location===origin&&!reserveIds.has(a.id)).slice(0,4);if(force.length<2)continue;const power=force.reduce((n,a)=>n+a.troops*unitStats(a).attack*a.morale/100,0);const targets=BYID.get(origin).neighbors.filter(id=>nationWars(nation,game.provinces[id]?.controller)&&!protectedTreaty(nation,game.provinces[id]?.controller)&&!assigned.has(id)).map(id=>({id,defense:knownArmies().filter(e=>e.location===id&&e.status==='stationed'&&nationWars(nation,e.nation)).reduce((n,e)=>n+e.troops*unitStats(e).defense*e.morale/100*1.08,0)*terrainDefense(id)*(1+(game.provinces[id].fort||0)*.25)})).filter(t=>power>=t.defense*1.5+8&&force.every(a=>a.troops*unitStats(a).attack*a.morale/100<t.defense*1.5+8)) .sort((a,b)=>(objectivePriority(b.id)-b.defense)-(objectivePriority(a.id)-a.defense));if(targets.length&&command({action:'march_group',armies:force.map(a=>a.id),destination:targets[0].id,attack:true})){assigned.add(targets[0].id);break;}}}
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
function coastalDefense(now){for(const f of Object.values(game.fleets||{})){const p=game.provinces[f.location];if(f.route.length||!p||!PORTS.has(f.location)||!p.fort||!nationWars(f.nation,p.controller)||allied(f.nation,p.controller)||now<(f.nextCoastalFire||0))continue;f.nextCoastalFire=now+Math.max(1000,15000*REALTIME_SCALE);f.hp=Math.max(0,(f.hp??SHIPS[f.shipType].hp)-p.fort*4);event('Coastal batteries at '+BYID.get(f.location).name+' damaged a '+NAMES[f.nation]+' ship.');if(!f.hp){delete game.fleets[f.id];event(NAMES[f.nation]+' ship sunk by coastal defenses.');}}}
function navalCombat(now){game.navalBattles=(game.navalBattles||[]).filter(b=>b.expires>now);const fleets=Object.values(game.fleets||{});for(const f of fleets){if(!game.fleets[f.id])continue;const stats=SHIPS[f.shipType];if(!stats)continue;f.hp??=stats.hp;if(now<(f.nextCombat||0))continue;const enemy=[...fleets].sort((a,b)=>Number(b.id===f.attackTarget)-Number(a.id===f.attackTarget)||Number(a.shipType==='transport')-Number(b.shipType==='transport')).find(e=>game.fleets[e.id]&&e.id!==f.id&&((!f.route.length&&!e.route.length&&e.location===f.location)||(f.route.length&&e.route.length&&((f.location===e.location&&f.route[0]===e.route[0])||(f.location===e.route[0]&&f.route[0]===e.location))&&Math.abs(f.arriveAt-e.arriveAt)<=15000*REALTIME_SCALE))&&now>=(e.nextCombat||0)&&nationWars(f.nation,e.nation)&&!allied(f.nation,e.nation)&&SHIPS[e.shipType]);if(!enemy)continue;const es=SHIPS[enemy.shipType];enemy.hp??=es.hp;f.hp=Math.max(0,f.hp-es.attack*formationBonus(enemy,'offense'));enemy.hp=Math.max(0,enemy.hp-stats.attack*formationBonus(f,'offense'));f.nextCombat=enemy.nextCombat=now+Math.max(1000,10000*REALTIME_SCALE);const key=[f.id,enemy.id].sort().join(':');game.navalBattles=game.navalBattles.filter(b=>b.id!==key);game.navalBattles.push({id:key,from:f.location,to:f.route[0]||f.location,nations:[f.nation,enemy.nation],ships:[f,enemy].map(ship=>({nation:ship.nation,level:{transport:1,frigate:2,line:3}[ship.shipType],hp:Math.round(ship.hp),maxHp:SHIPS[ship.shipType].hp,troops:ship.cargo?.troops||0})),expires:f.nextCombat});dirty();event(f.route.length?'Naval engagement at sea between '+BYID.get(f.location).name+' and '+BYID.get(f.route[0]).name+'.':'Naval engagement near '+BYID.get(f.location).name+'.');for(const ship of [f,enemy])if(ship.hp<=0){delete game.fleets[ship.id];event(NAMES[ship.nation]+' ship sunk'+(ship.cargo?' with '+ship.cargo.troops+' embarked troops':'')+'.');}}}
function blockadedPorts(){return [...PORTS].filter(id=>Object.values(game.fleets||{}).some(f=>f.location===id&&!f.route.length&&nationWars(f.nation,game.provinces[id].controller)&&!allied(f.nation,game.provinces[id].controller)));}
const RESOURCES=['food','iron','timber'];
function stock(nation){game.resources??={};return game.resources[nation]??={food:100,iron:80,timber:80};}
function spendResources(nation,cost){const st=stock(nation);for(const [key,amount] of Object.entries(cost))if(st[key]<amount)throw Error('Need '+amount+' '+key+'.');for(const [key,amount] of Object.entries(cost))st[key]-=amount;}
function occupationFactor(p){return p.owner===p.controller?1:0.7;}
function territorialTax(n){const held=Object.values(game.provinces).filter(p=>p.controller===n),legal=held.filter(p=>p.owner===n).length,occupied=held.length-legal;return ((legal?Math.max(1,Math.floor(legal/4)):0)+occupied*.6/4)*(NATIONAL_TRAITS[n]?.treasury||1);}
function provinceYield(id,p){const base=2+[...id].reduce((n,c)=>n+c.charCodeAt(0),0)%3;const specialization={food:'farm',iron:'mine',timber:'lumbermill'}[BYID.get(id)?.resource];return Math.max(1,Math.floor(base*(1+0.5*(p.industry||0)+0.25*(p[specialization]||0))*(p.morale??100)/100*occupationFactor(p)));}
function marketView(){game.marketStock??={food:600,iron:600,timber:600};return Object.fromEntries(RESOURCES.map(k=>{const available=game.marketStock[k],base={food:2,iron:4,timber:3}[k],buy=Math.max(2,Math.min(base*3,Math.round(base*(1+(600-available)/900))));return [k,{available,buy,sell:buy-1}]}));}
function withdrawExpiredPassage(){for(const a of Object.values(game.armies)){const host=game.provinces[a.location]?.controller;if(!host||host===a.nation||passage(a.nation,host)||nationWars(a.nation,host))continue;const routes=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===a.nation).map(id=>shortestRoute(a.location,id,p=>game.provinces[p]?.controller===host||game.provinces[p]?.controller===a.nation)).filter(r=>r&&r.length).sort((x,y)=>x.length-y.length);if(!routes.length)continue;delete a.bombardTarget;delete a.supportTarget;delete a.attackAuthorized;delete a.mergeOnArrival;a.route=[];a.location=routes[0][routes[0].length-1];a.status='stationed';a.origin=null;a.arriveAt=0;a.departAt=0;delete a.groupId;event(NAMES[a.nation]+' withdrew troops after diplomatic access ended.');dirty();}}
const HISTORICAL_EVENTS=[{id:'armed-neutrality',year:1780,month:7,day:1,n:['RU','GB'],delta:-12,title:'Armed neutrality challenges British maritime policy',art:'naval'},{id:'french-revolution',year:1789,month:7,day:14,n:['FR','AT'],delta:-20,title:'Revolutionary unrest in France alarms European courts',art:'revolution'},{id:'polish-constitution',year:1791,month:5,day:3,n:['PL','RU'],delta:-15,title:'Polish constitutional reform strains relations with Russia',art:'parliament'},{id:'austrian-marriage',year:1810,month:4,day:2,n:['FR','AT'],delta:25,title:'A Franco-Austrian dynastic rapprochement becomes possible',art:'marriage',peace:true}];
HISTORICAL_EVENTS.push({id:'treaty-jassy',year:1792,month:1,day:9,n:['RU','OT'],delta:12,title:'Peace negotiations at Jassy offer a diplomatic opening',art:'parliament',peace:true},{id:'amiens',year:1802,month:3,day:25,n:['GB','FR'],delta:18,title:'The Peace of Amiens offers a respite from rivalry',art:'parliament',peace:true},{id:'tilsit',year:1807,month:7,day:7,n:['FR','RU'],delta:20,title:'The meeting at Tilsit opens a diplomatic opportunity',art:'parliament',peace:true},{id:'vienna',year:1815,month:6,day:9,n:['AT','GB'],delta:15,title:'The Congress of Vienna reshapes European diplomacy',art:'parliament',peace:true});
function historicalEvents(day){game.historicalEventsSeen??=[];const now=Date.UTC(1780,0,1)+day*86400000;for(const e of HISTORICAL_EVENTS){if(now<Date.UTC(e.year,e.month-1,e.day)||game.historicalEventsSeen.includes(e.id))continue;game.historicalEventsSeen.push(e.id);const [a,b]=e.n;if(!nations.includes(a)||!nations.includes(b)||game.eliminated?.includes(a)||game.eliminated?.includes(b)||(e.peace&&nationWars(a,b)))continue;mutualRelation(a,b,e.delta);event(e.title+' — '+NAMES[a]+' / '+NAMES[b]+' relations '+(e.delta>0?'+':'')+e.delta+'.');Object.assign(game.log[0],{historical:true,art:e.art,campaignDay:day});}}
function economyDay(){game.demilitarized=(game.demilitarized||[]).filter(z=>z.endsDay>game.elapsedDays&&game.provinces[z.province]?.owner===z.nation);for(const z of game.demilitarized){const forces=Object.values(game.armies).filter(a=>a.nation===z.nation&&a.location===z.province&&a.troops>0);if(!forces.length)continue;mutualRelation(z.nation,z.beneficiary,-2);changeReliability(z.nation,-1);if(z.lastViolationDay==null||Math.floor(game.elapsedDays)-z.lastViolationDay>=7){z.lastViolationDay=Math.floor(game.elapsedDays);event(NAMES[z.nation]+' violated demilitarization at '+BYID.get(z.province).name+'.');}for(const a of forces){if(a.status==='marching'&&a.route.length)continue;const safe=BYID.get(z.province).neighbors.find(id=>game.provinces[id]?.controller===z.nation&&!game.demilitarized.some(v=>v.province===id&&v.nation===z.nation)&&!Object.values(game.armies).some(b=>b.location===id&&nationWars(a.nation,b.nation)&&b.troops>0));if(safe){a.route=[safe];delete a.attackAuthorized;delete a.bombardTarget;delete a.supportTarget;startLeg(a,Date.now());}}}game.protectorates=(game.protectorates||[]).filter(p=>{const eliminated=game.eliminated||[];if(eliminated.includes(p.subject))return false;const home=Object.values(game.provinces).filter(v=>v.owner===p.overlord),held=home.filter(v=>v.controller===p.overlord).length;const weakened=home.length>0&&held/home.length<.5&&game.provinces[CAPITALS[p.overlord]]?.controller!==p.overlord; p.independencePressure=weakened?Math.min(100,(p.independencePressure||0)+10):Math.max(0,(p.independencePressure||0)-5);if(eliminated.includes(p.overlord)||p.independencePressure>=100){event('INDEPENDENCE: '+NAMES[p.subject]+' regained sovereignty from '+NAMES[p.overlord]+'.');mutualRelation(p.subject,p.overlord,-20);return false;}return true;});for(const p of game.protectorates||[]){if((game.eliminated||[]).some(n=>n===p.subject||n===p.overlord))continue;const tribute=Math.min(Math.max(0,game.treasury[p.subject]||0),territorialTax(p.subject)*p.tribute);game.treasury[p.subject]-=tribute;game.treasury[p.overlord]=(game.treasury[p.overlord]||0)+tribute;}const day=Math.floor(game.elapsedDays);historicalEvents(day);if(day%10===0&&game.lastRelationDay!==day){game.lastRelationDay=day;for(const a of nations)for(const b of nations){if(a===b||game.eliminated?.includes(a)||game.eliminated?.includes(b)||nationWars(a,b))continue;if(allied(a,b))adjustRelation(a,b,1);else if((game.treaties||[]).some(t=>[t.from,t.to].includes(a)&&[t.from,t.to].includes(b)))adjustRelation(a,b,1);else{const v=game.relationChanges?.[a+':'+b]||0;if(v)adjustRelation(a,b,-Math.sign(v));}}}marketView();for(const k of RESOURCES)game.marketStock[k]=game.marketStock[k]+Math.min(40,Math.max(0,600-game.marketStock[k]))-Math.min(40,Math.max(0,game.marketStock[k]-600));const treatyCount=(game.treaties||[]).length;game.treaties=(game.treaties||[]).filter(t=>t.endsDay==null||t.endsDay>game.elapsedDays);if(game.treaties.length<treatyCount)withdrawExpiredPassage();game.tradeOffers=(game.tradeOffers||[]).filter(o=>o.expires>Math.floor(game.elapsedDays));const blocked=new Set(blockadedPorts());for(const n of nations){const st=stock(n);for(const [id,p] of Object.entries(game.provinces)){if(p.controller!==n)continue;if(p.owner!==n){const garrison=Object.values(game.armies).filter(a=>a.nation===n&&a.location===id&&a.status==='stationed').reduce((v,a)=>v+a.troops,0);p.unrest=Math.max(0,Math.min(100,(p.unrest??2)+(garrison>=20?-4:3)));if(p.unrest>=70)p.morale=Math.max(25,(p.morale??75)-4);if(p.unrest>=100&&garrison===0&&nationWars(n,p.owner)&&!(game.eliminated||[]).includes(p.owner)&&!Object.values(game.armies).some(a=>a.nation===n&&a.location===id&&a.troops>0)){const restored=p.owner;p.controller=restored;p.unrest=20;p.morale=45;game.queues=game.queues.filter(q=>q.province!==id);event('PROVINCIAL UPRISING: Resistance fighters in '+BYID.get(id).name+' expelled the occupation administration of '+NAMES[n]+' and restored control to '+NAMES[restored]+'.',{military:true,province:id,nations:[n,restored],art:'occupation'});continue;}}else p.unrest=Math.max(0,(p.unrest??2)-2);p.morale=Math.min(p.owner===n?100:75,(p.morale??100)+(game.supplyShortages?.[n]?-2:p.owner===n?3:1));p.morale=Math.max(25,p.morale);game.treasury[n]+=(Math.floor((p.tradingpost||0)*p.morale/100*(p.owner===n?1:0.6)))*(NATIONAL_TRAITS[n]?.trade||1);const resource=BYID.get(id).resource;if(RESOURCES.includes(resource)){const gross=blocked.has(id)?Math.floor(provinceYield(id,p)/2):provinceYield(id,p);const produced=(game.rebellionPenaltyUntil?.[n]||0)>day?Math.floor(gross*.75):gross;const protector=(game.protectorates||[]).find(v=>v.subject===n&&v.resourceTribute);let tribute=0;if(protector){const dest=stock(protector.overlord);tribute=Math.min(Math.floor(produced*protector.resourceTribute),Math.max(0,100000-dest[resource]));dest[resource]+=tribute;}st[resource]=Math.min(100000,st[resource]+produced-tribute);}}const troops=Object.values(game.armies).filter(a=>a.nation===n).reduce((sum,a)=>sum+a.troops,0)+Object.values(game.fleets||{}).filter(f=>f.nation===n).reduce((sum,f)=>sum+(f.cargo?.troops||0),0);const upkeep=Math.ceil(troops/60)+Object.values(game.fleets||{}).filter(f=>f.nation===n).length;const unpaid=game.treasury[n]<upkeep;game.treasury[n]=Math.max(0,game.treasury[n]-upkeep);game.upkeep??={};game.upkeep[n]={cost:upkeep,unpaid};if(unpaid){for(const a of [...Object.values(game.armies),...Object.values(game.fleets||{}).map(f=>f.cargo).filter(Boolean)])if(a.nation===n)a.morale=Math.max(0,a.morale-4);}const demand=Math.ceil(troops/20/(NATIONAL_TRAITS[n]?.landSupply||1)),shortage=st.food<demand;st.food=Math.max(0,st.food-demand);game.supplyShortages??={};if(shortage&&!game.supplyShortages[n])event(NAMES[n]+' faces an army food shortage.');if(!shortage&&game.supplyShortages[n])event(NAMES[n]+' restored army food supplies.');game.supplyShortages[n]=shortage;if(shortage){for(const a of [...Object.values(game.armies),...Object.values(game.fleets||{}).map(f=>f.cargo).filter(Boolean)])if(a.nation===n)a.morale=Math.max(0,a.morale-8);}}}
function step(now){
 if(game.winner){lastTick=now;if(saveDirty&&now-lastSaved>4000)save();return;}
 // Integrate elapsed wall time on server; clamp at 5 minutes per tick after process suspension.
 const delta=Math.max(0,Math.min(300000,now-lastTick));lastTick=now;
 reconcileCommanders();for(const l of Object.values(game.commanders||{})){if(l.status!=='available'||!l.travel||now<l.travel.arriveAt)continue;const next=l.travel.route[0],owner=game.provinces[next]?.controller;if(!owner||(owner!==l.nation&&(nationWars(l.nation,owner)||!passage(l.nation,owner)))||Object.values(game.armies).some(a=>a.location===next&&a.troops>0&&nationWars(l.nation,a.nation))){delete l.travel;event(l.name+' halted: route is no longer safe.');dirty();continue;}l.location=next;l.travel.route.shift();if(l.travel.route.length)l.travel.arriveAt=now+legTime(next,l.travel.route[0])*1000;else{delete l.travel;event(l.name+' arrived at '+BYID.get(next).name+'.');}dirty();}game.elapsedDays+=delta/(DAY_SEC*1000);reconcileRoyalReserves();const marriageDate=dateLabel();if(!game.royalEligibilityAnnouncements){game.royalEligibilityAnnouncements=Object.fromEntries(royalRoster().filter(royalEligible).map(c=>[c[0],true]));dirty();}else{for(const c of royalRoster().filter(royalEligible)){if(game.royalEligibilityAnnouncements[c[0]])continue;game.royalEligibilityAnnouncements[c[0]]=true;event('ROYAL COURT: '+c[2]+' of '+NAMES[c[1]]+' is now eligible for dynastic marriage negotiations.');dirty();}}for(const m of game.marriages||[]){if(m.ended)continue;const deceased=royalRoster().find(c=>m.spouses?.includes(c[0])&&marriageDate>=c[4]);if(deceased){m.ended=marriageDate;event('ROYAL COURT: '+deceased[2]+' has died; the dynastic marriage with '+(m.names||[]).filter(n=>n!==deceased[2]).join(' and ')+' has ended.');dirty();}}game.marriageOffers=(game.marriageOffers||[]).filter(o=>o.spouses?.every(id=>royalRoster().some(c=>c[0]===id&&royalEligible(c)))&&Math.floor(game.elapsedDays)-o.day<30);
 const historicalYear=1780+Math.floor(game.elapsedDays/365.2425);
 game.commanderAnnouncements??={};
 for(const [nation,roster] of Object.entries(HISTORICAL_COMMANDERS)){
 if(game.eliminated?.includes(nation))continue;
 for(const [id,name,year] of roster){
 if(year>historicalYear||game.commanderAnnouncements[id])continue;
 game.commanderAnnouncements[id]=true;
 if(!game.commanders?.[id])event(name+' is now available for recruitment in '+NAMES[nation]+'.');
 }
 }game.serverTime=now;
 const oldDay=Math.floor(game.elapsedDays-delta/(DAY_SEC*1000)),newDay=Math.floor(game.elapsedDays);
 if(newDay>oldDay){const n=Math.min(30,newDay-oldDay);for(let i=0;i<n;i++){for(const t of nations){const lands=Object.entries(game.provinces).filter(([,v])=>v.controller===t).length;game.treasury[t]=(game.treasury[t]||0)+territorialTax(t);}economyDay();}dirty()}
 for(const [province,b] of Object.entries(game.battles||{})){
  const units=Object.values(game.armies).filter(a=>a.location===province&&a.status==='engaged'&&a.troops>0);
  if(!nationWars(b.attacker,b.defender)){for(const a of units){a.status='stationed';if(a.nation!==game.provinces[province].controller)retreat(a,province);}delete game.battles[province];dirty();continue;}
  if(!units.some(a=>a.nation===b.attacker)||!units.some(a=>a.nation===b.defender))b.endsDay=game.elapsedDays;
  b.nextRound??=game.elapsedDays+1;
  if(game.elapsedDays<b.endsDay){
   if(game.elapsedDays>=b.nextRound){
    const attackers=units.filter(a=>a.nation===b.attacker),defenders=units.filter(a=>a.nation!==b.attacker&&nationWars(b.attacker,a.nation)||a.nation===b.defender);
    const choose=(side,enemy,defense)=>{const nation=side[0]?.nation;const chosen=b.formations?.[nation];if(chosen&&chosen!=='automatic')return chosen;const share=(list,type)=>list.reduce((n,a)=>n+((a.unitType||'infantry')===type?a.troops:0),0)/Math.max(1,list.reduce((n,a)=>n+a.troops,0));const terrain=terrainDefense(province),skill=type=>side.reduce((n,a)=>n+((a.unitType||'infantry')===type?a.troops*formationBonus(a,defense?'defense':'offense'):0),0)/Math.max(1,side.reduce((n,a)=>n+a.troops,0));return share(enemy,'cavalry')>.3?'square':defense?'defensive':terrain>1.15?'line':skill('cavalry')>.4?'flanking':skill('infantry')>.65?'line':'column';};
    const af=choose(attackers,defenders,false),df=choose(defenders,attackers,true);b.activeFormations={[b.attacker]:af,[b.defender]:df};
    const modifier=(a,f,enemy,defense)=>{const type=a.unitType||'infantry';return f==='line'?(type==='infantry'?1.1:1)*(enemy==='flanking'?.9:1):f==='column'?(defense?.95:1.08)*(enemy==='line'?.95:1):f==='square'?(enemy==='flanking'?1.18:1)*(defense?1:.85):f==='defensive'?(defense?1.12:.88):f==='flanking'?(type==='cavalry'?1.15:1)*(enemy==='square'?.85:1):1;};
    const power=(side,defense)=>side.reduce((n,a)=>n+a.troops*a.morale/100*unitStats(a)[defense?'defense':'attack']*formationBonus(a,defense?'defense':'offense')*modifier(a,defense?df:af,defense?af:df,defense),0);
    for(const nation of [b.attacker,b.defender]){if(Object.values(game.players).some(p=>p.nation===nation)&&!b.autoArtillery?.[nation])continue;const guns=Object.values(game.armies).filter(a=>a.nation===nation&&a.unitType==='artillery'&&a.troops>=3&&a.morale>=50&&((a.status==='engaged'&&a.location===province)||(a.status==='stationed'&&BYID.get(a.location)?.neighbors.includes(province))));for(const gun of guns){try{order({nation},{action:'battle_bombard',province,army:gun.id});break;}catch(e){}}}
    const ap=power(attackers,false),dp=power(defenders,true)*terrainDefense(province)*(1+.15*(game.provinces[province].fort||0));
    const attrit=(side,enemy)=>{const total=side.reduce((n,a)=>n+a.troops,0);if(!total||!enemy)return;for(const a of side){const loss=Math.min(Math.max(0,a.troops-1),Math.round(enemy*.035*a.troops/total));a.troops-=loss;a.morale=Math.max(0,a.morale-Math.min(5,Math.round(2+enemy/Math.max(1,total))));}};
    attrit(attackers,dp);attrit(defenders,ap);b.rounds=(b.rounds||0)+1;b.nextRound=game.elapsedDays+1;dirty();
   }
   continue;
  }
  const attackers=units.filter(a=>a.nation===b.attacker);
  for(const a of units)a.status='stationed';
  delete game.battles[province];
  if(attackers.length){const won=occupation(attackers[0],province,attackers,true);if(!won)for(const a of attackers.slice(1))if(game.armies[a.id])retreat(a,province);}
  dirty();
 }
 const moving=Object.values(game.armies).filter(a=>a.status==='marching'&&a.route?.length&&a.arriveAt>a.departAt&&a.troops>0);const engaged=new Set();for(let i=0;i<moving.length;i++){const a=moving[i];if(engaged.has(a.id)||!game.armies[a.id]||a.status!=='marching')continue;for(let j=i+1;j<moving.length;j++){const b=moving[j];if(engaged.has(b.id)||!game.armies[b.id]||b.status!=='marching'||!nationWars(a.nation,b.nation)||a.location!==b.route[0]||b.location!==a.route[0])continue;const da=a.arriveAt-a.departAt,db=b.arriveAt-b.departAt;const meet=(1+a.departAt/da+b.departAt/db)/(1/da+1/db);if(meet>now||meet<Math.max(a.departAt,b.departAt)||meet>Math.min(a.arriveAt,b.arriveAt))continue;const pa=a.troops*unitStats(a).attack*a.morale/100,pb=b.troops*unitStats(b).attack*b.morale/100;const winner=pa>=pb?a:b,loser=winner===a?b:a;const wp=Math.max(pa,pb),lp=Math.min(pa,pb);winner.troops=Math.max(1,winner.troops-Math.ceil(lp*.36));winner.morale=Math.max(0,winner.morale-8);loser.troops=Math.max(0,loser.troops-Math.ceil(wp*.43));loser.morale=Math.max(0,loser.morale-25);loser.route=[];loser.arriveAt=0;loser.departAt=0;loser.origin=null;loser.status='routed';delete loser.groupId;delete loser.attackAuthorized;delete loser.mergeOnArrival;if(!loser.troops)delete game.armies[loser.id];engaged.add(a.id);engaged.add(b.id);event(NAMES[winner.nation]+' intercepted '+NAMES[loser.nation]+' on the road between '+BYID.get(a.location).name+' and '+BYID.get(b.location).name+'.');dirty();break;}}
 for(const army of Object.values(game.armies)){
  if(!game.armies[army.id])continue;if(army.troops<=0){delete game.armies[army.id];dirty();continue;}
  if(newDay>oldDay&&!game.supplyShortages?.[army.nation]&&!game.upkeep?.[army.nation]?.unpaid&&['stationed','routed'].includes(army.status)&&game.provinces[army.location]?.controller===army.nation){const before=army.morale;army.morale=Math.min(100,army.morale+5*Math.min(30,newDay-oldDay));if(army.status==='routed'&&army.morale>=60){army.status='stationed';event(`${NAMES[army.nation]} army regrouped at ${BYID.get(army.location).name}.`);}if(before!==army.morale)dirty();}
  if(newDay>oldDay&&army.status==='marching'&&game.supplyShortages?.[army.nation]&&army.morale<35){army.route=[];army.arriveAt=0;army.departAt=0;army.origin=null;army.status='routed';event(NAMES[army.nation]+' army halted due to exhausted supplies and morale.');}
  if(army.status!=='marching'||!army.arriveAt)continue;
  let guard=0;
  while(army.status==='marching'&&army.route.length&&now>=army.arriveAt&&guard++<32){
   const arrivalAt=army.arriveAt;const next=army.route[0];if(game.provinces[next]?.controller!==army.nation&&!passage(army.nation,game.provinces[next]?.controller)&&(protectedTreaty(army.nation,game.provinces[next]?.controller)||allied(army.nation,game.provinces[next]?.controller)||(!army.attackAuthorized&&!nationWars(army.nation,game.provinces[next]?.controller)))){army.route=[];army.status='stationed';army.arriveAt=0;army.departAt=0;army.origin=null;delete army.attackAuthorized;delete army.mergeOnArrival;event('March halted: diplomatic permission no longer available.');break;}if(!BYID.get(army.location)?.neighbors.includes(next)){army.route=[];army.status='stationed';army.arriveAt=0;army.departAt=0;army.origin=null;delete army.attackAuthorized;delete army.mergeOnArrival;event('Land route interrupted: sea transport required.');break;}const companions=Object.values(game.armies).filter(b=>b.id!==army.id&&b.nation===army.nation&&b.status==='marching'&&b.arriveAt===arrivalAt&&b.route[0]===next&&b.troops>0&&BYID.get(b.location)?.neighbors.includes(next)&&((army.groupId&&b.groupId===army.groupId&&b.location===army.location)||(army.attackAuthorized&&b.attackAuthorized&&game.provinces[next]?.controller!==army.nation)));const to=army.route.shift();army.location=to;for(const b of companions){b.route.shift();b.location=to;}dirty();
   const won=occupation(army,to,[army,...companions]);if(won===null)break;for(const b of companions){if(!won){retreat(b,to);continue;}if(!game.armies[b.id]||b.troops<=0)continue;if(b.route.length)startLeg(b,arrivalAt);else{b.status='stationed';b.arriveAt=0;b.departAt=0;b.origin=null;delete b.attackAuthorized;}}if(!won)break;
   if(army.route.length)startLeg(army,arrivalAt);
   else{army.status='stationed';army.arriveAt=0;army.departAt=0;army.origin=null;event(`${NAMES[army.nation]} army arrived at ${BYID.get(to).name}.`);if(army.mergeOnArrival&&game.provinces[to]?.controller===army.nation){const partners=Object.values(game.armies).filter(b=>b.id!==army.id&&b.nation===army.nation&&b.location===to&&b.status==='stationed'&&b.troops>0&&(!b.groupId||b.groupId===army.groupId)&&(b.unitType||'infantry')===(army.unitType||'infantry'));for(const b of partners){if(army.troops+b.troops>100||(army.commander&&b.commander))continue;army.morale=Math.round((army.morale*army.troops+b.morale*b.troops)/(army.troops+b.troops));army.troops+=b.troops;for(const key of ['lastReinforceDay','lastBombardDay'])army[key]=Math.max(army[key]??-1,b[key]??-1);transferMergedCommander(b,army);delete game.armies[b.id];event(NAMES[army.nation]+' consolidated arriving formations.');}}delete army.mergeOnArrival;delete army.attackAuthorized;}
  }
 }
 for(const a of Object.values(game.armies)){if(!game.armies[a.id]||a.status!=='stationed'||game.provinces[a.location]?.controller!==a.nation)continue;const hostile=Object.values(game.armies).some(b=>b.location===a.location&&b.troops>0&&nationWars(a.nation,b.nation));if(hostile){occupation(a,a.location);dirty();}}
 for(let i=game.queues.length-1;i>=0;i--){let job=game.queues[i];if(game.provinces[job.province]?.controller!==job.nation){game.queues.splice(i,1);event(`${NAMES[job.nation]} lost production at ${BYID.get(job.province).name} after occupation.`);continue;}if(job.finishAt>now)continue;
  if(job.type==='fort'){game.provinces[job.province].fort=Math.min(3,(game.provinces[job.province].fort||0)+1);event(`${NAMES[job.nation]} completed fortifications at ${BYID.get(job.province).name}.`);}
  if(job.type==='ship'){game.fleets??={};const id=job.nation+'_fleet_'+crypto.randomBytes(4).toString('hex');game.fleets[id]={id,nation:job.nation,shipType:job.shipType,location:job.province,hp:SHIPS[job.shipType]?.hp||65,route:[],arriveAt:0};event(NAMES[job.nation]+' completed a '+job.shipType+' ship.');}
  if(job.type==='building'){const p=game.provinces[job.province];p[job.building]=Math.min(3,(p[job.building]||0)+1);event(NAMES[job.nation]+' upgraded '+job.building+' at '+BYID.get(job.province).name+'.');}
  if(job.type==='industry'){game.provinces[job.province].industry++;event(`${NAMES[job.nation]} completed workshop at ${BYID.get(job.province).name}.`)}
  if(job.type==='recruit'){const id=job.nation+'_'+crypto.randomBytes(3).toString('hex');game.armies[id]={id,nation:job.nation,location:job.province,unitType:job.unitType||'infantry',troops:unitStats(job).count,morale:100,route:[],arriveAt:0,departAt:0,origin:null,status:'stationed'};event(`${NAMES[job.nation]} recruited ${unitStats(job).count} ${job.unitType||'infantry'} at ${BYID.get(job.province).name}.`)}
  game.queues.splice(i,1);dirty();
 }
 for(const fleet of Object.values(game.fleets||{})){if(!fleet.route.length||now<fleet.arriveAt)continue;fleet.location=fleet.route.shift();fleet.arriveAt=fleet.route.length?now+seaLegTime(fleet.location,fleet.route[0],fleet.convoySpeed||SHIPS[fleet.shipType]?.speed||1):0;if(!fleet.route.length)delete fleet.convoySpeed;dirty();if(!fleet.route.length)event(NAMES[fleet.nation]+' fleet arrived near '+BYID.get(fleet.location).name+'.');}
 // Logical grouping is separate from physical troop counts and marching orders.
 const assignments=provinceArmyAssignments(game.armies);
 for(const a of Object.values(game.armies)){const next=assignments.get(a.id);if(a.provinceArmyId!==next){if(next)a.provinceArmyId=next;else delete a.provinceArmyId;dirty();}}
 for(const a of Object.values(game.armies))if(a.transferUntil&&(!Object.values(game.fleets||{}).some(f=>f.transfer?.army===a.id)||a.transferUntil<=now))delete a.transferUntil;
 for(const f of Object.values(game.fleets||{})){const t=f.transfer;if(!t||t.until>now)continue;delete f.transfer;try{completingTransfer=true;order({nation:f.nation},{...t,fleet:f.id});}catch(e){event(NAMES[f.nation]+' troop transfer cancelled: '+e.message);}finally{completingTransfer=false;dirty();}}
 coastalDefense(now);navalCombat(now);
 checkVictory();
 if(newDay>oldDay&&!game.winner){for(const a of Object.values(game.armies)){if(!a.bombardTarget)continue;const p=game.provinces[a.bombardTarget];if(a.status!=='stationed'||!p||p.controller===a.nation||!nationWars(a.nation,p.controller)||allied(a.nation,p.controller)||!BYID.get(a.location)?.neighbors.includes(a.bombardTarget)){delete a.bombardTarget;continue;}try{order({nation:a.nation},{action:'bombard',army:a.id,province:a.bombardTarget});}catch(e){/* pause until supplies or readiness recover */}}aiTurn(newDay);}
 if(saveDirty&&now-lastSaved>4000)save();
}
function rankings(){return nations.map(nation=>{const provinces=Object.values(game.provinces).filter(p=>p.controller===nation);const report=economyReport(nation);const troops=Object.values(game.armies).filter(a=>a.nation===nation).reduce((n,a)=>n+a.troops,0)+Object.values(game.fleets||{}).filter(f=>f.nation===nation).reduce((n,f)=>n+(f.cargo?.troops||0),0);const original=Object.values(game.provinces).filter(p=>p.owner===nation).length;return {nation,provinces:provinces.length,troops,production:Object.values(report.production).reduce((a,b)=>a+b,0),territorialGain:provinces.length-original,score:provinces.length*10+provinces.reduce((sum,p)=>sum+p.industry*2,0)};}).sort((a,b)=>b.score-a.score||a.nation.localeCompare(b.nation));}
function coalitionRankings(){const scores=rankings();return (game.coalitions||[]).map(c=>({id:c.id,name:c.name,members:c.members,score:scores.filter(s=>c.members.includes(s.nation)).reduce((sum,s)=>sum+s.score,0),provinces:scores.filter(s=>c.members.includes(s.nation)).reduce((sum,s)=>sum+s.provinces,0)})).sort((a,b)=>b.score-a.score);}
function victoryStatus(){const total=Object.keys(game.provinces).length;return {solo:Math.ceil(total*.60),coalition:Math.ceil(total*.80),winner:game.winner||null};}
function checkEliminations(){game.eliminated??=[];const active=new Set(Object.values(game.provinces).map(p=>p.controller));for(const n of nations){if(active.has(n)||game.eliminated.includes(n))continue;game.eliminated.push(n);
// Until the interactive surrender settlement is available, finalize ownership for actual occupiers.
const captured=Object.values(game.provinces).filter(p=>p.owner===n&&p.controller!==n);
game.surrenderSettlements??=[];
const humanNations=new Set(Object.values(game.players).map(p=>p.nation));
const occupiers=[...new Set(captured.map(p=>p.controller))];
for(const winner of occupiers){if(!humanNations.has(winner))continue;const provinces=Object.entries(game.provinces).filter(([id,p])=>p.owner===n&&p.controller===winner).map(([id])=>id);game.surrenderSettlements.push({id:n+':'+winner,defeated:n,winner,provinces,createdDay:Math.floor(game.elapsedDays)});}

const shares=new Map();for(const p of captured){shares.set(p.controller,(shares.get(p.controller)||0)+1);if(!humanNations.has(p.controller))p.owner=p.controller;p.unrest=Math.max(0,p.unrest??2);}
if(captured.length){const reserves=stock(n),cash=Math.max(0,game.treasury[n]||0);for(const [winner,count] of shares){const fraction=count/captured.length;game.treasury[winner]=(game.treasury[winner]||0)+cash*fraction;const dest=stock(winner);for(const k of RESOURCES)dest[k]=Math.min(100000,(dest[k]||0)+(reserves[k]||0)*fraction);}game.treasury[n]=0;for(const k of RESOURCES)reserves[k]=0;}
for(const units of [game.armies,game.fleets||{}])for(const [id,u] of Object.entries(units))if(u.nation===n)delete units[id];game.queues=game.queues.filter(q=>q.nation!==n);game.wars=game.wars.filter(w=>!w.includes(n));for(const k of ['treaties','treatyOffers','allianceOffers','tradeOffers','peaceOffers','coalitionOffers'])if(Array.isArray(game[k]))game[k]=game[k].filter(o=>o.from!==n&&o.to!==n);for(const c of game.coalitions||[])c.members=c.members.filter(m=>m!==n);event('EMPIRE FALLEN: '+NAMES[n]+' has lost its final territory and surrendered its remaining forces.');}}
function checkVictory(){checkEliminations();if(game.winner||(game.surrenderSettlements||[]).length)return;const v=victoryStatus(),solo=rankings().find(r=>r.provinces>=v.solo),coalition=coalitionRankings().find(c=>c.members.length>=2&&c.provinces>=v.coalition);if(solo||coalition){game.winner=solo?{type:'solo',name:NAMES[solo.nation],nation:solo.nation}:{type:'coalition',name:coalition.name,members:coalition.members.slice()};event(game.winner.name+' won the campaign!');}}
function economyReport(n){const blocked=new Set(blockadedPorts()),production={food:0,iron:0,timber:0};let lands=0,morale=0,trade=0;for(const [id,p] of Object.entries(game.provinces)){if(p.controller!==n)continue;lands++;morale+=p.morale??100;trade+=Math.floor((p.tradingpost||0)*(p.morale??100)/100*(p.owner===n?1:0.6));const k=BYID.get(id).resource;if(RESOURCES.includes(k))production[k]+=blocked.has(id)?Math.floor(provinceYield(id,p)/2):provinceYield(id,p);}const fleets=Object.values(game.fleets||{}).filter(f=>f.nation===n),troops=Object.values(game.armies).filter(a=>a.nation===n).reduce((v,a)=>v+a.troops,0)+fleets.reduce((v,f)=>v+(f.cargo?.troops||0),0),income=territorialTax(n)+trade*(NATIONAL_TRAITS[n]?.trade||1),upkeep=Math.ceil(troops/60)+fleets.length;return {lands,morale:lands?Math.round(morale/lands):0,production,foodDemand:Math.ceil(troops/20/(NATIONAL_TRAITS[n]?.landSupply||1)),income:Math.round(income),upkeep:Math.round(upkeep),netIncome:Math.round(income-upkeep)};}
function stateView(token){const seat=game.players[token],me=seat?.nation;const visible=new Set();if(me){const partners=new Set([me]);for(const c of game.coalitions||[])if(c.members.includes(me))for(const n of c.members)partners.add(n);const reveal=(id,range)=>{let frontier=[id];const seen=new Set();for(let d=0;d<=range;d++){const next=[];for(const p of frontier){if(seen.has(p)||!BYID.has(p))continue;seen.add(p);visible.add(p);next.push(...BYID.get(p).neighbors);}frontier=next;}};for(const [id,p] of Object.entries(game.provinces))if(partners.has(p.controller))reveal(id,1);for(const a of Object.values(game.armies))if(partners.has(a.nation))reveal(a.location,a.unitType==='cavalry'?2:1);for(const f of Object.values(game.fleets||{}))if(partners.has(f.nation))reveal(f.location,0);}
 const blocked=new Set(blockadedPorts());const ownOrVisible=a=>a.nation===me||visible.has(a.location);
 const filteredUnits=units=>Object.fromEntries(Object.entries(units).filter(([,a])=>ownOrVisible(a)).map(([id,a])=>{const commanderIds=Object.values(game.commanders||{}).filter(l=>l.status==='assigned'&&l.army===id&&(l.nation===me||(me&&visible.has(a.location)))).map(l=>l.id);const observedRoute=[];for(const step of a.route||[]){if(!visible.has(step))break;observedRoute.push(step);}const observedLeg=observedRoute.length>0&&(!a.origin||visible.has(a.origin));const unit=a.nation===me?a:{...a,route:observedRoute,origin:observedLeg?a.origin:null,arriveAt:observedLeg?a.arriveAt:0,departAt:observedLeg?a.departAt:0,cargo:undefined,bombardTarget:undefined,supportTarget:undefined};return [id,{...unit,commanderIds,hasCommander:commanderIds.length>0}];}));
 return {commanders:Object.values(game.commanders||{}).filter(l=>l.nation===me||(me&&((l.status==='assigned'&&l.army&&visible.has((game.armies[l.army]||game.fleets?.[l.army])?.location))||(l.status==='available'&&!l.travel&&visible.has(l.location))))).map(l=>({...l,proficiencies:COMMANDER_PROFICIENCIES[l.id]})),commanderRoster:me?HISTORICAL_COMMANDERS[me].map(row=>[...row,COMMANDER_PROFICIENCIES[row[0]]]):[],nationalTraits:me?NATIONAL_TRAITS[me]:{},revision:game.revision,serverTime:Date.now(),date:dateLabel(),elapsedDays:game.elapsedDays,daySec:DAY_SEC,player:seat?{nation:seat.nation,name:seat.name}:null,players:Object.values(game.players).map(x=>({nation:x.nation,name:x.name})),provinces:Object.fromEntries(Object.entries(game.provinces).map(([id,p])=>[id,visible.has(id)?{...p,baseYield:provinceYield(id,{industry:0}),dailyYield:blocked.has(id)?Math.floor(provinceYield(id,p)/2):provinceYield(id,p)}:{owner:p.owner,controller:p.controller,industry:null,fort:null}])),visibleProvinces:[...visible],battles:Object.values(game.battles||{}).filter(b=>visible.has(b.province)||b.attacker===me||b.defender===me).map(b=>({...b,daysRemaining:Math.max(0,Math.ceil(b.endsDay-game.elapsedDays)),sides:[b.attacker,b.defender].map(nation=>{const units=Object.values(game.armies).filter(a=>a.location===b.province&&a.status==='engaged'&&a.nation===nation);const troops=units.reduce((n,a)=>n+a.troops,0);return {nation,troops,morale:troops?Math.round(units.reduce((n,a)=>n+a.troops*a.morale,0)/troops):0};})})),armies:Object.fromEntries(Object.entries(filteredUnits(game.armies)).map(([id,a])=>[id,a.nation===me?{...a,finalArrivalAt:marchEta(a)}:a])),treasury:me?{[me]:game.treasury[me]}:{},economy:me?economyReport(me):null,upkeep:me?game.upkeep?.[me]||{cost:0,unpaid:false}:null,market:marketView(),resources:me?{[me]:stock(me)}:{},supplyShortages:me?{[me]:!!game.supplyShortages?.[me]}:{},queues:game.queues.filter(q=>q.nation===me),navalBattles:(game.navalBattles||[]).filter(b=>b.expires>Date.now()&&me&&b.nations.includes(me)),fleets:filteredUnits(game.fleets||{}),ports:[...PORTS],blockadedPorts:blockadedPorts(),seaLanes:SEA_LANES,navalTiming:{baseMs:30000*REALTIME_SCALE,speeds:Object.fromEntries(Object.entries(SHIPS).map(([k,v])=>[k,v.speed]))},victory:victoryStatus(),rankings:rankings(),coalitions:coalitionRankings(),coalitionOffers:(game.coalitionOffers||[]).filter(o=>seat&&(o.to===seat.nation||o.from===seat.nation)),messages:(game.messages||[]).filter(m=>me&&m.recipients.includes(me)&&(!m.coalition||(game.coalitions||[]).some(c=>c.id===m.coalition&&c.members.includes(me)))).slice(-100).map(({recipients,...m})=>m),treaties:(game.treaties||[]).filter(t=>me&&(t.from===me||t.to===me)),surrenderSettlements:(game.surrenderSettlements||[]).filter(o=>o.winner===me),aidOffers:(game.aidOffers||[]).filter(o=>o.to===me&&o.expires>Math.floor(game.elapsedDays)),treatyOffers:(game.treatyOffers||[]).filter(t=>me&&(t.from===me||t.to===me)),reliability:Object.fromEntries(nations.map(n=>[n,reliability(n)])),prestige:Object.fromEntries(nations.filter(n=>!game.eliminated?.includes(n)).map(n=>[n,nationalPrestige(n)])),royalCandidates:me?royalRoster().filter(royalUnreserved):[],marriageProspects:me?Object.fromEntries(nations.filter(n=>n!==me&&!game.eliminated?.includes(n)).map(n=>[n,nationWars(n,me)?'at war':marriageAcceptanceChance(n,me)<.25?'poor':marriageAcceptanceChance(n,me)<.5?'uncertain':marriageAcceptanceChance(n,me)<.75?'favorable':'strong'])):{},marriageAcceptanceEstimates:me?Object.fromEntries(nations.filter(n=>n!==me&&!game.eliminated?.includes(n)).map(n=>[n,nationWars(n,me)||[n,me].some(t=>(game.marriages||[]).filter(m=>!m.ended&&(m.from===t||m.to===t)).length>=3)||(game.marriageOffers||[]).some(o=>[o.from,o.to].includes(me)&&[o.from,o.to].includes(n))||(game.marriages||[]).some(o=>[o.from,o.to].includes(me)&&[o.from,o.to].includes(n)&&Math.floor(game.elapsedDays)-o.day<365)||!royalRoster().some(c=>c[1]===me&&royalUnreserved(c)&&royalRoster().some(d=>d[1]===n&&d[6]!==c[6]&&royalUnreserved(d)))?null:Math.round(marriageAcceptanceChance(n,me)*100)])):{},marriageOffers:(game.marriageOffers||[]).filter(o=>o.from===me||o.to===me),marriages:(game.marriages||[]).filter(o=>o.from===me||o.to===me),relations:me?Object.fromEntries(nations.filter(n=>n!==me&&!game.eliminated?.includes(n)).map(n=>[n,relation(n,me)])):{},wars:game.wars,alliances:game.alliances||[],allianceOffers:(game.allianceOffers||[]).filter(o=>seat&&(o.from===seat.nation||o.to===seat.nation)),intel:seat?Object.fromEntries(Object.entries(game.intel?.[seat.nation]||{}).filter(([,v])=>v.expires>Math.floor(game.elapsedDays))):{},tradeOffers:(game.tradeOffers||[]).filter(o=>seat&&(o.from===seat.nation||o.to===seat.nation)),peaceOffers:(game.peaceOffers||[]).filter(o=>seat&&(o.from===seat.nation||o.to===seat.nation)),protectorates:game.protectorates||[],demilitarized:(game.demilitarized||[]).filter(z=>z.endsDay>game.elapsedDays),log:game.log.filter(e=>!e.military||me&&(e.nations?.includes(me)||visible.has(e.province))).slice(0,40),eliminated:game.eliminated||[],nations:Object.fromEntries(Object.entries(NAMES).filter(([n])=>!game.eliminated?.includes(n))),colors:COLORS,accents:ACCENTS,worldNote:WORLD.note};}
function respond(res,status,obj){const body=JSON.stringify(obj);res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(body)}
function readBody(req){return new Promise((resolve,reject)=>{let data='';req.on('data',c=>{data+=c;if(data.length>16000){reject(Error('body too large'));req.destroy()}});req.on('end',()=>{try{resolve(JSON.parse(data||'{}'))}catch(e){reject(Error('invalid JSON'))}});req.on('error',reject)})}
let completingTransfer=false;
function order(user,msg){if(!user)throw Error('Choose a nation before issuing orders.');const nation=user.nation;if(!completingTransfer&&(game.fleets?.[msg.fleet]?.transfer||game.armies?.[msg.army]?.transferUntil>Date.now()))throw Error('Wait until the troop transfer finishes.');if(game.eliminated?.includes(nation))throw Error('Your empire has fallen.');if(game.eliminated?.includes(msg.target)||game.eliminated?.includes(msg.enemy))throw Error('That empire no longer exists.');if(game.winner)throw Error('This campaign has ended.');
 if(msg.action==='commander_move'||msg.action==='commander_retreat'){const l=game.commanders?.[msg.commander];if(!l||l.nation!==nation||!['available','assigned'].includes(l.status)||l.travel)throw Error('Choose an active stationary commander.');const host=l.army&&game.armies[l.army];if(l.army&&(!host||host.route?.length||host.shipType))throw Error('Commander must be on land and stationary.');const origin=host?.location||l.location;const safe=id=>{const owner=game.provinces[id]?.controller;return !!owner&&(owner===nation||(!nationWars(nation,owner)&&passage(nation,owner)))&&!Object.values(game.armies).some(a=>a.location===id&&a.troops>0&&nationWars(nation,a.nation));};const dest=msg.destination;const route=shortestRoute(origin,dest,safe);if(!route?.length||!safe(dest))throw Error('Choose a reachable safe province.');if(msg.action==='commander_retreat'&&route.length!==1)throw Error('Retreat to a neighboring safe province.');if(host?.commander===l.id)delete host.commander;l.army=null;l.location=origin;l.status='available';l.travel={route,arriveAt:Date.now()+legTime(origin,route[0])*1000};dirty();return;}
 if(msg.action==='commander_detach'){const l=game.commanders?.[msg.commander];if(!l||l.nation!==nation||l.status!=='assigned')throw Error('Choose your assigned commander.');const host=game.armies[l.army]||game.fleets?.[l.army];if(!host||host.commander!==l.id||host.route?.length||host.shipType)throw Error('Detach from a stationary land formation.');delete host.commander;l.location=host.location;l.army=null;l.status='available';dirty();return;}
 if(['marriage_offer','marriage_accept','marriage_reject'].includes(msg.action)){const t=msg.target;if(!nations.includes(t)||t===nation||game.eliminated?.includes(t)||nationWars(nation,t))throw Error('Choose an active, peaceful foreign court.');game.marriageOffers??=[];game.marriages??=[];const day=Math.floor(game.elapsedDays);const pair=o=>[o.from,o.to].includes(nation)&&[o.from,o.to].includes(t);if(msg.action==='marriage_offer'){if([nation,t].some(n=>game.marriages.filter(o=>!o.ended&&(o.from===n||o.to===n)).length>=3))throw Error('Maximum three active dynastic marriages per nation.');if(game.marriageOffers.some(pair)||game.marriages.some(o=>pair(o)&&day-o.day<365))throw Error('A proposal or recent marriage already exists.');const available=royalRoster().filter(royalUnreserved);const first=available.find(c=>c[1]===nation&&(!msg.spouse||c[0]===msg.spouse)&&available.some(d=>d[1]===t&&d[6]!==c[6]&&(!msg.partner||d[0]===msg.partner)));const second=first&&available.find(c=>c[1]===t&&c[6]!==first[6]&&(!msg.partner||c[0]===msg.partner));if(!first||!second){if(!available.some(c=>c[1]===nation))throw Error('Your court has no eligible unmarried adult candidate.');if(!available.some(c=>c[1]===t))throw Error('The foreign court has no eligible unmarried adult candidate.');throw Error('No compatible historical marriage pair is currently available.');}if(game.marriageOffers.some(o=>o.spouses?.some(id=>id===first[0]||id===second[0])))throw Error('A candidate already has a pending proposal.');game.marriageOffers.push({from:nation,to:t,day,spouses:[first[0],second[0]],names:[first[2],second[2]]});event(first[2]+' proposed a dynastic marriage to '+second[2]+'.');}else{if(!game.marriageOffers.some(o=>o.from===t&&o.to===nation))throw Error('No incoming marriage proposal.');const proposal=game.marriageOffers.find(o=>o.from===t&&o.to===nation);if(msg.action==='marriage_accept'&&(!proposal.spouses||!proposal.spouses.every(id=>royalRoster().some(c=>c[0]===id&&royalEligible(c)))))throw Error('Marriage candidates are no longer eligible.');if(msg.action==='marriage_accept'&&[nation,t].some(n=>game.marriages.filter(o=>!o.ended&&(o.from===n||o.to===n)).length>=3))throw Error('Maximum three active dynastic marriages per nation.');game.marriageOffers=game.marriageOffers.filter(o=>!pair(o));if(msg.action==='marriage_accept'){game.marriages.push({from:t,to:nation,day,spouses:proposal.spouses,names:proposal.names});mutualRelation(nation,t,25);for(const p of Object.values(game.provinces))if([nation,t].includes(p.controller))p.morale=Math.min(100,(p.morale??100)+5);event('ROYAL MARRIAGE: '+proposal.names.join(' and ')+' celebrate a dynastic union between '+NAMES[t]+' and '+NAMES[nation]+'. Relations +25; provincial morale +5.');}else event('ROYAL COURT: '+NAMES[nation]+' declined the dynastic marriage proposal from '+NAMES[t]+'.');}dirty();return;}
 if(msg.action==='national_gift'){const t=msg.target,k=msg.resource,v=msg.amount;if(!nations.includes(t)||t===nation||nationWars(nation,t)||!['gold',...RESOURCES].includes(k)||!Number.isSafeInteger(v)||v<10||v>100)throw Error('Choose a peaceful nation and gift 10–100 units.');const day=Math.floor(game.elapsedDays),key=t+':'+nation;game.giftDays??={};if(day-(game.giftDays[key]??-10)<5)throw Error('Wait five campaign days between gifts to this nation.');const balance=k==='gold'?game.treasury[nation]:stock(nation)[k];if(balance<v)throw Error('Insufficient funds or resources.');if(k==='gold'){game.treasury[nation]-=v;game.treasury[t]+=v;}else{stock(nation)[k]-=v;stock(t)[k]+=v;}game.relationChanges??={};const gain=Math.max(1,Math.round(v/10*(1-Math.max(0,relation(t,nation))/120)));game.relationChanges[key]=Math.min(200,(game.relationChanges[key]||0)+gain);game.giftDays[key]=day;event(NAMES[nation]+' sent a national gift to '+NAMES[t]+' (relations +'+gain+').');dirty();return;}
 if(msg.action==='commander_recruit'||msg.action==='commander_assign'||msg.action==='commander_relieve'){
 game.commanders??={};
 const entry=(HISTORICAL_COMMANDERS[nation]||[]).find(r=>r[0]===msg.commander)|| ((msg.commander==='reserve_'+nation||msg.commander?.startsWith('reserve_'+nation+'_'))&&game.commanders[msg.commander]?.nation===nation? [msg.commander,'Reserve Staff Officer',1780,'defense',.05]:null);
 if(!entry)throw Error('Unknown commander.');
 const [id,name,year,specialty,bonus]=entry;
 const currentYear=1780+Math.floor(game.elapsedDays/365.2425);
 if(currentYear<year)throw Error('Commander is not yet available.');
 const capital=CAPITALS[nation];
 if(msg.action==='commander_relieve'){
 const leader=game.commanders[id];if(!leader||leader.nation!==nation||!['available','assigned'].includes(leader.status))throw Error('Choose an active commander.');
 const formation=game.armies[leader.army]||game.fleets?.[leader.army]||Object.values(game.fleets||{}).map(f=>f.cargo).find(a=>a?.id===leader.army);
 if(formation?.commander===id)delete formation.commander;
 leader.army=null;leader.status='relieved';event(name+' has been relieved of command.');return;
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
 leader.army=army.id;leader.location=army.location;leader.status='assigned';army.commander=id;
 event(name+' assigned to '+NAMES[nation]+' formation.');return;
 }
 if(msg.action==='chat_send'){
 const body=typeof msg.text==='string'?msg.text.trim():'';if(!body||body.length>500)throw Error('Messages must contain 1–500 characters.');
 game.messages??=[];const last=game.messages.filter(m=>m.from===nation).at(-1);if(last&&Date.now()-last.at<1500)throw Error('Please wait before sending another message.');
 const coalition=msg.channel==='coalition'&&(game.coalitions||[]).find(c=>c.members.includes(nation));const target=msg.target;
 if(msg.channel==='coalition'&&!coalition)throw Error('Join a coalition first.');if(msg.channel!=='coalition'&&(msg.channel!=='private'||target===nation||!Object.values(game.players).some(p=>p.nation===target)))throw Error('Choose an active player.');
 game.messages.push({id:crypto.randomUUID(),from:nation,to:coalition?null:target,coalition:coalition?coalition.id:null,recipients:coalition?[...coalition.members]:[nation,target],text:body,at:Date.now()});game.messages=game.messages.slice(-2000);dirty();return;
 }
 if(['treaty_offer','treaty_accept','treaty_reject','treaty_end'].includes(msg.action)){
 const target=msg.target,type=msg.type;if(!nations.includes(target)||target===nation||!['non_aggression','trade','passage'].includes(type))throw Error('Invalid treaty.');
 game.treaties??=[];game.treatyOffers??=[];const pair=t=>t.type===type&&((t.from===nation&&t.to===target)||(t.from===target&&t.to===nation));const incoming=t=>t.type===type&&t.from===target&&t.to===nation;
 if(msg.action==='treaty_offer'){if(nationWars(nation,target)||game.treaties.some(pair)||game.treatyOffers.some(pair))throw Error('Treaty unavailable or already pending.');game.treatyOffers.push({from:nation,to:target,type});}
 else if(msg.action==='treaty_accept'){if(nationWars(nation,target)||!game.treatyOffers.some(incoming))throw Error('No valid incoming treaty.');game.treatyOffers=game.treatyOffers.filter(t=>!pair(t));game.treaties.push({from:nation,to:target,type});mutualRelation(nation,target,4);}
 else if(msg.action==='treaty_reject'){game.treatyOffers=game.treatyOffers.filter(t=>!pair(t));}
 else{const t=game.treaties.find(pair);if(!t)throw Error('No active treaty.');if(msg.immediate===true){const penalty={non_aggression:10,trade:5,passage:15}[type];for(const a of Object.values(game.armies))if(a.nation===nation)a.morale=Math.max(0,a.morale-penalty);game.treaties=game.treaties.filter(x=>!pair(x));if(type==='passage')withdrawExpiredPassage();event(NAMES[nation]+' broke '+type+' with '+NAMES[target]+'; army morale fell by '+penalty+' points.');}else{if(t.endsDay!=null)throw Error('Cancellation already pending.');t.endsDay=game.elapsedDays+1;event(NAMES[nation]+' gave notice to end '+type+' with '+NAMES[target]+'.');}}dirty();return;
 }

 if(msg.action==='group_armies'||msg.action==='ungroup_armies'){const ids=Array.isArray(msg.armies)?[...new Set(msg.armies)]:[];if(!ids.length||ids.length>100)throw Error('Select formations.');const units=ids.map(id=>game.armies[id]);if(units.some(a=>!a||a.nation!==nation||a.status!=='stationed'))throw Error('Select stationary friendly formations.');if(msg.action==='group_armies'&&(units.length<2||units.some(a=>a.location!==units[0].location)))throw Error('Group at least two formations at the same province.');const groupId=crypto.randomUUID();for(const a of units){if(msg.action==='group_armies')a.groupId=groupId;else delete a.groupId;}dirty();return;}
 if(msg.action==='merge_many'){const ids=Array.isArray(msg.armies)?[...new Set(msg.armies)]:[];if(ids.length<2||ids.length>100)throw Error('Select at least two formations.');const units=ids.map(id=>game.armies[id]),a=units[0];if(!a||units.some(b=>!b||b.nation!==nation||b.location!==a.location||b.status!=='stationed')||game.provinces[a.location]?.controller!==nation)throw Error('All formations must be stationary at the same controlled province.');const groups=new Map();for(const b of units){const type=b.unitType||'infantry';if(!groups.has(type))groups.set(type,[]);groups.get(type).push(b);}let merged=0;for(const group of groups.values()){for(const b of group){if(!game.armies[b.id])continue;const lead=group.find(c=>c!==b&&game.armies[c.id]&&c.troops+b.troops<=100&&(!c.commander||!b.commander));if(!lead)continue;lead.morale=Math.round((lead.morale*lead.troops+b.morale*b.troops)/(lead.troops+b.troops));lead.troops+=b.troops;for(const key of ['lastReinforceDay','lastBombardDay'])lead[key]=Math.max(lead[key]??-1,b[key]??-1);transferMergedCommander(b,lead);delete game.armies[b.id];merged++;}}if(!merged)throw Error('No compatible formations can merge; different troop types remain separate for now.');event(NAMES[nation]+' consolidated '+merged+' formations.');dirty();return;}
 if(msg.action==='split_province_army'){
 const lead=game.armies[msg.army];
 if(!lead||lead.nation!==nation||lead.status!=='stationed'||game.provinces[lead.location]?.controller!==nation)throw Error('Select a stationary friendly army.');
 const assignments=provinceArmyAssignments(game.armies),key=assignments.get(lead.id);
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
 if(Object.values(game.armies).filter(a=>a.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='recruit').length+Object.values(game.fleets||{}).filter(f=>f.nation===nation&&f.cargo).length+added>100)throw Error('Army limit reached.');
 const groupId=crypto.randomUUID(),day=Math.floor(game.elapsedDays);
 for(const {a,take} of plan){
  let b=a;
  if(take<a.troops){const id=nation+'_'+crypto.randomBytes(8).toString('hex');a.troops-=take;a.lastReinforceDay=day;a.lastBombardDay=day;b=game.armies[id]={...a,id,troops:take,commander:undefined};}
  b.detached=true;b.groupId=groupId;delete b.provinceArmyId;delete b.bombardTarget;delete b.supportTarget;
 }
 event(NAMES[nation]+' detached '+total+' troops from an army.');dirty();return;
 }
 if(msg.action==='split_army'||msg.action==='merge_armies'){
 const a=game.armies[msg.army];if(!a||a.nation!==nation||a.status!=='stationed'||game.provinces[a.location]?.controller!==nation)throw Error('Select a stationary army in friendly territory.');
 if(msg.action==='split_army'){const amount=msg.amount;if(!Number.isSafeInteger(amount)||amount<1||amount>=a.troops)throw Error('Invalid split quantity.');if(Object.values(game.armies).filter(e=>e.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='recruit').length+Object.values(game.fleets||{}).filter(f=>f.nation===nation&&f.cargo).length>=100)throw Error('Army limit reached.');const id=nation+'_'+crypto.randomBytes(8).toString('hex');const day=Math.floor(game.elapsedDays);a.lastReinforceDay=day;a.lastBombardDay=day;game.armies[id]={...a,id,troops:amount,route:[],groupId:undefined,commander:undefined,detached:true,bombardTarget:undefined,supportTarget:undefined};a.troops-=amount;event(NAMES[nation]+' split an army.');return;}
 const b=game.armies[msg.target];if(!b||b.id===a.id||b.nation!==nation||b.location!==a.location||b.status!=='stationed'||(b.unitType||'infantry')!==(a.unitType||'infantry'))throw Error('Choose another stationary army of the same type at this province.');
 if(a.troops+b.troops>100)throw Error('Combined army cannot exceed 100 troops.');a.morale=Math.round((a.morale*a.troops+b.morale*b.troops)/(a.troops+b.troops));a.troops+=b.troops;for(const key of ['lastReinforceDay','lastBombardDay'])a[key]=Math.max(a[key]??-1,b[key]??-1);transferMergedCommander(b,a);delete game.armies[b.id];event(NAMES[nation]+' merged two armies.');return;
 }
 if(msg.action==='artillery_support'){const a=game.armies[msg.army];if(!a||a.nation!==nation||a.unitType!=='artillery'||a.status!=='stationed')throw Error('Select stationary friendly artillery.');if(msg.province==null){delete a.supportTarget;dirty();return;}if(!BYID.get(a.location)?.neighbors.includes(msg.province)||!nationWars(nation,game.provinces[msg.province]?.controller))throw Error('Choose an adjacent enemy province at war.');a.supportTarget=msg.province;delete a.bombardTarget;dirty();return;}
 if(msg.action==='stop_bombard'){const a=game.armies[msg.army];if(!a||a.nation!==nation)throw Error('That army is not yours.');delete a.bombardTarget;return;}
 if(msg.action==='bombard_army'){
 const a=game.armies[msg.army],e=game.armies[msg.target];
 if(!a||a.nation!==nation||a.unitType!=='artillery'||a.status!=='stationed'||a.morale<50||a.troops<3||!e||!nationWars(nation,e.nation)||allied(nation,e.nation)||!BYID.get(a.location)?.neighbors.includes(e.location))throw Error('Select ready artillery and an enemy army in an adjacent province.');
 const day=Math.floor(game.elapsedDays);if((a.lastBombardDay??-1)>=day)throw Error('Artillery can bombard once per game day.');if(game.supplyShortages?.[nation]||game.treasury[nation]<8)throw Error('Bombardment requires supplies and 8 treasury.');
 spendResources(nation,{iron:4});game.treasury[nation]-=8;a.lastBombardDay=day;delete a.bombardTarget;const damage=Math.min(e.troops,Math.max(1,Math.floor(a.troops/5*formationBonus(a,'offense'))));e.troops-=damage;e.morale=Math.max(0,e.morale-5);if(e.troops<=0)delete game.armies[e.id];event(NAMES[nation]+' artillery inflicted '+damage+' troop losses near '+BYID.get(e.location).name+'.');return;
 }
 if(msg.action==='battle_bombard'){
 const b=game.battles?.[msg.province],a=game.armies[msg.army];if(!b||![b.attacker,b.defender].includes(nation)||!a||a.nation!==nation||a.unitType!=='artillery'||a.troops<3||a.morale<50||!((a.status==='engaged'&&a.location===b.province)||(a.status==='stationed'&&BYID.get(a.location)?.neighbors.includes(b.province))))throw Error('Choose ready artillery in or adjacent to your battle.');
 const enemy=nation===b.attacker?b.defender:b.attacker;if(!nationWars(nation,enemy))throw Error('No hostile battle target.');
 const day=Math.floor(game.elapsedDays);if((a.lastBombardDay??-1)>=day)throw Error('Artillery can bombard once per game day.');if(game.supplyShortages?.[nation]||game.treasury[nation]<8)throw Error('Bombardment requires supplies and 8 treasury.');
 const targets=Object.values(game.armies).filter(e=>e.location===b.province&&e.nation===enemy&&e.status==='engaged');if(!targets.length)throw Error('No engaged enemy troops.');
 spendResources(nation,{iron:4});game.treasury[nation]-=8;a.lastBombardDay=day;const total=targets.reduce((n,e)=>n+e.troops,0),power=a.troops*formationBonus(a,'offense')*a.morale/100;for(const e of targets){e.troops-=Math.min(Math.max(0,e.troops-1),Math.round(power*.12*e.troops/Math.max(1,total)));e.morale=Math.max(0,e.morale-4);}event(NAMES[nation]+' artillery supported the battle at '+BYID.get(b.province).name+'.');dirty();return;
 }
 if(msg.action==='naval_bombard'){
 const f=game.fleets?.[msg.fleet],p=f&&game.provinces[f.location];if(!f||f.nation!==nation||f.route.length||!p||!nationWars(nation,p.controller)||allied(nation,p.controller))throw Error('Choose a stationary ship at a hostile coastal province.');
 const day=Math.floor(game.elapsedDays);if((f.lastCoastalBombardDay??-1)>=day)throw Error('Coastal bombardment available once per game day.');
 const power={transport:4,frigate:10,line:20}[f.shipType];if(!power)throw Error('Invalid ship class.');if(game.supplyShortages?.[nation])throw Error('Restore supplies first.');spendResources(nation,{iron:Math.ceil(power/4)});f.lastCoastalBombardDay=day;
 for(const e of Object.values(game.armies))if(e.location===f.location&&nationWars(nation,e.nation)&&!allied(nation,e.nation)&&e.status==='stationed')e.morale=Math.max(0,e.morale-power);
 event(NAMES[nation]+' bombarded coastal defenses at '+BYID.get(f.location).name+'.');return;
 }
 if(msg.action==='artillery_fire_ship'){
 const a=game.armies[msg.army],f=game.fleets?.[msg.target];if(!a||a.nation!==nation||a.unitType!=='artillery'||a.status!=='stationed'||a.morale<50||a.troops<3||!f||f.route.length||a.location!==f.location||!nationWars(nation,f.nation)||allied(nation,f.nation))throw Error('Choose ready coastal artillery and a hostile ship at the same port.');
 const day=Math.floor(game.elapsedDays);if((a.lastBombardDay??-1)>=day)throw Error('Artillery can bombard once per game day.');if(game.supplyShortages?.[nation]||game.treasury[nation]<8)throw Error('Bombardment requires supplies and 8 treasury.');spendResources(nation,{iron:4});game.treasury[nation]-=8;a.lastBombardDay=day;f.hp=Math.max(0,(f.hp??SHIPS[f.shipType].hp)-Math.min(25,Math.max(3,Math.round(a.troops/3))));event(NAMES[nation]+' coastal artillery fired on a hostile ship.');if(f.hp===0){delete game.fleets[f.id];event(NAMES[f.nation]+' ship sunk by coastal artillery'+(f.cargo?' with '+f.cargo.troops+' embarked troops':'')+'.');}return;
 }
 if(msg.action==='bombard'){
 const a=game.armies[msg.army],id=msg.province,p=game.provinces[id];if(!a||a.nation!==nation||a.unitType!=='artillery'||a.status!=='stationed'||a.morale<50||a.troops<3||!p||!BYID.get(a.location)?.neighbors.includes(id)||!nationWars(nation,p.controller)||allied(nation,p.controller))throw Error('Select ready artillery adjacent to an enemy province at war.');
 const day=Math.floor(game.elapsedDays);if((a.lastBombardDay??-1)>=day)throw Error('Artillery can bombard once per game day.');if(game.supplyShortages?.[nation]||game.treasury[nation]<8)throw Error('Bombardment requires supplies and 8 treasury.');
 spendResources(nation,{iron:4});game.treasury[nation]-=8;a.lastBombardDay=day;if(msg.repeat===true)a.bombardTarget=id;if(p.fort>0)p.fort--;else for(const e of Object.values(game.armies))if(e.location===id&&e.nation===p.controller&&e.status==='stationed')e.morale=Math.max(0,e.morale-5);event(NAMES[nation]+' artillery bombarded '+BYID.get(id).name+'.');return;
 }
 if(msg.action==='reinforce'){
 const a=game.armies[msg.army];if(!a||a.nation!==nation||a.status!=='stationed'||game.provinces[a.location]?.controller!==nation)throw Error('Choose a stationary army in friendly territory.');
 if(game.supplyShortages?.[nation])throw Error('Restore food supplies first.');const day=Math.floor(game.elapsedDays);if((a.lastReinforceDay??-1)>=day)throw Error('Reinforcements available once per game day.');
 const stats=unitStats(a),amount=Math.min(100-a.troops,Math.ceil(stats.count/2));if(amount<=0)throw Error('Army is at full capacity.');const cost=Math.ceil(stats.cost*.65*amount/Math.ceil(stats.count/2));if(game.treasury[nation]<cost)throw Error('Insufficient treasury.');if(a.troops+amount>100)throw Error('Reinforcement would exceed 100 troops.');
 spendResources(nation,{food:amount,iron:Math.ceil(amount/2)});game.treasury[nation]-=cost;a.morale=Math.round((a.morale*a.troops+80*amount)/(a.troops+amount));a.troops+=amount;a.lastReinforceDay=day;event(NAMES[nation]+' reinforced an army by '+amount+' troops at '+BYID.get(a.location).name+'.');return;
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
 const base={annex:-20,partial:-10,protectorate:-5,independence:15}[msg.mode];for(const other of nations){if(other===nation||other===s.defeated||game.eliminated.includes(other))continue;const factor=allied(other,nation)?.5:nationWars(other,nation)?1.25:1;adjustRelation(other,nation,Math.round(base*factor));}
 event(NAMES[nation]+' settlement caused international relations changes (base '+(base>0?'+':'')+base+').');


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
 if(msg.action==='trade_accept'){if(game.eliminated?.includes(o.from)||game.eliminated?.includes(o.to)||nationWars(o.from,o.to)||stock(o.from)[o.resource]<o.amount||stock(o.to)[o.resource]+o.amount>100000||game.treasury[o.to]<o.price)throw Error('Trade cannot be completed.');stock(o.from)[o.resource]-=o.amount;stock(o.to)[o.resource]+=o.amount;game.treasury[o.to]-=o.price;game.treasury[o.from]+=o.price;event(NAMES[o.from]+' traded '+o.amount+' '+o.resource+' with '+NAMES[o.to]+'.');}
 game.tradeOffers=game.tradeOffers.filter(x=>x.id!==o.id);dirty();return;
 }
 if(msg.action==='market_buy'||msg.action==='market_sell'){
 const resource=msg.resource,amount=msg.amount;if(!RESOURCES.includes(resource)||!Number.isSafeInteger(amount)||amount<1||amount>100000)throw Error('Choose a resource and quantity from 1 to 100000.');
 const quote=marketView()[resource],st=stock(nation),buy=msg.action==='market_buy',price=buy?quote.buy:quote.sell,total=price*amount;if(buy&&amount>quote.available)throw Error('Market stock insufficient.');if(msg.price!=null&&msg.price!==price)throw Error('Market price changed. Refresh your quote.');
 if(buy){if(game.treasury[nation]<total)throw Error('Insufficient treasury.');if(st[resource]+amount>100000)throw Error('Stockpile full.');game.treasury[nation]-=total;st[resource]+=amount;}else{if(st[resource]<amount)throw Error('Insufficient resources.');st[resource]-=amount;game.treasury[nation]+=total;}
 game.marketStock[resource]+=buy?-amount:amount;dirty();event(NAMES[nation]+(buy?' bought ':' sold ')+amount+' '+resource+' for '+total+' treasury.');return;
 }
 if(['embark','disembark'].includes(msg.action)){
 const transferFleet=game.fleets?.[msg.fleet];if(!transferFleet||transferFleet.nation!==nation||transferFleet.route.length)throw Error('Choose a stationary friendly ship.');
 if(transferFleet.transfer)throw Error('Troop transfer already in progress.');
 if(!completingTransfer){const army=msg.action==='embark'?game.armies[msg.army]:transferFleet.cargo;const amount=msg.amount??army?.troops;if(!army||army.nation!==nation||!Number.isSafeInteger(amount)||amount<1||amount>army.troops||amount>SHIPS[transferFleet.shipType].capacity)throw Error('Invalid troop transfer quantity.');if(msg.action==='embark'&&(transferFleet.cargo||army.location!==transferFleet.location||army.status!=='stationed'||army.transferUntil))throw Error('Choose available troops at this port.');const until=Date.now()+Math.ceil(amount/25)*(msg.action==='embark'?2:3)*DAY_SEC*1000/24;transferFleet.transfer={action:msg.action,army:army.id,amount,until};if(msg.action==='embark')army.transferUntil=until;dirty();return;}

 const fleet=game.fleets?.[msg.fleet];if(!fleet||fleet.nation!==nation||!SHIPS[fleet.shipType]||fleet.route.length)throw Error('Choose a stationary friendly ship.');
 if(msg.action==='embark'){const army=game.armies[msg.army];if(fleet.cargo||!army||army.nation!==nation||army.location!==fleet.location||army.status!=='stationed')throw Error('Choose an available stationed army at the same port.');const amount=msg.amount??army.troops;if(!Number.isSafeInteger(amount)||amount<1||amount>SHIPS[fleet.shipType].capacity||amount>army.troops)throw Error('Choose a whole troop quantity within ship capacity ('+SHIPS[fleet.shipType].capacity+').');if(amount===army.troops){fleet.cargo=army;delete game.armies[army.id];}else{if(Object.values(game.armies).filter(e=>e.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='recruit').length+Object.values(game.fleets||{}).filter(f=>f.nation===nation&&f.cargo).length>=100)throw Error('Army limit reached.');const day=Math.floor(game.elapsedDays);army.lastReinforceDay=day;army.lastBombardDay=day;fleet.cargo={...army,id:nation+'_'+crypto.randomBytes(8).toString('hex'),troops:amount,route:[],groupId:undefined,provinceArmyId:undefined,commander:undefined,detached:true,bombardTarget:undefined,supportTarget:undefined};army.troops-=amount;}event(NAMES[nation]+' embarked '+amount+' troops.');return;}
 if(!fleet.cargo)throw Error('Transport is empty.');const army=fleet.cargo;const owner=game.provinces[fleet.location].controller;if(owner!==nation&&!passage(nation,owner)&&(allied(nation,owner)||protectedTreaty(nation,owner)))throw Error('Cannot land in territory protected by diplomacy.');if(nationWars(nation,owner)&&!allied(nation,owner)){const day=Math.floor(game.elapsedDays);const support=Object.values(game.fleets).filter(f=>f.nation===nation&&f.location===fleet.location&&!f.route.length&&(f.id===fleet.id||(fleet.fleetGroup&&f.fleetGroup===fleet.fleetGroup))&&(f.lastCoastalBombardDay??-1)<day);let fire=0;for(const f of support){const power={transport:4,frigate:10,line:20}[f.shipType]||0,cost=Math.ceil(power/4);if(!power||game.supplyShortages?.[nation]||stock(nation).iron<cost)continue;spendResources(nation,{iron:cost});f.lastCoastalBombardDay=day;fire+=Math.round(power*(f.hp??SHIPS[f.shipType].hp)/SHIPS[f.shipType].hp);}if(fire){for(const e of Object.values(game.armies))if(e.location===fleet.location&&nationWars(nation,e.nation)&&!allied(nation,e.nation)&&e.status==='stationed')e.morale=Math.max(0,e.morale-Math.min(30,fire));event(NAMES[nation]+' provided naval fire support for an amphibious landing at '+BYID.get(fleet.location).name+'.');}}army.location=fleet.location;army.origin=null;army.route=[];army.status='stationed';army.arriveAt=0;army.departAt=0;delete army.detached;delete army.groupId;delete army.provinceArmyId;delete army.mergeOnArrival;delete army.attackAuthorized;delete army.bombardTarget;delete army.supportTarget;game.armies[army.id]=army;delete fleet.cargo;occupation(army,fleet.location);event(NAMES[nation]+' landed troops near '+BYID.get(fleet.location).name+'.');return;
 }
 if(['fleet_merge','fleet_split','fleet_group_sail'].includes(msg.action)){
 const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||f.route.length)throw Error('Choose your stationary ship.');
 const members=()=>Object.values(game.fleets).filter(e=>e.nation===nation&&(e.id===f.id||(f.fleetGroup&&e.fleetGroup===f.fleetGroup)));
 if(msg.action==='fleet_split'){delete f.fleetGroup;return;}
 if(msg.action==='fleet_merge'){const e=game.fleets?.[msg.target];if(!e||e.id===f.id||e.nation!==nation||e.location!==f.location||e.route.length)throw Error('Choose another friendly stationary ship at this port.');
 const combined=[...new Set([...members(),...Object.values(game.fleets).filter(x=>x.nation===nation&&(x.id===e.id||(e.fleetGroup&&x.fleetGroup===e.fleetGroup)))])];if(combined.some(x=>x.route.length||x.location!==f.location))throw Error('All fleet members must be together in port.');const id=f.fleetGroup||f.id;for(const x of combined)x.fleetGroup=id;return;}
 const ships=members();if(ships.some(x=>x.route.length||x.location!==f.location))throw Error('All fleet members must be together in port.');const route=seaRoute(f.location,msg.destination);if(!route?.length)throw Error('No maritime route.');const speed=Math.min(...ships.map(x=>SHIPS[x.shipType].speed));const arrival=Date.now()+seaLegTime(f.location,route[0],speed);for(const x of ships){x.route=[...route];x.convoySpeed=speed;x.arriveAt=arrival;}event(NAMES[nation]+' dispatched a fleet of '+ships.length+' ships.');return;
 }
 if(msg.action==='fleet_group_attack'||msg.action==='fleet_group_retreat'){
 const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||!f.fleetGroup)throw Error('Choose your grouped fleet.');
 const ships=Object.values(game.fleets).filter(x=>x.nation===nation&&x.fleetGroup===f.fleetGroup);if(ships.some(x=>x.route.length||x.location!==f.location))throw Error('All ships must be together and stationary.');
 if(msg.action==='fleet_group_attack'){const e=game.fleets?.[msg.target];if(!e||e.location!==f.location||e.route.length||!nationWars(nation,e.nation)||allied(nation,e.nation))throw Error('Choose a hostile ship at this port.');for(const x of ships)x.attackTarget=e.id;event(NAMES[nation]+' ordered a coordinated fleet attack.');return;}
 const destination=msg.destination;if(!PORTS.has(destination)||game.provinces[destination]?.controller!==nation||blockadedPorts().includes(destination))throw Error('Choose an unblocked friendly port.');const route=seaRoute(f.location,destination);if(!route?.length)throw Error('No maritime route.');const speed=Math.min(...ships.map(x=>SHIPS[x.shipType].speed)),arrival=Date.now()+seaLegTime(f.location,route[0],speed);for(const x of ships){delete x.attackTarget;x.route=[...route];x.convoySpeed=speed;x.arriveAt=arrival;}event(NAMES[nation]+' ordered a fleet withdrawal.');return;
 }
 if(msg.action==='naval_attack'||msg.action==='naval_retreat'){
 const f=game.fleets?.[msg.fleet];if(!f||f.nation!==nation||!SHIPS[f.shipType])throw Error('Choose your own ship.');
 if(f.route.length)throw Error('Wait until the ship reaches its next port.');
 let destination=msg.destination;
 if(msg.action==='naval_attack'){const enemy=game.fleets?.[msg.target];if(!enemy||!nationWars(nation,enemy.nation)||allied(nation,enemy.nation))throw Error('Choose a hostile ship.');
 if(enemy.location!==f.location)throw Error('Direct attack requires a hostile ship at the same port. Sail there first.');
 f.attackTarget=enemy.id;event(NAMES[nation]+' ordered a naval attack.');return;}
 if(!PORTS.has(destination)||game.provinces[destination]?.controller!==nation||blockadedPorts().includes(destination))throw Error('Choose an unblocked friendly port.');
 const route=seaRoute(f.location,destination);if(!route?.length)throw Error('Choose another reachable port.');
 delete f.attackTarget;delete f.convoySpeed;f.route=route;f.arriveAt=Date.now()+seaLegTime(f.location,route[0],SHIPS[f.shipType].speed);event(NAMES[nation]+' ordered a naval withdrawal.');return;
 }
 if(msg.action==='escort_sail'){
 const transport=game.fleets?.[msg.fleet],escort=game.fleets?.[msg.escort];if(!transport||!escort||transport.nation!==nation||escort.nation!==nation||transport.id===escort.id||!SHIPS[transport.shipType]||!SHIPS[escort.shipType]||transport.location!==escort.location||transport.route.length||escort.route.length)throw Error('Choose two different stationary friendly ships at the same port.');
 const route=seaRoute(transport.location,msg.destination);if(!route?.length)throw Error('No maritime route.');
 const speed=Math.min(SHIPS[transport.shipType].speed,SHIPS[escort.shipType].speed),arrival=Date.now()+seaLegTime(transport.location,route[0],speed);for(const f of [transport,escort]){f.route=[...route];f.convoySpeed=speed;f.arriveAt=arrival;}event(NAMES[nation]+' dispatched an escorted transport.');return;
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
 if(msg.action==='build_ship'){const port=msg.province;const types={frigate:60,line:110,transport:40};if(!PORTS.has(port)||game.provinces[port]?.controller!==nation)throw Error('Choose a controlled port.');if(game.provinces[port].owner!==nation)throw Error('Ship construction requires legal ownership.');if(blockadedPorts().includes(port))throw Error('Cannot build ships at a blockaded port.');if(!Object.hasOwn(types,msg.shipType))throw Error('Unknown ship type.');const requiredLevel={transport:1,frigate:2,line:3}[msg.shipType];if((game.provinces[port].shipyard||0)<requiredLevel)throw Error('Requires a level '+requiredLevel+' shipyard.');if(Object.values(game.fleets||{}).filter(f=>f.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='ship').length>=50)throw Error('Fleet limit reached.');const cost=types[msg.shipType];if(game.treasury[nation]<cost)throw Error('Insufficient treasury.');if(game.queues.some(q=>q.province===port))throw Error('Port production busy.');spendResources(nation,msg.shipType==='line'?{timber:35,iron:20}:msg.shipType==='frigate'?{timber:20,iron:10}:{timber:15,iron:4});game.treasury[nation]-=cost;game.queues.push({nation,province:port,type:'ship',shipType:msg.shipType,finishAt:Date.now()+60000*requiredLevel*(1-0.15*Math.min(3,game.provinces[port].shipyard||0))*REALTIME_SCALE});event(NAMES[nation]+' began ship construction.');return;}
 const fleet=game.fleets[msg.fleet];if(!fleet||fleet.nation!==nation||fleet.route.length)throw Error('Choose an available fleet.');const route=seaRoute(fleet.location,msg.destination);if(!route?.length)throw Error('No maritime route.');fleet.route=route;fleet.arriveAt=Date.now()+seaLegTime(fleet.location,route[0],SHIPS[fleet.shipType]?.speed||1);event(NAMES[nation]+' fleet set sail.');return;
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
  if(msg.action==='accept_peace'){for(const [k,v] of Object.entries(offer.reparations||{})){if(k==='treasury'){game.treasury[nation]-=v;game.treasury[target]+=v;}else{stock(nation)[k]-=v;stock(target)[k]+=v;}if(v)event(NAMES[nation]+' paid '+v+' '+k+' to '+NAMES[target]+' in peace reparations.');}for(const id of offer.surrender||[]){game.provinces[id].owner=nation;event(NAMES[target]+' ceded '+BYID.get(id).name+' to '+NAMES[nation]+' under the peace treaty.');}for(const id of offer.cede||[]){const p=game.provinces[id];p.owner=target;event(NAMES[nation]+' ceded '+BYID.get(id).name+' to '+NAMES[target]+' under the peace treaty.',{art:'parliament'});}for(const p of Object.values(game.provinces)){if(p.owner===nation&&p.controller===target||p.owner===target&&p.controller===nation)p.controller=p.owner;}game.wars=game.wars.filter(w=>!(w.includes(nation)&&w.includes(target)));game.peaceOffers=game.peaceOffers.filter(o=>!(o.from===nation&&o.to===target));for(const army of Object.values(game.armies)){if(![nation,target].includes(army.nation)||army.status!=='marching')continue;const other=army.nation===nation?target:nation;if(army.route.some(id=>game.provinces[id]?.controller===other)){army.route=[];army.arriveAt=0;army.departAt=0;army.origin=null;army.status='stationed';}}for(const id of offer.dmz||[]){game.demilitarized??=[];game.demilitarized=game.demilitarized.filter(z=>z.province!==id);game.demilitarized.push({province:id,nation,beneficiary:target,endsDay:game.elapsedDays+90});game.queues=game.queues.filter(q=>q.province!==id||!['recruit','fortify'].includes(q.type));event(BYID.get(id).name+' designated a demilitarized territory for 90 days.');}if(offer.protectorate){game.protectorates??=[];game.protectorates.push({subject:nation,overlord:target,tribute:.15});event(NAMES[nation]+' became a protectorate of '+NAMES[target]+'.');}withdrawExpiredPassage();mutualRelation(nation,target,15);changeReliability(nation,2);changeReliability(target,2);event(`Peace agreed between ${NAMES[nation]} and ${NAMES[target]}.`);}
  else event(`${NAMES[nation]} rejected a peace offer from ${NAMES[target]}.`);return;
 }
 if(msg.action==='battle_auto_artillery'){const b=game.battles?.[msg.province];if(!b||![b.attacker,b.defender].includes(nation)||!Object.values(game.armies).some(a=>a.nation===nation&&a.location===b.province&&a.status==='engaged'))throw Error('No battle under your command.');b.autoArtillery||={};b.autoArtillery[nation]=msg.enabled===true;dirty();return;}
 if(msg.action==='battle_formation'){const b=game.battles?.[msg.province];if(!b||![b.attacker,b.defender].includes(nation)||!Object.values(game.armies).some(a=>a.nation===nation&&a.location===b.province&&a.status==='engaged'))throw Error('No battle under your command.');if(!['automatic','line','column','square','defensive','flanking'].includes(msg.formation))throw Error('Invalid formation.');b.formations||={};b.formations[nation]=msg.formation;dirty();return;}
 if(msg.action==='retreat_battle'){const b=game.battles?.[msg.province];if(!b)throw Error('No active battle.');const units=Object.values(game.armies).filter(a=>a.nation===nation&&a.location===b.province&&a.status==='engaged');if(!units.length)throw Error('No engaged formations under your command.');for(const a of units){a.morale=Math.max(0,a.morale-10);retreat(a,b.province);}b.endsDay=game.elapsedDays;dirty();return;}
 if(msg.action==='engage_army'){const a=game.armies[msg.army],b=game.armies[msg.target];if(!a||a.nation!==nation||a.status!=='stationed'||!b||!nationWars(nation,b.nation)||b.location!==a.location)throw Error('Select a hostile army in the same province.');occupation(a,a.location);dirty();return;}
 if(msg.action==='march_sync'){const ids=Array.isArray(msg.armies)?[...new Set(msg.armies)]:[],units=ids.map(id=>game.armies[id]),to=msg.destination,owner=game.provinces[to]?.controller;if(ids.length<2||ids.length>100||!owner||!nationWars(nation,owner)||protectedTreaty(nation,owner)||allied(nation,owner)||units.some(a=>!a||a.nation!==nation||a.status!=='stationed'||!BYID.get(a.location)?.neighbors.includes(to)))throw Error('Select stationary friendly armies adjacent to an enemy province at war.');const now=Date.now();for(const a of units){delete a.groupId;delete a.bombardTarget;delete a.supportTarget;a.route=[to];a.attackAuthorized=true;a.mergeOnArrival=false;startLeg(a,now);}const arrival=Math.max(...units.map(a=>a.arriveAt));for(const a of units){const duration=a.arriveAt-a.departAt;a.departAt=arrival-duration;a.arriveAt=arrival;}dirty();return;}
 if(msg.action==='march_province_army'){
 const lead=game.armies[msg.army];
 if(!lead||lead.nation!==nation||lead.status!=='stationed')throw Error('Select a stationary friendly army.');
 const assignments=provinceArmyAssignments(game.armies),group=assignments.get(lead.id);
 const ids=lead.detached&&lead.groupId?Object.values(game.armies).filter(a=>a.detached&&a.groupId===lead.groupId&&a.nation===nation&&a.location===lead.location&&a.status==='stationed').map(a=>a.id):group?[...assignments].filter(([id,key])=>key===group&&game.armies[id].nation===nation).map(([id])=>id):[lead.id];
 if(ids.length===1)return order(user,{...msg,action:'march',army:lead.id});
 return order(user,{...msg,action:'march_group',armies:ids});
 }
 if(msg.action==='march_group'){const ids=Array.isArray(msg.armies)?[...new Set(msg.armies)]:[];const units=ids.map(id=>game.armies[id]);if(ids.length<2||ids.length>100||units.some(a=>!a||a.nation!==nation||a.status!=='stationed'||a.location!==units[0]?.location))throw Error('Select stationary friendly formations at one province.');const lead=units[0];order(user,{...msg,action:'march',army:lead.id,mergeOnArrival:false});const now=lead.departAt,route=[...lead.route];const groupId=crypto.randomUUID();for(const a of units){delete a.detached;a.groupId=groupId;a.route=[...route];a.attackAuthorized=msg.attack===true;a.mergeOnArrival=msg.mergeOnArrival===true;delete a.bombardTarget;delete a.supportTarget;}for(const a of units)startLeg(a,now);dirty();return;}
 if(msg.action==='redirect'||msg.action==='halt_group'){
  const lead=game.armies[msg.army];if(!lead||lead.nation!==nation||lead.status!=='marching'||!lead.route?.length)throw Error('Select a marching friendly army.');
  const units=msg.group===true||msg.action==='halt_group'?Object.values(game.armies).filter(a=>a.nation===nation&&a.status==='marching'&&(a.id===lead.id||(lead.groupId&&a.groupId===lead.groupId))):[lead];
  const friendly=id=>game.provinces[id]?.controller===nation||passage(nation,game.provinces[id]?.controller);
  const plans=units.map(a=>{const next=a.route[0];if(!next)throw Error('Formation has no active route.');if(msg.action==='halt_group')return [next];if(!friendly(next)||!friendly(msg.destination))throw Error('Redirect requires permitted territory.');const tail=shortestRoute(next,msg.destination,friendly);if(!tail||tail.length>23)throw Error('No permitted redirect route.');return [next,...tail];});
  units.forEach((a,i)=>{a.route=plans[i];a.mergeOnArrival=false;if(msg.action==='redirect'&&msg.group!==true)delete a.groupId;});
  event(NAMES[nation]+(msg.action==='redirect'?' redirected marching formations toward '+BYID.get(msg.destination).name: ' ordered grouped formations to halt at their next provinces')+'.');dirty();return;
 }
 if(msg.action==='march'||msg.action==='recall'||msg.action==='halt'){
  const army=game.armies[msg.army],to=msg.destination;
  if(!army||army.nation!==nation)throw Error('That army is not yours.');
  if(msg.action==='halt'){if(army.status!=='marching'||!army.route?.length)throw Error('Army is not marching.');army.route=army.route.slice(0,1);army.mergeOnArrival=false;event(NAMES[nation]+' ordered an army to halt at '+BYID.get(army.route[0]).name+'.');dirty();return;}
  if(msg.action==='recall'){if(army.status!=='marching')throw Error('Army is not marching.');const from=army.location;if(!army.route?.length)throw Error('Army has no active route.');army.route=[];army.status='stationed';army.origin=null;army.arriveAt=0;army.departAt=0;army.mergeOnArrival=false;delete army.groupId;delete army.attackAuthorized;delete army.bombardTarget;delete army.supportTarget;event(NAMES[nation]+' recalled an army to '+BYID.get(from).name+'.');dirty();return}
  if(army.status!=='stationed')throw Error('Wait until the army arrives before changing orders.');
  if(typeof to!=='string'||!BYID.has(to)||!game.provinces[to])throw Error('Select a valid destination province.');
  if(army.shipType)throw Error('Use naval movement orders for ships.');
  const friendly=id=>game.provinces[id]?.controller===nation||passage(nation,game.provinces[id]?.controller);const ownDestination=friendly(to);let route=shortestRoute(army.location,to,friendly)||(!ownDestination&&msg.attack?shortestRoute(army.location,to,id=>friendly(id)||(!allied(nation,game.provinces[id]?.controller)&&!protectedTreaty(nation,game.provinces[id]?.controller))):null);if(msg.waypoints!==undefined){if(!Array.isArray(msg.waypoints)||msg.waypoints.length>8||msg.waypoints.some(id=>typeof id!=='string'||!BYID.has(id))||!BYID.has(to))throw Error('Invalid waypoints.');route=[];let from=army.location;const allowed=id=>friendly(id)||(msg.attack===true&&!allied(nation,game.provinces[id]?.controller)&&!protectedTreaty(nation,game.provinces[id]?.controller));for(const dest of [...msg.waypoints,to]){if(dest===from)continue;const segment=shortestRoute(from,dest,friendly)||(msg.attack===true?shortestRoute(from,dest,allowed):null);if(!segment?.length)throw Error('No permitted route through waypoint.');route.push(...segment);from=dest;}}
  if(!route||!route.length)throw Error('No permitted land route to destination. Friendly marches must remain in your territory; attacks cannot cross allied territory.');
  if(route.length>24)throw Error('Route exceeds 24 provinces.');
  if(route.some(id=>!friendly(id)&&allied(nation,game.provinces[id]?.controller)))throw Error('Route crosses allied territory; choose another destination.');
  const hostileLegs=route.filter(id=>!friendly(id));
  if(hostileLegs.length&&msg.attack!==true)throw Error('This route crosses hostile territory; confirm an attack order.');
  if(hostileLegs.some(id=>protectedTreaty(nation,game.provinces[id]?.controller)))throw Error('Route crosses territory protected by a treaty.');
  delete army.detached;delete army.groupId;delete army.bombardTarget;delete army.supportTarget;army.mergeOnArrival=msg.mergeOnArrival===true;army.attackAuthorized=msg.attack===true;army.route=route;startLeg(army,Date.now());event(`${NAMES[nation]} issued a march to ${BYID.get(to).name} (${travelTime(army.location,route)} s estimated).`);return;
 }
 if(msg.action==='upgrade_building'){const p=game.provinces[msg.province],b=msg.building;if(!p||p.controller!==nation||!['foundry','stables','barracks','farm','mine','lumbermill','tradingpost','roads','shipyard'].includes(b))throw Error('Invalid building or province.');if(p.owner!==nation)throw Error('Permanent construction requires legal ownership.');if(b==='shipyard'&&!PORTS.has(msg.province))throw Error('Shipyards require a port.');const required={farm:'food',mine:'iron',lumbermill:'timber'}[b];if(required&&BYID.get(msg.province)?.resource!==required)throw Error('Building requires a matching provincial resource.');const level=p[b]||0;if(level>=3)throw Error('Maximum building level reached.');if(game.queues.some(q=>q.province===msg.province))throw Error('Production already running.');const cost=30+level*15;if(game.treasury[nation]<cost)throw Error('Insufficient treasury.');spendResources(nation,{timber:10+level*5,iron:8+level*4});game.treasury[nation]-=cost;game.queues.push({nation,province:msg.province,type:'building',building:b,finishAt:Date.now()+(32000+level*12000)*REALTIME_SCALE});dirty();return;}
 if(msg.action==='build'||msg.action==='recruit'||msg.action==='fortify'){
  const p=game.provinces[msg.province];if(!p||p.controller!==nation)throw Error('Only controlled provinces can produce for your nation.');if(p.owner!==nation&&msg.action!=='fortify')throw Error('Recruitment and permanent construction require legal ownership.');
  const unitType=msg.unitType||'infantry';if(['recruit','fortify'].includes(msg.action)&&(game.demilitarized||[]).some(z=>z.province===msg.province&&z.nation===nation&&z.endsDay>game.elapsedDays))throw Error('Military production prohibited by demilitarization treaty.');if(msg.action==='recruit'&&Object.values(game.armies).filter(a=>a.nation===nation).length+game.queues.filter(q=>q.nation===nation&&q.type==='recruit').length+Object.values(game.fleets||{}).filter(f=>f.nation===nation&&f.cargo).length>=100)throw Error('Army limit reached.');if(msg.action==='recruit'&&!Object.hasOwn(UNIT_TYPES,unitType))throw Error('Unknown unit type.');if(msg.action==='fortify'&&(p.fort||0)>=3)throw Error('Maximum fortification level reached.');if(msg.action==='build'&&(p.industry||0)>=3)throw Error('Maximum workshop level reached.');const cost=msg.action==='fortify'?45:msg.action==='build'?35:UNIT_TYPES[unitType].cost;if(game.treasury[nation]<cost)throw Error(`Need ${cost} treasury.`);
  if(game.queues.some(q=>q.province===msg.province))throw Error('A production order is already running here.');
  spendResources(nation,msg.action==='build'?{timber:12,iron:5}:msg.action==='fortify'?{timber:10,iron:12}:unitType==='artillery'?{iron:16,food:6}:unitType==='cavalry'?{iron:6,food:12}:{iron:4,food:6});game.treasury[nation]-=cost;game.queues.push({nation,province:msg.province,type:msg.action==='fortify'?'fort':msg.action==='build'?'industry':'recruit',unitType:msg.action==='recruit'?unitType:undefined,finishAt:Date.now()+(msg.action==='fortify'?45000:msg.action==='build'?32000:UNIT_TYPES[unitType].time/(NATIONAL_TRAITS[nation]?.recruitment||1)*(1-0.15*Math.min(3,p[({infantry:'barracks',cavalry:'stables',artillery:'foundry'})[unitType]]||0)))*REALTIME_SCALE});event(`${NAMES[nation]} started ${msg.action==='fortify'?'fortifications':msg.action==='build'?'a workshop':'recruitment'} at ${BYID.get(msg.province).name}.`);return;
 }
 throw Error('Unknown order.');
}
const server=http.createServer(async(req,res)=>{
 let url;try{url=new URL(req.url,'http://local.invalid')}catch(e){respond(res,400,{error:'Bad URL'});return}
 const p=url.pathname,token=req.headers.authorization?.replace(/^Bearer\s+/i,'')||url.searchParams.get('token')||'';
 if(req.method==='GET'&&p==='/health'){respond(res,200,{ok:true,revision:game.revision,players:Object.keys(game.players).length,persistence:{mode:REDIS_URL?'remote':'local',remoteSynced:REDIS_URL?remoteRevision===game.revision:null}});return}
 if(req.method==='GET'&&p==='/api/world'){respond(res,200,WORLD);return}
 if(req.method==='GET'&&p==='/api/state'){respond(res,200,stateView(token));return}
 if(req.method==='GET'&&p==='/api/events'){
  res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache, no-transform','connection':'keep-alive','x-accel-buffering':'no'});
  res.write('retry: 2200\n\n');const client={res,token};listeners.add(client);
  req.on('close',()=>listeners.delete(client));res.write('event: state\ndata: '+JSON.stringify(stateView(token))+'\n\n');return;
 }
 if(req.method==='POST'&&p==='/api/quit'){
  try{const msg=await readBody(req);if(msg.confirm!==true)throw Error('Confirm leaving the campaign.');const seat=game.players[token];if(!seat)throw Error('No active campaign seat.');
   delete game.players[token];event(NAMES[seat.nation]+' returned to AI control.');
   if(!Object.keys(game.players).length){const revision=game.revision;game=fresh();game.revision=revision+1;lastTick=Date.now();saveDirty=true;ensureStartingCommanders();}
   save();respond(res,200,{ok:true,reset:!Object.keys(game.players).length});}
  catch(e){respond(res,400,{error:e.message})}return;
 }
 if(req.method==='POST'&&p==='/api/join'){
  try{const msg=await readBody(req);const selected=String(msg.nation||'');const name=String(msg.name||'Commander').trim().slice(0,24);
   if(!nations.includes(selected))throw Error('Unknown nation.');
   if(Object.values(game.players).some(x=>x.nation===selected))throw Error('Nation already claimed; choose another.');
   const id=crypto.randomBytes(20).toString('hex');game.players[id]={nation:selected,name:name||'Commander',joinedAt:Date.now()};event(`${name} took command of ${NAMES[selected]}.`);respond(res,200,{token:id,nation:selected});save();}
  catch(e){respond(res,400,{error:e.message})}return;
 }
 if(req.method==='POST'&&p==='/api/order'){
  try{const body=await readBody(req);const result=order(game.players[token],body);respond(res,200,{ok:true,revision:game.revision,result});save()}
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
 if(req.method==='GET'&&['/','/index.html'].includes(p)){
  const file=fs.readFileSync(path.join(__dirname,'public','index.html'));res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});res.end(file);return;
 }
 respond(res,404,{error:'Not found'});
});
let timer;
async function boot(){if(Boolean(REDIS_URL)!==Boolean(REDIS_TOKEN))throw Error('Incomplete remote storage configuration');if(REDIS_URL){const stored=await redis(['GET',SAVE_KEY]);if(stored!==null){const restored=JSON.parse(stored);if(restored.version!==1||!restored.armies||!restored.players||!restored.provinces)throw Error('Invalid remote campaign');game=restored;remoteRevision=game.revision;}else{await redis(['SET',SAVE_KEY,JSON.stringify(game)]);remoteRevision=game.revision;}}ensureStartingCommanders();lastTick=Date.now();
 timer=setInterval(()=>{step(Date.now());const snapshot=JSON.stringify(stateView(''));
 for(const c of listeners){try{const payload=c.token?JSON.stringify(stateView(c.token)):snapshot;c.res.write('event: state\ndata: '+payload+'\n\n')}catch(e){listeners.delete(c)}}
},1000).unref();
 setInterval(()=>{void remoteSave()},15000).unref();
 server.listen(PORT,'0.0.0.0',()=>console.log(`Century multiplayer alpha listening on ${PORT}; ${WORLD.regions.length} regions, ${DAY_SEC}s/day`));}
async function shutdown(){clearInterval(timer);save();if(remotePending)await remotePending;await remoteSave();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),3000).unref();}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
boot().catch(e=>{console.error('Campaign startup failed:',e.message);process.exit(1)});
