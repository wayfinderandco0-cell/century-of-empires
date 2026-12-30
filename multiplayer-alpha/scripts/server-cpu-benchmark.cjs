'use strict';
// CPU benchmark runs only a deterministic in-process copy of the exact engine.
// No listener on a public interface, no production credentials, seats, orders or requests.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm'),crypto=require('node:crypto'),{createRequire}=require('node:module'),assert=require('node:assert/strict'),{performance}=require('node:perf_hooks');
const file=path.resolve(__dirname,'../server.js'),req=createRequire(file);
const baseline=fs.readFileSync(process.argv[2],'utf8'),candidate=fs.readFileSync(process.argv[3]||file,'utf8'),days=Number(process.argv[4]||90),seed=Number(process.argv[5]||1780);
const baseBlob=crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+Buffer.byteLength(baseline)+'\0'),Buffer.from(baseline)])).digest('hex');
assert.equal(baseBlob,'cc7af69a82454f1d2ab7291121c46aadcc536037','exact #206 engine required');
const quick=process.env.COE_CPU_QUICK==='1';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-readonly-cpu-'));const start=Date.UTC(1780,0,1),stop="boot().catch(e=>{console.error('Campaign startup failed:',e.message);process.exit(1)});";
function harness(source,label){
 let clock=start,rng=seed>>>0;const math=Object.create(Math);
 function random(){rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296}
 math.random=random;function bytes(n){return Buffer.from(Array.from({length:n},()=>Math.floor(random()*256)))}
 const cr={...crypto,randomBytes:bytes,randomUUID:()=>{const b=bytes(16);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=b.toString('hex');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-')}};
 class ClockDate extends Date{constructor(...a){super(...(a.length?a:[clock]))}static now(){return clock}}
 const ctx={require:n=>n==='crypto'||n==='node:crypto'?cr:req(n),__dirname:path.dirname(file),__filename:file,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(temp,label+'.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},on:()=>{},exit:()=>{throw Error('unexpected exit')}},Date:ClockDate,Math:math,console,Buffer,URL,fetch:()=>{throw Error('local QA forbids network')},setTimeout,clearTimeout,setInterval,clearInterval};
 const bridge=`
const original={rankings,economyReport,blockadedPorts,stateView,checkVictory};let count=false,counters={},frames=[];
rankings=(...args)=>{if(count)counters.rankings++;return original.rankings(...args)};
economyReport=(...args)=>{if(count)counters.economyReport++;return original.economyReport(...args)};
blockadedPorts=(...args)=>{if(count)counters.blockadedPorts++;return original.blockadedPorts(...args)};
stateView=(...args)=>{if(count)counters.stateView++;return original.stateView(...args)};
checkVictory=(...args)=>{if(count)counters.checkVictory++;return original.checkVictory(...args)};
function oldBroadcast(){const snapshot=JSON.stringify(stateView(''));for(const c of listeners){try{const payload=c.token?JSON.stringify(stateView(c.token)):snapshot;c.res.write('event: state\\ndata: '+payload+'\\n\\n')}catch(e){listeners.delete(c)}}}
const frame=typeof broadcastStateFrame==='function'?broadcastStateFrame:oldBroadcast;
save=()=>{saveDirty=false;lastSaved=Date.now()};
globalThis.qa={
 reset:()=>{game=fresh();migrateTerritoryState(game,WORLD);initializeMinorPolities(game);initializeDenmarkNorway(game,WORLD);ensureStartingCommanders();game.players={qaGB:{nation:'GB',name:'Isolated QA',joinedAt:Date.now(),chatScope:'local-GB'}};lastTick=Date.now();saveDirty=false;lastSaved=Date.now();navalPositionFrame=null;listeners.clear();},
 snapshot:()=>JSON.stringify(game),
 set:s=>{game=JSON.parse(s);lastTick=Date.now();saveDirty=false;lastSaved=Date.now();navalPositionFrame=null;listeners.clear();},
 tick:()=>{step(Date.now());frame();},
 day:()=>Math.floor(game.elapsedDays),
 counts:()=>({armies:Object.keys(game.armies).length,fleets:Object.keys(game.fleets||{}).length,regions:Object.keys(game.provinces).length,wars:game.wars.length,players:Object.keys(game.players).length}),
 syntheticViewers:()=>{game.players.qaPR={nation:'PR',name:'Isolated second viewer',joinedAt:Date.now(),chatScope:'local-PR'};},
 testScale:extra=>{game.fleets??={};const ports=[...PORTS],owners=new Map();for(const id of ports){const n=game.provinces[id].controller;if(!owners.has(n))owners.set(n,[]);owners.get(n).push(id);}const ns=[...owners.keys()];for(let i=0;i<extra;i++){const n=ns[i%ns.length],list=owners.get(n),loc=list[Math.floor(i/ns.length)%list.length],id='qa_scale_'+i;game.fleets[id]={id,nation:n,shipType:['frigate','transport','line'][i%3],location:loc,route:[],arriveAt:0,hp:[100,65,150][i%3]};}navalPositionFrame=null;},
 setListeners:tokens=>{listeners.clear();frames=[];for(const token of tokens){const listener={token,res:{write:s=>{frames.push({token,s});return true}}};listeners.add(listener);}},
 listenersSilent:tokens=>{listeners.clear();for(const token of tokens)listeners.add({token,res:{write:()=>true}});},
 frame:()=>{frame();return frames;},
 views:()=>['','qaGB','qaPR','bad-token'].map(t=>JSON.stringify(stateView(t))),
 invoke:(op,n=1)=>{for(let i=0;i<n;i++){if(op==='victory')checkVictory();else if(op==='anon')JSON.stringify(stateView(''));else if(op==='auth')JSON.stringify(stateView('qaGB'));else if(op==='blockade')blockadedPorts();else if(op==='frame')frame();else throw Error(op);}},
 counterStart:()=>{counters={rankings:0,economyReport:0,blockadedPorts:0,stateView:0,checkVictory:0};count=true;},counterEnd:()=>{count=false;return {...counters}}
};`;
 assert.equal(source.split(stop).length,2);vm.createContext(ctx);vm.runInContext(source.replace(stop,bridge),ctx,{filename:file});
 return {qa:ctx.qa,clock:()=>clock,setClock:t=>clock=t,advance:(n=1)=>{for(let i=0;i<n;i++){clock+=1000;ctx.qa.tick();}}};
}
function measure(h,op,n){h.qa.invoke(op,Math.min(n,10));const cpu=process.cpuUsage(),t=performance.now();h.qa.invoke(op,n);const v=process.cpuUsage(cpu);return {cpuMsPerOp:(v.user+v.system)/1000/n,wallMsPerOp:(performance.now()-t)/n};}
function trial(h,op,n){const tries=[];for(let i=0;i<3;i++)tries.push(measure(h,op,n));tries.sort((a,b)=>a.cpuMsPerOp-b.cpuMsPerOp);h.qa.counterStart();h.qa.invoke(op,1);const calls=h.qa.counterEnd();return {...tries[1],calls};}
function hash(s){return crypto.createHash('sha256').update(s).digest('hex')}
function verify(a,b,label){assert.equal(a.length,b.length,label);for(let i=0;i<a.length;i++)assert.equal(hash(a[i]),hash(b[i]),label+' viewer '+i);}
try{
 const a=harness(baseline,'baseline'),b=harness(candidate,'candidate');a.qa.reset();b.qa.reset();assert.equal(hash(a.qa.snapshot()),hash(b.qa.snapshot()),'fresh game exact');
 const scenarios=[];
 function profile(snapshot,clock,day,extra){
  for(const h of [a,b]){h.setClock(clock);h.qa.set(snapshot);h.qa.syntheticViewers();h.qa.testScale(extra);}
  const counts=a.qa.counts();verify(a.qa.views(),b.qa.views(),'direct state day'+day+' extra'+extra);
  for(const tokens of [[],[''],['qaGB'],['','qaGB','qaPR','']]){for(const h of [a,b])h.qa.setListeners(tokens);assert.equal(JSON.stringify(a.qa.frame()),JSON.stringify(b.qa.frame()),'SSE frames exact '+tokens.join(','));}
  const result={day,extra,counts,ops:{}};
  for(const op of ['victory','anon','auth','blockade']){const n=quick?(op==='auth'?16:op==='blockade'?250:32):(op==='auth'?45:op==='blockade'?500:90);result.ops[op]={before:trial(a,op,n),after:trial(b,op,n)};}
  for(const [tag,tokens]of [['idle',[]],['anonSSE',['']],['authSSE',['qaGB']],['mixedSSE',['','qaGB','qaPR','']]]){for(const h of [a,b])h.qa.listenersSilent(tokens);result.ops[tag]={before:trial(a,'frame',quick?12:30),after:trial(b,'frame',quick?12:30)};}
  scenarios.push(result);console.log('PROFILE '+JSON.stringify(result));
 }
 const fresh=a.qa.snapshot();profile(fresh,start,0,0);profile(fresh,start,0,54);profile(fresh,start,0,144);
 // Timed complete day-advanced campaign, including real AI/economy/gameplay ticks
 // and the actual idle SSE timer work. Save I/O intentionally excluded symmetrically.
 for(const h of [a,b]){h.setClock(start);h.qa.reset();}
 const sim={};for(const [kind,h] of [['baseline',a],['candidate',b]]){const cpu=process.cpuUsage(),t=performance.now();for(let d=0;d<days*45+2&&h.qa.day()<days;d++)h.advance();const v=process.cpuUsage(cpu);sim[kind]={actualDays:h.qa.day(),cpuMs:(v.user+v.system)/1000,wallMs:performance.now()-t,counts:h.qa.counts(),hash:hash(h.qa.snapshot())};console.log('SIM '+kind+' '+JSON.stringify(sim[kind]));}
 assert.equal(sim.baseline.actualDays,days);assert.equal(sim.candidate.actualDays,days);assert.equal(sim.baseline.hash,sim.candidate.hash,'full deterministic campaign bytes changed');
 const mature=a.qa.snapshot(),matureClock=a.clock();profile(mature,matureClock,days,0);profile(mature,matureClock,days,54);profile(mature,matureClock,days,144);
 const raw=Buffer.from(mature),gzip=require('node:zlib').gzipSync(raw);
 const checkpointEstimate={rawBytes:raw.length,gzipBytes:gzip.length,base64EncryptedBytes:Math.ceil((gzip.length+28)/3)*4};
 for(const r of scenarios){assert.equal(r.ops.victory.after.calls.rankings,0,'impossible victory ranking work removed');assert.equal(r.ops.idle.after.calls.stateView,0,'idle frame does not build snapshots');assert.equal(r.ops.authSSE.after.calls.stateView,1);assert.equal(r.ops.auth.after.calls.economyReport,18);assert.equal(r.ops.auth.after.calls.blockadedPorts,1);}
 const out={seed,days,sim,scenarios,checkpointEstimate};if(process.env.COE_CPU_OUT)fs.writeFileSync(process.env.COE_CPU_OUT,JSON.stringify(out,null,2));console.log('FINAL '+JSON.stringify({seed,days,sim,profiles:scenarios.length,checkpointEstimate}));
}finally{fs.rmSync(temp,{recursive:true,force:true});}
