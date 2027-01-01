'use strict';const test=require('node:test'),assert=require('node:assert/strict');
const next=require('../ai-land-strategy.cjs');
const old={chooseEmptyMuster:(...args)=>next.chooseEmptyMuster(...args.slice(0,3))};
const staging=[{id:'p',localCount:0,incoming:false,committed:false}];
const f=(id,origin,attack,eta)=>({id,origin,attack,routes:{p:eta}});
const cap=(id,g)=>g.filter(x=>x.origin==='threatened').length<=1;
test('old planner falsely starts a muster whose only nominal support would abandon a threatened donor',()=>{
 const forces=[f('a','threatened',24,1000),f('b','threatened',23,2000)];
 assert.equal(old.chooseEmptyMuster(staging,forces,45).id,'a');
 assert.equal(next.chooseEmptyMuster(staging,forces,45,cap),null);
});
test('still seeds staging when a feasible alternate donor can supply enough strength',()=>{
 const forces=[f('a','threatened',24,1000),f('b','threatened',23,2000),f('c','other',21,3000)];
 assert.equal(next.chooseEmptyMuster(staging,forces,45,cap).id,'a');
 assert.equal(next.chooseEmptyMuster(staging,forces.slice().reverse(),45,cap).id,'a');
});
test('three to four lawful donors remain available; already committed and unreachable stages excluded',()=>{
 const forces=[f('a','x',14,1000),f('b','y',13,1500),f('c','z',12,2000),f('d','w',11,2500)];
 assert.equal(next.chooseEmptyMuster(staging,forces,47,cap).id,'a');
 assert.equal(next.chooseEmptyMuster(staging,forces,51,cap),null);
 assert.equal(next.chooseEmptyMuster([{...staging[0],incoming:true}],forces,47,cap),null);
});
test('bounded checks do not exceed 96 for a single staging site',()=>{
 const forces=Array.from({length:40},(_,i)=>f(String(i),'threatened',10,1000+i));
 let checks=0;assert.equal(next.chooseEmptyMuster(staging,forces,30,(id,g)=>{checks++;return cap(id,g)}),null);assert.ok(checks<=96);
});
test('actual engine rejects combined threatened-donor commitment while each departure is individually legal',()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
 const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8');
 const end=source.indexOf("process.on('SIGTERM',shutdown)");assert.ok(end>0);
 const realRequire=createRequire(file);
 const ctx={require:n=>n==='./ai-land-strategy.cjs'?next:realRequire(n),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-muster-fixture.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert,old};
 vm.createContext(ctx);vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 game.players.test={nation:'GB',name:'Test'};game.wars=[['PR','AT']];game.treasury.PR=500;game.resources.PR={food:300,iron:150,timber:150};
 for(const [id,a] of Object.entries(game.armies))if(['PR','AT'].includes(a.nation))delete game.armies[id];
 const unit=(id,nation,location,troops)=>({id,nation,location,troops,morale:100,unitType:'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
 for(const a of [unit('a','PR','frankfurt_oder',20),unit('b','PR','frankfurt_oder',20),unit('cap','PR','berlin',20),unit('enemy','AT','frankfurt_oder',20)])game.armies[a.id]=a;
 const n='PR',visible=formationVisibility(n),own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===n),known=Object.values(game.armies).filter(a=>a.nation===n||visible.has(a.location)).map(a=>a.nation===n?a:{...a,route:[]});
 const obs=aiLandObservation(n,own,known,visible),land=aiLandCommandContext(n,obs,visible);
 assert.ok(obs.threats.some(t=>t.id==='frankfurt_oder'&&t.direct));
 const to='berlin',stage=[{id:to,localCount:0,incoming:false,committed:false}];
 const groupCheck=(id,g)=>land.canDispatch({action:'march_group',armies:g.map(x=>x.id),destination:id,attack:false});
 const forces=['a','b'].map(id=>({id,attack:aiLandAttackPower(game.armies[id]),routes:{[to]:aiLandEta(n,game.armies[id],aiScopedLandRoute(n,game.armies[id].location,to,false),visible)}}));
 assert.ok(forces.every(a=>groupCheck(to,[a])));assert.ok(!groupCheck(to,forces));
 const required=forces.reduce((n,a)=>n+a.attack,0);
 assert.ok(old.chooseEmptyMuster(stage,forces,required));
 assert.equal(aiChooseEmptyMuster(stage,forces,required,groupCheck),null);
 assert.equal(game.armies.a.status,'stationed');assert.equal(game.armies.b.status,'stationed');assert.equal(game.armies.cap.troops,20);
 `,ctx,{filename:file});
});
