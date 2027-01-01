'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
function fixture(){
 const file=path.resolve(__dirname,'../server.js'),src=fs.readFileSync(file,'utf8');let clock=1000000;
 class ManualDate extends Date{static now(){return clock}}
 const sandbox={require:createRequire(file),__dirname:path.dirname(file),__filename:file,process:{...process,env:{...process.env,AI_ENABLED:'0',DAY_SEC:'1',SAVE_FILE:path.join(require('node:os').tmpdir(),'coe-redirect-missing-'+process.pid+'.json')},on:()=>{}},Date:ManualDate,console,Buffer,setTimeout,clearTimeout,setInterval,clearInterval,fetch};
 vm.createContext(sandbox);vm.runInContext(src.slice(0,src.indexOf("process.on('SIGTERM'"))+`\nglobalThis.qa={fresh,order,ensureStartingCommanders,stock,stateView,shortestRoute,humanLandMarchPlan,setMovementPace,settleForcedPace,armyPosition,fleetPosition,marchLegMs,seaLegTime,startLeg,seaRoute,formationVisibility,physicallyVisitedJunction,observedArmy,withdrawExpiredPassage,visibleSeaCourse,visibleCampaignLog,step,landTravelNeighbors,BYID,PORTS,SEA_LANES,get game(){return game},set game(x){game=x},setLast(t){lastSaved=t}};`,sandbox,{filename:file});
 const q=sandbox.qa;q.game=q.fresh();return{q,now:()=>clock,setClock:t=>{clock=t}};
}

const gb={nation:'GB'},fr={nation:'FR'},at={nation:'AT'},pr={nation:'PR'};
const unit=(id,nation,location,extra={})=>({id,nation,location,status:'stationed',troops:40,morale:100,unitType:'infantry',unitLevel:1,route:[],arriveAt:0,departAt:0,...extra});
function active(f){const g=f.q.game;g.players={alpha:gb,beta:fr,gamma:at,delta:pr};f.q.setLast(f.now()+100000);return g;}

const near=(p,q)=>assert.ok(Math.hypot(p.x-q.x,p.y-q.y)<1e-7,JSON.stringify([p,q]));

const normal=x=>JSON.parse(JSON.stringify(x));
const ship=(id,extra={})=>({id,nation:'GB',location:'plymouth',shipType:'transport',hp:65,route:[],arriveAt:0,...extra});
const itinerary=(q)=>[...q.seaRoute('plymouth','london'),...q.seaRoute('london','amsterdam')];
test('initial naval itinerary visits requested intermediate ports before final destination and preserves cargo',()=>{
 const f=fixture(),q=f.q,g=active(f);g.wars=[];g.alliances=[];g.treaties=[];g.fleets={a:ship('a',{cargo:{id:'cargo',nation:'GB',unitType:'infantry',unitLevel:1,troops:8,morale:100}})};
 const a=g.fleets.a,expected=itinerary(q);assert.ok(expected.length);q.order(gb,{action:'sail',fleet:'a',destination:'amsterdam',waypoints:['london']});assert.deepEqual(Array.from(a.route),expected);assert.equal(a.cargo.troops,8);const ports=[];for(let i=0;i<48&&a.route.length;i++){f.setClock(a.arriveAt);q.step(f.now());ports.push(a.location);}assert.deepEqual(ports,expected);assert.equal(a.location,'amsterdam');assert.equal(a.cargo.troops,8);assert.equal(a.hp,65);assert.equal(g.wars.length,0);
});
test('initial grouped and escorted voyages share timing and route without merging hull or cargo',()=>{
 for(const action of ['fleet_group_sail','escort_sail']){const f=fixture(),q=f.q,g=active(f);g.wars=[];g.fleets={a:ship('a',{cargo:{troops:8},...(action==='fleet_group_sail'?{fleetGroup:'g'}:{})}),b:ship('b',{shipType:'frigate',hp:90,...(action==='fleet_group_sail'?{fleetGroup:'g'}:{detachedAtPort:'plymouth'})})};q.order(gb,{action,fleet:'a',escort:'b',destination:'amsterdam',waypoints:['london']});for(const u of Object.values(g.fleets))assert.deepEqual(Array.from(u.route),itinerary(q));assert.equal(g.fleets.a.arriveAt,g.fleets.b.arriveAt);assert.equal(g.fleets.a.convoySpeed,g.fleets.b.convoySpeed);assert.equal(g.fleets.a.cargo.troops,8);assert.equal(g.fleets.b.hp,90);assert.equal(g.wars.length,0);}
});
test('bad port, duplicate leg, non-list, excessive stops and foreign fleet reject atomically',()=>{
 const f=fixture(),q=f.q,g=active(f);g.fleets={a:ship('a')};const prior=JSON.stringify(g.fleets);for(const waypoints of ['london',['paris'],['plymouth'],['london','london'],Array(9).fill('london')]){assert.throws(()=>q.order(gb,{action:'sail',fleet:'a',destination:'amsterdam',waypoints}),/No maritime route/);assert.equal(JSON.stringify(g.fleets),prior);}assert.throws(()=>q.order(fr,{action:'sail',fleet:'a',destination:'amsterdam',waypoints:['london']}));assert.equal(JSON.stringify(g.fleets),prior);
});
test('existing simple sailing payload keeps its old route; a deliberate final return is possible',()=>{
 const f=fixture(),q=f.q,g=active(f);g.fleets={a:ship('a'),b:ship('b',{detachedAtPort:'plymouth'})};q.order(gb,{action:'sail',fleet:'a',destination:'london'});assert.deepEqual(Array.from(g.fleets.a.route),Array.from(q.seaRoute('plymouth','london')));q.order(gb,{action:'sail',fleet:'b',destination:'plymouth',waypoints:['london']});assert.deepEqual(Array.from(g.fleets.b.route),[...q.seaRoute('plymouth','london'),...q.seaRoute('london','plymouth')]);
});
test('client itinerary matches ordered port list, rejects duplicate/disconnected routes and caps legs',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../public/index.html'),'utf8');const plan=vm.runInNewContext(html.slice(html.indexOf('function plannedNavalCourse('),html.indexOf('function navalPreview('))+';plannedNavalCourse');const preview=(from,to)=>to==='noport'?null:{route:[from,to]};assert.deepEqual(normal(plan('a','d',['b','c'],preview)),{route:['a','b','c','d']});assert.equal(plan('a','b',['b'],preview),null);assert.equal(plan('a','noport',['b'],preview),null);assert.equal(plan('a','c',['b'],(f,t)=>({route:[f,...Array(24).fill('z'),t]})),null);assert.deepEqual(normal(plan('a','a',['b'],preview)),{route:['a','b','a']});
});
test('initial route patch strictly reverses to exact verified active-target runtime',()=>{
 const {preInitialNavalTarget,prior,current}=require('./initial-naval-target-compat.cjs'),hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');for(const name of ['public/index.html','server.js']){const s=fs.readFileSync(path.resolve(__dirname,'..',name));assert.equal(hash(require('./map-readability-compat.cjs').preMapReadability(s,name)),current[name]);assert.equal(hash(preInitialNavalTarget(s,name)),prior[name]);}
});
test('an exact saved day does not grant an extra daily economy tick on fractional wall-clock restart',()=>{
 const f=fixture(),q=f.q,g=active(f);g.elapsedDays=1;const treasury=JSON.stringify(g.treasury),resources=JSON.stringify(g.resources);f.setClock(f.now()+1);q.step(f.now());assert.ok(g.elapsedDays>1&&g.elapsedDays<2);assert.equal(JSON.stringify(g.treasury),treasury);assert.equal(JSON.stringify(g.resources),resources);g.elapsedDays=1.999;f.setClock(f.now()+2);q.step(f.now());assert.ok(g.elapsedDays>2);const paid=JSON.stringify(g.treasury),stock=JSON.stringify(g.resources);assert.notEqual(paid,treasury);assert.notEqual(stock,resources);f.setClock(f.now()+1);q.step(f.now());assert.equal(JSON.stringify(g.treasury),paid);assert.equal(JSON.stringify(g.resources),stock);
});
