'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
const nodes=['a','a1','b','b1','scout','scout1','scout2','c','c1','d','d1','ocean'];
const BYID=new Map(nodes.map(id=>[id,{id,neighbors:[]}]));
for(const [x,y] of [['a','a1'],['b','b1'],['scout','scout1'],['scout1','scout2'],['c','c1'],['d','d1']]){BYID.get(x).neighbors.push(y);BYID.get(y).neighbors.push(x);}
const game={provinces:{a:{controller:'A'},b:{controller:'B'},c:{controller:'C'},d:{controller:'D'}},armies:{bScout:{nation:'B',location:'scout',unitType:'cavalry'}},fleets:{bShip:{nation:'B',location:'ocean'}},alliances:[],coalitions:[],wars:[],eliminated:[]};
const pair=(list,a,b)=>a!==b&&list.some(v=>v.includes(a)&&v.includes(b));
const ctx={game,BYID,nations:['A','B','C','D'],allied:(a,b)=>pair(game.alliances,a,b),nationWars:(a,b)=>pair(game.wars,a,b)};
vm.runInNewContext(source.slice(source.indexOf('function sharedSightPartners('),source.indexOf('function courseContact(')),ctx);
const seen=n=>[...ctx.formationVisibility(n)].sort(),partners=n=>[...ctx.sharedSightPartners(n)].sort();
test('Formal alliance shares actual one-hop land, cavalry and port sensors symmetrically without union recursion',()=>{
 game.alliances=[];game.coalitions=[];game.wars=[];game.eliminated=[];
 const ownA=seen('A'),ownB=seen('B'),union=[...new Set([...ownA,...ownB])].sort();
 assert.ok(ownB.includes('scout2'));assert.ok(ownB.includes('ocean'));assert.ok(!ownA.includes('b'));
 game.alliances=[['A','B']];assert.deepEqual(seen('A'),union);assert.deepEqual(seen('B'),union);
 game.alliances.push(['B','C']);assert.deepEqual(seen('A'),union);assert.deepEqual(partners('A'),['A','B']);assert.equal(ctx.sharesCourse('A','C'),false);assert.ok(seen('B').includes('c1'));
 game.coalitions=[{members:['A','D']}];assert.ok(seen('A').includes('d1'));assert.ok(!seen('B').includes('d1')); // unrelated ally-of-coalition not relayed
 assert.ok(!seen('A').includes('c1'));assert.ok(ctx.sharesCourse('A','D'));assert.deepEqual(seen(null),[]);
});
test('Ending, hostile, and eliminated relations cannot keep shared live vision or full routes',()=>{
 game.alliances=[['A','B']];game.coalitions=[{members:['A','B']}];game.wars=[['A','B']];game.eliminated=[];
 assert.deepEqual(partners('A'),['A']);assert.deepEqual(partners('B'),['B']);assert.equal(ctx.sharesCourse('A','B'),false);
 game.wars=[];game.coalitions=[];game.alliances=[];assert.deepEqual(partners('A'),['A']);assert.equal(ctx.sharesCourse('B','A'),false);
 game.alliances=[['A','B']];game.eliminated=['B'];assert.deepEqual(partners('A'),['A']);assert.deepEqual(partners('B'),['B']);assert.equal(ctx.sharesCourse('A','B'),false);
});
