'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),world=require('./sicily-strait-compat.cjs').preSicily('world',require('../data/world.json')),atlas=require('./sicily-strait-compat.cjs').preSicily('route-atlas-1780',require('../data/route-atlas-1780.json')),proof=require('../data/regional-naval-access-1780-source.json'),{buildAtlanticRoutes}=require('../scripts/generate-atlantic-access-1780.cjs');
const server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8'),lanes=JSON.parse(server.match(/const SEA_LANES=(\[\[.*?\]\])/)[1]),pair=(a,b)=>[a,b].sort().join(':');
test('three regional source lanes preserve prior120 legal/116 mapped and existing naval timing',()=>{
 assert.equal(proof.priorLegalLanes.length,120);assert.equal(proof.priorMappedKeys.length,116);assert.deepEqual(lanes.slice(0,120),proof.priorLegalLanes);assert.ok(lanes.length>=123);assert.ok(Object.keys(atlas.sea).length>=119);
 for(const k of proof.priorMappedKeys)assert.ok(atlas.sea[k],k);
 for(const e of proof.newLegalLanes){const k=pair(...e);assert.ok(lanes.some(x=>pair(...x)===k));assert.ok(atlas.routeGeneration.manualValidated.includes(k));assert.equal(atlas.sea[k].validFromYear,1780);assert.equal(atlas.sea[k].arcLengthProgress,true);}
 const by=new Map(world.regions.map(r=>[r.id,r]));assert.equal(by.get('abo').owner,'SW');assert.equal(by.get('ragusa').owner,'RG');assert.equal(by.get('sinop').owner,'OT');assert.match(server,/function seaLegTime\(from,to,speed=1\)\{return Math.max\(1000,30000\*REALTIME_SCALE\*seaDistance\(from,to\)\/120\/speed\);\}/);
});
test('three exact regional paths reproduce 13,121 dual-coast water samples, original port approaches and Bosporus gateway',()=>{
 const {oldGroundArc,newGroundArc}=proof.secondaryCoast;let other=null;if(world.landPath.includes(oldGroundArc))other={...world,landPath:world.landPath.replace(oldGroundArc,newGroundArc)};else if(world.landPath.includes(newGroundArc))other={...world,landPath:world.landPath.replace(newGroundArc,oldGroundArc)};
 const out=buildAtlanticRoutes(world,atlas,proof.plans,other);let samples=0;for(const [k,r] of Object.entries(out)){assert.deepEqual(r.points,atlas.sea[k].points,k);assert.equal(r.samples,proof.validation[k].samples);samples+=r.samples;}
 assert.equal(samples,13121);assert.equal(proof.plans['constantinople:sinop'].startPrefix.key,'constantinople:varna');assert.ok(proof.plans['constantinople:sinop'].startPrefix.last>0);
});
test('Åbo and Ragusa not leaves, Black Sea has a second Constantinople connection without geographic bypass',()=>{
 for(const id of ['abo','ragusa'])assert.ok(lanes.filter(e=>e.includes(id)).length>=2,id);
 assert.ok(lanes.some(e=>pair(...e)==='constantinople:varna'));assert.ok(lanes.some(e=>pair(...e)==='constantinople:sinop'));
 assert.equal(proof.graph.bridgeBefore.length,4);assert.deepEqual(proof.graph.bridgeAfter,[['dublin','bristol']]);assert.ok(proof.graph.artAfter.includes('constantinople'));
});
