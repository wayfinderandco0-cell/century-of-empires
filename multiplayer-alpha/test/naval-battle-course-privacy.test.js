const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const entry=path.resolve(__dirname,'../server.js');
function fixture(){
 const source=fs.readFileSync(entry,'utf8').split('const server=http.createServer')[0];
 const ctx={require:createRequire(entry),__dirname:path.dirname(entry),process:{env:{SAVE_FILE:path.join(__dirname,'__absent_naval_audit_fixture.json')}},console,Date,Map,Set};
 vm.createContext(ctx);vm.runInContext(source+'\nthis.audit={fresh,seaLegTime,fleetPosition,navalCombat,stateView,getGame:()=>game,setGame:g=>{game=g}};',ctx);
 const api=ctx.audit, g=api.fresh(),now=Date.now(),duration=api.seaLegTime('plymouth','nantes',1.15);
 g.players={alpha:{nation:'GB',name:'Audit A'},beta:{nation:'FR',name:'Audit B'},gamma:{nation:'PT',name:'Audit C'}};
 g.wars=[['GB','FR']];g.fleets={a:{id:'a',nation:'GB',shipType:'frigate',location:'plymouth',route:['nantes'],hp:100,arriveAt:now+duration/2,departAt:now-duration/2},b:{id:'b',nation:'FR',shipType:'frigate',location:'nantes',route:['plymouth'],hp:100,arriveAt:now+duration/2,departAt:now-duration/2}};
 api.setGame(g);return {api,g,now};
}
test('actual midpoint naval fight does not disclose opponent next/final port through battle reports',()=>{
 const {api,g,now}=fixture();const ap=api.fleetPosition(g.fleets.a,now),bp=api.fleetPosition(g.fleets.b,now);
 assert.ok(Math.hypot(ap.x-bp.x,ap.y-bp.y)<68,'ships actually in firing range');
 api.navalCombat(now);assert.ok(g.fleets.a.hp<100&&g.fleets.b.hp<100,'actual simultaneous combat dealt damage');
 const british=api.stateView('alpha').navalBattles[0],french=api.stateView('beta').navalBattles[0];
 assert.ok(british&&french,'both participants receive battle report');
 assert.ok(!api.stateView('gamma').navalBattles.length&&!api.stateView('').navalBattles.length,'outside and anonymous viewers cannot see report');
 assert.ok(british.nations.includes('FR')&&british.ships.length===2);
 assert.equal(british.from,undefined,'hostile firing-fleet origin must not appear');assert.equal(british.to,undefined,'hostile firing-fleet route endpoint must not appear');
 assert.equal(french.from,'nantes');assert.equal(french.to,'plymouth');assert.ok(Number.isFinite(british.position?.x)&&Number.isFinite(british.position?.y),'marker uses actual contact coordinates');
 assert.ok(Math.hypot(british.position.x-ap.x,british.position.y-ap.y)<68);
});
