'use strict';
// Deterministic, offline paired #242 campaign comparison. Each run uses the actual
// source corresponding to its own checkout, not approximated economic rules.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{createRequire}=require('node:module'),assert=require('node:assert/strict');
const seed=Number(process.argv[2]||1780),days=Number(process.argv[3]||180),human=process.argv[4]||'GB',sourcePath=path.resolve(process.argv[5]||path.join(__dirname,'../server.js')),req=createRequire(sourcePath),source=fs.readFileSync(sourcePath,'utf8');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-commercial-benchmark-'));let clock=Date.UTC(1780,0,1),rng=seed>>>0;
function random(){rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296}
function bytes(n){return Buffer.from(Array.from({length:n},()=>Math.floor(random()*256)))}
const stubCrypto={...crypto,randomBytes:bytes,randomUUID:()=>{const b=bytes(16);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=b.toString('hex');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-')}};const math=Object.create(Math);math.random=random;
class ClockDate extends Date{constructor(...a){super(...(a.length?a:[clock]))}static now(){return clock}}
const boundary="boot().catch(e=>{console.error('Campaign startup failed:',e.message);process.exit(1)});";assert.equal(source.split(boundary).length,2);
const trace=[],snapshots=[],proofErrors=[];const env={AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(temp,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''};
const context={require:n=>n==='node:crypto'||n==='crypto'?stubCrypto:req(n),__dirname:path.dirname(sourcePath),__filename:sourcePath,process:{env,on:()=>{},exit:()=>{throw Error('unexpected exit')}},Date:ClockDate,Math:math,console,Buffer,URL,fetch:()=>{throw Error('offline benchmark forbids network')},setTimeout,clearTimeout,setInterval,clearInterval,trace,snapshots,proofErrors,assert};
const bridge=`
globalThis.qa={};
const originalOrder=order,originalAI=aiTurn;let activeAI=false;
const tracked=new Set(['trade_offer','trade_accept','trade_reject','trade_cancel','declare_war','offer_peace','accept_peace','offer_alliance','accept_alliance','treaty_offer','treaty_accept','market_buy','market_sell']);
const getBalances=(n,r)=>({treasury:game.treasury[n]||0,resource:stock(n)[r]});
order=(user,msg)=>{
 if(!activeAI)return originalOrder(user,msg);
 if(humanControlsNation(user.nation))proofErrors.push('AI attempted to order human seat: '+user.nation+':'+msg.action);
 if(!tracked.has(msg.action))return originalOrder(user,msg);
 const n=user.nation,offer=msg.offer?game.tradeOffers?.find(o=>o.id===msg.offer):null,pilot=!!(offer&&Object.hasOwn(game.aiCommercialParcelOffers||{},offer.id));
 const fallbackAtOffer=msg.action==='trade_offer'&&['MA','DK'].includes(n)&&!allied(n,msg.target)&&!activeTradeTreaty(n,msg.target,Math.floor(game.elapsedDays));
 const before=offer?{seller:getBalances(offer.from,offer.resource),buyer:getBalances(offer.to,offer.resource),floor:offer.resource==='food'?Math.max(20,economyReport(offer.from).foodDemand*(game.wars.some(w=>w.includes(offer.from))?8:5)):60}:null;
 const q=msg.resource?marketView()[msg.resource]:null,marketBefore=msg.resource?getBalances(n,msg.resource):null;
 let ok=false,error=null;
 try{const result=originalOrder(user,msg);ok=true;
  if(msg.action==='trade_accept'&&offer){
   const after={seller:getBalances(offer.from,offer.resource),buyer:getBalances(offer.to,offer.resource)};
   assert.ok(Math.abs(after.seller.treasury-before.seller.treasury-offer.price)<1e-6,'seller gold paid');assert.ok(Math.abs(before.buyer.treasury-after.buyer.treasury-offer.price)<1e-6,'buyer gold paid');assert.equal(before.seller.resource-after.seller.resource,offer.amount,'seller material transferred');assert.equal(after.buyer.resource-before.buyer.resource,offer.amount,'buyer material received');
   if(pilot)assert.ok(after.seller.resource>=before.floor,'pilot seller reserve preserved');
  }
  if(msg.action==='market_buy'||msg.action==='market_sell'){
   const after=getBalances(n,msg.resource),sign=msg.action==='market_buy'?1:-1,price=sign===1?q.buy:q.sell;
   assert.ok(Math.abs(after.treasury-marketBefore.treasury+sign*price*msg.amount)<1e-6,'market priced gold');assert.equal(after.resource-marketBefore.resource,sign*msg.amount,'market exact resource');
  }
  return result;
 }catch(e){error=e.message;if(e.code==='ERR_ASSERTION')proofErrors.push(error);throw e}finally{trace.push({day:Math.floor(game.elapsedDays),nation:n,action:msg.action,target:msg.target??null,offer:offer?{from:offer.from,to:offer.to,resource:offer.resource,amount:offer.amount,price:offer.price}:null,pilot,fallbackAtOffer,before,ok,error})}
};
aiTurn=day=>{activeAI=true;try{return originalAI(day)}finally{activeAI=false}};
save=()=>{saveDirty=false;lastSaved=Date.now()};
qa.reset=human=>{game=fresh();migrateTerritoryState(game,WORLD);initializeMinorPolities(game);initializeDenmarkNorway(game,WORLD);ensureStartingCommanders();game.players={'qa-test-human':{nation:human,name:'Isolated spectator',joinedAt:Date.now(),chatScope:'qa-local-only'}};lastTick=Date.now();};
qa.tick=()=>step(Date.now());qa.day=()=>Math.floor(game.elapsedDays);qa.winner=()=>game.winner;
qa.measure=()=>({wars:game.wars.map(w=>w.join(':')).sort(),history:[...(game.historicalEventsSeen||[])],pilotOpen:Object.keys(game.aiCommercialParcelOffers||{}).length,nations:Object.fromEntries(nations.map(n=>[n,{treasury:game.treasury[n]||0,resources:{...stock(n)},budget:economyReport(n),supply:!!game.supplyShortages?.[n],controlled:Object.values(game.provinces).filter(p=>p.controller===n).length}]))});
`;
try{
 vm.createContext(context);vm.runInContext(source.replace(boundary,bridge),context,{filename:sourcePath});context.qa.reset(human);const t=performance.now();snapshots.push({day:0,...context.qa.measure()});
 for(let i=1,prev=0;i<=days*45+2&&context.qa.day()<days&&!context.qa.winner();i++){clock+=1000;context.qa.tick();let d=context.qa.day();if(d>prev){snapshots.push({day:d,...context.qa.measure()});if(d%30===0)console.error('seed',seed,'day',d,'elapsedMs',Math.round(performance.now()-t));prev=d;}}
 const summary={seed,requestedDays:days,actualDays:context.qa.day(),human,wallMs:Math.round(performance.now()-t),offers:0,completed:0,pilotOffers:0,pilotCompleted:0,pilotRejected:0,warsDeclared:0,playerOrders:0,perNation:{},finalWars:snapshots.at(-1).wars,historicalEvents:snapshots.at(-1).history};
 for(const o of trace){if(o.nation===human)summary.playerOrders++;if(o.action==='trade_offer'&&o.ok){summary.offers++;if(o.fallbackAtOffer)summary.pilotOffers++;}if(o.action==='trade_accept'&&o.ok){summary.completed++;if(o.pilot)summary.pilotCompleted++;}if(o.pilot&&((o.action==='trade_reject'&&o.ok)||(o.action==='trade_accept'&&!o.ok)))summary.pilotRejected++;if(o.action==='declare_war'&&o.ok)summary.warsDeclared++;}
 assert.equal(summary.playerOrders,0);assert.deepEqual(proofErrors,[],'actual engine payment or human-control proof failed');
 for(const day of snapshots)for(const [n,v] of Object.entries(day.nations)){const s=summary.perNation[n]??={lowTreasuryDays:0,supplyDays:0,negativeIncomeDays:0,minTreasury:Infinity,minStock:{food:Infinity,iron:Infinity,timber:Infinity},minNetIncome:Infinity};assert.ok(v.treasury>=0,'negative treasury '+n);s.minTreasury=Math.min(s.minTreasury,v.treasury);for(const r of ['food','iron','timber']){assert.ok(v.resources[r]>=0,'negative stock '+n);s.minStock[r]=Math.min(s.minStock[r],v.resources[r]);}if(v.treasury<10)s.lowTreasuryDays++;if(v.supply)s.supplyDays++;if(v.budget.netIncome<0)s.negativeIncomeDays++;s.minNetIncome=Math.min(s.minNetIncome,v.budget.netIncome);s.final={treasury:v.treasury,resources:v.resources,netIncome:v.budget.netIncome,controlled:v.controlled};}
 if(process.env.COMMERCIAL_BENCHMARK_OUT)fs.writeFileSync(process.env.COMMERCIAL_BENCHMARK_OUT,JSON.stringify({summary,trace,snapshots}));console.log(JSON.stringify(summary,null,2));
}finally{fs.rmSync(temp,{recursive:true,force:true})}
