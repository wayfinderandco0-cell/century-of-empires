'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=process.env.COE_COHESION_BASE||path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
function run(code){
 const ctx={require:createRequire(file),__dirname:root,process:{env:{DAY_SEC:'86400',REALTIME_SCALE:'1',AI_ENABLED:'0',SAVE_FILE:path.join(root,'data','nonexistent-merged-army-cohesion-test.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};vm.createContext(ctx);
 vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;game.players.owner={nation:'PR',name:'Owner'};game.players.rival={nation:'AT',name:'Rival'};game.wars=[];
 for(const [id,a] of Object.entries(game.armies))if(['PR','AT'].includes(a.nation))delete game.armies[id];
 const u=(id,unitType,troops,location='breslau',nation='PR')=>({id,nation,location,troops,morale:100,unitType,unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null,detached:true});
 for(const a of [u('inf','infantry',16),u('gun','artillery',6),u('cav','cavalry',8),u('reserve','infantry',12)])game.armies[a.id]=a;
 const user=game.players.owner,send=m=>order(user,m),members=()=>['inf','gun','cav'].map(id=>game.armies[id]);
 send({action:'merge_selected_army',armies:['inf','gun','cav']});const group=game.armies.inf.groupId;
 function coherent(status='marching'){const a=game.armies.inf;assert.ok(members().every(b=>b.groupId===group&&b.combinedArmy===true&&b.status===status&&b.location===a.location&&JSON.stringify(b.route)===JSON.stringify(a.route)&&b.departAt===a.departAt&&b.arriveAt===a.arriveAt&&b.pausedAt===a.pausedAt),JSON.stringify(members()));assert.equal(members().reduce((n,v)=>n+v.troops,0),30);assert.equal(game.armies.reserve.status,'stationed');}
 `+code,ctx,{filename:file});
}
test('explicit mixed merge stays one army through single-ID march, turn, pause and resume, halt and arrival',()=>run(`
 send({action:'march',army:'inf',destination:'frankfurt_oder'});coherent();const a=game.armies.inf;
 // Hold all parts at the same real road position and make a normal redirect with group:false.
 const pause=a.departAt+(a.arriveAt-a.departAt)/3;for(const b of members())b.pausedAt=pause;
 send({action:'redirect',army:'inf',destination:'breslau',direction:'reverse',group:false,startMovement:true});coherent();
 send({action:'pause_movement',army:'gun'});coherent();assert.ok(game.armies.inf.pausedAt);
 send({action:'resume_movement',army:'cav'});coherent();assert.equal(game.armies.inf.pausedAt,undefined);
 send({action:'halt',army:'gun'});coherent();assert.equal(game.armies.inf.route.length,1);
 step(game.armies.inf.arriveAt+1);coherent('stationed');
 const view=stateView('owner');assert.equal(view.armies.inf.provinceArmyId,view.armies.gun.provinceArmyId);assert.notEqual(view.armies.inf.provinceArmyId,view.armies.reserve.provinceArmyId);
`));
test('explicit merged cohorts preserve identity when ordered with a different independent army',()=>run(`
 send({action:'march_group',armies:['inf','reserve'],destination:'frankfurt_oder'});
 const a=game.armies.inf;assert.ok(members().every(b=>b.groupId===group&&b.combinedArmy===true&&b.status==='marching'&&b.arriveAt===a.arriveAt));
 assert.equal(game.armies.reserve.status,'marching');assert.notEqual(game.armies.reserve.groupId,group);assert.notEqual(game.armies.reserve.combinedArmy,true);
`));
test('parked merged army move can add a waypoint without breaking membership, recall together, save retains explicit ID and split stays explicit',()=>run(`
 send({action:'march_province_army',army:'inf',destination:'frankfurt_oder'});coherent();
 let a=game.armies.inf;const append='berlin';assert.ok(landTravelEdge('frankfurt_oder',append));
 send({action:'append_course',army:'gun',origin:a.location,prefix:[...a.route],tail:[append],destination:append,attack:false});coherent();assert.equal(a.route.at(-1),append);
 game=JSON.parse(JSON.stringify(game));coherent();
 send({action:'recall',army:'cav'});coherent();
 step(game.armies.inf.arriveAt+1);coherent('stationed');
 send({action:'split_province_army',army:'inf',amounts:{artillery:6}});assert.notEqual(game.armies.gun.groupId,group);assert.equal(game.armies.gun.detached,true);assert.equal(game.armies.inf.groupId,group);
`));
test('direct formation attack moves whole explicitly merged mixed army and arrives into the same battle',()=>run(`
 // Use a known shared border fixture from the existing group attack test.
 for(const a of members())a.location='breslau';game.armies.reserve.location='breslau';
 const target=u('enemy','infantry',20,'prague','AT');game.armies.enemy=target;game.wars=[['PR','AT']];
 const obs=observeFormation('PR','enemy');assert.ok(obs);const route=pursuitRoute(game.armies.inf,obs,'existing');assert.ok(route?.length);
 send({action:'attack_formation',army:'inf',target:'enemy',mode:'existing',observed:{nation:'AT',location:obs.location,endpoint:obs.endpoint},route});coherent();assert.ok(members().every(b=>b.targetPursuit?.id==='enemy'));
 for(let i=0;i<8&&game.armies.inf?.status==='marching';i++)step(game.armies.inf.arriveAt+1);
 assert.ok(game.battles.prague);assert.ok(members().every(b=>b.status==='engaged'&&b.groupId===group&&b.location==='prague'));
 send({action:'retreat_battle',province:'prague'});assert.ok(members().every(b=>b.status==='routed'&&b.groupId===group&&b.location===game.armies.inf.location));
`));
test('direct component embark requires an explicit split and invalid requests cannot partially mutate merged group',()=>run(`
 for(const a of members())a.location='stettin';game.fleets.testship={id:'testship',nation:'PR',shipType:'transport',location:'stettin',route:[],hp:100};
 assert.throws(()=>send({action:'embark',army:'gun',fleet:'testship',amount:6}),/Split the merged army explicitly/);assert.ok(members().every(a=>a.groupId===group&&a.status==='stationed'));assert.equal(game.fleets.testship.transfer,undefined);game.armies.reserve.location='stettin';assert.throws(()=>send({action:'fleet_embark',fleet:'testship',items:[{army:'reserve',amount:4},{army:'gun',amount:6}]}),/Split the merged army explicitly/);assert.equal(game.armies.reserve.transferUntil,undefined);assert.equal(game.fleets.testship.transfer,undefined);
`));

test('stop-at-junction keeps merged components at the identical physical position and destination',()=>run(`
 send({action:'march',army:'gun',destination:'frankfurt_oder'});let a=game.armies.inf;const pause=a.departAt+(a.arriveAt-a.departAt)*.25;for(const b of members())b.pausedAt=pause;
 const before=armyPosition(a,Date.now());send({action:'stop_land_for_orders',army:'gun',from:'breslau',next:'frankfurt_oder',destination:'breslau'});coherent();
 const after=armyPosition(a,Date.now());assert.ok(positionInRange(before,after,.1));step(a.arriveAt+1);coherent('stationed');
`));
test('routed merged components can withdraw together at reduced group pace and regain cohesion after arrival',()=>run(`
 for(const b of members())b.status='routed';send({action:'withdraw_routed',army:'gun',destination:'frankfurt_oder'});coherent();assert.ok(members().every(b=>!!b.routedWithdrawal));step(game.armies.inf.arriveAt+1);coherent('routed');
`));
test('cross-selected merged army expands before merging with another formation, and a stale course rejects atomically',()=>run(`
 send({action:'merge_selected_army',armies:['gun','reserve']});const cohort=permanentArmyMembers(game.armies.gun);assert.equal(cohort.reduce((n,b)=>n+b.troops,0),42);assert.ok(cohort.every(b=>b.groupId===game.armies.gun.groupId&&b.combinedArmy===true));
 send({action:'march',army:'gun',destination:'frankfurt_oder'});const lead=game.armies.gun,other=cohort.find(b=>b!==lead);other.pausedAt=other.departAt;const original=JSON.stringify(lead);
 assert.throws(()=>send({action:'redirect',army:'gun',destination:'breslau',direction:'reverse',group:false}),/share their current route/);assert.equal(JSON.stringify(lead),original);
`));
test('same-province engagement cannot leave part of a merged formation outside the battle',()=>run(`
 game.armies.enemy=u('enemy','infantry',20,'breslau','AT');game.wars=[['PR','AT']];
 send({action:'engage_army',army:'gun',target:'enemy'});assert.ok(game.battles.breslau);assert.ok(members().every(b=>b.status==='engaged'&&b.groupId===group));assert.equal(game.armies.reserve.status,'stationed');
`));
test('whole single-component merged army can load into one ship and unload without losing its ID; partial loading is explicitly refused',()=>run(`
 // A full physical merge into one homogeneous component remains one army.
 for(const id of ['gun','cav'])delete game.armies[id];const a=game.armies.inf;a.location='stettin';game.provinces.stettin.controller='PR';game.provinces.stettin.owner='PR';
 game.fleets.testship={id:'testship',nation:'PR',shipType:'transport',location:'stettin',route:[],hp:100};
 assert.throws(()=>send({action:'fleet_embark',fleet:'testship',items:[{army:'inf',amount:8}]}),/Split the merged army explicitly/);
 send({action:'fleet_embark',fleet:'testship',items:[{army:'inf',amount:16}]});step(game.fleets.testship.transfer.until+1);assert.equal(game.armies.inf,undefined);assert.equal(game.fleets.testship.cargo.id,'inf');assert.equal(game.fleets.testship.cargo.groupId,group);
 send({action:'fleet_disembark',fleet:'testship'});step(game.fleets.testship.transfer.until+1);assert.equal(game.armies.inf.groupId,group);assert.equal(game.armies.inf.troops,16);assert.equal(game.armies.inf.status,'stationed');
`));
test('new cohesion runtime exactly reverses to #294 independently of older changes',()=>{const {preMergedCohesion,records}=require('./merged-army-cohesion-compat.cjs'),hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');for(const [name,r] of Object.entries(records)){const b=fs.readFileSync(path.join(root,name));assert.equal(hash(b),r.after);assert.equal(hash(preMergedCohesion(b,name)),r.before);}});
