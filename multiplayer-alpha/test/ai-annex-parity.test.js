'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
assert.ok(end>0);
function fixture(code){const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-annex-parity.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};vm.createContext(ctx);vm.runInContext(source.slice(0,end)+`\n game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;\n`+code,ctx,{filename:file});}

test('AI annexation and human annexation use the same international reputation consequences once',()=>fixture(`
 const run=human=>{
  game=fresh();game.players={test:{nation:human?'FR':'GB',name:'Test'}};game.wars=[['FR','CH'],['FR','PR']];game.alliances=[['FR','ES']];game.relationChanges={};
  const provinces=Object.values(game.provinces).filter(p=>p.owner==='CH');assert.ok(provinces.length);for(const p of provinces)p.controller='FR';
  const observers=['ES','PR','GB'],base=observers.map(n=>relation(n,'FR')),cashBefore=game.treasury.FR,loot=game.treasury.CH;checkEliminations();
  assert.ok(game.eliminated.includes('CH'));assert.equal(game.treasury.FR,cashBefore+loot);
  if(human){const s=game.surrenderSettlements.find(s=>s.winner==='FR'&&s.defeated==='CH');assert.ok(s);order(game.players.test,{action:'settle_surrender',settlement:s.id,mode:'annex'});}
  else assert.ok(!game.surrenderSettlements.some(s=>s.winner==='FR'));
  assert.ok(provinces.every(p=>p.owner==='FR'));const changes=observers.map((n,i)=>relation(n,'FR')-base[i]);const prior=JSON.stringify(game.relationChanges);checkEliminations();assert.equal(JSON.stringify(game.relationChanges),prior);return {changes,relations:observers.map(n=>game.relationChanges[n+':FR']||0)};
 };const human=run(true),ai=run(false);assert.deepEqual(human.relations,[-10,-25,-20]);assert.deepEqual(ai,human);
`));
test('No annex reputation hit until a human decides; a split AI/human capture gives one penalty per actual annexer',()=>fixture(`
 game.players={test:{nation:'FR',name:'Test'}};game.wars=[['FR','CH'],['AT','CH']];game.alliances=[];game.relationChanges={};const provinces=Object.values(game.provinces).filter(p=>p.owner==='CH');assert.equal(provinces.length,2);provinces[0].controller='FR';provinces[1].controller='AT';checkEliminations();
 assert.equal(game.relationChanges['GB:AT'],-20);assert.equal(game.relationChanges['GB:FR']||0,0);assert.equal(provinces[0].owner,'CH');assert.equal(provinces[1].owner,'AT');const s=game.surrenderSettlements.find(s=>s.winner==='FR');order(game.players.test,{action:'settle_surrender',settlement:s.id,mode:'independence'});assert.equal(game.relationChanges['GB:FR'],15);assert.ok(!game.eliminated.includes('CH'));assert.equal(provinces[0].controller,'CH');assert.equal(provinces[1].owner,'AT');assert.equal(game.relationChanges['GB:AT'],-20);
`));
