'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");assert.ok(end>0);
function fixture(code,src=source){
 const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-battle-relief.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);vm.runInContext(src.slice(0,src.indexOf("process.on('SIGTERM',shutdown)"))+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 game.players={test:{nation:'PR',name:'Test'}};game.wars=[['PR','PL']];game.alliances=[];game.treaties=[];game.elapsedDays=5;game.treasury.PL=500;game.resources.PL={food:300,iron:150,timber:150};
 const unit=(id,nation,location,troops,status='stationed')=>({id,nation,location,troops,morale:100,unitType:'infantry',unitLevel:1,status,route:[],arriveAt:0,departAt:0,origin:null});
 game.armies={pl:unit('pl','PL','warsaw',14,'engaged'),pr:unit('pr','PR','warsaw',27,'engaged'),relief:unit('relief','PL','lublin',18),scout:unit('scout','PR','lublin',5)};
 game.battles={warsaw:{province:'warsaw',attacker:'PR',defender:'PL',endsDay:8,nextRound:6,rounds:0}};
 const ctx=(n='PL')=>{const partners=sharedSightPartners(n),visible=formationVisibility(n,partners),own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===n),known=()=>Object.values(game.armies).filter(a=>partners.has(a.nation)||visible.has(a.location)).map(a=>partners.has(a.nation)?a:{...a,route:[]});const obs=aiLandObservation(n,own,known(),visible),land=aiLandCommandContext(n,obs,visible);return {obs,visible,known,land};};
 const sent=(n='PL',dest='warsaw')=>Object.values(game.armies).filter(a=>a.nation===n&&a.status==='marching'&&a.route.at(-1)===dest);
 const run=(n='PL')=>{const c=ctx(n);return aiCoordinateBattleRelief(n,c.obs,c.visible,c.known,c.land);};
 const originalWars=JSON.stringify(game.wars);
 `+code,ctx,{filename:file});
}
const restoredPrior=()=>require('./ai-contact-relief-cumulative-compat.cjs').preCumulativeContactRelief(source,'server.js');
test('inverse restores exact #281 tested server',()=>{const {record}=require('./nearby-battle-relief-compat.cjs');assert.equal(crypto.createHash('sha256').update(restoredPrior()).digest('hex'),record.before);});
test('Warsaw reported weakness reproduced on exact previous server',()=>fixture(`
 const c=ctx();assert.equal(c.land.canDispatch({action:'march',army:'relief',destination:'warsaw',attack:true}),false);
 aiTurn(5);assert.equal(sent().length,0);assert.equal(game.armies.relief.troops,18);
 `,restoredPrior()));
test('actual daily AI turn releases six from Lublin and keeps twelve to guard the local five',()=>fixture(`
 const before=Object.values(game.armies).filter(a=>a.nation==='PL').reduce((n,a)=>n+a.troops,0),enemy=JSON.stringify(game.armies.scout);
 aiTurn(5);
 const a=sent()[0];assert.ok(a);assert.equal(a.troops,6);assert.equal(game.armies.relief.troops,12);assert.equal(game.armies.relief.status,'stationed');assert.equal(a.attackAuthorized,false);assert.equal(JSON.stringify(game.armies.scout),enemy);assert.equal(JSON.stringify(game.wars),originalWars);
 assert.equal(Object.values(game.armies).filter(a=>a.nation==='PL').reduce((n,a)=>n+a.troops,0),before);
 step(marchEta(a)+1);assert.equal(a.location,'warsaw');assert.equal(a.status,'engaged');assert.equal(battleEngagedUnits(game.battles.warsaw).filter(a=>a.nation==='PL').reduce((n,a)=>n+a.troops,0),20);
 `));
test('whole safe donor joins and second order does not strip a local guard',()=>fixture(`
 delete game.armies.scout;const c=ctx();assert.ok(aiCoordinateBattleRelief('PL',c.obs,c.visible,c.known,c.land));assert.equal(sent()[0].troops,18);assert.equal(sent()[0].id,'relief');assert.equal(run(),false);
 `));
test('cannot detach when local pressure requires all, no viable contribution, or fight expires too soon',()=>fixture(`
 game.armies.scout.troops=60;assert.equal(run(),false);assert.equal(game.armies.relief.troops,18);
 game.armies.scout.troops=5;game.armies.pr.troops=100;assert.equal(run(),false);game.armies.pr.troops=27;
 game.battles.warsaw.endsDay=game.elapsedDays+.001;assert.equal(run(),false);
 game.battles.warsaw.endsDay=8;game.armies.relief.morale=40;assert.equal(run(),false);game.armies.relief.morale=100;
 game.armies.relief.transferUntil=Date.now()+60000;assert.equal(run(),false);assert.equal(sent().length,0);
 `));
test('timely shared incoming troops count; paused or too-late ones do not suppress relief',()=>fixture(`
 const a=game.armies.incoming=unit('incoming','PL','grodno',18,'marching');a.route=['warsaw'];a.departAt=Date.now();a.arriveAt=a.departAt+5000;
 assert.equal(run(),false);a.pausedAt=Date.now();assert.equal(run(),true);assert.equal(sent().filter(x=>x.id!=='incoming').length,1);
 `));
test('human donor, invisible battle, treaty conflict and incompatible side stay untouched',()=>fixture(`
 game.players.human={nation:'PL'};assert.equal(run(),false);delete game.players.human;
 const c=ctx();assert.equal(aiCoordinateBattleRelief('PL',c.obs,new Set(['lublin']),c.known,c.land),false);
 game.treaties=[{type:'non_aggression',from:'PR',to:'PL'}];assert.equal(run(),false);game.treaties=[];
 game.wars=[];assert.equal(run(),false);assert.equal(game.armies.relief.troops,18);
 `));
test('secondary allied defender gets relief while primary nation and human orders are untouched',()=>fixture(`
 game.players={test:{nation:'PR'},ally:{nation:'AT'}};game.wars=[['PR','PL'],['PR','AT']];game.alliances=[['PL','AT']];game.treaties=[{type:'passage',from:'PL',to:'AT'}];game.provinces.warsaw.controller='AT';game.battles.warsaw.defender='AT';game.armies.ally=unit('ally','AT','warsaw',4,'engaged');game.armies.pl.troops=10;
 const before=JSON.stringify(game.armies.ally),wars=JSON.stringify(game.wars);
 game.armies.relief.troops=36;assert.ok(run());const a=sent()[0];assert.ok(a);assert.ok(a.troops>=6);assert.ok(game.armies.relief.troops>=12);step(marchEta(a)+1);assert.equal(a.status,'engaged');assert.equal(JSON.stringify(game.armies.ally),before);assert.equal(JSON.stringify(game.wars),wars);assert.equal(game.provinces.warsaw.controller,'AT');
 `));
test('visible battle relief functions over own roads for all countries with an owned capital neighbor',()=>fixture(`
 let total=0;for(const n of nations){
  game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;game.elapsedDays=5;
  const cap=CAPITALS[n],near=landTravelNeighbors(cap).find(id=>game.provinces[id]?.controller===n),e=nations.find(x=>x!==n);if(!near)continue;
  game.players={test:{nation:e}};game.wars=[[n,e]];game.alliances=[];game.treaties=[];game.armies={home:unit('home',n,cap,14,'engaged'),enemy:unit('enemy',e,cap,27,'engaged'),donor:unit('donor',n,near,32)};
  game.battles={[cap]:{province:cap,attacker:e,defender:n,endsDay:9,nextRound:6,rounds:0}};
  assert.ok(run(n),n);const a=sent(n,cap)[0];assert.ok(a,n);const eta=marchEta(a);step(eta+1);assert.equal(a.status,'engaged',n);assert.equal(game.wars.length,1,n);total++;
 }assert.ok(total>=12,total);
 `));
test('an existing stationary own formation at the active battlefield joins immediately',()=>fixture(`
 game.armies.extra=unit('extra','PL','warsaw',16);assert.ok(run());assert.equal(game.armies.extra.status,'engaged');assert.equal(sent().length,0);assert.equal(game.armies.relief.troops,18);
 `));
test('unpaused but too-late incoming troops do not block timely local relief',()=>fixture(`
 const a=game.armies.incoming=unit('incoming','PL','grodno',18,'marching');a.route=['warsaw'];a.departAt=Date.now();a.arriveAt=a.departAt+4*DAY_SEC*1000;
 assert.ok(run());assert.equal(sent().filter(x=>x.id!=='incoming').length,1);
 `));
