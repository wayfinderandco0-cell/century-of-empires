'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");assert.ok(end>0);
function fixture(code){
 const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-coastal-test.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 game.players={test:{nation:'GB',name:'Test'}};game.wars=[['DK','GB']];game.alliances=[];game.treaties=[];game.treasury.DK=500;game.resources.DK={food:300,iron:150,timber:150};
 const ship=(id,nation,location,shipType,hp=SHIPS[shipType].hp)=>({id,nation,location,shipType,hp,route:[],arriveAt:0,departAt:0,origin:null});
 game.fleets={relief:ship('relief','DK','aarhus','line'),enemy:ship('enemy','GB','copenhagen','frigate')};
 const n='DK';const go=()=>{const visible=formationVisibility(n),own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===n),knownArmies=()=>Object.values(game.armies).filter(a=>a.nation===n||visible.has(a.location));const obs=aiLandObservation(n,own,knownArmies(),visible),land=aiLandCommandContext(n,obs,visible);aiNavalTurn(n,6,own,visible,knownArmies,land.command,land.orderedArmies,{posture:'recovery'},25);};
 `+code,ctx,{filename:file});
}
test('Denmark sends a sufficient nearby warship to defend its blockaded capital during recovery',()=>fixture(`
 assert.ok(PORTS.has('aarhus'));assert.ok(PORTS.has('copenhagen'));assert.ok(seaRoute('aarhus','copenhagen').length);
 const old=game.treasury.DK;go();assert.equal(game.fleets.relief.route.at(-1),'copenhagen');assert.equal(game.treasury.DK,old);assert.equal(game.wars.length,1);
 `));
test('two enemy ships outmatch relief, so it is not wasted in a losing fight',()=>fixture(`
 game.fleets.enemy2=ship('enemy2','GB','copenhagen','line');go();assert.deepEqual(game.fleets.relief.route,[]);
 `));
test('no redundant deployment if a sufficiently powerful friendly ship is already en route',()=>fixture(`
 game.fleets.incoming=ship('incoming','DK','oslo','line');game.fleets.incoming.route=['copenhagen'];game.fleets.incoming.departAt=Date.now();game.fleets.incoming.arriveAt=Date.now()+12000;go();assert.deepEqual(game.fleets.relief.route,[]);
 `));
test('no departure from a separately threatened home port, no transport sent, no attack at peace',()=>fixture(`
 game.fleets.enemy2=ship('enemy2','GB','aarhus','frigate');go();assert.deepEqual(game.fleets.relief.route,[]);delete game.fleets.enemy2;
 game.fleets.relief.shipType='transport';game.fleets.relief.hp=65;go();assert.deepEqual(game.fleets.relief.route,[]);
 game.fleets.relief=ship('relief','DK','aarhus','line');game.wars=[];go();assert.deepEqual(game.fleets.relief.route,[]);
 `));
test('same blockade relief logic works for ten maritime nations',()=>fixture(`
 const checked=[];
 for(const tag of ['DK','MA','GB','FR','ES','OT','SW','RU','IT','NL','PT']){
  game=fresh();ensureStartingCommanders();
  const own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===tag&&PORTS.has(id));
  const target=own[0],origin=own.slice(1).find(id=>seaRoute(id,target)?.length);
  if(!target||!origin)continue;
  const enemy=nations.find(x=>x!==tag);game.players={test:{nation:enemy,name:'Test'}};game.wars=[[tag,enemy]];game.alliances=[];game.treaties=[];game.treasury[tag]=500;game.resources[tag]={food:300,iron:150,timber:150};
  game.fleets={relief:ship('relief',tag,origin,'line'),enemy:ship('enemy',enemy,target,'frigate')};
  const visible=formationVisibility(tag),controlled=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===tag),known=()=>Object.values(game.armies).filter(a=>a.nation===tag||visible.has(a.location));const obs=aiLandObservation(tag,controlled,known(),visible),land=aiLandCommandContext(tag,obs,visible);
  aiNavalTurn(tag,6,controlled,visible,known,land.command,land.orderedArmies,{posture:'recovery'},25);
  assert.equal(game.fleets.relief.route.at(-1),target,tag);checked.push(tag);
 }
 console.log('Coastal relief countries:',checked.join(','));assert.ok(checked.length>=7);
 `));

test('a visible transport blockade also receives proportionate defensive relief',()=>fixture(`
 game.fleets.enemy=ship('enemy','GB','copenhagen','transport');go();assert.equal(game.fleets.relief.route.at(-1),'copenhagen');
 `));
test('actual relief arrives, defeats weaker blockader and lifts the blockade without creating ships',()=>fixture(`
 assert.ok(blockadedPorts().includes('copenhagen'));go();
 const relief=game.fleets.relief;assert.equal(relief.route.at(-1),'copenhagen');
 for(let i=0;i<12&&relief.route.length;i++)step(relief.arriveAt+1);
 assert.equal(relief.location,'copenhagen');
 const t=Math.max(Date.now(),relief.nextCombat||0,game.fleets.enemy?.nextCombat||0);
 for(let i=0;i<8&&game.fleets.enemy;i++)navalCombat(t+i*11000);
 assert.equal(game.fleets.enemy,undefined);assert.ok(game.fleets.relief.hp>0);
 assert.ok(!blockadedPorts().includes('copenhagen'));assert.equal(Object.keys(game.fleets).length,1);assert.equal(game.wars.length,1);
 `));
