'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),before=require('./ai-contact-relief-cumulative-compat.cjs').preCumulativeContactRelief(source,'server.js');
function fixture(code,src=source){
 const end=src.indexOf("process.on('SIGTERM',shutdown)");assert.ok(end>0);
 let clock=Date.UTC(1780,0,5,12);class ClockDate extends Date{constructor(...a){super(...(a.length?a:[clock]))}static now(){return clock}}
 const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-local-contact-fixture.json')}},Date:ClockDate,advance:t=>{clock=t},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);
 vm.runInContext(src.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;game.elapsedDays=4.2;lastTick=Date.now();
 game.players={test:{nation:'PR',name:'Test'}};game.wars=[['PR','PL']];game.alliances=[];game.treaties=[];game.treasury.PL=500;game.resources.PL={food:300,iron:150,timber:150};game.battles={};game.armies={};
 const unit=(id,nation,location,troops,morale=100,status='stationed')=>({id,nation,location,troops,morale,unitType:'infantry',unitLevel:1,status,route:[],arriveAt:0,departAt:0,origin:null});
 const a=unit('local','PL','lublin',18),e=unit('enemy','PR','lublin',5),cap=unit('cap','PL','warsaw',14);
 for(const u of [a,e,cap])game.armies[u.id]=u;
 const n='PL',context=(tag=n,shared=false)=>{const visible=formationVisibility(tag),known=Object.values(game.armies).filter(u=>u.nation===tag||visible.has(u.location)).map(u=>u.nation===tag?u:{...u,route:[]}),own=()=>Object.keys(game.provinces).filter(id=>game.provinces[id].controller===tag);const obs=aiLandObservation(tag,own(),known,visible);return {obs,visible,land:aiLandCommandContext(tag,obs,visible,shared)};};
 const response=(tag=n,c=context(tag))=>aiLocalContactResponse(tag,c.visible,c.land);
 const mov=(u,from,to,fraction=.65)=>{u.location=from;u.route=[to];u.status='marching';const d=marchLegMs(u,from,to);u.departAt=Date.now()-d*fraction;u.arriveAt=Date.now()+d*(1-fraction);u.origin=from;};
 const battle=()=>{cap.status='engaged';game.armies.warsawEnemy=unit('warsawEnemy','PR','warsaw',27,100,'engaged');game.battles.warsaw={province:'warsaw',attacker:'PR',defender:'PL',endsDay:game.elapsedDays+3,nextRound:game.elapsedDays+1,rounds:0};};
 `+code,ctx,{filename:file});
}
const screenshotMoving=`mov(e,'lublin','grodno');assert.equal(formationAtProvince(e,'lublin'),false);assert.ok(observeFormation(n,e.id));`;
test('live baseline misses a clearly visible five-troop moving contact between daily AI turns',()=>fixture(screenshotMoving+`step(Date.now());assert.equal(a.status,'stationed');assert.deepEqual(a.route,[]);`,before));
test('actual reactive step moves 18 troops toward the five-troop visible contact before next daily turn',()=>fixture(screenshotMoving+`
 step(Date.now());assert.equal(a.status,'marching');assert.equal(a.route.join(','),'grodno');assert.equal(a.targetPursuit.id,e.id);assert.equal(a.targetPursuit.remaining,1);assert.equal(game.wars.length,1);assert.equal(cap.troops,14);
 const arrival=a.arriveAt;for(let t=Date.now()+250;t<=arrival+1000&&!game.battles.grodno&&!Object.keys(game.roadEngagements||{}).length;t+=250){advance(t);step(Date.now());}assert.ok(game.battles.grodno||Object.values(game.roadEngagements||{}).some(b=>b.units.includes(a.id)&&b.units.includes(e.id)));assert.equal(game.wars.length,1);
`));
test('local stationary target yields one legal direct pursuit and does not send multiple armies',()=>fixture(`
 e.location='grodno';const c=context();game.armies.second=unit('second',n,'lublin',22);assert.equal(response(n,c),true);
 const movers=Object.values(game.armies).filter(u=>u.nation===n&&u.status==='marching');assert.equal(movers.length,1);assert.equal(movers[0].route.join(','),'grodno');assert.equal(response(n,c),false);
 `));
test('nearby battle with a needed reachable donor is prioritized over opportunistic pursuit',()=>fixture(screenshotMoving+`
 battle();assert.equal(response(),false);assert.equal(a.status,'stationed');assert.equal(cap.status,'engaged');
 const c=context();assert.equal(c.land.canDispatch({action:'march',army:a.id,destination:'warsaw',attack:true}),true);
 assert.equal(c.land.command({action:'march',army:a.id,destination:'warsaw',attack:true}),true);assert.equal(a.route.at(-1),'warsaw');
 `));
test('outmatched and concentrated visible opposition, low morale or shortages do not launch pursuit',()=>fixture(`
 e.location='grodno';e.troops=40;assert.equal(response(),false);e.troops=5;game.armies.secondEnemy=unit('secondEnemy','PR','grodno',20);assert.equal(response(),false);delete game.armies.secondEnemy;
 a.morale=49;assert.equal(response(),false);a.morale=100;game.supplyShortages={PL:true};assert.equal(response(),false);assert.equal(a.status,'stationed');
 `));
test('hidden enemy changes, neutral host, treaty and peace do not authorize reactive movement',()=>fixture(`
 e.location='moscow';assert.ok(!formationVisibility(n).has(e.location));assert.equal(response(),false);e.troops=100;assert.equal(response(),false);e.troops=5;e.location='grodno';game.provinces.grodno.controller='RU';assert.equal(response(),false);
 game.provinces.grodno.controller='PL';game.treaties=[{type:'non_aggression',from:'PL',to:'PR'}];assert.equal(response(),false);game.treaties=[];game.alliances=[['PL','PR']];assert.equal(response(),false);game.alliances=[];game.wars=[];assert.equal(response(),false);assert.equal(a.status,'stationed');
 `));
test('capital floor, group commitments, transfer and accepted order guard survive local pursuit',()=>fixture(`
 a.location='warsaw';e.location='lublin';delete game.armies.cap;assert.equal(response(),false);cap.morale=50;game.armies.cap=cap;
 a.transferUntil=Date.now()+1000;assert.equal(response(),false);delete a.transferUntil;
 a.groupId=cap.groupId='combat-group';assert.equal(response(),false);delete a.groupId;delete cap.groupId;
 const c=context();c.land.orderedArmies.add(a.id);assert.equal(response(n,c),false);
 assert.equal(response(),true);assert.equal(a.route.at(-1),'lublin');assert.equal(cap.troops,14);
 `));
test('once per bucket, one accepted pursuit per formation per day; next day and fresh game reset ledger',()=>fixture(`
 e.location='grodno';aiReactiveLocalContacts(Date.now());assert.equal(a.status,'marching');
 const reset=()=>{a.status='stationed';a.route=[];a.location='lublin';a.arriveAt=0;a.departAt=0;clearTargetPursuit(a);};
 reset();aiReactiveLocalContacts(Date.now());assert.equal(a.status,'stationed');game.elapsedDays+=.2;aiReactiveLocalContacts(Date.now());assert.equal(a.status,'stationed');
 game.elapsedDays=5;aiReactiveLocalContacts(Date.now());assert.equal(a.status,'marching');reset();game={...game};aiReactiveLocalContacts(Date.now());assert.equal(a.status,'marching');
 `));
test('human-controlled nations and stale route authority never receive reactive AI order',()=>fixture(`
 e.location='grodno';game.players={test:{nation:n,name:'Test'}};assert.equal(response(),false);aiReactiveLocalContacts(Date.now());assert.equal(a.status,'stationed');
 assert.throws(()=>order({nation:n,aiPlanner:true},{action:'attack_formation',army:a.id,target:e.id,mode:'existing',route:['grodno'],observed:{nation:'PR',location:'grodno',endpoint:'grodno'}}));
 game.players={test:{nation:'PR',name:'Test'}};assert.equal(response(),true);game.provinces.grodno.controller='RU';const at=a.arriveAt;advance(at+1);step(Date.now());assert.equal(a.status,'stationed');assert.equal(a.location,'lublin');assert.ok(!nationWars(n,'RU'));
 `));
test('all nations with a real land corridor can select a lawful local contact while island-only geography stays untouched',()=>fixture(`
 const checked=[],isolated=[];
 for(const tag of nations){
  game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;game.elapsedDays=4.2;
  const origin=WORLD.regions.find(r=>r.owner===tag&&r.id!==CAPITALS[tag]&&landTravelNeighbors(r.id).length)||WORLD.regions.find(r=>r.owner===tag&&landTravelNeighbors(r.id).length);
  if(!origin){isolated.push(tag);continue;}
  const target=landTravelNeighbors(origin.id)[0],enemy=nations.find(t=>t!==tag);
  game.players={test:{nation:enemy,name:'Test'}};game.wars=[[tag,enemy]];game.alliances=[];game.treaties=[];game.battles={};game.armies={local:unit('local',tag,origin.id,40),enemy:unit('enemy',enemy,target,5),garrison:unit('garrison',tag,origin.id,14)};
  game.provinces[target].controller=tag;game.resources[tag]={food:300,iron:150,timber:150};game.treasury[tag]=500;
  assert.equal(response(tag),true,'local contact did not activate '+tag);assert.equal(game.armies.local.route.join(','),target,tag);assert.equal(game.armies.garrison.status,'stationed',tag);assert.equal(game.wars.length,1,tag);checked.push(tag);
 }
 console.log('Actual local contact coverage',checked.join(','),'No land corridor:',isolated.join(','));assert.equal(checked.length+isolated.length,nations.length);assert.ok(checked.length>=12);
 `));
test('candidate inverse restores byte-exact prior server',()=>{const hash=require('node:crypto').createHash('sha256').update(before).digest('hex');assert.equal(hash,'fdc9bff66314cb8c86242401da136d3383f763771d17cc3bd36e3b05ced723cb')});
test('fresh Warsaw battle receives timely relief while Lublin guards remain committed across tactical scans',()=>fixture(`
 battle();mov(e,'grodno','lublin',.3);assert.equal(formationAtProvince(e,'lublin'),false);
 step(Date.now());const relief=Object.values(game.armies).find(u=>u.nation===n&&u.id!==a.id&&u.id!==cap.id&&u.route.at(-1)==='warsaw');
 assert.ok(relief);assert.equal(relief.troops,6);assert.equal(a.troops,12);assert.equal(a.status,'stationed');assert.equal(game.wars.length,1);assert.equal(aiLocalContactReliefs(n).size,1);
 // A second bucket while under strength cannot detach the same guard or
 // reassign the same battle again; a new donor remains available next day.
 const prior=Object.keys(game.armies).length;game.armies.newdonor=unit('newdonor',n,'kielce',18);game.elapsedDays+=.2;
 aiReactiveLocalContacts(Date.now());assert.equal(Object.keys(game.armies).length,prior+1);assert.equal(a.troops,12);assert.equal(game.armies.newdonor.status,'stationed');
 game.elapsedDays=5;aiReactiveLocalContacts(Date.now());assert.ok(game.armies.newdonor.status==='marching'||Object.values(game.armies).some(u=>u.id!=='newdonor'&&u.id!==relief.id&&u.route.at(-1)==='warsaw'));
 `));
