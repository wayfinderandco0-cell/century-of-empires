const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const source=html.slice(html.indexOf('function productionMissing('),html.indexOf('function productionCard('));
const block=vm.runInNewContext(source+';productionBlock');
const common={me:'FR',owner:'FR',demilitarized:false,level:1,requiredLevel:1,busy:false,armyLimit:false,treasury:100,reserves:{food:100,iron:100,timber:100},cost:30,materials:{timber:10,iron:8}};
test('production eligibility retains previous resource and queue constraints and explains authoritative ownership',()=>{
 for(const kind of ['upgrade','fortify','repair','recruit'])for(const busy of [false,true])for(const treasury of [0,30,100])for(const reserves of [{timber:1,iron:0},{timber:10,iron:8}]){
 const args={...common,kind,busy,treasury,reserves};
 const previous=busy||treasury<30||reserves.timber<10||reserves.iron<8;
 assert.equal(!!block(args),previous);
 }
 assert.match(block({...common,kind:'upgrade',owner:'GB'}),/legal ownership/);
 assert.match(block({...common,kind:'recruit',owner:'GB'}),/legal ownership/);
 assert.equal(block({...common,kind:'fortify',owner:'GB'}),'');
 assert.equal(block({...common,kind:'repair',owner:'GB'}),'');
 assert.match(block({...common,kind:'fortify',demilitarized:true}),/demilitarization/);
 assert.match(block({...common,kind:'recruit',demilitarized:true}),/demilitarization/);
 assert.match(block({...common,kind:'recruit',level:0}),/facility level 1/);
 assert.match(block({...common,kind:'upgrade',level:3}),/Maximum level/);
 assert.match(block({...common,kind:'recruit',armyLimit:true}),/Army limit/);
 assert.equal(block({...common,kind:'repair',treasury:27,reserves:{timber:1,iron:0}}),'Need 3 treasury, 9 timber, 8 iron.');
});
