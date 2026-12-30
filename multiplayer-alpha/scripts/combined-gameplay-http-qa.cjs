'use strict';
// Isolated actual server and authenticated HTTP, no production or remote persistence.
const {spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-combined-http-')),save=path.join(dir,'campaign.json'),port=18999,base='http://127.0.0.1:'+port;
let proc;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,timeout=20000){const start=Date.now();while(Date.now()-start<timeout){const value=await fn();if(value)return value;await sleep(100);}throw Error('Timeout waiting for actual server state');}
async function request(route,token,body){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
async function ok(route,token,body){const r=await request(route,token,body);assert.ok(r.status>=200&&r.status<300,JSON.stringify(r));return r.data;}
const state=t=>ok('/api/state',t),order=(t,b)=>ok('/api/order',t,b);
async function start(){proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),DAY_SEC:'86400',REALTIME_SCALE:'1',AI_ENABLED:'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}});}
async function stop(){if(!proc)return;const p=proc;proc=null;if(p.exitCode===null){const ended=once(p,'exit');p.kill('SIGTERM');await ended;}}
const army=(id,location,extra={})=>({id,nation:'GB',location,troops:10,morale:100,unitType:'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null,...extra});
const ship=(id,nation,hp,shipType)=>({id,nation,shipType,location:'london',hp,route:[],arriveAt:0});
(async()=>{
 await start();const gb=(await ok('/api/join',null,{nation:'GB',name:'Private combined QA'})).token,fr=(await ok('/api/join',null,{nation:'FR',name:'Private rival QA'})).token;await stop();
 let g=JSON.parse(fs.readFileSync(save));g.wars=[['GB','FR']];g.alliances=[];g.elapsedDays=1;g.armies.GB_1.battleExperience=3;
 g.armies.routed=army('routed','oxford',{status:'routed',morale:35,paceFatigue:65,battleExperience:3});
 g.armies.center=army('center','plymouth',{battleExperience:6});g.provinces.plymouth.recruitmentCenter=1;g.autoRecruit={GB:{plymouth:{enabled:true,phase:0,nextDay:1}}};
 g.treasury.GB=1000;g.resources??={};g.resources.GB={food:100,iron:100,timber:100};
 g.fleets={qa_veteran:{...ship('qa_veteran','GB',150,'line'),battleExperience:6,commander:'rodney'},qa_enemy:ship('qa_enemy','FR',1,'transport')};
 for(const a of Object.values(g.armies))if(a.commander==='rodney')delete a.commander;
 g.commanders??={};g.commanders.rodney={id:'rodney',name:'George Rodney',nation:'GB',status:'assigned',army:'qa_veteran',location:'london',specialty:'naval',bonus:.1,battleExperience:6,completedBattleCount:6,recordedCommands:1};
 fs.writeFileSync(save,JSON.stringify(g));await start();
 const first=await until(async()=>{const s=await state(gb);return s.armies.center?.troops===11&&s.commanders.find(l=>l.id==='rodney')?.completedBattleCount===7?s:null;});
 assert.ok(Math.abs(first.armies.center.battleExperience*11-60)<1e-8);assert.equal(first.fleets.qa_veteran.battleExperience,6);assert.equal(first.autoRecruit.plymouth.enabled,true);
 await order(gb,{action:'march',army:'GB_1',destination:'oxford'});await order(gb,{action:'pause_movement',army:'GB_1'});await order(gb,{action:'set_movement_pace',army:'GB_1',forced:true});
 await order(gb,{action:'withdraw_routed',army:'routed',destination:'london'});const failed=await request('/api/order',gb,{action:'set_movement_pace',army:'routed',forced:true});assert.equal(failed.status,400);
 const before=await state(gb);assert.ok(before.armies.GB_1.forcedPace);assert.ok(before.armies.GB_1.pausedAt);assert.equal(before.armies.routed.forcedPace,undefined);assert.equal(before.armies.routed.battleExperience,3);assert.equal((await state(fr)).autoRecruit,undefined);
 await stop();await start();const after=await state(gb);assert.equal(after.armies.GB_1.arriveAt,before.armies.GB_1.arriveAt);assert.equal(after.armies.GB_1.pausedAt,before.armies.GB_1.pausedAt);assert.equal(after.armies.GB_1.forcedPace,true);assert.equal(after.armies.center.battleExperience,before.armies.center.battleExperience);assert.equal(after.commanders.find(l=>l.id==='rodney').completedBattleCount,7);
 await stop();g=JSON.parse(fs.readFileSync(save));for(let i=0;i<6;i++)g.fleets['hostile'+i]=ship('hostile'+i,'FR',150,'line');fs.writeFileSync(save,JSON.stringify(g));await start();
 const memorial=await until(async()=>{const s=await state(gb);return s.characterMemorials.find(m=>m.id==='rodney');});assert.equal(memorial.completedBattles,7);assert.equal(memorial.commands,1);assert.equal((await state(fr)).characterMemorials.length,0);
 await stop();await start();const restored=(await state(gb)).characterMemorials.filter(m=>m.id==='rodney');assert.equal(restored.length,1);assert.equal(restored[0].completedBattles,7);
 console.log(JSON.stringify({actualHttp:true,saveReload:true,pace:true,routedPaceRejected:true,recruitExperience:true,memorialCompletedBattles:7,rivalPrivacy:true}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true})});
