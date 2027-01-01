'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
test('actual mixed group marches at one slowest effective pace, ETA matches and foreign view contains no private speed',()=>{
 const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
 const ctx={require:createRequire(file),__dirname:root,process:{env:{DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(root,'data','nonexistent-group-pace-test.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);
 vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 game.players.owner={nation:'PR',name:'Owner'};game.players.rival={nation:'AT',name:'Rival'};game.wars=[];
 for(const [id,a] of Object.entries(game.armies))if(a.nation==='PR')delete game.armies[id];
 const u=(id,unitType,troops)=>({id,nation:'PR',location:'breslau',troops,morale:100,unitType,unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
 for(const a of [u('inf','infantry',16),u('gun','artillery',6),u('cav','cavalry',8)])game.armies[a.id]=a;
 game.commanders.fixture={id:'fixture',nation:'PR',army:'inf',status:'assigned',location:'breslau'};game.armies.inf.commander='fixture';
 commanderProfilesById.set('fixture',{attribute_rating_status:'approved',attributes:{logistics:5}});
 const to='frankfurt_oder',army=game.armies.inf,solo=marchLegMs(army,'breslau',to);
 assert.ok(landTravelEdge('breslau',to));
 const ownerView=stateView('owner'),foreign=stateView('rival');assert.ok(ownerView.armies.inf.marchComponentSpeed>0);assert.ok(foreign.armies.inf);assert.equal(foreign.armies.inf.marchComponentSpeed,undefined);assert.equal(foreign.armies.gun.visibleFormationId,foreign.armies.inf.visibleFormationId);assert.ok(foreign.armies.inf.visibleFormationId);
 order({nation:'PR'}, {action:'march_group',armies:['inf','gun','cav'],destination:to,attack:false});
 const members=['inf','gun','cav'].map(id=>game.armies[id]),duration=members[0].arriveAt-members[0].departAt;
 assert.ok(duration>solo);assert.ok(members.every(a=>a.arriveAt===members[0].arriveAt&&a.departAt===members[0].departAt));assert.ok(members.every(a=>marchEta(a)===members[0].arriveAt));const rv=stateView('rival');assert.ok(rv.armies.inf.visibleFormationId);assert.equal(rv.armies.inf.visibleFormationId,rv.armies.gun.visibleFormationId);assert.equal(rv.armies.inf.visibleFormationId,rv.armies.cav.visibleFormationId);assert.equal(rv.armies.inf.groupId,undefined);assert.equal(rv.armies.inf.finalArrivalAt,undefined);assert.equal(rv.armies.inf.route.length,0);
 globalThis.qa={ownerView:stateView('owner'),duration,route:members[0].route,world:WORLD};
 `,ctx,{filename:file});
 const v=ctx.qa,html=fs.readFileSync(path.join(root,'public/index.html'),'utf8'),line=html.split('\n').find(l=>l.startsWith('function landMarchEstimate('));const estimate=vm.runInNewContext(line+';landMarchEstimate');
 const a=v.ownerView.armies.inf,eta=estimate(v.ownerView,v.world.regions,a,v.route)*1000;
 assert.ok(Math.abs(eta-v.duration)<1e-3,JSON.stringify({eta,duration:v.duration}));
});
test('group formation target validates all units before declaring, preserves one mixed pace, and keeps target specific',()=>{
 const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
 const ctx={require:createRequire(file),__dirname:root,process:{env:{DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(root,'data','nonexistent-group-target-test.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);
 vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 game.players.owner={nation:'PR',name:'Owner'};game.players.rival={nation:'AT',name:'Rival'};game.wars=[];game.alliances=[];game.treaties=[];
 for(const [id,a] of Object.entries(game.armies))if(['PR','AT'].includes(a.nation))delete game.armies[id];
 const u=(id,nation,location,unitType,troops)=>({id,nation,location,troops,morale:100,unitType,unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
 for(const a of [u('inf','PR','breslau','infantry',16),u('gun','PR','breslau','artillery',6),u('cav','PR','breslau','cavalry',8),u('enemy','AT','prague','infantry',12)])game.armies[a.id]=a;
 const user=game.players.owner,observed={nation:'AT',location:'prague',endpoint:'prague'},armies=['inf','gun','cav'],routes=armies.map(army=>({army,route:['prague']})),request={action:'attack_formation_group',armies,target:'enemy',observed,mode:'declare',confirmed:true,routes};
 assert.throws(()=>order(user,{...request,routes:[routes[0],{army:'gun',route:['pilsen']},routes[2]]}));assert.equal(game.wars.length,0);assert.ok(armies.every(id=>game.armies[id].status==='stationed'));
 assert.throws(()=>order(user,{...request,confirmed:false}));assert.equal(game.wars.length,0);
 order(user,request);assert.equal(game.wars.length,1);
 const units=armies.map(id=>game.armies[id]),first=units[0];assert.ok(first.groupId);
 assert.ok(units.every(a=>a.groupId===first.groupId&&a.arriveAt===first.arriveAt&&a.targetPursuit.id==='enemy'));
 const foreign=stateView('rival');assert.equal(foreign.armies.inf.groupId,undefined);assert.equal(foreign.armies.inf.visibleFormationId,foreign.armies.gun.visibleFormationId);assert.equal(foreign.armies.inf.targetPursuit,undefined);
 step(first.arriveAt+1);assert.ok(game.battles.prague||game.provinces.prague.controller==='PR');assert.equal(game.wars.length,1);
 `,ctx,{filename:file});
});
test('one merge order consolidates compatible units, keeps mixed types, and leaves unselected armies separate',()=>{
 const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
 const ctx={require:createRequire(file),__dirname:root,process:{env:{DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(root,'data','nonexistent-one-merge-test.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);
 vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;game.players.owner={nation:'PR',name:'Owner'};game.players.rival={nation:'AT',name:'Rival'};
 for(const [id,a] of Object.entries(game.armies))if(a.nation==='PR')delete game.armies[id];
 const u=(id,location,unitType,troops)=>({id,nation:'PR',location,troops,morale:100,unitType,unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null,detached:true});
 for(const a of [u('inf1','breslau','infantry',16),u('inf2','breslau','infantry',10),u('gun','breslau','artillery',6),u('notSelected','breslau','cavalry',8),u('elsewhere','berlin','infantry',20)])game.armies[a.id]=a;
 const user=game.players.owner;assert.throws(()=>order(user,{action:'merge_selected_army',armies:['inf1','elsewhere']}));assert.equal(game.armies.inf1.troops,16);
 order(user,{action:'merge_selected_army',armies:['inf1','inf2','gun']});
 const survivors=['inf1','inf2','gun'].map(id=>game.armies[id]).filter(Boolean);assert.equal(survivors.length,2);assert.equal(survivors.reduce((n,a)=>n+a.troops,0),32);assert.ok(survivors.every(a=>a.groupId===survivors[0].groupId&&a.combinedArmy===true));assert.equal(game.armies.notSelected.troops,8);
 const owner=stateView('owner'),rival=stateView('rival');assert.equal(owner.armies[survivors[0].id].provinceArmyId,owner.armies[survivors[1].id].provinceArmyId);assert.notEqual(owner.armies.notSelected.provinceArmyId,owner.armies[survivors[0].id].provinceArmyId);assert.equal(rival.armies[survivors[0].id].visibleFormationId,rival.armies[survivors[1].id].visibleFormationId);assert.notEqual(rival.armies.notSelected.visibleFormationId,rival.armies[survivors[0].id].visibleFormationId);
 `,ctx,{filename:file});
});
