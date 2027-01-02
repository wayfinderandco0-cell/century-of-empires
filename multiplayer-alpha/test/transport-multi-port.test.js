const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
test('transport accepts multiple formations, tops up at another port and lands intact',()=>{
 const src=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
 const block=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
 const fleet={id:'s',nation:'GB',shipType:'transport',location:'a',route:[]};
 const unit=(id,location,troops,unitType)=>({id,location,troops,unitType,status:'stationed',nation:'GB',morale:90});
 const game={fleets:{s:fleet},armies:{x:unit('x','a',12,'infantry'),y:unit('y','b',12,'infantry'),z:unit('z','b',20,'cavalry')},queues:[],elapsedDays:0,provinces:{b:{controller:'GB',owner:'GB'}}};
 const noop=()=>{},ctx={game,SHIPS:{transport:{capacity:42}},DAY_SEC:45,crypto:require('crypto'),NAMES:{GB:'Britain'},BYID:new Map([['b',{name:'B'}]]),event:noop,dirty:noop,occupation:noop,clearNeutralMarchConsent:noop,nationWars:()=>false,allied:()=>false,passage:()=>false,PORTS:new Set(['a','b']),humanControlsNation:()=>true,completingTransfer:false};
 vm.runInNewContext(block('function permanentArmy(a)','function samePermanentCourse')+block('function cargoUnits','function order(user,msg')+'function order(user,msg){const nation=user.nation;'+block("if(['fleet_embark','fleet_disembark']","if(msg.action==='pursue_fleet')")+'} function finish(){const now=Infinity;'+block('for(const f of Object.values(game.fleets||{})){const t=f.transfer;if(!t)continue;', 'updateNavalPursuits(now);autoGroupFleets()')+'}',ctx);
 const send=items=>ctx.order({nation:'GB'},{action:'fleet_embark',fleet:'s',items});
 send([{army:'x',amount:12}]);ctx.finish();assert.equal(fleet.cargo.troops,12);fleet.location='b';
 assert.throws(()=>send([{army:'y',amount:12},{army:'z',amount:19}]),/capacity/);
 assert.equal(fleet.transfer,undefined);
 send([{army:'y',amount:12},{army:'z',amount:18}]);ctx.finish();assert.equal(fleet.cargo.troops,42);assert.equal(game.armies.z.troops,2);
 assert.throws(()=>send([{army:'z',amount:1}]),/capacity/);
 ctx.order({nation:'GB'},{action:'fleet_disembark',fleet:'s'});ctx.finish();
 assert.equal(fleet.cargo,undefined);assert.deepEqual(Object.values(game.armies).map(a=>a.unitType+a.troops).sort(),['cavalry18','cavalry2','infantry12','infantry12']);assert.ok(Object.values(game.armies).every(a=>a.location==='b'));
});