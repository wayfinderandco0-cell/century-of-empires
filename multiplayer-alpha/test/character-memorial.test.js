const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const entry=path.resolve(__dirname,'../server.js');
function loadServer(save){
 const source=fs.readFileSync(entry,'utf8').split('const server=http.createServer')[0];
 const ctx={require:createRequire(entry),__dirname:path.dirname(entry),process:{env:{SAVE_FILE:save,DAY_SEC:'86400',AI_ENABLED:'0'}},console,Date,Map,Set};
 vm.createContext(ctx);vm.runInContext(source+'\nthis.audit={fresh,stateView,order,step,save,event,BYID,announceGazetteRosterDeaths,reconcileCommanders,getGame:()=>game,setGame:g=>{game=g}};',ctx);return ctx.audit;
}
function fixture(t){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-route-log-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const save=path.join(tmp,'campaign.json'),api=loadServer(save),g=api.fresh();
 g.players={alpha:{nation:'GB',name:'Audit A'},beta:{nation:'FR',name:'Audit B'},gamma:{nation:'PT',name:'Audit C'}};
 g.wars=[['GB','FR']];g.alliances=[['GB','PT']];api.setGame(g);
 const army=g.armies.GB_1,dest=api.BYID.get(army.location).neighbors.find(id=>g.provinces[id].controller==='GB');
 assert.ok(dest);return {api,g,army,dest,name:api.BYID.get(dest).name,save};
}


test('actual command loss is archived exactly once, no fabricated date/cause, achievements private and reload-safe',t=>{
 const {api,g,save}=fixture(t);
 g.commanders??={};const l=g.commanders.rodney={id:'rodney',name:'George Rodney',nation:'GB',specialty:'naval',bonus:.1,location:'london',army:'missing',status:'assigned',battleExperience:3,recordedCommands:2};
 api.reconcileCommanders();assert.equal(l.status,'killed');
 const m=api.stateView('alpha').characterMemorials.find(x=>x.id===l.id);assert.ok(m);assert.equal(m.death,'1780-01-01');assert.match(m.event,/Lost with assigned formation/);assert.equal(m.commands,2);assert.equal(m.completedBattles,3);
 assert.ok(api.stateView('beta').gazette.some(e=>e.message.includes('George Rodney was lost with their formation')));
 assert.equal(api.stateView('beta').characterMemorials.length,0);
 assert.throws(()=>api.order(g.players.alpha,{action:'commander_recruit',commander:l.id}),/unavailable/);
 api.reconcileCommanders();assert.equal(api.stateView('alpha').characterMemorials.filter(x=>x.id===l.id).length,1);
 api.save();const restored=loadServer(save);assert.equal(JSON.stringify(restored.stateView('alpha').characterMemorials),JSON.stringify(api.stateView('alpha').characterMemorials));
});
test('old deceased commander visible without invented death date or achievements',t=>{
 const {api,g}=fixture(t);g.commanders??={};g.commanders.rodney={id:'rodney',name:'George Rodney',nation:'GB',status:'deceased'};
 const m=api.stateView('alpha').characterMemorials.find(x=>x.id==='rodney');assert.equal(m.death,null);assert.equal(m.commands,null);assert.match(m.event,/older campaign/);
});
