'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
assert.ok(end>0);
function fixture(code){
 const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-offense-fixture.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);vm.runInContext(source.slice(0,end)+`
 const unit=(id,nation,location,troops,morale=100)=>({id,nation,location,troops,morale,unitType:'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
 function setup(n='PR',target='PL'){
  game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
  game.players={test:{nation:'GB',name:'Test'}};game.wars=[];game.alliances=[];game.treaties=nations.filter(t=>t!==n&&t!==target).map(t=>({from:n,to:t,type:'non_aggression'}));game.relationChanges={[n+':'+target]:-100};
  game.treasury[n]=500;game.resources[n]={food:300,iron:150,timber:150};
  game.armies={};
  const own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===n);
  const edge=own.filter(id=>id!==CAPITALS[n]).flatMap(origin=>landTravelNeighbors(origin).filter(id=>game.provinces[id]?.controller===target).map(id=>({origin,id})))[0];
  assert.ok(edge,n+' has no test border to '+target);
  return {n,target,own,edge};
 }
 function run(n,own,day=10){
  const visible=formationVisibility(n),known=()=>Object.values(game.armies).filter(a=>a.nation===n||visible.has(a.location)).map(a=>a.nation===n?a:{...a,route:[]});
  const observation=aiLandObservation(n,own,known(),visible),land=aiLandCommandContext(n,observation,visible),plan={posture:'development'};
  const strength=Object.values(game.armies).filter(a=>a.nation===n).reduce((k,a)=>k+a.troops,0);
  const result=aiOffensiveInitiative(n,day,own,visible,known,land,plan,strength,{ratio:1.65});
  return {result,plan,land};
 }
 `+code,ctx,{filename:file});
}
test('A prepared AI border force autonomously declares and starts a real offensive in a single turn',()=>fixture(`
 const {n,target,own,edge}=setup();
 game.armies={front:unit('front',n,edge.origin,100),cap:unit('cap',n,CAPITALS[n],32),enemy:unit('enemy',target,edge.id,8)};
 game.players.test.nation=target;
 const before=Object.values(game.armies).reduce((s,a)=>s+a.troops,0),r=run(n,own);
 assert.equal(r.result,true);assert.ok(nationWars(n,target));const opening=Object.values(game.armies).find(a=>a.nation===n&&a.status==='marching');assert.ok(opening);assert.equal(game.provinces[opening.route.at(-1)].controller,target);
 assert.equal(r.plan.objective,opening.route.at(-1));assert.equal(game.armies.cap.troops,32);assert.equal(Object.values(game.armies).reduce((s,a)=>s+a.troops,0),before);
 assert.equal(opening.attackAuthorized,true);assert.ok(r.land.orderedArmies.has(opening.id));assert.equal(game.wars.length,1);
 const to=opening.route.at(-1);step(opening.arriveAt+1);assert.ok(game.battles?.[to]||game.provinces[to].controller===n);
 `));
test('A nationally powerful but physically unready inland formation stages on owned border, never starts an empty war',()=>fixture(`
 const {n,target,own,edge}=setup();
 const rear=own.find(id=>id!==CAPITALS[n]&&!landTravelNeighbors(id).some(t=>game.provinces[t]?.controller===target)&&shortestRoute(id,edge.origin,t=>own.includes(t))?.length);
 assert.ok(rear);
 game.armies={rear:unit('rear',n,rear,100),cap:unit('cap',n,CAPITALS[n],12),enemy:unit('enemy',target,edge.id,8)};
 assert.ok(run(n,own).result);assert.equal(game.wars.length,0);assert.equal(game.armies.rear.status,'marching');assert.ok(game.armies.rear.route.every(id=>game.provinces[id]?.controller===n));assert.equal(game.armies.rear.attackAuthorized,false);
 step(game.armies.rear.arriveAt+1);
 while(game.armies.rear.status==='marching')step(game.armies.rear.arriveAt+1);
 assert.equal(game.armies.rear.status,'stationed');
 assert.ok(run(n,own,20).result);assert.ok(nationWars(n,target));assert.ok(Object.values(game.armies).some(a=>a.nation===n&&a.status==='marching'&&game.provinces[a.route.at(-1)].controller===target));assert.equal(game.armies.cap.troops,12);
 `));
test('Active alliance, treaties, peace cooldown, protectorate, and human control forbid autonomous attack',()=>fixture(`
 for(const mode of ['alliance','treaty','cooldown','subject','human','shortage','peace']){
  const {n,target,own,edge}=setup();game.armies={front:unit('front',n,edge.origin,100),cap:unit('cap',n,CAPITALS[n],32)};
  if(mode==='alliance')game.alliances.push([n,target]);
  if(mode==='treaty')game.treaties.push({from:n,to:target,type:'non_aggression'});
  if(mode==='cooldown')game.aiPeaceCooldown={[aiWarKey(n,target)]:30};
  if(mode==='subject')game.protectorates=[{subject:n,overlord:target}];
  if(mode==='human')game.players.test.nation=n;
  if(mode==='shortage')game.supplyShortages={[n]:true};
  if(mode==='peace')game.relationChanges={[n+':'+target]:100};
  assert.equal(run(n,own).result,false,mode);assert.equal(game.wars.length,0,mode);assert.equal(game.armies.front.status,'stationed',mode);
 }
 `));
test('Visible powerful defending stacks or poor morale cannot make the AI launch a wasteful offensive',()=>fixture(`
 const {n,target,own}=setup();
 game.armies={};for(const id of own.filter(x=>landTravelNeighbors(x).some(t=>game.provinces[t]?.controller===target)))game.armies['f'+id]=unit('f'+id,n,id,100,40);
 for(const id of Object.keys(game.provinces).filter(id=>game.provinces[id]?.controller===target))game.armies['e'+id]=unit('e'+id,target,id,100);
 assert.equal(run(n,own).result,false);assert.equal(game.wars.length,0);
 `));
test('All strong prepared AI formations use the same initiative, including countries other than Prussia',()=>fixture(`
 const checked=[];
 for(const [n,target] of [['PR','PL'],['FR','NL'],['RU','PL'],['AT','IT'],['ES','PT'],['OT','AT']]){
  const {own,edge}=setup(n,target);
  game.armies={front:unit('front',n,edge.origin,100),cap:unit('cap',n,CAPITALS[n],75),enemy:unit('enemy',target,edge.id,6)};
  const r=run(n,own);
  assert.ok(r.result,n);assert.ok(nationWars(n,target),n);const opening=Object.values(game.armies).find(a=>a.nation===n&&a.status==='marching');assert.ok(opening,n);assert.equal(game.provinces[opening.route.at(-1)].controller,target,n);assert.ok(game.armies.cap.troops>=12,n);checked.push(n);
 }
 console.log('Independent offensive openings covered:',checked.join(','));
 `));
test('Actual full daily AI turn retains a strong rear army in peace and issues lawful frontier staging',()=>fixture(`
 const {n,target,own,edge}=setup();
 const rear=own.find(id=>id!==CAPITALS[n]&&!landTravelNeighbors(id).some(t=>game.provinces[t]?.controller===target)&&shortestRoute(id,edge.origin,t=>own.includes(t))?.length);
 game.armies={rear:unit('rear',n,rear,100),cap:unit('cap',n,CAPITALS[n],12),enemy:unit('enemy',target,edge.id,8)};
 game.players.test.nation=target;
 game.elapsedDays=10;aiTurn(10);
 assert.ok(!nationWars(n,target));assert.equal(game.armies.rear.status,'marching');assert.equal(game.armies.rear.attackAuthorized,false);assert.ok(game.armies.rear.route.every(id=>game.provinces[id]?.controller===n));assert.equal(game.armies.cap.troops,12);
 `));
test('Actual full daily AI turn launches an opening strike and retains the home capital garrison',()=>fixture(`
 const {n,target,own,edge}=setup();
 game.armies={front:unit('front',n,edge.origin,100),cap:unit('cap',n,CAPITALS[n],32),enemy:unit('enemy',target,edge.id,8)};
 game.players.test.nation=target;game.elapsedDays=10;aiTurn(10);
 assert.ok(nationWars(n,target));const opening=Object.values(game.armies).find(a=>a.nation===n&&a.status==='marching'&&game.provinces[a.route.at(-1)]?.controller===target);
 assert.ok(opening);assert.equal(opening.attackAuthorized,true);assert.ok(game.armies.cap.troops>=12);
 `));
