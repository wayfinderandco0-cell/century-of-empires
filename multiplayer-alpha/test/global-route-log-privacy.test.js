const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const entry=path.resolve(__dirname,'../server.js');
function fixture(){
 const source=fs.readFileSync(entry,'utf8').split('const server=http.createServer')[0];
 const ctx={require:createRequire(entry),__dirname:path.dirname(entry),process:{env:{SAVE_FILE:path.join(__dirname,'__absent_route_log_audit_fixture.json')}},console,Date,Map,Set};
 vm.createContext(ctx);vm.runInContext(source+'\nthis.audit={fresh,stateView,order,BYID,getGame:()=>game,setGame:g=>{game=g}};',ctx);
 const api=ctx.audit,g=api.fresh();g.players={alpha:{nation:'GB',name:'Audit A'},beta:{nation:'FR',name:'Audit B'},gamma:{nation:'PT',name:'Audit C'}};
 g.wars=[['GB','FR']];g.alliances=[['GB','PT']];api.setGame(g);
 const army=g.armies.GB_1,dest=api.BYID.get(army.location).neighbors.find(id=>g.provinces[id].controller==='GB');
 assert.ok(dest);return {api,g,army,dest,name:api.BYID.get(dest).name};
}
test('actual issued march destination and timing never appear in hostile or anonymous event history',()=>{
 const {api,g,army,dest,name}=fixture();api.order(g.players.alpha,{action:'march',army:army.id,destination:dest});
 assert.ok(army.route.includes(dest));
 const hasPrivateCourse=state=>state.log.some(e=>e.message.includes('issued a march to '+name));
 assert.ok(hasPrivateCourse(api.stateView('alpha')),'owner sees issued movement');
 assert.ok(hasPrivateCourse(api.stateView('gamma')),'formal ally may know issued movement');
 assert.ok(!hasPrivateCourse(api.stateView('beta')),'hostile event feed must not disclose destination or ETA');
 assert.ok(!hasPrivateCourse(api.stateView('')),'anonymous event feed must not disclose destination or ETA');
});
test('actual halt destination not disclosed to enemy or anonymous feed',()=>{
 const {api,g,army,dest,name}=fixture();api.order(g.players.alpha,{action:'march',army:army.id,destination:dest});
 api.order(g.players.alpha,{action:'halt',army:army.id});
 const hasPrivateCourse=state=>state.log.some(e=>e.message.includes('ordered an army to halt at '+name));
 assert.ok(hasPrivateCourse(api.stateView('alpha')));
 assert.ok(!hasPrivateCourse(api.stateView('beta')),'hostile event history must not disclose halt waypoint');
 assert.ok(!hasPrivateCourse(api.stateView('')),'anonymous event history must not disclose halt waypoint');
});
