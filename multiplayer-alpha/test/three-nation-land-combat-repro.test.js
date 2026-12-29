const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const entry=path.resolve(__dirname,'../server.js');
function fixture(){
 const source=fs.readFileSync(entry,'utf8').split('const server=http.createServer')[0];
 const ctx={require:createRequire(entry),__dirname:path.dirname(entry),process:{env:{SAVE_FILE:path.join(__dirname,'__absent_three_party_audit_fixture.json')}},console,Date,Map,Set};
 vm.createContext(ctx);vm.runInContext(source+'\nthis.audit={fresh,occupation,stateView,order,BYID,getGame:()=>game,setGame:g=>{game=g}};',ctx);
 const api=ctx.audit,g=api.fresh(),province='nantes',retreatTo=api.BYID.get(province).neighbors[0];
 g.players={alpha:{nation:'GB',name:'Audit A'},beta:{nation:'FR',name:'Audit B'},gamma:{nation:'ES',name:'Audit C'}};
 g.wars=[['GB','FR'],['GB','ES']];g.alliances=[['FR','ES']];
 const army=(id,nation,unitType='infantry')=>({id,nation,location:province,troops:40,morale:100,status:'stationed',route:[],arriveAt:0,departAt:0,unitType});
 g.armies={a:army('a','GB'),b:army('b','FR'),c:army('c','ES','artillery')};
 g.provinces[retreatTo].controller='ES';
 api.setGame(g);assert.equal(api.occupation(g.armies.a,province),null);
 assert.equal(g.armies.a.status,'engaged');assert.equal(g.armies.b.status,'engaged');assert.equal(g.armies.c.status,'engaged');
 return {api,g,province,retreatTo};
}
test('third actual engaged nation receives its own combat side and stats',()=>{
 const {api,province}=fixture();const battle=api.stateView('gamma').battles.find(b=>b.province===province);
 assert.ok(battle);assert.ok(battle.sides.some(s=>s.nation==='ES'&&s.troops===40),'third engaged Spain missing from reported sides');
});
test('third actual engaged nation can command its own formation',()=>{
 const {api,g,province}=fixture();assert.doesNotThrow(()=>api.order(g.players.gamma,{action:'battle_formation',province,formation:'line'}));
});
test('third actual engaged nation can choose auto artillery',()=>{
 const {api,g,province}=fixture();assert.doesNotThrow(()=>api.order(g.players.gamma,{action:'battle_auto_artillery',province,enabled:true}));
});
test('third actual engaged nation can use its own artillery',()=>{
 const {api,g,province}=fixture();assert.doesNotThrow(()=>api.order(g.players.gamma,{action:'battle_bombard',province,army:'c'}));
});
test('third nation retreats only own formation while opponents still fight',()=>{
 const {api,g,province,retreatTo}=fixture(),end=g.battles[province].endsDay;
 api.order(g.players.gamma,{action:'retreat_battle',province});
 assert.equal(g.armies.c.status,'routed');assert.equal(g.armies.c.location,retreatTo);
 assert.equal(g.armies.a.status,'engaged');assert.equal(g.armies.b.status,'engaged');
 assert.equal(g.battles[province].endsDay,end,'retreat must not shorten ongoing fight between other engaged nations');
});
