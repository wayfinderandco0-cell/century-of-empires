const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8'),source=html.slice(html.indexOf('function landPermission('),html.indexOf('function localGuns(a){'));
const api=vm.runInNewContext(source+';({landPermission,landMarchPlan,landMarchEstimate})');
const regions=[{id:'a',name:'A',x:0,y:0,neighbors:['b','d']},{id:'b',name:'B',x:30,y:0,terrain:'forest',neighbors:['a','c']},{id:'c',name:'C',x:60,y:0,neighbors:['b','e']},{id:'d',name:'D',x:0,y:40,neighbors:['a','e']},{id:'e',name:'E',x:60,y:40,neighbors:['c','d']}];
const state={provinces:{a:{controller:'FR',roads:2},b:{controller:'GB',roads:2},c:{controller:'FR',roads:1},d:{controller:'PR'},e:{controller:'FR'}},nations:{FR:'France',GB:'Britain',PR:'Prussia'}};
const p=(overrides={},from='a',to='b',attack=false,via)=>api.landMarchPlan({...state,...overrides},regions,from,to,'FR',attack,via);
test('land route permissions follow authority: trade and non-aggression protection, directional protectorate passage, allies',()=>{
 for(const type of ['trade','non_aggression']){const s={treaties:[{from:'GB',to:'FR',type}]};assert.equal(p(s,'a','b',true).route,null);assert.match(p(s,'a','b',true).reason,/protected/);}
 const passage={treaties:[{from:'GB',to:'FR',type:'passage'}]};assert.deepEqual(Array.from(p(passage).route),['b']);assert.equal(p(passage).hostile,false);
 const v={protectorates:[{overlord:'FR',subject:'GB'}]};assert.equal(api.landPermission(v,'FR','GB').passage,true);assert.equal(api.landPermission(v,'GB','FR').passage,false);
 assert.equal(api.landPermission({...v,wars:[['FR','GB']]},'FR','GB').passage,false);
 assert.match(p({alliances:[['FR','GB']]},'a','b',true).reason,/allied without passage/);
 assert.equal(p({},'a','b',true).hostile,true);assert.equal(p().route,null);
});
test('path planner preserves server friendly-first BFS, explicit waypoint semantics, 24-leg and 8-waypoint limits',()=>{
 assert.deepEqual(Array.from(p({},'a','b',true).route),['b']);assert.deepEqual(JSON.parse(JSON.stringify(p({},'a','b',true).neutralLegs)),[{province:'b',owner:'GB'}]);
 assert.equal(p({},'a','c',true).route,null); // friendly destination: no hostile route without explicit waypoints
 assert.deepEqual(Array.from(p({},'a','c',true,[]).route),['b','c']);assert.deepEqual(JSON.parse(JSON.stringify(p({},'a','c',true,[]).neutralLegs)),[{province:'b',owner:'GB'}]);const atWar={wars:[['FR','PR']]};assert.deepEqual(Array.from(p(atWar,'a','c',true,[]).route),['d','e','c']);assert.equal(p(atWar,'a','c',true,[]).neutralLegs.length,0);
 const viaPassage={treaties:[{from:'FR',to:'PR',type:'passage'}]};assert.deepEqual(Array.from(p(viaPassage,'a','c',true,[]).route),['d','e','c']); // a longer friendly path wins
 assert.match(p({},'a','c',false,['b']).reason,/Via B/);
 assert.match(p({},'a','b',true,Array(9).fill('b')).reason,/eight/);
 const long=Array.from({length:26},(_,i)=>({id:String(i),neighbors:[...(i?[String(i-1)]:[]),...(i<25?[String(i+1)]:[])]})),s={provinces:Object.fromEntries(long.map(r=>[r.id,{controller:'FR'}]))};
 assert.match(api.landMarchPlan(s,long,'0','25','FR',false).reason,/24 provinces/);assert.equal(api.landMarchPlan(s,long,'0','24','FR',false).route.length,24);
});
test('base ETA uses server distance, terrain, shared roads, unit tier, national speed and supply inputs',()=>{
 const n=api.landMarchEstimate({...state,navalTiming:{baseMs:30000},nationalTraits:{march:1.1},supplyShortages:{FR:true}},regions,{location:'a',nation:'FR',unitType:'infantry'},['b']);
 assert.ok(Math.abs(n-(8.19/1.1*.8*1.35))<.001);
 const c=api.landMarchEstimate({...state,navalTiming:{baseMs:15000}},regions,{location:'a',nation:'FR',unitType:'cavalry',unitLevel:2},['b']);
 assert.ok(Math.abs(c-(4.10/(1.65*.9)*.8))<.001);
});
