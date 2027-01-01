'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {inspect}=require('./research-eastern-migration-preflight.cjs');
const root=path.resolve(__dirname,'..'),world=require(path.join(root,'data/world.json'));
test('actual isolated engine save: screen paused/current/future legs, harbor transfer, old battle and invalid schema without changing state',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-eastern-preflight-')),saveFile=path.join(dir,'campaign.json'),base='http://127.0.0.1:18994';
 const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:'18994',DAY_SEC:'86400',AI_ENABLED:'0',SAVE_FILE:saveFile,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'ignore'});
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 let stopped=false;
 try{
  let health=false;for(let i=0;i<100&&!health;i++){try{health=(await fetch(base+'/health')).ok;}catch{}if(!health)await sleep(100);}assert.ok(health);
  let j=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation:'RU',name:'Disposable geometry preflight'})});assert.ok(j.ok);
  let exit=once(server,'exit');server.kill('SIGTERM');await exit;stopped=true;
  const bytes=fs.readFileSync(saveFile),actual=JSON.parse(bytes);assert.equal(actual.mapRevision,world.mapRevision);
  // Start with valid shape and isolate unrelated fleets for test-only scenarios.
  console.log('actual-save shape', {version:actual.version,mapRevision:actual.mapRevision,armyCount:Object.keys(actual.armies).length,fleetCount:Object.keys(actual.fleets).length,roadEngagements:actual.roadEngagements!==undefined,navalBattles:actual.navalBattles!==undefined});
  const observed=inspect(actual,world);assert.equal(observed.blockers.malformed,0);console.log('unmodified actual save blocker counts',observed.blockers);
  const baseline=structuredClone(actual);
  for(const a of Object.values(baseline.armies)){a.route=[];}
  for(const f of Object.values(baseline.fleets)){f.location='stockholm';f.route=[];delete f.transfer;delete f.navalPursuit;}
  baseline.roadEngagements={};baseline.navalBattles=[];
  const pristine=JSON.stringify(baseline),clear=inspect(baseline,world);assert.equal(clear.geometryScreenClear,true);assert.equal(clear.seatCount,1);assert.equal(JSON.stringify(baseline),pristine);
  const a=Object.values(baseline.armies)[0],f=Object.values(baseline.fleets)[0];assert.ok(a&&f);
  const clone=()=>structuredClone(baseline),aId=a.id,fId=f.id;
  let s=clone();Object.assign(s.armies[aId],{location:'helsinki',route:['st_petersburg'],status:'marching',pausedAt:Date.now(),arriveAt:Date.now()+20000});assert.equal(inspect(s,world).blockers.landLeg,1);
  s=clone();Object.assign(s.armies[aId],{location:'tver',route:['st_petersburg','helsinki'],status:'marching'});assert.equal(inspect(s,world).blockers.landQueued,1);
  for(const [from,to] of [['helsinki','st_petersburg'],['st_petersburg','stockholm'],['koenigsberg','st_petersburg']]){
    for(const [a,b] of [[from,to],[to,from]]){s=clone();Object.assign(s.fleets[fId],{location:a,route:[b],pausedAt:Date.now(),arriveAt:Date.now()+10000});assert.equal(inspect(s,world).blockers.navalLeg,1);}
  }
  s=clone();Object.assign(s.fleets[fId],{location:'stockholm',route:['helsinki','st_petersburg']});assert.equal(inspect(s,world).blockers.navalQueued,1);
  s=clone();Object.assign(s.fleets[fId],{location:'st_petersburg',route:[],transfer:{action:'embark',army:aId,amount:4,until:Date.now()+1000}});let q=inspect(s,world);assert.equal(q.blockers.relocatedPort,1);assert.equal(q.blockers.portTransfer,1);
  s=clone();s.roadEngagements.e={from:'st_petersburg',to:'helsinki',units:[aId],x:1050,y:330};assert.equal(inspect(s,world).blockers.roadBattle,1);
  s=clone();s.navalBattles.push({position:{x:1060,y:332},from:'stockholm',to:'helsinki'});assert.equal(inspect(s,world).blockers.nearNavalBattle,1);
  s=clone();s.fleets[fId].navalPursuit={id:'target',endpoint:'st_petersburg'};assert.equal(inspect(s,world).blockers.pursuit,1);
  s=clone();s.fleets[fId].route=['unknown'];assert.equal(inspect(s,world).blockers.unknownLocation,1);
  s=clone();delete s.navalBattles;delete s.roadEngagements;assert.equal(inspect(s,world).geometryScreenClear,true);
  s=clone();s.navalBattles=null;assert.equal(inspect(s,world).blockers.malformed,1);
  s=clone();delete s.fleets;assert.equal(inspect(s,world).blockers.malformed,1);
  s=clone();delete s.provinces.helsinki;assert.equal(inspect(s,world).blockers.malformed,1);
  s=clone();s.roadEngagements.e={from:'st_petersburg',to:'helsinki',units:[aId],reinforcements:'invalid'};assert.equal(inspect(s,world).blockers.malformed,1);
  s=clone();s.mapRevision=-1;assert.equal(inspect(s,world).geometryScreenClear,false);
  assert.deepEqual(fs.readFileSync(saveFile),bytes);
  console.log('21 actual schema-based isolated checks complete; no production read/write or deployment consent.');
 } finally {if(!stopped&&server.exitCode===null){const e=once(server,'exit');server.kill('SIGTERM');await e;}fs.rmSync(dir,{recursive:true,force:true});}
});
