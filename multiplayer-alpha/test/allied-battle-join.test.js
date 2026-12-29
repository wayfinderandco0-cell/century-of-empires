const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const entry=path.resolve(__dirname,'../server.js');
function loadServer(save){
 const source=fs.readFileSync(entry,'utf8').split('const server=http.createServer')[0];
 const ctx={require:createRequire(entry),__dirname:path.dirname(entry),process:{env:{SAVE_FILE:save,DAY_SEC:'86400',AI_ENABLED:'0'}},console,Date,Map,Set};
 vm.createContext(ctx);vm.runInContext(source+'\nthis.audit={fresh,occupation,stateView,order,step,save,stock,unitStats,formationBonus,terrainDefense,effectiveBuilding,BYID,getGame:()=>game,setGame:g=>{game=g}};',ctx);return ctx.audit;
}
function fixture(t,{war=true,ally=true,defense=false}={}){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-allied-join-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));const save=path.join(tmp,'campaign.json'),api=loadServer(save),g=api.fresh(),province='paris';
 g.players={alpha:{nation:'GB',name:'A'},beta:{nation:'FR',name:'B'},gamma:{nation:'ES',name:'C'},delta:{nation:'PT',name:'D'}};
 g.wars=[['GB','FR'],...(war?[defense?['GB','ES']:['FR','ES']]:[])];g.alliances=ally?[defense?['FR','ES']:['GB','ES']]:[];g.treaties=defense?[{type:'passage',from:'FR',to:'ES'}]:[];
 const army=(id,nation,location,unitType='infantry')=>({id,nation,location,troops:40,morale:100,status:'stationed',route:[],arriveAt:0,departAt:0,unitType});
 g.provinces.orleans.controller='GB';g.provinces.paris.controller='FR';g.provinces.lille.controller='FR';g.provinces.dijon.controller='ES';
 g.armies={a:army('a','GB',province),b:army('b','FR',province),c:army('c','ES','dijon','artillery')};api.setGame(g);assert.equal(api.occupation(g.armies.a,province),null);
 return {api,g,province,save};
}
function join(api,g,province){api.order(g.players.gamma,{action:'join_allied_battle',army:'c',province});assert.equal(g.armies.c.status,'marching');assert.ok(g.armies.c.battleJoin);const a=api.stateView('alpha').armies.c;assert.ok(a);assert.equal(a.battleJoin,undefined);assert.equal(api.stateView('alpha').battles[0].joinId,undefined);api.step(g.armies.c.arriveAt+1);assert.equal(g.armies.c.status,'engaged');}
function tick(api,g,province){g.battles[province].nextRound=0;api.step(Date.now()+2);}
test('allied offensive reinforcement joins via real march and receives independent formation and paid artillery',t=>{
 const {api,g,province}=fixture(t);join(api,g,province);const b=api.stateView('gamma').battles[0];assert.equal(b.participants.find(x=>x.nation==='ES').role,'attacker');assert.deepEqual(Array.from(b.participants,x=>x.nation),['GB','ES','FR']);assert.equal(g.wars.length,2);
 assert.ok(!api.stateView('').battles.length);assert.equal(b.joinId,undefined);assert.equal(api.stateView('alpha').armies.c.battleJoin,undefined);assert.ok(!g.armies.c.battleJoin);
 api.order(g.players.gamma,{action:'battle_formation',province,formation:'column'});api.order(g.players.alpha,{action:'battle_formation',province,formation:'line'});assert.throws(()=>api.order(g.players.delta,{action:'battle_formation',province,formation:'line'}));
 const money=g.treasury.ES,iron=api.stock('ES').iron,troops=g.armies.a.troops,enemy=g.armies.b.troops;assert.throws(()=>api.order(g.players.gamma,{action:'battle_bombard',province,army:'c',targetNation:'GB'}));api.order(g.players.gamma,{action:'battle_bombard',province,army:'c'});assert.equal(g.treasury.ES,money-8);assert.equal(api.stock('ES').iron,iron-4);assert.equal(g.armies.a.troops,troops);assert.ok(g.armies.b.troops<enemy);
 tick(api,g,province);assert.equal(g.battles[province].activeFormations.ES,'column');assert.equal(g.battles[province].activeFormations.GB,'line');
});
test('allied primary attacker retreats while supporting nation continues, wins and persists',t=>{
 const {api,g,province,save}=fixture(t);join(api,g,province);const end=g.battles[province].endsDay;api.order(g.players.alpha,{action:'retreat_battle',province});assert.equal(g.armies.a.status,'routed');assert.equal(g.battles[province].attacker,'ES');assert.equal(g.battles[province].endsDay,end);assert.equal(g.armies.c.status,'engaged');api.save();
 const restored=loadServer(save),r=restored.getGame();assert.equal(restored.stateView('gamma').battles[0].participants.find(x=>x.nation==='ES').role,'attacker');restored.order(r.players.beta,{action:'retreat_battle',province});restored.step(Date.now()+1);assert.equal(r.battles[province],undefined);assert.equal(r.provinces.paris.controller,'ES');assert.equal(r.wars.length,2);
});
test('neutral ally cannot join until a separate lawful war is declared',t=>{
 const {api,g,province}=fixture(t,{war:false});assert.throws(()=>api.order(g.players.gamma,{action:'join_allied_battle',army:'c',province}));assert.equal(g.wars.length,1);assert.equal(g.armies.c.status,'stationed');g.wars.push(['FR','ES']);join(api,g,province);assert.equal(g.wars.length,2);
});
test('unallied co-attacker cannot use the join action or gain command',t=>{
 const {api,g,province}=fixture(t,{ally:false});assert.throws(()=>api.order(g.players.gamma,{action:'join_allied_battle',army:'c',province}));assert.throws(()=>api.order(g.players.gamma,{action:'battle_formation',province,formation:'line'}));assert.equal(g.armies.c.status,'stationed');
});
test('alliance revoked before arrival cancels saved movement without new war',t=>{
 const {api,g,province,save}=fixture(t);api.order(g.players.gamma,{action:'join_allied_battle',army:'c',province});assert.ok(g.armies.c.battleJoin);api.save();const restored=loadServer(save),r=restored.getGame();assert.ok(r.armies.c.battleJoin);r.alliances=[];restored.step(r.armies.c.arriveAt+1);assert.equal(r.armies.c.location,'dijon');assert.equal(r.armies.c.status,'stationed');assert.equal(r.wars.length,2);assert.equal(r.armies.c.battleJoin,undefined);
});
test('allied defense joins the real battle under an existing passage treaty',t=>{
 const {api,g,province}=fixture(t,{defense:true});join(api,g,province);assert.equal(api.stateView('gamma').battles[0].participants.find(x=>x.nation==='ES').role,'defender');assert.equal(g.wars.length,2);
});
test('battle ending before reinforcement arrival safely cancels the specific join order',t=>{
 const {api,g,province}=fixture(t);api.order(g.players.gamma,{action:'join_allied_battle',army:'c',province});api.order(g.players.beta,{action:'retreat_battle',province});api.step(g.armies.c.arriveAt+1);assert.equal(g.provinces.paris.controller,'GB');assert.equal(g.armies.c.location,'dijon');assert.equal(g.armies.c.status,'stationed');assert.equal(g.wars.length,2);
});

test('allied runtime delta reverses exactly to both prior #181 Git source blobs',()=>{const crypto=require('node:crypto'),blob=b=>crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');const {preAlliedServer,preAlliedHtml}=require('./allied-battle-compat.cjs');assert.equal(blob(preAlliedServer(fs.readFileSync(entry))),'780feb19f629386bc2980fa5ba9b94e724ef7b44');assert.equal(blob(preAlliedHtml(fs.readFileSync(path.join(__dirname,'../public/index.html')))),'53e253c5ca444cfc8d82f7f39753e6b2bd08a11f');});
test('an attacking ally whose alliance ends after contact withdraws only its troops',t=>{const {api,g,province}=fixture(t);join(api,g,province);g.alliances=[];api.step(Date.now()+2);assert.equal(g.armies.c.status,'routed');assert.equal(g.armies.c.location,'dijon');assert.equal(g.armies.a.status,'engaged');assert.equal(g.armies.b.status,'engaged');assert.equal(g.wars.length,2);});
test('a neutral third party taking the host mid-battle cannot trigger a new declaration or occupation',t=>{const {api,g,province}=fixture(t);join(api,g,province);g.provinces[province].controller='PT';g.battles[province].endsDay=g.elapsedDays;api.step(Date.now()+2);assert.equal(g.battles[province],undefined);assert.equal(g.provinces[province].controller,'PT');assert.equal(g.wars.length,2);});
test('nation allied to an actual supporting attacker may join the same compatible side without being allied to the primary',t=>{const {api,g,province}=fixture(t);join(api,g,province);g.wars.push(['PT','FR']);g.alliances.push(['ES','PT']);g.provinces.lille.controller='PT';g.armies.d={id:'d',nation:'PT',location:'lille',troops:40,morale:100,status:'stationed',route:[],arriveAt:0,departAt:0,unitType:'infantry'};api.order(g.players.delta,{action:'join_allied_battle',army:'d',province});api.step(g.armies.d.arriveAt+1);assert.equal(g.armies.d.status,'engaged');assert.equal(api.stateView('delta').battles[0].participants.find(x=>x.nation==='PT').role,'attacker');assert.equal(g.wars.length,3);});
