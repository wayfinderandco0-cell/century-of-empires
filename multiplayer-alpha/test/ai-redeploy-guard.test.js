'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
assert.ok(end>0);
function fixture(code){
 const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-redeploy-fixture.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 const n='AT',from='salzburg',to='ljubljana';game.players={test:{nation:'GB',name:'Test'}};game.wars=[['AT','PR']];game.alliances=[];game.treaties=[];
 const unit=(id,nation,location,troops,morale=100)=>({id,nation,location,troops,morale,unitType:'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
 game.armies={a:unit('a',n,from,24),capital:unit('capital',n,CAPITALS[n],32)};
 const context=()=>{const visible=formationVisibility(n),known=Object.values(game.armies).filter(a=>a.nation===n||visible.has(a.location)).map(a=>a.nation===n?a:{...a,route:[]});return aiLandCommandContext(n,aiLandObservation(n,Object.keys(game.provinces).filter(id=>game.provinces[id].controller===n),known,visible),visible);};
 function moved(){
  assert.ok(context().command({action:'march',army:'a',destination:to,attack:false}));
  assert.equal(game.aiRedeployments.a.from,from);assert.equal(game.aiRedeployments.a.to,to);
  // Complete every real route leg by the actual step function.
  while(game.armies.a.status==='marching')step(game.armies.a.arriveAt+1);
  assert.equal(game.armies.a.location,to);game.elapsedDays=1;
 }
 const reverse={action:'march',army:'a',destination:from,attack:false};
 `+code,ctx,{filename:file});
}
test('Recent exact reverse of internal non-emergency redeployment is blocked; another destination remains available; expires after three days',()=>fixture(`
 moved();const land=context();assert.equal(land.canDispatch(reverse),false);assert.equal(land.command(reverse),false);assert.equal(game.armies.a.location,to);
 const other=landTravelNeighbors(to).find(id=>id!==from&&game.provinces[id].controller===n);
 assert.ok(other);assert.ok(land.canDispatch({action:'march',army:'a',destination:other,attack:false}));
 game.elapsedDays=4;assert.ok(context().command(reverse));assert.equal(game.armies.a.route.at(-1),from);
 `));
test('Real incoming attack or active contact at previous province overrides short reverse guard',()=>fixture(`
 moved();game.armies.enemy=unit('enemy','PR',from,18);
 const land=context();assert.ok(land.canDispatch(reverse));assert.ok(land.command(reverse));
 `));
test('Severe danger or recovery of a low-morale army overrides reverse guard',()=>fixture(`
 moved();game.armies.a.morale=35;assert.ok(context().command(reverse));
 `));
test('Changed war or map geometry allows reconsideration; hostile attack is never barred',()=>fixture(`
 moved();game.wars.push(['AT','FR']);assert.ok(context().canDispatch(reverse));
 game.wars.pop();game.mapRevision=(game.mapRevision||0)+1;assert.ok(context().canDispatch(reverse));
 game.mapRevision--;const target=landTravelNeighbors(to).find(id=>game.provinces[id]?.controller!==n);
 assert.ok(target);const enemy=game.provinces[target].controller;game.wars=[[n,enemy]];assert.ok(context().canDispatch({action:'march',army:'a',destination:target,attack:true}));
 `));
test('Human taking over same nation can freely reverse using normal player order; no memory exposed',()=>fixture(`
 moved();game.players.test.nation=n;assert.ok(context().canDispatch(reverse));order(game.players.test,reverse);assert.equal(game.armies.a.route.at(-1),from);
 assert.ok(!Object.hasOwn(stateView('test'),'aiRedeployments'));assert.ok(!Object.hasOwn(stateView(''),'aiRedeployments'));
 `));
test('The same army can retreat out of severely threatened position without immediately returning to unchanged adjacent danger',()=>fixture(`
 moved();game.elapsedDays=1;
 const danger=landTravelNeighbors(to).find(id=>!landTravelNeighbors(from).includes(id)&&id!==from);
 assert.ok(danger);game.provinces[danger].controller='PR';game.armies.enemy=unit('enemy','PR',danger,100);game.armies.enemy2=unit('enemy2','PR',danger,100);game.armies.enemy3=unit('enemy3','PR',danger,100);
 assert.ok(context().canDispatch(reverse));assert.ok(context().command(reverse));
 while(game.armies.a.status==='marching')step(game.armies.a.arriveAt+1);
 game.elapsedDays=2;const replay={action:'march',army:'a',destination:to,attack:false};
 assert.equal(context().canDispatch(replay),false);assert.equal(context().command(replay),false);assert.equal(game.armies.a.location,from);
 `));
