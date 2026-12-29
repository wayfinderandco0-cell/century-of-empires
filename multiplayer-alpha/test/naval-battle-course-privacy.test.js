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
 const hostile=api.stateView('alpha').fleets.b;assert.ok(hostile?.contact?.moving);assert.equal(hostile.route.length,0);assert.equal(hostile.contact.endpoint,null);
 assert.equal(british.from,undefined,'hostile firing-fleet origin must not appear');assert.equal(british.to,undefined,'hostile firing-fleet route endpoint must not appear');
 assert.equal(french.from,'nantes');assert.equal(french.to,'plymouth');assert.ok(Number.isFinite(british.position?.x)&&Number.isFinite(british.position?.y),'marker uses actual contact coordinates');
 assert.ok(Math.hypot(british.position.x-ap.x,british.position.y-ap.y)<68);
});

test('legacy persisted naval report never exposes an enemy endpoint, while own or currently allied course data remains permitted',()=>{
 const {api,g,now}=fixture();
 g.navalBattles=[{id:'a:b',from:'nantes',to:'plymouth',nations:['FR','GB'],ships:[],expires:now+100000}];
 api.setGame(JSON.parse(JSON.stringify(g)));
 const hostile=api.stateView('alpha').navalBattles[0];assert.ok(hostile);assert.equal(hostile.from,undefined);assert.equal(hostile.to,undefined);assert.equal(hostile.position,undefined);
 const own=api.stateView('beta').navalBattles[0];assert.equal(own.from,'nantes');assert.equal(own.to,'plymouth');
 const alliedState=api.getGame();alliedState.alliances=[['FR','GB']];alliedState.coalitions=[{id:'stale',name:'Stale',members:['FR','GB']}];
 const stale=api.stateView('alpha');assert.equal(stale.navalBattles[0].from,undefined);assert.equal(stale.navalBattles[0].to,undefined);assert.equal(stale.fleets.b.route.length,0);assert.equal(stale.fleets.b.contact.endpoint,null);
 alliedState.wars=[];
 const authorized=api.stateView('alpha').navalBattles[0];assert.equal(authorized.from,'nantes');assert.equal(authorized.to,'plymouth');
});
test('battle marker reads contact coordinates independently of route endpoints',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../public/index.html'),'utf8');
 assert.ok(html.includes("pos=Number.isFinite(b.position?.x)&&Number.isFinite(b.position?.y)?b.position:p&&q?"));
 assert.ok(html.includes("'data-map-x':pos.x,'data-map-y':pos.y"));
});
