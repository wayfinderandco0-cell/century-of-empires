'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{createRequire}=require('node:module'),{fastestDomesticRoute}=require('../fastest-domestic-route.cjs'),{preDomesticFastest}=require('./domestic-fastest-compat.cjs');
const root=path.resolve(__dirname,'..'),entry=path.join(root,'server.js'),source=fs.readFileSync(entry,'utf8'),plain=x=>JSON.parse(JSON.stringify(x));
function load(save,scale='1',code=source){const c={require:createRequire(entry),__dirname:root,process:{env:{SAVE_FILE:save,DAY_SEC:'86400',REALTIME_SCALE:scale,AI_ENABLED:'0'}},console,Date,Map,Set};vm.createContext(c);vm.runInContext(code.split('const server=http.createServer')[0]+'\nthis.audit={fresh,stateView,order,step,save,legTime,marchLegMs,humanLandMarchPlan,formationVisibility,WORLD,WORLD_VERSION,getGame:()=>game,setGame:g=>{game=g}};',c);return c.audit;}
function setup(t,scale='1'){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-fastest-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const save=path.join(dir,'campaign.json'),api=load(save,scale),g=api.fresh();g.players={p:{nation:'PL',name:'Poland QA'},a:{nation:'AT',name:'Austria QA'}};g.wars=[];g.alliances=[];g.treaties=[];for(const [id,a] of Object.entries(g.armies))if(a.nation==='PL')delete g.armies[id];for(const p of Object.values(g.provinces))if(p.controller==='PL')p.roads=0;
 const army={id:'PL_FAST',nation:'PL',location:'warsaw',unitType:'infantry',unitLevel:1,troops:30,morale:100,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null};g.armies[army.id]=army;api.setGame(g);
 const plan=(dest='krakow')=>{const s=api.stateView('p'),p=fastestDomesticRoute(api.WORLD.regions,s.provinces,s.visibleProvinces,'PL',army.location,dest,Number(scale));return p?{version:1,origin:army.location,worldVersion:s.worldVersion,route:p.route,costMs:p.costMs}:null;};
 const msg=(p=plan(),destination='krakow')=>({action:'march_fastest_domestic',army:army.id,destination,domesticPlan:p});
 const old=(destination='krakow',extra={})=>({action:'march_province_army',army:army.id,destination,attack:false,waypoints:[],...extra});
 return{api,g,army,plan,msg,old,save};
}
const stale=/Fastest domestic route changed or is unavailable/;
test('exact inverse preserves all #283 server and HTML; served shared function is self-contained and never includes script-closing or raw NUL characters',()=>{
 for(const [name,want] of [['server.js','e9057612a474a1e38e54d8b57f5499851e0b6d5fdadc1ec2878e932640814295'],['public/index.html','f4196cd876c509064c6734aef320e503079fc88f9c460f4746986b409a75525e']]){
  const raw=fs.readFileSync(path.join(root,name));assert.equal(crypto.createHash('sha256').update(require('./atlas-woodland-compat.cjs').preWoodlandArt(preDomesticFastest(raw,name),name)).digest('hex'),want);
 }
 const shared=fastestDomesticRoute.toString();assert.doesNotMatch(shared,/<\/script/i);assert.ok(!shared.includes('\u0000'));const embedded=vm.runInNewContext('('+shared+')');assert.equal(typeof embedded,'function');
 assert.match(source,/replace\('\/\* DOMESTIC_FASTEST_ROUTE_V1 \*\/',\(\)=>fastestDomesticRoute\.toString\(\)/);
});
test('pure bounded planner uses only dry graph, deterministic ties, and ignores hidden road levels',()=>{
 const regions=[{id:'s',x:0,y:0,landNeighbors:['b','a'],neighbors:['t']},{id:'a',x:20,y:0,landNeighbors:['t']},{id:'b',x:20,y:0,landNeighbors:['t']},{id:'t',x:40,y:0,landNeighbors:[]}],provinces=Object.fromEntries(regions.map(x=>[x.id,{controller:'N',roads:0}]));
 const plan=fastestDomesticRoute(regions,provinces,['s','t'],'N','s','t',1);assert.deepEqual(plan.route,['a','t']);provinces.b.roads=3;provinces.s.roads=3;provinces.t.roads=3;
 assert.deepEqual(fastestDomesticRoute(regions,provinces,['s','t'],'N','s','t',1),plan,'hidden road cannot influence weight');
 const visible=fastestDomesticRoute(regions,provinces,['s','b','t'],'N','s','t',1);assert.deepEqual(visible.route,['b','t']);assert.ok(visible.costMs<plan.costMs);
 regions[0].landNeighbors.reverse();assert.deepEqual(fastestDomesticRoute(regions,provinces,['s','t'],'N','s','t',1),plan);provinces.a.controller='X';provinces.b.controller='X';assert.equal(fastestDomesticRoute(regions,provinces,['s','t'],'N','s','t',1),null);
});
test('bounded DP selects a feasible 24-hop corridor even when a cheaper 25-hop corridor exists; refuses a 25-hop-only destination',()=>{
 const regions=[{id:'s',x:0,y:0,landNeighbors:['a1','b1']},{id:'t',x:0,y:0,landNeighbors:[]}];
 for(const [prefix,n] of [['a',23],['b',24]])for(let i=1;i<=n;i++)regions.push({id:prefix+i,x:prefix==='a'?(i%2?1000:0):0,y:0,landNeighbors:[i===n?'t':prefix+(i+1)]});
 const provinces=Object.fromEntries(regions.map(x=>[x.id,{controller:'N'}])),vis=regions.map(x=>x.id),p=fastestDomesticRoute(regions,provinces,vis,'N','s','t',1);
 assert.equal(p.route.length,24);assert.equal(p.route[0],'a1');assert.ok(p.costMs>25*7000);assert.equal(fastestDomesticRoute(regions,provinces,vis,'N','s','t',1,23),null);
 regions[0].landNeighbors=['b1'];assert.equal(fastestDomesticRoute(regions,provinces,vis,'N','s','t',1),null);
});
test('actual Warsaw to Krakow fastest route saves nominal 6.18s; approved path and ETA match engine, survive save/reload without rerouting',t=>{
 const {api,g,army,plan,msg,save}=setup(t),p=plan();assert.deepEqual(p.route,['kielce','krakow']);assert.equal(p.costMs,16580);
 const legacy=plain(api.humanLandMarchPlan('PL','warsaw','krakow',false));assert.deepEqual(legacy.route,['lublin','krakow']);assert.equal(Math.round((api.legTime('warsaw','lublin')+api.legTime('lublin','krakow'))*1000),22760);
 api.order(g.players.p,msg());assert.deepEqual(plain(army.route),p.route);const shown=api.stateView('p').armies[army.id],expected=p.costMs/shown.marchComponentSpeed/(api.stateView('p').nationalTraits.march||1);
 assert.ok(Math.abs((shown.finalArrivalAt-army.departAt)-expected)<1);assert.equal(army.attackAuthorized,false);assert.equal(g.wars.length,0);assert.equal(army.consentedRoute,undefined);
 api.save();const restored=load(save),saved=restored.stateView('p').armies[army.id];assert.deepEqual(plain(saved.route),p.route);assert.equal(saved.origin,'warsaw');assert.equal(saved.departAt,army.departAt);assert.equal(saved.arriveAt,army.arriveAt);
});
test('explicit old client and explicit waypoint retain BFS, not fastest routing; an accepted passage corridor stays legacy',t=>{
 const {api,g,army,plan,msg,old}=setup(t),p=plan();api.order(g.players.p,old());assert.deepEqual(plain(army.route),['lublin','krakow']);
 Object.assign(army,{status:'stationed',location:'warsaw',route:[],arriveAt:0,departAt:0,origin:null});api.order(g.players.p,old('krakow',{waypoints:['lublin']}));assert.deepEqual(plain(army.route),['lublin','krakow']);
 Object.assign(army,{status:'stationed',location:'warsaw',route:[],arriveAt:0,departAt:0,origin:null});g.provinces.lublin.controller='AT';g.treaties=[{from:'PL',to:'AT',type:'passage'}];
 assert.deepEqual(plain(api.humanLandMarchPlan('PL','warsaw','krakow',false).route),['lublin','krakow']);assert.throws(()=>api.order(g.players.p,msg(p)),stale);
 // Make the destination disconnected within the home country but accessible under passage.
 for(const r of api.WORLD.regions)if(r.id!=='warsaw'&&r.id!=='krakow'&&g.provinces[r.id].controller==='PL')g.provinces[r.id].controller='AT';
 assert.equal(plan(),null);api.order(g.players.p,old());assert.deepEqual(plain(army.route),['lublin','krakow']);
});
test('stale, forged, incompatible, or nonhuman preview is rejected before any army or diplomacy change',t=>{
 const {api,g,army,plan,msg}=setup(t),p=plan(),before=JSON.stringify(army),history=JSON.stringify(g.log);
 for(const bad of [{...p,costMs:p.costMs+1},{...p,route:['lublin','krakow']},{...p,origin:'lublin'},{...p,worldVersion:'0'.repeat(64)},{...p,version:2},{...p,route:Array(25).fill('krakow')},null]){
  assert.throws(()=>api.order(g.players.p,msg(bad)),stale);assert.equal(JSON.stringify(army),before);assert.equal(JSON.stringify(g.log),history);
 }
 for(const bad of [{attack:true},{waypoints:[]},{warConsent:{route:[],legs:[]}},{mergeOnArrival:true},{armies:[army.id]}])assert.throws(()=>api.order(g.players.p,{...msg(),...bad}),stale);
 assert.throws(()=>api.order({nation:'PL',aiPlanner:true},msg()),/human campaign nation/);
 g.provinces.warsaw.roads=3;g.provinces.kielce.roads=3;assert.notEqual(plan().costMs,p.costMs);assert.throws(()=>api.order(g.players.p,msg(p)),stale);
 const old=plan();g.provinces.kielce.controller='AT';assert.throws(()=>api.order(g.players.p,msg(old)),stale);assert.equal(JSON.stringify(army),before);assert.equal(g.wars.length,0);
});
test('ordinary group, hostile contact and neutral consent paths stay unchanged; hidden foreign roads never influence the plan',t=>{
 const {api,g,army,plan,msg,old}=setup(t),p=plan(),vis=new Set(api.stateView('p').visibleProvinces),hidden=api.WORLD.regions.find(r=>!vis.has(r.id)&&g.provinces[r.id].controller!=='PL');assert.ok(hidden);g.provinces[hidden.id].roads=3;assert.equal(api.stateView('p').provinces[hidden.id].roads,undefined);assert.deepEqual(plan(),p);
 g.armies.PL_OTHER={...army,id:'PL_OTHER',troops:12,unitType:'artillery'};assert.throws(()=>api.order(g.players.p,msg()),stale);delete g.armies.PL_OTHER;
 const neutral=api.humanLandMarchPlan('PL','warsaw','breslau',true);assert.ok(neutral.neutralLegs.length);assert.throws(()=>api.order(g.players.p,old('breslau',{attack:true})),/Explicit war confirmation/);
 assert.throws(()=>api.order(g.players.p,{...msg(p,'breslau'),attack:true}),stale);assert.equal(g.wars.length,0);
 api.order(g.players.p,old('breslau',{attack:true,warConsent:{route:neutral.route,legs:neutral.neutralLegs}}));assert.deepEqual(plain(army.route),plain(neutral.route));assert.deepEqual(plain(army.neutralWarLegs),plain(neutral.neutralLegs));
});
test('observed road upgrades can select the old corridor instead, stale cost is rejected, and the new ETA uses actual road speed',t=>{
 const {api,g,army,plan,msg}=setup(t),before=plan();for(const id of ['warsaw','lublin','krakow'])g.provinces[id].roads=3;const p=plan();
 assert.deepEqual(p.route,['lublin','krakow']);assert.equal(p.costMs,15932);assert.throws(()=>api.order(g.players.p,msg(before)),stale);
 assert.throws(()=>api.order(g.players.p,msg(p)),stale);api.order(g.players.p,{action:'march_province_army',army:army.id,destination:'krakow',waypoints:[],attack:false});assert.deepEqual(plain(army.route),p.route);const a=api.stateView('p').armies[army.id],expected=p.costMs/a.marchComponentSpeed/(api.stateView('p').nationalTraits.march||1);assert.ok(Math.abs(a.finalArrivalAt-army.departAt-expected)<1);
});
test('new action on exact old runtime is rejected, and actual groups and attached-hostile targets retain their original rules',t=>{
 const {api,g,army,plan,msg,save}=setup(t),p=plan(),before=JSON.stringify(army),oldApi=load(save,'1',preDomesticFastest(source,'server.js'));
 const oldGame=plain(g);oldApi.setGame(oldGame);assert.throws(()=>oldApi.order(oldGame.players.p,msg(p)),/Unknown order/);assert.equal(JSON.stringify(oldGame.armies[army.id]),before);
 g.wars=[['PL','AT']];g.armies.AT_THREAT={...army,id:'AT_THREAT',nation:'AT',location:'krakow'};assert.throws(()=>api.order(g.players.p,msg(p)),stale);assert.equal(JSON.stringify(army),before);delete g.armies.AT_THREAT;g.wars=[];
 g.armies.PL_OTHER={...army,id:'PL_OTHER',troops:12,unitType:'artillery'};api.order(g.players.p,{action:'march_group',armies:[army.id,'PL_OTHER'],destination:'krakow',attack:false});assert.deepEqual(plain(army.route),['lublin','krakow']);assert.deepEqual(plain(g.armies.PL_OTHER.route),plain(army.route));
});
test('equal-cost and already optimal adjacent moves retain the old protocol and exact route',t=>{
 const {api,g,army,plan,msg,old}=setup(t),p=plan('lublin');assert.deepEqual(p.route,['lublin']);
 const s=api.stateView('p'),cmp=fastestDomesticRoute(api.WORLD.regions,s.provinces,s.visibleProvinces,'PL','warsaw','lublin',1,24,['lublin']);assert.equal(cmp.costMs,cmp.legacyCostMs);
 assert.throws(()=>api.order(g.players.p,msg(p,'lublin')),stale);api.order(g.players.p,old('lublin'));assert.deepEqual(plain(army.route),['lublin']);
});
test('all 674 public-terrain domestic ordered pairs are safe, bounded, deterministic and no slower than BFS',t=>{
 const {api}=setup(t),regions=api.WORLD.regions,by=new Map(regions.map(r=>[r.id,r])),p=Object.fromEntries(regions.map(r=>[r.id,{controller:r.owner,roads:0}])),visible=regions.map(r=>r.id);
 function bfs(a,b,n){const parent=new Map([[a,null]]),q=[a];for(let i=0;i<q.length;i++)for(const x of by.get(q[i]).landNeighbors){if(parent.has(x)||p[x].controller!==n)continue;parent.set(x,q[i]);q.push(x);if(x===b){const route=[];for(let j=b;j!==a;j=parent.get(j))route.unshift(j);return route;}}return null;}
 let count=0,improved=0;
 for(const a of regions)for(const b of regions){if(a.id===b.id||a.owner!==b.owner)continue;const legacy=bfs(a.id,b.id,a.owner);if(!legacy||legacy.length>24)continue;const fast=fastestDomesticRoute(regions,p,visible,a.owner,a.id,b.id,1);assert.ok(fast&&fast.route.length<=24&&fast.route.at(-1)===b.id);assert.equal(new Set(fast.route).size,fast.route.length);assert.ok(!fast.route.includes(a.id));assert.ok(fast.route.every((id,i)=>p[id].controller===a.owner&&by.get(i?fast.route[i-1]:a.id).landNeighbors.includes(id)));const old=Math.round(legacy.reduce((n,id,i)=>n+api.legTime(i?legacy[i-1]:a.id,id),0)*1000);assert.ok(fast.costMs<=old);count++;if(fast.costMs<old)improved++;}
 assert.equal(count,674);assert.equal(improved,79);
});
