'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
assert.ok(end>0);
function fixture(code){
 const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-maritime-opening.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 const n='DK',target='SW',origin='copenhagen',port='gothenburg';
 game.players={test:{nation:target,name:'Test'}};game.wars=[];game.alliances=[];game.treaties=nations.filter(t=>t!==n&&t!==target).map(t=>({from:n,to:t,type:'non_aggression'}));game.relationChanges={[n+':'+target]:-100};game.treasury[n]=500;game.resources[n]={food:300,iron:150,timber:150};
 const unit=(id,nation,location,troops,morale=100)=>({id,nation,location,troops,morale,unitType:'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
 const ship=(id,nation,location,shipType,hp=SHIPS[shipType].hp)=>({id,nation,location,shipType,hp,route:[],arriveAt:0,departAt:0,origin:null});
 game.armies={army:unit('army',n,origin,54),reserve:unit('reserve',n,'torshavn',50),enemy:unit('enemy',target,port,4)};
 game.fleets={transport:ship('transport',n,origin,'transport')};
 const own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===n);
 const context=()=>{const visible=formationVisibility(n),known=()=>Object.values(game.armies).filter(a=>a.nation===n||visible.has(a.location)).map(a=>a.nation===n?a:{...a,route:[]});return {visible,known,land:aiLandCommandContext(n,aiLandObservation(n,own,known(),visible),visible)};};
 const plan={posture:'development'};
 const go=(day=10)=>{const c=context();return aiOffensiveInitiative(n,day,own,c.visible,c.known,c.land,plan,Object.values(game.armies).filter(a=>a.nation===n).reduce((t,a)=>t+a.troops,0),{ratio:1.65});};
 const navy=()=>{const c=context();return aiNavalTurn(n,11,own,c.visible,c.known,c.land.command,c.land.orderedArmies,plan,25);};
 `+code,ctx,{filename:file});
}
test('Maritime-only capital stays at peace during timed embark, survives save roundtrip, then declares only as real loaded fleet sails',()=>fixture(`
 assert.ok(formationVisibility(n).has(port));assert.ok(!landTravelEdge(origin,port));assert.ok(initialNavalRoute(origin,port)?.length);
 const before=Object.values(game.armies).filter(a=>a.nation===n).reduce((t,a)=>t+a.troops,0);
 assert.ok(go());assert.equal(game.wars.length,0);assert.equal(game.fleets.transport.transfer.action,'embark');assert.equal(game.fleets.transport.transfer.amount,42);assert.equal(game.aiMaritimePlans[n].id,port);assert.ok(go(11));assert.equal(game.wars.length,0);
 step(game.fleets.transport.transfer.until+1);assert.equal(game.armies.army.troops,12);assert.equal(game.fleets.transport.cargo.troops,42);
 assert.equal(Object.values(game.armies).filter(a=>a.nation===n).reduce((t,a)=>t+a.troops,0)+game.fleets.transport.cargo.troops,before);
 game=JSON.parse(JSON.stringify(game));assert.ok(go(11));assert.ok(nationWars(n,target));assert.equal(game.wars.length,1);assert.equal(plan.objective,port);assert.equal(game.fleets.transport.route.at(-1),port);assert.ok(!game.aiMaritimePlans[n]);
 while(game.fleets.transport.route.length)step(game.fleets.transport.arriveAt+1);
 navy();assert.equal(game.fleets.transport.transfer?.action,'disembark');step(game.fleets.transport.transfer.until+1);
 assert.ok(game.battles?.[port]||game.provinces[port].controller===n);assert.equal(game.wars.length,1);
 `));
test('No suitable/available transport, insufficient garrison, land defense, or naval opposition means no declaration',()=>fixture(`
 for(const mode of ['no ship','damage','busy','garrison','fort','enemy fleet']){
  game.fleets={transport:ship('transport',n,origin,'transport')};game.armies.army.troops=54;game.armies.army.transferUntil=undefined;game.armies.enemy.troops=4;game.provinces[port].fort=0;
  if(mode==='no ship')delete game.fleets.transport;if(mode==='damage')game.fleets.transport.hp=20;
  if(mode==='busy')game.armies.army.transferUntil=Date.now()+100000;
  if(mode==='garrison')game.armies.army.troops=20;
  if(mode==='fort'){game.armies.enemy.troops=100;game.provinces[port].fort=3;}
  if(mode==='enemy fleet')game.fleets.enemy=ship('enemy',target,port,'frigate');
  dirty();assert.equal(go(),false,mode);assert.equal(game.wars.length,0,mode);assert.ok(!game.fleets.transport?.transfer,mode);
 }
 `));
test('Treaty/alliance/cooldown or human control bars the maritime opening',()=>fixture(`
 for(const mode of ['treaty','alliance','cooldown','human']){
  game.wars=[];game.alliances=[];game.treaties=nations.filter(t=>t!==n&&t!==target).map(t=>({from:n,to:t,type:'non_aggression'}));game.aiPeaceCooldown={};game.players.test.nation=target;
  if(mode==='treaty')game.treaties.push({from:n,to:target,type:'trade'});
  if(mode==='alliance')game.alliances.push([n,target]);
  if(mode==='cooldown')game.aiPeaceCooldown={[aiWarKey(n,target)]:30};
  if(mode==='human')game.players.test.nation=n;
  assert.equal(go(),false,mode);assert.equal(game.wars.length,0,mode);assert.ok(!game.fleets.transport.transfer,mode);
 }
 `));
test('Without observed overseas land, even a large independent fleet does not start a blind war',()=>fixture(`
 game.armies={port:unit('port','GB','london',60),rear:unit('rear','GB','edinburgh',100)};game.fleets={ship:ship('ship','GB','london','transport')};
 game.players.test.nation='FR';game.treaties=nations.filter(t=>!['GB','FR'].includes(t)).map(t=>({from:'GB',to:t,type:'non_aggression'}));game.relationChanges={'GB:FR':-100};
 const tag='GB',britain=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===tag),visible=formationVisibility(tag),known=()=>Object.values(game.armies).filter(a=>a.nation===tag||visible.has(a.location)),land=aiLandCommandContext(tag,aiLandObservation(tag,britain,known(),visible),visible);
 assert.equal(aiOffensiveInitiative(tag,10,britain,visible,known,land,{posture:'development'},160,{ratio:1.65}),false);assert.equal(game.wars.length,0);assert.ok(!game.fleets.ship.transfer);
 `));

test('Revalidate actual loaded route and changed diplomacy before any declaration; failed preparations remain peace',()=>fixture(`
 assert.ok(go());assert.equal(game.wars.length,0);
 step(game.fleets.transport.transfer.until+1);assert.equal(game.fleets.transport.cargo.troops,42);
 game.treaties.push({from:n,to:target,type:'non_aggression'});dirty();
 assert.equal(go(11),false);assert.equal(game.wars.length,0);assert.deepEqual(game.fleets.transport.route,[]);assert.ok(!game.aiMaritimePlans[n]);
 navy();assert.equal(game.fleets.transport.transfer?.action,'disembark');step(game.fleets.transport.transfer.until+1);assert.ok(!game.fleets.transport.cargo);assert.equal(game.wars.length,0);assert.ok(!Object.hasOwn(stateView('test'),'aiMaritimePlans'));
 `));
test('Actual daily AI turn starts a peace loading plan then commits a viable naval war next day',()=>fixture(`
 game.elapsedDays=10;aiTurn(10);
 assert.equal(game.wars.length,0);assert.equal(game.fleets.transport.transfer?.action,'embark');assert.ok(game.aiMaritimePlans[n]);
 step(game.fleets.transport.transfer.until+1);assert.equal(game.fleets.transport.cargo.troops,42);assert.equal(game.armies.army.troops,12);
 game.elapsedDays=11;aiTurn(11);
 assert.ok(nationWars(n,target));assert.equal(game.fleets.transport.route.at(-1),port);assert.equal(game.wars.length,1);assert.ok(!game.aiMaritimePlans[n]);
 `));
test('Former AI maritime plan disappears when a human selects that nation without new orders',()=>fixture(`
 assert.ok(go());step(game.fleets.transport.transfer.until+1);assert.equal(game.fleets.transport.cargo.troops,42);
 game.players.test.nation=n;game.elapsedDays=11;aiTurn(11);
 assert.ok(!game.aiMaritimePlans[n]);assert.deepEqual(game.fleets.transport.route,[]);assert.equal(game.wars.length,0);assert.equal(game.fleets.transport.cargo.troops,42);
 `));
