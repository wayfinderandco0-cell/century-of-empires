'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");assert.ok(end>0);
function fixture(code){
 const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-allied-defense-test.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 game.players={test:{nation:'AT',name:'Test'},rival:{nation:'PL',name:'Rival'}};
 game.wars=[['PR','PL'],['AT','PL']];game.alliances=[['PR','AT']];game.treaties=[{type:'passage',from:'PR',to:'AT'}];game.treasury.PR=500;game.resources.PR={food:300,iron:150,timber:150};
 const unit=(id,nation,location,troops)=>({id,nation,location,troops,morale:100,unitType:'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
 for(const [id,a] of Object.entries(game.armies))if(['PR','AT','PL'].includes(a.nation))delete game.armies[id];
 for(const a of [unit('cap','PR','berlin',16),unit('relief','PR','breslau',24),unit('guard','PR','breslau',12),unit('ally','AT','brno',8),unit('enemy','PL','krakow',24)])game.armies[a.id]=a;
 const n='PR',to='brno';
 const ctx=()=>{const partners=sharedSightPartners(n),visible=formationVisibility(n,partners),own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===n),known=()=>Object.values(game.armies).filter(a=>partners.has(a.nation)||visible.has(a.location)).map(a=>partners.has(a.nation)?a:{...a,route:[]});const obs=aiLandObservation(n,own,known(),visible),land=aiLandCommandContext(n,obs,visible);return {obs,visible,known,land};};
 const run=()=>{const c=ctx();return aiCoordinateAlliedDefense(n,c.obs,c.visible,c.known,c.land)};
 const incoming=()=>{const e=game.armies.enemy;assert.ok(landTravelEdge('krakow',to));e.status='marching';e.route=[to];e.departAt=Date.now();e.arriveAt=e.departAt+30000;};
 const battle=()=>{const e=game.armies.enemy;e.location=to;e.status='engaged';game.armies.ally.status='engaged';game.battles??={};game.battles[to]={province:to,attacker:'PL',defender:'AT',endsDay:game.elapsedDays+3,nextRound:game.elapsedDays+1,rounds:0};};
 const forceSent=()=>Object.values(game.armies).find(a=>a.nation===n&&a.status==='marching'&&a.route.at(-1)===to);
 const oldWars=JSON.stringify(game.wars);
 `+code,ctx,{filename:file});
}
test('AI sends visible timely reinforcement to an ally with granted passage without touching ally units',()=>fixture(`
 incoming();const allyBefore=JSON.stringify(game.armies.ally);assert.ok(run());
 const a=forceSent();assert.ok(a);assert.equal(a.attackAuthorized,false);assert.equal(JSON.stringify(game.armies.ally),allyBefore);assert.equal(JSON.stringify(game.wars),oldWars);assert.equal(game.armies.cap.troops,16);
 assert.equal(run(),false);assert.equal(Object.values(game.armies).filter(a=>a.nation===n&&a.route.at(-1)===to).length,1);
 `));
test('real daily turn sends timely allied battle relief and joins existing battle on actual arrival',()=>fixture(`
 battle();const allyBefore=JSON.stringify(game.armies.ally);aiTurn(5);const a=forceSent();assert.ok(a);assert.equal(a.battleJoin?.province,to);assert.equal(a.battleJoin?.role,'defender');assert.equal(a.attackAuthorized,false);assert.equal(JSON.stringify(game.armies.ally),allyBefore);
 const eta=marchEta(a);assert.ok(eta<Date.now()+3*DAY_SEC*1000);step(eta+1);
 assert.equal(game.armies[a.id].status,'engaged');assert.ok(battlePartyInfo(game.battles[to]).defenders.includes(n));assert.equal(game.provinces[to].controller,'AT');assert.equal(JSON.stringify(game.wars),oldWars);
 `));
test('no passage, no shared war, conflicting treaty, ended alliance, or human-controlled donor forbids support',()=>fixture(`
 incoming();game.treaties=[];assert.equal(run(),false);assert.equal(forceSent(),undefined);
 game.treaties=[{type:'passage',from:'PR',to:'AT'}];game.wars=[['AT','PL']];assert.equal(run(),false);
 game.wars=[['PR','PL'],['AT','PL']];game.treaties.push({type:'non_aggression',from:'PR',to:'PL'});assert.equal(run(),false);
 game.treaties.pop();game.alliances=[];assert.equal(run(),false);
 game.alliances=[['PR','AT']];game.players.prussia={nation:'PR',name:'Human donor'};assert.equal(run(),false);assert.equal(forceSent(),undefined);
 `));
test('own threatened homeland, weak or late relief, and adequate existing allied defense leave armies at home',()=>fixture(`
 incoming();game.armies.threat=unit('threat','PL','berlin',60);assert.equal(run(),false);delete game.armies.threat;
 game.armies.ally.troops=44;assert.equal(run(),false);game.armies.ally.troops=8;
 game.armies.relief.morale=25;game.armies.guard.morale=25;assert.equal(run(),false);game.armies.relief.morale=100;game.armies.guard.morale=100;
 battle();game.battles[to].endsDay=game.elapsedDays+.001;assert.equal(run(),false);
 `));
test('battle join halts without a new war when alliance or passage is canceled in transit',()=>fixture(`
 battle();assert.ok(run());const a=forceSent(),eta=marchEta(a);game.treaties=[];step(eta+1);
 assert.equal(game.armies[a.id].status,'stationed');assert.notEqual(game.armies[a.id].location,to);assert.equal(game.provinces[to].controller,'AT');assert.equal(JSON.stringify(game.wars),oldWars);
 `));
test('proactive relief cancels at next safe junction when alliance ends even with passage still active',()=>fixture(`
 incoming();assert.ok(run());const a=forceSent(),eta=marchEta(a);assert.equal(a.allyDefenseSupport.ally,'AT');game.alliances=[];
 assert.ok(passage(n,'AT'));step(eta+1);assert.equal(game.armies[a.id].status,'stationed');assert.equal(game.armies[a.id].route.length,0);assert.notEqual(game.armies[a.id].location,to);assert.equal(game.armies[a.id].allyDefenseSupport,undefined);assert.equal(game.provinces[to].controller,'AT');assert.equal(JSON.stringify(game.wars),oldWars);
 `));
test('proactive relief cancels on common peace while retaining alliance and passage',()=>fixture(`
 incoming();assert.ok(run());const a=forceSent(),eta=marchEta(a);game.wars=[['PR','PL']];step(eta+1);
 assert.equal(game.armies[a.id].status,'stationed');assert.equal(game.armies[a.id].route.length,0);assert.notEqual(game.armies[a.id].location,to);assert.equal(game.armies[a.id].allyDefenseSupport,undefined);assert.equal(game.wars.length,1);
 `));
test('in-flight support marker is private and survives exact JSON campaign reload with cancellation rules',()=>fixture(`
 incoming();assert.ok(run());const a=forceSent(),id=a.id,eta=marchEta(a);
 assert.equal(observedArmy(a,'AT',Date.now()).allyDefenseSupport,undefined);assert.equal(observedArmy(a,'PL',Date.now()).allyDefenseSupport,undefined);assert.equal(observedArmy(a,'PL',Date.now()).route.length,0);
 const snapshot=JSON.stringify(game);game=JSON.parse(snapshot);assert.equal(game.armies[id].allyDefenseSupport.ally,'AT');game.alliances=[];step(eta+1);assert.equal(game.armies[id].route.length,0);assert.equal(game.armies[id].allyDefenseSupport,undefined);assert.equal(game.provinces[to].controller,'AT');
 `));
test('frontier guard retained for rest of AI daily turn after assisting ally, no redundant ally arrivals',()=>fixture(`
 incoming();aiTurn(5);assert.ok(forceSent());assert.equal(game.armies.guard.status,'stationed');assert.equal(game.armies.guard.location,'breslau');assert.equal(game.armies.guard.troops,12);
 `));
test('no relief against hidden contact or already sufficient timely ally reinforcements',()=>fixture(`
 incoming();const c=ctx();assert.equal(aiCoordinateAlliedDefense(n,c.obs,new Set(['berlin','breslau',to]),()=>c.known().filter(a=>a.id!=='enemy'),c.land),false);
 game.armies.allyReinforce=unit('allyReinforce','AT','vienna',40);const a=game.armies.allyReinforce;a.status='marching';a.route=[to];a.departAt=Date.now();a.arriveAt=a.departAt+5000;
 assert.equal(run(),false);assert.equal(forceSent(),undefined);
 `));
