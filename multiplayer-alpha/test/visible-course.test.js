const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
const pos=(a,t)=>({x:t/100,y:4});
const ctx={game:{coalitions:[{members:['GB','PT']}]},allied:(a,b)=>a==='GB'&&b==='NL',nationWars:()=>false,armyPosition:pos,fleetPosition:pos};
vm.runInNewContext(source.slice(source.indexOf('function physicallyVisitedJunction('),source.indexOf('function formationVisibility('))+source.slice(source.indexOf('function sharesCourse('),source.indexOf('function stateView(token)')),ctx);
for(const nation of ['FR','NL','PT']){
 test('Observed army and vessel routes for '+nation,()=>{
 const a={nation,location:'origin',status:'marching',route:['middle','secret'],departAt:50,arriveAt:550,cargo:{troops:12},targetPursuit:'secret',destination:'secret'};
 const contact={moving:true,position:{x:1,y:4},endpoint:'middle'};
 const army=ctx.observedArmy(a,'GB',100),fleet=ctx.visibleSeaCourse({...a,shipType:'transport'},contact,'GB',100);
 for(const result of [army,fleet]){
 if(nation==='FR'){assert.equal(result.route.length,0);assert.equal(result.contact.heading,0);assert.doesNotMatch(JSON.stringify(result),/middle|secret/);assert.equal(result.arriveAt,0)}
 else assert.deepEqual(result.route,a.route);
 assert.equal(result.cargo,undefined);assert.equal(result.targetPursuit,undefined)
 }
 assert.equal(ctx.observedArmy(a,nation,100),a);
 });
}
test('Selected sea course removes traveled points and ends at the destination',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
 vm.runInNewContext(html.slice(html.indexOf('function remainingCourse('),html.indexOf('function routeDecoration(')),ctx);
 const pts=[0,5,10,15].map(x=>({x,y:0}));
 assert.deepEqual(Array.from(ctx.remainingCourse(pts,{x:7,y:0}),p=>p.x),[7,10,15]);
});