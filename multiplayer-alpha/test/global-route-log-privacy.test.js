const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const entry=path.resolve(__dirname,'../server.js');
function loadServer(save){
 const source=fs.readFileSync(entry,'utf8').split('const server=http.createServer')[0];
 const ctx={require:createRequire(entry),__dirname:path.dirname(entry),process:{env:{SAVE_FILE:save,DAY_SEC:'86400',AI_ENABLED:'0'}},console,Date,Map,Set};
 vm.createContext(ctx);vm.runInContext(source+'\nthis.audit={fresh,stateView,order,step,save,event,BYID,getGame:()=>game,setGame:g=>{game=g}};',ctx);return ctx.audit;
}
function fixture(t){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-route-log-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const save=path.join(tmp,'campaign.json'),api=loadServer(save),g=api.fresh();
 g.players={alpha:{nation:'GB',name:'Audit A'},beta:{nation:'FR',name:'Audit B'},gamma:{nation:'PT',name:'Audit C'}};
 g.wars=[['GB','FR']];g.alliances=[['GB','PT']];api.setGame(g);
 const army=g.armies.GB_1,dest=api.BYID.get(army.location).neighbors.find(id=>g.provinces[id].controller==='GB');
 assert.ok(dest);return {api,g,army,dest,name:api.BYID.get(dest).name,save};
}
test('actual issued march destination and timing never appear in hostile or anonymous event history',t=>{
 const {api,g,army,dest,name}=fixture(t);api.order(g.players.alpha,{action:'march',army:army.id,destination:dest});
 assert.ok(army.route.includes(dest));
 const hasPrivateCourse=state=>state.log.some(e=>e.message.includes('issued a march to '+name));
 assert.ok(hasPrivateCourse(api.stateView('alpha')),'owner sees issued movement');
 assert.ok(hasPrivateCourse(api.stateView('gamma')),'formal ally may know issued movement');
 assert.ok(!hasPrivateCourse(api.stateView('beta')),'hostile event feed must not disclose destination or ETA');
 assert.ok(!hasPrivateCourse(api.stateView('')),'anonymous event feed must not disclose destination or ETA');
});
test('actual halt destination not disclosed to enemy or anonymous feed',t=>{
 const {api,g,army,dest,name}=fixture(t);api.order(g.players.alpha,{action:'march',army:army.id,destination:dest});
 api.order(g.players.alpha,{action:'halt',army:army.id});
 const hasPrivateCourse=state=>state.log.some(e=>e.message.includes('ordered an army to halt at '+name));
 assert.ok(hasPrivateCourse(api.stateView('alpha')));
 assert.ok(!hasPrivateCourse(api.stateView('beta')),'hostile event history must not disclose halt waypoint');
 assert.ok(!hasPrivateCourse(api.stateView('')),'anonymous event history must not disclose halt waypoint');
});
test('actual arrival is retained for owner and ally, national report and post-save reload but not hostile or anonymous event feed',t=>{
 const {api,g,army,dest,name,save}=fixture(t);
 api.order(g.players.alpha,{action:'march',army:army.id,destination:dest});
 api.step(army.arriveAt+1);assert.equal(army.location,dest);
 const match=e=>e.message.includes('army arrived at '+name);
 const own=api.stateView('alpha');assert.ok(own.log.some(match));assert.ok(own.nationalReport.events.some(match));
 assert.ok(api.stateView('gamma').log.some(match));
 assert.ok(!api.stateView('beta').log.some(match));assert.ok(!api.stateView('').log.some(match));
 api.save();const loaded=loadServer(save);
 assert.ok(loaded.stateView('alpha').log.some(match));assert.ok(loaded.stateView('gamma').log.some(match));assert.ok(!loaded.stateView('beta').log.some(match));assert.ok(!loaded.stateView('').log.some(match));
});
test('legacy unscoped route logs are filtered after actual save/reload; formal coalition/ally only',t=>{
 const {api,g,army,dest,name,save}=fixture(t);
 api.order(g.players.alpha,{action:'march',army:army.id,destination:dest});
 api.order(g.players.alpha,{action:'halt',army:army.id});
 for(const e of g.log)delete e.courseNation; // represents pre-patch save records
 g.log.unshift({message:'Great Britain fleet arrived near Plymouth.',report:'arrival',nations:['GB'],at:Date.now()});
 g.log.unshift({message:'Great Britain army arrived at London.',report:'arrival',at:Date.now()});
 api.save();const loaded=loadServer(save);
 const sensitive=e=>/issued a march to|ordered an army to halt at|fleet arrived near|army arrived at/.test(e.message);
 assert.ok(loaded.stateView('alpha').log.some(sensitive));assert.ok(loaded.stateView('gamma').log.some(sensitive));
 assert.ok(!loaded.stateView('beta').log.some(sensitive));assert.ok(!loaded.stateView('').log.some(sensitive));
 const restored=loaded.getGame();restored.alliances=[];
 assert.ok(!loaded.stateView('gamma').log.some(sensitive),'no disclosure to formerly allied nation');
 restored.coalitions=[{id:'audit',name:'Audit',members:['GB','PT']}];
 assert.ok(loaded.stateView('gamma').log.some(sensitive),'explicit coalition shares course');
 restored.alliances=[['GB','FR']];restored.coalitions=[{id:'stale',name:'Stale',members:['GB','FR']}];
 const hostile=loaded.stateView('beta');assert.ok(!hostile.log.some(sensitive),'actual war overrides stale saved alliance and coalition');assert.ok(!hostile.armies.GB_1,'stale hostile alliance and coalition must not grant sight');restored.armies.FR_1.location=restored.armies.GB_1.location;const local=loaded.stateView('beta');assert.ok(local.armies.GB_1,'actual current local sight still reveals moving formation');assert.equal(local.armies.GB_1.route.length,0);assert.equal(local.armies.GB_1.contact.endpoint,undefined);
});
test('public economy, war declarations and historical notices, plus participant battle notifications stay visible',t=>{
 const {api,g}=fixture(t);
 api.order(g.players.alpha,{action:'market_buy',resource:'iron',amount:1});
 api.order(g.players.alpha,{action:'declare_war',target:'ES'});
 api.event('HISTORICAL EVENT: A change of dynasty.');
 api.event('Battle begins near Nantes.',{military:true,province:'nantes',nations:['GB','FR'],art:'battle'});
 const enemy=api.stateView('beta').log,anon=api.stateView('').log;
 for(const l of [enemy,anon]){assert.ok(l.some(e=>e.message.includes('bought 1 iron')));assert.ok(l.some(e=>e.message.includes('War declared:')));assert.ok(l.some(e=>e.message.includes('HISTORICAL EVENT:')));}
 assert.ok(enemy.some(e=>e.message==='Battle begins near Nantes.'));assert.ok(!anon.some(e=>e.message==='Battle begins near Nantes.'));
});

test('actual fleet arrival is scoped to current course authorization',t=>{
 const {api,g}=fixture(t);g.fleets={GB_qa:{id:'GB_qa',nation:'GB',location:'plymouth',shipType:'transport',hp:65,route:[],arriveAt:0}};
 api.order(g.players.alpha,{action:'sail',fleet:'GB_qa',destination:'london'});
 const ship=g.fleets.GB_qa;assert.equal(ship.route.at(-1),'london');api.step(ship.arriveAt+1);assert.equal(ship.location,'london');
 const match=e=>e.message.includes('fleet arrived near London');
 assert.ok(api.stateView('alpha').log.some(match));assert.ok(api.stateView('gamma').log.some(match));
 assert.ok(!api.stateView('beta').log.some(match));assert.ok(!api.stateView('').log.some(match));
});
