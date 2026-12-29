'use strict';
/* Isolated deterministic actual engine: two deliberately seeded geographically distant
wars. No production access. A genuine no-conquest stalemate, not an artificially
forced peace. Compare same seed and exact prior server with candidate. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm'),crypto=require('node:crypto'),{createRequire}=require('node:module'),assert=require('node:assert/strict');
const file=path.resolve(__dirname,'../server.js'),req=createRequire(file),candidate=fs.readFileSync(file,'utf8');
const baseline=fs.readFileSync(process.argv[2],'utf8'),days=Number(process.argv[3]||84),seed=Number(process.argv[4]||1780);
const baseBlob=crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+Buffer.byteLength(baseline)+'\0'),Buffer.from(baseline)])).digest('hex');
assert.equal(baseBlob,'ac32c128e92815b4ff40b3136c1abf59a6d61f8e','exact live #194 server required');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-stalemate-bench-'));
const marker="boot().catch(e=>{console.error('Campaign startup failed:',e.message);process.exit(1)});";
function run(source,label){
 let clock=Date.UTC(1780,0,1),rng=seed>>>0;const trace=[],snapshots=[];
 function random(){rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296}
 function bytes(n){return Buffer.from(Array.from({length:n},()=>Math.floor(random()*256)))}
 const stubCrypto={...crypto,randomBytes:bytes,randomUUID:()=>{const b=bytes(16);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=b.toString('hex');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-')}};
 const math=Object.create(Math);math.random=random;
 class ClockDate extends Date{constructor(...a){super(...(a.length?a:[clock]))}static now(){return clock}}
 const env={AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(temp,label+'.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''};
 const ctx={require:n=>n==='node:crypto'||n==='crypto'?stubCrypto:req(n),__dirname:path.dirname(file),__filename:file,process:{env,on:()=>{},exit:()=>{throw Error('unexpected exit')}},Date:ClockDate,Math:math,console,Buffer,URL,fetch:()=>{throw Error('offline benchmark forbids network')},setTimeout,clearTimeout,setInterval,clearInterval,trace,snapshots,assert};
 const bridge=`
const originalOrder=order,originalAI=aiTurn;let activeAI=false;
order=(user,msg)=>{let ok=false,error=null;try{const r=originalOrder(user,msg);ok=true;return r}catch(e){error=e.message;throw e}finally{if(activeAI&&['offer_peace','accept_peace','reject_peace','declare_war'].includes(msg.action))trace.push({day:Math.floor(game.elapsedDays),nation:user.nation,target:msg.target,action:msg.action,terms:{cede:msg.cede||[],surrender:msg.surrender||[],dmz:msg.dmz||[],protectorate:!!msg.protectorate,reparations:msg.reparations||{}},ok,error})}};
aiTurn=day=>{activeAI=true;try{return originalAI(day)}finally{activeAI=false}};
save=()=>{saveDirty=false;lastSaved=Date.now()};
globalThis.qa={reset:()=>{game=fresh();migrateTerritoryState(game,WORLD);initializeMinorPolities(game);initializeDenmarkNorway(game,WORLD);ensureStartingCommanders();game.players={local:{nation:'GB',name:'Isolated benchmark',joinedAt:Date.now(),chatScope:'local-only'}};lastTick=Date.now();
 order({nation:'CH'},{action:'declare_war',target:'MT'});order({nation:'CH'},{action:'declare_war',target:'SW'});},
 tick:()=>step(Date.now()),day:()=>Math.floor(game.elapsedDays),winner:()=>game.winner,
 measure:()=>({wars:game.wars.map(w=>w.slice().sort().join(':')).sort(),ourPairs:['CH:MT','CH:SW'].map(key=>{const [a,b]=key.split(':');return {key,atWar:nationWars(a,b),occupied:Object.values(game.provinces).filter(p=>p.owner===a&&p.controller===b||p.owner===b&&p.controller===a).length}}),economy:Object.fromEntries(nations.map(n=>[n,{cash:game.treasury[n]||0,resources:{...stock(n)},income:economyReport(n).netIncome,shortage:!!game.supplyShortages?.[n]}]))})
};
`;
 assert.equal(source.split(marker).length,2,'engine boot boundary');vm.createContext(ctx);vm.runInContext(source.replace(marker,bridge),ctx,{filename:file});
 ctx.qa.reset();snapshots.push({day:0,...ctx.qa.measure()});let prev=0;
 for(let i=1;i<=days*45+2&&ctx.qa.day()<days&&!ctx.qa.winner();i++){clock+=1000;ctx.qa.tick();const day=ctx.qa.day();if(day>prev){snapshots.push({day,...ctx.qa.measure()});prev=day;}}
 const actualDays=ctx.qa.day(),pairs=['CH:MT','CH:SW'].map(key=>{const states=snapshots.map(s=>({day:s.day,...s.ourPairs.find(p=>p.key===key)}));return {key,warDays:states.filter(x=>x.day>0&&x.atWar).length,firstPeaceDay:states.find(x=>!x.atWar)?.day??null,finalAtWar:states.at(-1).atWar,maxReciprocalOccupation:Math.max(...states.map(x=>x.occupied))};});
 for(const s of snapshots)for(const [n,e]of Object.entries(s.economy)){assert.ok(Number.isFinite(e.cash)&&e.cash>=0,n+' cash day '+s.day);for(const [k,v]of Object.entries(e.resources))assert.ok(Number.isFinite(v)&&v>=0,n+' '+k+' day '+s.day);}
 assert.ok(trace.every(t=>t.nation!=='GB'),'AI issued an order for human seat');
 return {label,actualDays,pairs,acceptedPeace:trace.filter(t=>t.ok&&t.action==='accept_peace'),successfulOffers:trace.filter(t=>t.ok&&t.action==='offer_peace'),aiFoodShortageDays:snapshots.reduce((n,s)=>n+Object.entries(s.economy).filter(([id,e])=>id!=='GB'&&e.shortage).length,0),aiLowTreasuryDays:snapshots.reduce((n,s)=>n+Object.entries(s.economy).filter(([id,e])=>id!=='GB'&&e.cash<10).length,0),negativeFinalIncome:Object.entries(snapshots.at(-1).economy).filter(([id,e])=>id!=='GB'&&e.income<0).map(([id])=>id),trace,snapshots};
}
try{
 const before=run(baseline,'baseline'),after=run(candidate,'candidate');
 const compact=v=>Object.fromEntries(Object.entries(v).filter(([k])=>!['trace','snapshots'].includes(k)));
 const result={seed,baseline:compact(before),candidate:compact(after)};
 console.log(JSON.stringify(result,null,2));
 if(process.env.AI_STALEMATE_OUT)fs.writeFileSync(process.env.AI_STALEMATE_OUT,JSON.stringify({result,before,after},null,2));
 assert.equal(after.actualDays,days);assert.equal(before.actualDays,days);
 assert.ok(before.pairs.every(p=>p.maxReciprocalOccupation===0)&&after.pairs.every(p=>p.maxReciprocalOccupation===0),'only genuine reciprocal territorial stalemates are compared');
 assert.ok(after.pairs.every((p,i)=>p.warDays<before.pairs[i].warDays&&!p.finalAtWar),'both fruitless seeded conflicts should be resolved earlier by actual AI negotiations');
 for(const p of after.pairs){assert.ok(after.acceptedPeace.some(t=>[t.nation,t.target].sort().join(':')===p.key),'real independently accepted peace '+p.key);}
}finally{fs.rmSync(temp,{recursive:true,force:true});}
