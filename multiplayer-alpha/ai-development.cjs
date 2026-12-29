'use strict';
// Development policy only. All choices are ordinary server orders, never direct mutations.
const TYPES=['infantry','cavalry','artillery'],MATERIALS=['food','iron','timber'],FACILITY={infantry:'barracks',cavalry:'stables',artillery:'foundry'},RESOURCE_BUILD={food:'farm',iron:'mine',timber:'lumbermill'};
const RECRUIT_INPUT={infantry:{food:6,iron:4},cavalry:{food:12,iron:6},artillery:{food:6,iron:16}};
const SHIP_INPUT={transport:{gold:40,timber:15,iron:4},frigate:{gold:60,timber:20,iron:10},line:{gold:110,timber:35,iron:20}};
const SHIP_LEVEL={transport:1,frigate:2,line:3};
const MIX={GB:[.72,.12,.16],FR:[.55,.20,.25],PR:[.65,.20,.15],AT:[.65,.15,.20],RU:[.65,.20,.15],ES:[.70,.15,.15],OT:[.55,.30,.15],SW:[.70,.15,.15],DK:[.7,.13,.17],PL:[.50,.35,.15],NL:[.70,.10,.20],PT:[.75,.10,.15],IT:[.70,.15,.15]};
const num=x=>Number.isFinite(x)?x:0,level=(p,b)=>Math.max(0,num(p.levels[b])),r=(p,b)=>Math.max(0,100-(p.condition[b]??100));
const rank=list=>list.sort((a,b)=>b.score-a.score||a.order.province.localeCompare(b.order.province)||a.order.action.localeCompare(b.order.action)||String(a.order.building||a.order.unitType||a.order.shipType||'').localeCompare(String(b.order.building||b.order.unitType||b.order.shipType||''))||(b.order.unitLevel||0)-(a.order.unitLevel||0));
const upgradeCost=l=>({gold:30+15*l,timber:10+5*l,iron:8+4*l});
const repairCost=damage=>({gold:Math.ceil(damage/4),timber:Math.ceil(damage/10),iron:Math.ceil(damage/15)});
const cashFloor=c=>Math.max(25,c.budget.upkeep*(c.atWar?7:4));
const foodFloor=c=>Math.max(20,c.budget.foodDemand*(c.atWar?8:5));
const materialFloor=atWar=>({iron:atWar?12:6,timber:atWar?8:4});
// Estimate sustainable market imports conservatively using public quotes and own production only.
function capacity(c){
 const b=c.budget,food=foodFloor(c),exportIncome=MATERIALS.reduce((v,k)=>v+Math.max(0,num(b.production[k])-(k==='food'?b.foodDemand:0))*num(c.market[k]?.sell)*.28,0);
 const nonFoodExportIncome=['iron','timber'].reduce((v,k)=>v+Math.max(0,num(b.production[k]))*num(c.market[k]?.sell)*.28,0);
 const cashForFood=Math.max(0,b.netIncome-1)+nonFoodExportIncome*.55;
 const imports=Math.min(c.market.food.available,Math.max(0,cashForFood/Math.max(1,c.market.food.buy)));
 const foodCapacity=Math.floor((b.production.food+imports+Math.max(0,c.stock.food-food)/14)*20*c.landSupply);
 const cashCapacity=Math.max(0,Math.floor(b.income+exportIncome*.20-c.fleets.length))*60;
 const territoryCapacity=c.provinces.reduce((n,p)=>n+(p.legal?1:.35)*p.weight,0)*(c.atWar?24:16)+48;
 return Math.max(0,Math.floor(Math.min(foodCapacity,cashCapacity,territoryCapacity)));
}
function planDevelopment(c){
 const infra=[],recruit=[],naval=[],foodTarget=foodFloor(c),reserve=cashFloor(c),target=capacity(c);
 const pending=c.queues.filter(q=>q.type==='recruit'),cargo=c.fleets.filter(f=>f.cargo),forces=[...c.armies,...cargo.map(x=>x.cargo),...pending];
 const strength=c.armies.reduce((v,a)=>v+a.troops,0)+cargo.reduce((v,f)=>v+f.cargo.troops,0)+pending.reduce((v,q)=>v+c.stats[q.unitType||'infantry'][q.unitLevel||1].count,0);
 const formations=forces.length,formationLimit=Math.min(100,Math.max(4,Math.ceil(target/12)));
 const mix=MIX[c.nation]||[.65,.20,.15],deficit=t=>mix[TYPES.indexOf(t)]*(formations+1)-forces.filter(u=>(u.unitType||'infantry')===t).length;
 const own=c.provinces.filter(p=>p.legal),safe=own.filter(p=>p.threat===0&&p.front===0);
 const facilityCount=t=>own.reduce((n,p)=>n+(level(p,FACILITY[t])>0?1:0),0);
 const buildingQueued=b=>c.queues.some(q=>q.type==='building'&&q.building===b);
 const needMore=strength<target&&formations<formationLimit;
 const urgent=c.atWar&&c.occupied>0&&pending.length<2&&strength<Math.max(36,own.length*16);
 const mobilize=needMore||urgent;
 const canRecruit=(mobilize&&!c.supplyShortage&&formations<100&&c.budget.netIncome>=0&&c.stock.food>=foodTarget);
 const infraDue=c.day%3===0||c.day%5===0||urgent;
 const recruitDue=c.day%(c.atWar?2:3)===0||urgent;
 const add=(list,order,cost,score,reason,project)=>{if(Number.isFinite(score)&&score>0)list.push({order,cost,score,reason,...(project?{project}:{} )})};
 const inf=(p,b,score,reason,project)=>{if(level(p,b)<3)add(infra,{action:'upgrade_building',province:p.id,building:b},upgradeCost(level(p,b)),score,reason,project)};
 const missingFacility=!facilityCount('infantry')&&!buildingQueued('barracks');
 const typeOrder=[...TYPES].sort((a,b)=>deficit(b)-deficit(a)||TYPES.indexOf(a)-TYPES.indexOf(b));
 for(const p of c.provinces){
  const fortThreat=Math.max(0,p.threat),defensive=fortThreat>0||p.front>0;
  if(infraDue&&!p.infraBusy){
   // Repairs are permitted in all controlled provinces by the existing authoritative order.
   for(const b of Object.keys(p.levels)){
    const damage=r(p,b);if(level(p,b)<=0||damage<20)continue;
    let benefit=0;
    if(b==='industry'||b===RESOURCE_BUILD[p.resource])benefit=num(p.yieldRepair[b])*num(c.market[p.resource]?.sell)*4;
    else if(b==='tradingpost')benefit=num(p.tradeRepair)*10;
    else if(b==='fort'&&defensive&&!p.dmz)benefit=20+Math.min(45,fortThreat*.5)+p.front*4;
    else if(TYPES.some(t=>FACILITY[t]===b)&&mobilize)benefit=14+Math.min(25,deficit(TYPES.find(t=>FACILITY[t]===b))*8+20);
    else if(b==='shipyard'&&p.port&&c.fleets.length<3&&!p.blocked)benefit=16;
    // Roads currently use level, not condition, in the authoritative march speed.
    if(benefit>0)add(infra,{action:'repair_building',province:p.id,building:b},repairCost(damage),benefit+damage*.5,'restore effective '+b);
   }
   if(!p.legal)continue;
   if(!p.dmz&&defensive&&level(p,'fort')<3)add(infra,{action:'fortify',province:p.id},{gold:45,timber:10,iron:12},32+Math.min(65,fortThreat*1.3)+p.front*10+(p.capital?12:0)+(p.port?5:0)-level(p,'fort')*13,'visible or border threat');
   if(!p.dmz&&mobilize&&(!defensive||!safe.length)){
    for(const t of TYPES){
     const b=FACILITY[t],l=level(p,b);
     if(!l&&!buildingQueued(b)){
      const first=facilityCount(t)===0;
      if(t==='infantry'&&missingFacility)inf(p,b,125+(p.capital?8:0)-Math.min(30,p.threat),'first working barracks');
      else if(first&&!missingFacility&&deficit(t)>.05)inf(p,b,60+Math.min(20,deficit(t)*10)+(p.capital?4:0)-Math.min(25,p.threat),'missing '+t+' production');
     }else if(l>0&&l<3&&formations>=4&&deficit(t)>.1&&!defensive&&c.budget.netIncome>=1&&c.treasury>reserve+upgradeCost(l).gold+25){
      inf(p,b,24+Math.min(15,deficit(t)*8)-l*3,'higher-tier '+t+' production'.replace(/\u200b/g,''));
     }
    }
   }
   // Permanent economic investment is generally safer away from the active border.
   if(!defensive){
    const resource=p.resource,shortage=resource==='food'?Math.max(0,c.budget.foodDemand-c.budget.production.food):Math.max(0,35-c.stock[resource])/12;
    const quote=c.market[resource],usefulness=quote?.sell||0,stockPressure=Math.max(0,50-c.stock[resource])/8;
    const factor=4+Math.min(10,shortage*2)+Math.min(5,stockPressure);
    if(level(p,'industry')<3&&num(p.yieldUpgrade.industry)>0)add(infra,{action:'build',province:p.id},{gold:35,timber:12,iron:5},num(p.yieldUpgrade.industry)*usefulness*factor-level(p,'industry')*4,'measured marginal workshop output');
    const res=RESOURCE_BUILD[resource];
    if(res&&num(p.yieldUpgrade[res])>0)inf(p,res,num(p.yieldUpgrade[res])*usefulness*factor-level(p,res)*3,'measured marginal '+res+' output');
    if(num(p.tradeUpgrade)>0)inf(p,'tradingpost',14+num(p.tradeUpgrade)*10+Math.max(0,3-c.budget.netIncome)*8-level(p,'tradingpost')*5,'cashflow from trading post');
   }
   if(p.threat===0&&p.roadPartners.length&&level(p,'roads')<3){
     for(const partner of p.roadPartners){
      if(partner.traffic<=0||partner.busy)continue;
      const l=level(p,'roads'),peer=partner.level;if(l>peer||l>=3)continue;
      const immediate=peer>l,project=!immediate?{cost:upgradeCost(peer),partner:partner.id}:null;
      inf(p,'roads',12+Math.min(40,partner.traffic*7)+(immediate?20:0)-l*5,'paired legal road corridor '+partner.id,project);
     }
    }
  }
  if(p.legal&&!p.dmz&&!p.recruitBusy&&recruitDue&&canRecruit){
   for(const t of typeOrder){for(let tier=1;tier<=Math.min(3,level(p,FACILITY[t]));tier++){
    const stats=c.stats[t][tier];if(!urgent&&strength+stats.count>target)continue;
    if(urgent&&t!=='infantry'&&facilityCount('infantry'))continue;
    const projectedTroops=strength+stats.count,projectedDemand=Math.ceil(projectedTroops/20/c.landSupply),projectedUpkeep=Math.ceil(projectedTroops/60)+c.fleets.length+c.queues.filter(q=>q.type==='ship').length;
    const exportBudget=MATERIALS.reduce((n,k)=>n+Math.max(0,c.budget.production[k]-(k==='food'?projectedDemand:0))*c.market[k].sell*.28,0),foodImportCost=Math.max(0,projectedDemand-c.budget.production.food)*c.market.food.buy;
    if(c.budget.income+exportBudget<projectedUpkeep+foodImportCost)continue;
    const score=55+deficit(t)*16+(p.capital?7:0)+p.front*5-Math.min(p.stationed,60)*.25-Math.min(p.threat,70)*.3+(tier-1)*(c.treasury>reserve+stats.cost+45?10:2);
    add(recruit,{action:'recruit',province:p.id,unitType:t,unitLevel:tier},{gold:stats.cost,...RECRUIT_INPUT[t]},score,'affordable '+t+' tier '+tier);
    const candidate=recruit.at(-1);if(candidate?.order.province===p.id&&candidate.order.unitType===t&&candidate.order.unitLevel===tier){candidate.foodTarget=Math.max(foodTarget,projectedDemand*(c.atWar?8:5));candidate.reserve=Math.max(reserve,projectedUpkeep*(c.atWar?7:4));}
   }}
  }
 }
 // Preserve established fleet size/role targets; construction candidates now respect actual
 // queue lanes, port control, blockade, resources and common national reserve.
 const transportWanted=c.atWar&&!c.fleets.some(f=>f.shipType==='transport'||f.cargo)&&!c.queues.some(q=>q.type==='ship'&&q.shipType==='transport');
 const totalFleet=c.fleets.length+c.queues.filter(q=>q.type==='ship').length;
 if(c.day%5===0&&!c.supplyShortage&&totalFleet<3){
  const ship=transportWanted?'transport':['transport','frigate','line'][Math.min(2,totalFleet)];
  const ports=own.filter(p=>p.port&&!p.blocked&&p.seaLinks>0),targetLevel=SHIP_LEVEL[ship],highest=Math.max(0,...ports.map(p=>level(p,'shipyard'))),readyYard=ports.some(p=>level(p,'shipyard')>=targetLevel);
  for(const p of ports){
   const l=level(p,'shipyard');
   if(l<targetLevel){if(!readyYard&&l===highest&&infraDue&&!p.infraBusy&&!buildingQueued('shipyard')&&c.budget.netIncome>=1)inf(p,'shipyard',(transportWanted?34:18)+(p.threat===0?6:0)+(p.capital?4:0),'existing fleet program prerequisite');}
   else if(!p.shipBusy&&totalFleet<50&&c.budget.netIncome>=1)add(naval,{action:'build_ship',province:p.id,shipType:ship},SHIP_INPUT[ship],(transportWanted?40:20)+(p.threat===0?5:0),'existing fleet program');
  }
 }
 return {infra:rank(infra),recruit:rank(recruit),naval:rank(naval),target,strength,foodTarget,reserve,materials:materialFloor(c.atWar)};
}
// Simulate a short, priced market plan. Action execution must re-read server quotes and
// revalidate the real reserve and input stock immediately before sending any paid order.
function fundingPlan({stock,treasury,market,cost,foodTarget,reserve,project,materials={iron:0,timber:0}}){
 const combined=project?{gold:(cost.gold||0)+(project.cost.gold||0),food:(cost.food||0)+(project.cost.food||0),iron:(cost.iron||0)+(project.cost.iron||0),timber:(cost.timber||0)+(project.cost.timber||0)}:null;
 const simulate=(spend,food)=>{const demand={food:food+(spend.food||0),iron:(spend.iron||0)+(materials.iron||0),timber:(spend.timber||0)+(materials.timber||0)};let funds=treasury;const buy={},sell={};let total=(spend.gold||0)+reserve;
  for(const k of MATERIALS){const amount=Math.max(0,Math.ceil(demand[k]-stock[k]));if(amount>0){if(amount>100||amount>market[k].available||stock[k]+amount>100000)return null;buy[k]=amount;total+=amount*market[k].buy;}}
  if(funds<total){for(const k of [...MATERIALS].sort((a,b)=>market[b].sell-market[a].sell||a.localeCompare(b))){if(buy[k])continue;const floor=Math.max(demand[k],k==='food'?food*2:24);const amount=Math.min(60,Math.max(0,Math.floor(stock[k]-floor)),Math.ceil((total-funds)/market[k].sell));if(amount>0){sell[k]=amount;funds+=amount*market[k].sell;}if(funds>=total)break;}}
  if(funds<total)return null;return {buy,sell};
 };
 if(combined&&!simulate(combined,foodTarget))return null;
 return simulate(cost,foodTarget);
}
module.exports={planDevelopment,fundingPlan,cashFloor,foodFloor,materialFloor,capacity,upgradeCost,repairCost};
