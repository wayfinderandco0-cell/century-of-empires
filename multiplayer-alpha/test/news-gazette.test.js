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

test('completed public agreements and wars are retained independently of private routine events and restart',t=>{
 const {api,g,army,dest,save}=fixture(t);
 api.order(g.players.alpha,{action:'treaty_offer',target:'PT',type:'trade'});
 assert.ok(!api.stateView('beta').gazette.some(e=>/trade agreement/.test(e.message)));
 api.order(g.players.gamma,{action:'treaty_accept',target:'GB',type:'trade'});
 api.order(g.players.alpha,{action:'declare_war',target:'ES'});
 api.order(g.players.alpha,{action:'march',army:army.id,destination:dest});
 api.event('Great Britain victorious near Nantes: attacker losses 12, defender losses 8.',{military:true,province:'nantes',nations:['GB','FR'],art:'battle',route:['PRIVATE_DEST']});
 api.event('Great Britain ship sunk with 42 embarked troops.',{report:'battle',nations:['GB','FR'],cargo:{troops:42}});
 api.event('Great Britain march halted at London before SECRET: no new war declared.',{courseNation:'GB',military:true});
 api.event('Great Britain repelled at Nantes: attacker losses 1, defender losses 1.',{military:true,province:'nantes',nations:['GB','FR']});
 for(let i=0;i<55;i++)api.event('Routine market purchase '+i);
 const own=api.stateView('alpha'),enemy=api.stateView('beta'),anon=api.stateView('');
 assert.equal(JSON.stringify(own.gazette),JSON.stringify(enemy.gazette));assert.equal(JSON.stringify(anon.gazette),JSON.stringify(enemy.gazette));
 const messages=JSON.stringify(enemy.gazette);
 for(const m of ['accepted a trade agreement','War declared:','won a major land battle','lost a ship in naval combat'])assert.ok(messages.includes(m),m);
 for(const m of ['PRIVATE_DEST','embarked troops','SECRET','Nantes','repelled','Routine market','issued a march'])assert.ok(!messages.includes(m),m);
 assert.ok(!own.log.some(e=>e.message.includes('War declared:')));
 api.save();const loaded=loadServer(save);assert.equal(JSON.stringify(loaded.stateView('beta').gazette),messages);
});
test('old save migration is safe and idempotent; historical death and later commander availability come from engine lifecycle',t=>{
 const {api,g,save}=fixture(t);
 g.log=[{at:1,message:'War declared: Great Britain and France.'},{at:2,message:'Great Britain issued a march to SECRET.'},{at:3,message:'Great Britain march halted at London before SECRET: no new war declared.'}];
 delete g.gazette;const first=api.stateView('beta').gazette;assert.equal(first.length,1);assert.match(first[0].message,/War declared/);
 const day=d=>(Date.parse(d)-Date.parse('1780-01-01'))/86400000;
 g.elapsedDays=day('1780-11-29');api.announceGazetteRosterDeaths('1780-11-29');
 g.elapsedDays=day('1783-01-01');api.reconcileCommanders();
 const news=api.stateView('beta').gazette;
 assert.ok(news.some(e=>e.message.includes('Maria Theresa died on 29 November 1780')&&e.historical&&e.campaignDay===333));
 const before=JSON.stringify(news);
 api.announceGazetteRosterDeaths('1780-11-29');api.reconcileCommanders();
 assert.equal(JSON.stringify(api.stateView('beta').gazette),before);
 api.save();const loaded=loadServer(save);assert.equal(JSON.stringify(loaded.stateView('beta').gazette),before);
});
