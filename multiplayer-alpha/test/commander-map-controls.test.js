'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
assert.ok(end>0);
function fixture(code){const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'0',DAY_SEC:'86400',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-commander-map.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};vm.createContext(ctx);vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;lastTick=Date.now();
 game.players={qa:{nation:'GB',name:'QA'}};game.wars=[];game.alliances=[];game.treaties=[];
 const user=game.players.qa,l=game.commanders.rodney;
 for(const a of Object.values(game.armies))if(a.commander===l.id)delete a.commander;
 Object.assign(l,{status:'available',army:null,location:'london'});delete l.travel;
 for(const id of Object.keys(game.armies))if(game.armies[id].nation==='GB')delete game.armies[id];
 const unit=(id,location,troops,extra={})=>game.armies[id]={id,nation:'GB',location,troops,morale:100,unitType:'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null,...extra};
 const go=(action,more={})=>order(user,{action,commander:l.id,...more});const advance=()=>{const when=l.travel.arriveAt;step(when);};
 `+code,ctx,{filename:file});}
test('Selecting local commander attaches once to largest eligible stationary friendly formation, never replaces a commander or consumes resources',()=>fixture(`
 const first=unit('a','london',12),best=unit('b','london',28),commanded=unit('c','london',80,{commander:'reserved'}),engaged=unit('d','london',99,{status:'engaged'}),transfer=unit('e','london',90,{transferUntil:Date.now()+100000});const remote=unit('f','oxford',100);const cash=game.treasury.GB,stockBefore=JSON.stringify(stock('GB')),n=Object.keys(game.armies).length;
 game.commanders.reserved={id:'reserved',name:'Existing officer',nation:'GB',status:'assigned',army:commanded.id,location:'london'};
 assert.throws(()=>order({nation:'FR'},{action:'commander_attach_local',commander:l.id,province:'london'}),/your available commander/);assert.throws(()=>go('commander_attach_local',{province:'oxford'}),/safe controlled province/);
 assert.throws(()=>go('commander_attach_local',{province:'london',army:commanded.id}),/cannot receive/);go('commander_attach_local',{province:'london'});
 assert.equal(l.army,best.id);assert.equal(best.commander,l.id);assert.equal(commanded.commander,'reserved');assert.equal(l.status,'assigned');assert.ok(!first.commander&&!engaged.commander&&!transfer.commander&&!remote.commander);
 assert.equal(cash,game.treasury.GB);assert.equal(stockBefore,JSON.stringify(stock('GB')));assert.equal(Object.keys(game.armies).length,n);assert.throws(()=>go('commander_attach_local',{province:'london'}),/your available commander/);
`));
test('Explicitly chosen eligible formation attaches instead of the largest; empty province leaves commander independent',()=>fixture(`
 const smallest=unit('a','london',12),large=unit('b','london',60);go('commander_attach_local',{province:'london',army:smallest.id});assert.equal(l.army,smallest.id);assert.ok(!large.commander);
 go('commander_detach');delete game.armies.a;delete game.armies.b;go('commander_attach_local',{province:'london'});assert.equal(l.status,'available');assert.equal(l.army,null);assert.equal(l.location,'london');
`));
test('Standalone commander travels over actual connected province route and joins only a free army on arrival',()=>fixture(`
 const a=unit('london_troops','london',24),b=unit('oxford_troops','oxford',18),c=unit('oxford_commanded','oxford',80,{commander:'reserved'});
 game.commanders.reserved={id:'reserved',name:'Existing officer',nation:'GB',status:'assigned',army:c.id,location:'oxford'};
 go('commander_move',{destination:'oxford',attachOnArrival:true});assert.equal(l.location,'london');assert.equal(l.army,null);assert.equal(l.travel.route.at(-1),'oxford');assert.ok(l.travel.arriveAt>l.travel.departAt);
 advance();assert.equal(l.location,'oxford');assert.equal(l.army,b.id);assert.equal(b.commander,l.id);assert.ok(!l.travel&&!a.commander);assert.equal(c.commander,'reserved');assert.equal(a.troops,24);assert.equal(b.troops,18);
`));
test('Empty destination keeps leader independent; explicit independent move detaches only after lawful destination accepted',()=>fixture(`
 const a=unit('host','london',24);go('commander_attach_local',{province:'london'});assert.equal(l.army,a.id);
 game.provinces.oxford.controller='FR';assert.throws(()=>go('commander_move',{destination:'oxford',attachOnArrival:true}),/reachable safe province/);assert.equal(l.army,a.id);assert.equal(a.commander,l.id);assert.ok(!l.travel);
 game.provinces.oxford.controller='GB';go('commander_move',{destination:'oxford',attachOnArrival:true});assert.equal(l.army,null);assert.ok(!a.commander);advance();assert.equal(l.location,'oxford');assert.ok(!l.travel&&!l.army);assert.equal(l.status,'available');assert.equal(a.troops,24);
`));
test('Commander redirect and halt preserve the current leg; arrival does not teleport or declare war',()=>fixture(`
 go('commander_move',{destination:'manchester',attachOnArrival:true});const next=l.travel.route[0],arrival=l.travel.arriveAt;
 go('commander_redirect',{destination:'bristol',attachOnArrival:true});assert.equal(l.travel.route[0],next);assert.equal(l.travel.arriveAt,arrival);assert.equal(l.travel.route.at(-1),'bristol');assert.equal(l.location,'london');
 go('commander_stop',{attachOnArrival:true});assert.deepEqual(l.travel.route,[next]);assert.equal(l.location,'london');assert.equal(l.travel.arriveAt,arrival);advance();assert.equal(l.location,next);assert.ok(!l.army&&!l.travel);assert.equal(game.wars.length,0);
`));
test('Previously permitted destination becoming hostile halts rather than invading or automatically attaching',()=>fixture(`
 go('commander_move',{destination:'oxford',attachOnArrival:true});game.provinces.oxford.controller='FR';game.wars=[['GB','FR']];advance();assert.equal(l.location,'london');assert.ok(!l.travel&&!l.army);
 game.provinces.oxford.controller='FR';game.wars=[];game.alliances=[['GB','FR']];assert.throws(()=>go('commander_move',{destination:'oxford'}),/reachable safe province/);
 game.treaties=[{from:'GB',to:'FR',type:'passage'}];go('commander_move',{destination:'oxford',attachOnArrival:true});advance();assert.equal(l.location,'oxford');assert.equal(l.status,'available');assert.ok(!l.army);
`));
test('Starting commander migration preserves a saved detached or travelling opening leader, but a new campaign still assigns its starting army',()=>fixture(`
 const a=unit('host','london',40);ensureStartingCommanders();assert.equal(l.status,'available');assert.equal(l.army,null);assert.ok(!a.commander,'boot must not silently assign saved leader');
 go('commander_move',{destination:'oxford',attachOnArrival:true});const expected=JSON.stringify(l.travel);ensureStartingCommanders();assert.equal(JSON.stringify(l.travel),expected);assert.equal(l.status,'available');assert.equal(l.army,null);assert.ok(!a.commander);
 game=fresh();ensureStartingCommanders();assert.equal(game.commanders.rodney.status,'assigned');assert.equal(game.commanders.rodney.army,'GB_1');assert.equal(game.armies.GB_1.commander,'rodney');
`));
test('Commander map deck uses direct territory selection, explicit destination confirmation and no destination selectors in roster',()=>{
 const html=fs.readFileSync(path.join(root,'public/index.html'),'utf8'),manager=html.slice(html.indexOf('function openCommanderManager('),html.indexOf("$('navMilitary').onclick=openArmyManager;"));
 assert.ok(!manager.includes("document.createElement('select')"));assert.ok(manager.includes('Choose destination on map')&&manager.includes('Retreat commander only on map'));assert.ok(html.includes('renderProvinceCommanders(p,g,actions)'));assert.ok(html.includes('data-commander-destination'));assert.ok(html.includes('function commanderMapPlan('));
});
