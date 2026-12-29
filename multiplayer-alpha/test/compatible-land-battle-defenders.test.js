const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const entry=path.resolve(__dirname,'../server.js');
function loadServer(save){
 const source=fs.readFileSync(entry,'utf8').split('const server=http.createServer')[0];
 const ctx={require:createRequire(entry),__dirname:path.dirname(entry),process:{env:{SAVE_FILE:save,DAY_SEC:'86400',AI_ENABLED:'0'}},console,Date,Map,Set};
 vm.createContext(ctx);vm.runInContext(source+'\nthis.audit={fresh,occupation,stateView,order,step,save,stock,unitStats,formationBonus,terrainDefense,effectiveBuilding,BYID,getGame:()=>game,setGame:g=>{game=g}};',ctx);return ctx.audit;
}
function fixture(t,{multi=true,incompatible=false}={}){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-multi-battle-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const save=path.join(tmp,'campaign.json'),api=loadServer(save),g=api.fresh(),province='nantes',[retreatTo,frRetreat]=api.BYID.get(province).neighbors;
 assert.ok(retreatTo&&frRetreat);g.players={alpha:{nation:'GB',name:'Audit A'},beta:{nation:'FR',name:'Audit B'},gamma:{nation:'ES',name:'Audit C'},delta:{nation:'PT',name:'Audit D'}};
 g.wars=[['GB','FR'],['GB','ES'],...(incompatible?[['FR','ES']]:[])];g.alliances=incompatible?[]:[['FR','ES']];
 const army=(id,nation,unitType='infantry',location=province)=>({id,nation,location,troops:40,morale:100,status:'stationed',route:[],arriveAt:0,departAt:0,unitType});
 g.armies={a:army('a','GB'),b:army('b','FR'),...(multi?{c:army('c','ES','artillery')}:{})};
 g.provinces[retreatTo].controller='ES';g.provinces[frRetreat].controller='FR';
 api.setGame(g);assert.equal(api.occupation(g.armies.a,province),null);
 assert.equal(g.armies.a.status,'engaged');assert.equal(g.armies.b.status,'engaged');if(multi)assert.equal(g.armies.c.status,'engaged');
 return {api,g,province,retreatTo,frRetreat,army,save};
}
function tickRound(api,g,province){const b=g.battles[province],rounds=b.rounds||0;b.nextRound=0;api.step(Date.now()+2);assert.equal(g.battles[province].rounds,rounds+1);}
test('compatible third actual engaged nation receives its own side, stats, roles and participant report',t=>{
 const {api,g,province}=fixture(t);const own=api.stateView('gamma'),battle=own.battles.find(b=>b.province===province);
 assert.ok(battle);assert.ok(battle.sides.some(s=>s.nation==='ES'&&s.troops===40));assert.equal(battle.participants.find(s=>s.nation==='ES').role,'defender');
 assert.ok(own.log.some(e=>e.message.includes('Battle begins near Nantes')&&e.nations.includes('ES')));
 assert.ok(own.nationalReport.events.some(e=>e.message.includes('Battle begins near Nantes')));
 assert.deepEqual(Array.from(battle.participants,s=>s.nation),['GB','FR','ES']);
 assert.ok(!api.stateView('').battles.length);
});
test('third nation commands only its own formation and auto-artillery; explicit commands affect actual next round',t=>{
 const {api,g,province}=fixture(t);api.order(g.players.gamma,{action:'battle_formation',province,formation:'line'});api.order(g.players.beta,{action:'battle_formation',province,formation:'square'});
 api.order(g.players.gamma,{action:'battle_auto_artillery',province,enabled:true});
 assert.equal(g.battles[province].formations.ES,'line');assert.equal(g.battles[province].formations.FR,'square');assert.equal(g.battles[province].autoArtillery.ES,true);assert.equal(g.battles[province].autoArtillery.FR,undefined);
 assert.throws(()=>api.order(g.players.delta,{action:'battle_formation',province,formation:'line'}));
 const money=g.treasury.ES,iron=api.stock('ES').iron;tickRound(api,g,province);
 assert.equal(g.battles[province].activeFormations.ES,'line');assert.equal(g.battles[province].activeFormations.FR,'square');
 assert.equal(g.treasury.ES,money-8);assert.equal(api.stock('ES').iron,iron-4);
});
test('third participant manual artillery spends real own resources and hits only an actual hostile participant',t=>{
 const {api,g,province}=fixture(t),money=g.treasury.ES,iron=api.stock('ES').iron,frTroops=g.armies.b.troops,frMorale=g.armies.b.morale,gbTroops=g.armies.a.troops;
 assert.throws(()=>api.order(g.players.gamma,{action:'battle_bombard',province,army:'c',targetNation:'FR'}));assert.equal(g.treasury.ES,money);assert.equal(api.stock('ES').iron,iron);
 assert.throws(()=>api.order(g.players.beta,{action:'battle_bombard',province,army:'c'}));
 api.order(g.players.gamma,{action:'battle_bombard',province,army:'c'});
 assert.equal(g.treasury.ES,money-8);assert.equal(api.stock('ES').iron,iron-4);assert.ok(g.armies.a.troops<gbTroops);assert.equal(g.armies.b.troops,frTroops);assert.equal(g.armies.b.morale,frMorale);
});
test('third defender retreats only own formation while primary opposing sides continue actual combat',t=>{
 const {api,g,province,retreatTo}=fixture(t),end=g.battles[province].endsDay;api.order(g.players.gamma,{action:'retreat_battle',province});
 assert.equal(g.armies.c.status,'routed');assert.equal(g.armies.c.location,retreatTo);assert.equal(g.armies.a.status,'engaged');assert.equal(g.armies.b.status,'engaged');assert.equal(g.battles[province].endsDay,end);
 tickRound(api,g,province);assert.deepEqual(Array.from(api.stateView('alpha').battles[0].participants,p=>p.nation),['GB','FR']);
});
test('primary defender retreats only its troops and compatible surviving defender continues actual combat and controls',t=>{
 const {api,g,province,frRetreat}=fixture(t),end=g.battles[province].endsDay;api.order(g.players.beta,{action:'retreat_battle',province});
 assert.equal(g.armies.b.status,'routed');assert.equal(g.armies.b.location,frRetreat);assert.equal(g.armies.a.status,'engaged');assert.equal(g.armies.c.status,'engaged');
 assert.equal(g.battles[province].endsDay,end);assert.equal(g.battles[province].defender,'ES');
 api.order(g.players.gamma,{action:'battle_formation',province,formation:'square'});tickRound(api,g,province);assert.equal(g.battles[province].activeFormations.ES,'square');
 assert.deepEqual(Array.from(api.stateView('gamma').battles[0].participants,p=>p.nation),['GB','ES']);assert.equal(g.wars.length,2);
});
test('lawful reinforcement by compatible allied co-defender joins ongoing real battle without new war',t=>{
 const {api,g,province,retreatTo,army}=fixture(t,{multi:false});
 g.treaties=[{type:'passage',from:'FR',to:'ES'}];g.armies.c=army('c','ES','infantry',retreatTo);
 api.order(g.players.gamma,{action:'march',army:'c',destination:province});
 assert.ok(g.armies.c.route.includes(province));api.step(g.armies.c.arriveAt+1);
 assert.equal(g.armies.c.location,province);assert.equal(g.armies.c.status,'engaged');assert.ok(api.stateView('gamma').battles[0].sides.some(s=>s.nation==='ES'));assert.equal(g.wars.length,2);
});
test('legacy battle reconstructed from actual engaged units across real save/reload',t=>{
 const {api,g,save,province}=fixture(t);api.save();const loaded=loadServer(save),restored=loaded.getGame();
 assert.ok(loaded.stateView('gamma').battles[0].sides.some(s=>s.nation==='ES'));
 loaded.order(restored.players.gamma,{action:'battle_formation',province,formation:'defensive'});assert.equal(restored.battles[province].formations.ES,'defensive');
});
test('mutually hostile defender factions are not silently assigned compatible multi-country control',t=>{
 const {api,g,province}=fixture(t,{incompatible:true});const battle=api.stateView('gamma').battles[0];assert.equal(battle.multiPartyUnsupported,true);
 assert.deepEqual(Array.from(battle.participants,s=>s.nation),['GB','FR']);assert.throws(()=>api.order(g.players.gamma,{action:'battle_formation',province,formation:'line'}));
});
test('primary defender peace does not create unauthorized renewed war through neutral host',t=>{
 const {api,g,province}=fixture(t);g.wars=[['GB','ES']];api.step(Date.now()+2);
 assert.equal(g.battles[province],undefined);assert.ok(!g.wars.some(w=>w.includes('GB')&&w.includes('FR')));
});
test('ordinary two-country round retains exact prior formula and ordinary retreat ends engagement',t=>{
 const {api,g,province}=fixture(t,{multi:false}),a=g.armies.a,b=g.armies.b;
 api.order(g.players.alpha,{action:'battle_formation',province,formation:'column'});api.order(g.players.beta,{action:'battle_formation',province,formation:'defensive'});
 const ap=a.troops*a.morale/100*api.unitStats(a).attack*api.formationBonus(a,'offense')*1.08;
 const dp=b.troops*b.morale/100*api.unitStats(b).defense*api.formationBonus(b,'defense')*1.12*api.terrainDefense(province)*(1+.15*api.effectiveBuilding(g.provinces[province],'fort'));
 const expectedA=a.troops-Math.min(a.troops-1,Math.round(dp*.035)),expectedB=b.troops-Math.min(b.troops-1,Math.round(ap*.035));
 tickRound(api,g,province);assert.equal(a.troops,expectedA);assert.equal(b.troops,expectedB);
 api.order(g.players.beta,{action:'retreat_battle',province});assert.equal(g.battles[province].endsDay,g.elapsedDays);
});
