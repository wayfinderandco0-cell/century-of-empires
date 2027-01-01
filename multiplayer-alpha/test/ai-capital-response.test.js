'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
assert.ok(end>0);
function fixture(code){
 const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-capital-fixture.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);
 vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 game.players={test:{nation:'PR',name:'Test'}};game.wars=[['PR','PL']];game.treasury.PL=500;game.resources.PL={food:300,iron:150,timber:150};
 for(const [id,a] of Object.entries(game.armies))if(['PR','PL'].includes(a.nation))delete game.armies[id];
 const unit=(id,nation,location,troops)=>({id,nation,location,troops,morale:100,unitType:'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
 for(const a of [unit('cap','PL','warsaw',32),unit('east','PL','vilnius',12),unit('enemy','PR','grodno',32)])game.armies[a.id]=a;
 for(const id of ['grodno','kielce','lublin'])game.provinces[id].controller='PR';
 const n='PL',own=()=>Object.keys(game.provinces).filter(id=>game.provinces[id].controller===n);
 const context=()=>{const visible=formationVisibility(n),known=Object.values(game.armies).filter(a=>a.nation===n||visible.has(a.location)).map(a=>a.nation===n?a:{...a,route:[]});const obs=aiLandObservation(n,own(),known,visible);return {obs,visible,land:aiLandCommandContext(n,obs,visible)};};
 const total=()=>Object.values(game.armies).filter(a=>a.nation===n).reduce((v,a)=>v+a.troops,0);
 const launch=()=>{const c=context();return aiMobilizeCapitalSurplus(n,c.obs,c.visible,c.land)};
 `+code,ctx,{filename:file});
}
test('occupied undefended homeland can be regained by splitting a trapped Warsaw stack',()=>fixture(`
 const c=context(),initial=total();assert.ok(!c.land.canDispatch({action:'march',army:'cap',destination:'kielce',attack:true}));
 assert.ok(aiMobilizeCapitalSurplus(n,c.obs,c.visible,c.land));
 const mobile=Object.values(game.armies).find(a=>a.nation===n&&a.status==='marching');
 assert.ok(mobile);assert.ok(['kielce','lublin'].includes(mobile.route.at(-1)));assert.ok(game.armies.cap.troops>=12);assert.ok(game.armies.cap.troops<32);
 assert.equal(total(),initial);assert.equal(game.armies.cap.status,'stationed');assert.equal(mobile.unitType,'infantry');assert.equal(game.wars.length,1);
 assert.ok(c.land.orderedArmies.has('cap'));assert.ok(c.land.orderedArmies.has(mobile.id));assert.ok(!aiMobilizeCapitalSurplus(n,c.obs,c.visible,c.land));
 const goal=mobile.route.at(-1);step(mobile.arriveAt+1);assert.equal(game.provinces[goal].controller,n);
 `));
test('direct threat to Warsaw blocks dispatch that would leave insufficient defense',()=>fixture(`
 game.armies.enemy.location='warsaw';game.armies.enemy.troops=90;
 const c=context();assert.ok(c.obs.threats.some(t=>t.id==='warsaw'&&t.direct));assert.equal(launch(),false);assert.equal(game.armies.cap.troops,32);assert.equal(total(),44);
 `));
test('no detach against heavily defended homeland, no phantom units or hidden target',()=>fixture(`
 game.armies.enemy.troops=100;game.armies.enemy.location='kielce';game.armies.strong=unit('strong','PR','lublin',100);game.armies.third=unit('third','PR','grodno',100);
 assert.equal(launch(),false);assert.equal(total(),44);
 `));
test('no AI orders for human Poland, no depletion below garrison, no orders when at peace',()=>fixture(`
 game.players={test:{nation:'PL',name:'Test'}};assert.equal(launch(),false);game.players={test:{nation:'PR',name:'Test'}};
 game.armies.cap.troops=21;assert.equal(launch(),false);
 game.armies.cap.troops=32;game.wars=[];assert.equal(launch(),false);assert.equal(total(),44);
 `));
test('actual daily AI turn sends a real detachment instead of camping in Warsaw',()=>fixture(`
 const before=Object.keys(game.armies);aiTurn(5);
 const sent=Object.values(game.armies).find(a=>a.nation===n&&!before.includes(a.id)&&a.status==='marching'&&['kielce','lublin'].includes(a.route.at(-1)));
 assert.ok(sent);assert.ok(game.armies.cap.troops>=12);assert.equal(game.wars.some(w=>w.includes('PR')&&w.includes('PL')),true);
 `));
test('a visible incoming threat can trigger a timely reserve detachment before losing the province',()=>fixture(`
 for(const id of ['grodno','kielce','lublin'])game.provinces[id].controller=n;
 game.armies.enemy.location='breslau';game.armies.enemy.troops=18;game.armies.enemy.status='marching';game.armies.enemy.route=['kielce'];game.armies.enemy.arriveAt=Date.now()+15000;
 const c=context();assert.ok(c.obs.threats.some(t=>t.id==='kielce'&&t.direct));
 assert.ok(aiMobilizeCapitalSurplus(n,c.obs,c.visible,c.land));
 const mobile=Object.values(game.armies).find(a=>a.nation===n&&a.status==='marching');
 assert.equal(mobile.route.at(-1),'kielce');assert.equal(mobile.attackAuthorized,false);assert.ok(game.armies.cap.troops>=12);assert.equal(total(),44);
 `));
test('all multi-province AI countries use the same capital release policy; island-only capitals stay guarded',()=>fixture(`
 const checked=[],islands=[];
 for(const nation of nations){
  game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
  const capital=CAPITALS[nation],target=landTravelNeighbors(capital).find(id=>game.provinces[id]?.owner===nation);
  const enemy=nations.find(x=>x!==nation&&!allied(nation,x));
  if(!target){islands.push(nation);continue;}
  game.players={test:{nation:enemy,name:'Test'}};
  game.wars=[[nation,enemy]];game.alliances=[];game.treaties=[];game.treasury[nation]=500;game.resources[nation]={food:300,iron:150,timber:150};
  game.armies={cap:unit('cap',nation,capital,32)};
  game.provinces[target].controller=enemy;
  const visible=formationVisibility(nation),own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===nation),obs=aiLandObservation(nation,own,Object.values(game.armies),visible),land=aiLandCommandContext(nation,obs,visible);
  assert.ok(aiMobilizeCapitalSurplus(nation,obs,visible,land),'idle capital '+nation);
  const mobile=Object.values(game.armies).find(a=>a.status==='marching');assert.equal(mobile.route.at(-1),target,nation);
  assert.equal(game.armies.cap.troops+mobile.troops,32,nation);assert.ok(game.armies.cap.troops>=12,nation);assert.equal(game.wars.length,1,nation);
  checked.push(nation);
 }
 console.log('Capital response coverage:',checked.join(','),'No same-nation land neighbor:',islands.join(','));
 assert.ok(checked.length>=12);assert.equal(checked.length+islands.length,nations.length);
 `));

test('all 18 nations can engage visible hostile at capital without raiding neutral country',()=>fixture(`
 const checked=[];
 for(const nation of nations){
  game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
  const capital=CAPITALS[nation],enemy=nations.find(x=>x!==nation);
  game.players={test:{nation:enemy,name:'Test'}};game.wars=[[nation,enemy]];game.alliances=[];game.treaties=[];game.treasury[nation]=500;game.resources[nation]={food:300,iron:150,timber:150};
  game.armies={cap:unit('cap',nation,capital,32),enemy:unit('enemy',enemy,capital,8)};
  const visible=formationVisibility(nation),own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===nation),obs=aiLandObservation(nation,own,Object.values(game.armies),visible),land=aiLandCommandContext(nation,obs,visible);
  aiCoordinateDefense(nation,obs,visible,land);
  assert.ok(game.battles[capital]||game.armies.enemy?.status==='engaged','passive at capital '+nation);
  assert.equal(game.wars.length,1,nation);checked.push(nation);
 }
 console.log('Actual capital contact defense:',checked.join(','));assert.equal(checked.length,nations.length);
 `));
