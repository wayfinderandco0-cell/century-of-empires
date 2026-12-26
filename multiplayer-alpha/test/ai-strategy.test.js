'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createRequire}=require('node:module');
const root=path.resolve(__dirname,'..');
function harness(){
 const file=path.join(root,'server.js');
 const source=fs.readFileSync(file,'utf8');
 const end=source.indexOf("process.on('SIGTERM',shutdown)");
 assert.ok(end>0);
 const isolatedProcess={env:{AI_ENABLED:'1',DAY_SEC:'1',REALTIME_SCALE:'.02',SAVE_FILE:path.join(root,'data','nonexistent-ai-test-save.json')}};
 const ctx={require:createRequire(file),__dirname:root,process:isolatedProcess,console,URL,setTimeout,clearTimeout,setInterval,clearInterval};
 vm.createContext(ctx);
 vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 globalThis.sim={game,aiTurn,economyDay,stock,nations,BYID,order,step,clock:()=>lastTick};
 `,ctx,{filename:file});
 return ctx.sim;
}
test('AI opening decisions preserve valid national resources and formations',()=>{
 const h=harness();h.game.players.test={nation:'GB',name:'Test'};
 for(let day=1;day<=15;day++){h.game.elapsedDays=day;h.economyDay();h.aiTurn(day);}
 for(const n of h.nations){assert.ok(Number.isFinite(h.game.treasury[n])&&h.game.treasury[n]>=0,n);for(const v of Object.values(h.stock(n)))assert.ok(Number.isFinite(v)&&v>=0,n);}
 for(const a of Object.values(h.game.armies)){assert.ok(h.BYID.has(a.location));assert.ok(a.troops>0);assert.ok(a.morale>=0&&a.morale<=100);}
});
test('AI does not issue orders for a human-controlled nation',()=>{
 const h=harness();h.game.players.test={nation:'PR',name:'Test'};
 const before=JSON.stringify(h.game.armies.PR_1);
 h.aiTurn(5);
 assert.equal(JSON.stringify(h.game.armies.PR_1),before);
 assert.equal(h.game.queues.filter(q=>q.nation==='PR').length,0);
});
test('AI wartime decisions run with valid routes and finite treasury',()=>{
 const h=harness();h.game.players.test={nation:'GB',name:'Test'};
 h.game.wars.push(['PR','FR']);
 for(let day=1;day<=12;day++){h.game.elapsedDays=day;h.economyDay();h.aiTurn(day);}
 for(const a of Object.values(h.game.armies)){let prev=a.location;for(const id of a.route||[]){assert.ok(h.BYID.get(prev).neighbors.includes(id),prev+' -> '+id);prev=id;}}
 for(const n of h.nations)assert.ok(Number.isFinite(h.game.treasury[n]),n);
});

test('AI survives 60 days of multi-front strategic decisions',()=>{
 const h=harness();h.game.players.test={nation:'GB',name:'Test'};
 h.game.wars.push(['PR','FR'],['PR','AT'],['RU','OT']);
 for(let day=1;day<=60;day++){
  h.game.elapsedDays=day;h.economyDay();h.aiTurn(day);
  for(const n of h.nations){
   assert.ok(Number.isFinite(h.game.treasury[n])&&h.game.treasury[n]>=0,n+' treasury day '+day);
   for(const v of Object.values(h.stock(n)))assert.ok(Number.isFinite(v)&&v>=0,n+' stock day '+day);
  }
  for(const a of Object.values(h.game.armies)){assert.ok(h.BYID.has(a.location));assert.ok(a.troops>0&&Number.isFinite(a.troops));assert.ok(a.morale>=0&&a.morale<=100);}
 }
});

test('full game ticks advance a multi-front campaign without corrupting state',()=>{
 const h=harness();h.game.players.test={nation:'GB',name:'Test'};
 h.game.wars.push(['PR','FR'],['PR','AT'],['RU','OT']);
 const start=h.clock();
 for(let i=1;i<=90;i++){
  h.step(start+i*1000);
  for(const a of Object.values(h.game.armies)){assert.ok(h.BYID.has(a.location));assert.ok(Number.isFinite(a.troops)&&a.troops>0);assert.ok(a.morale>=0&&a.morale<=100);}
  for(const n of h.nations)assert.ok(Number.isFinite(h.game.treasury[n]),n);
 }
 assert.ok(h.game.elapsedDays>=89);
});
