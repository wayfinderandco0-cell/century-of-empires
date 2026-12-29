'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const world=require('./oresund-geography-compat.cjs').priorData('world',require('../data/world.json')),atlas=require('./oresund-geography-compat.cjs').priorData('route-atlas-1780',require('../data/route-atlas-1780.json')),proof=require('../data/atlantic-access-1780-source.json'),{buildAtlanticRoutes}=require('../scripts/generate-atlantic-access-1780.cjs');
const pair=(a,b)=>[a,b].sort().join(':'),by=new Map(world.regions.map(r=>[r.id,r]));
const server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8'),lanes=JSON.parse(server.match(/const SEA_LANES=(\[\[.*?\]\])/)[1]);
const keys=new Set(lanes.map(e=>pair(...e)));
test('13 source-informed navigational lanes append to exact legal topology, preserve ports, source records and travel formula',()=>{
 assert.equal(proof.referenceYear,1780);assert.ok(world.regions.length>=122);assert.deepEqual(lanes.slice(0,proof.priorLegalLanes.length),proof.priorLegalLanes);
 assert.equal(proof.priorLegalLanes.length,107);assert.equal(proof.priorMappedKeys.length,103);assert.equal(proof.newLegalLanes.length,13);assert.ok(lanes.length>=120);assert.equal(keys.size,lanes.length);assert.ok(Object.keys(atlas.sea).length>=116);
 for(const k of proof.priorMappedKeys)assert.ok(atlas.sea[k],k);
 for(const e of proof.newLegalLanes){const k=pair(...e);assert.ok(keys.has(k));assert.ok(atlas.routeGeneration.manualValidated.includes(k));assert.ok(e.every(x=>by.has(x)&&atlas.portApproaches[x]));assert.equal(atlas.sea[k].validFromYear,1780);assert.equal(atlas.sea[k].arcLengthProgress,true);}
 assert.match(server,/function seaDistance\(from,to\)\{const a=BYID.get\(from\),b=BYID.get\(to\);return Math.max\(30,Math.hypot\(a.x-b.x,a.y-b.y\)\);\}/);
 assert.match(server,/function seaLegTime\(from,to,speed=1\)\{return Math.max\(1000,30000\*REALTIME_SCALE\*seaDistance\(from,to\)\/120\/speed\);\}/);
});
test('all 13 curved routes reproduce exact source geometry and dense water-only positions across both approved coast versions',()=>{
 let counterpart=null;const {oldGroundArc,newGroundArc}=proof.secondaryCoast;
 if(world.landPath.includes(oldGroundArc))counterpart={...world,landPath:world.landPath.replace(oldGroundArc,newGroundArc)};
 else if(world.landPath.includes(newGroundArc))counterpart={...world,landPath:world.landPath.replace(newGroundArc,oldGroundArc)};
 const r=buildAtlanticRoutes(world,atlas,proof.plans,counterpart);
 let samples=0;for(const [k,v] of Object.entries(r)){const q=atlas.sea[k],p=proof.plans[k];assert.deepEqual(v.points,q.points,k);assert.deepEqual(v.points[0],{x:atlas.portApproaches[p.from].x,y:atlas.portApproaches[p.from].y});assert.deepEqual(v.points.at(-1),{x:atlas.portApproaches[p.to].x,y:atlas.portApproaches[p.to].y});assert.equal(v.samples,proof.validation.per[k].samples);samples+=v.samples;}
 assert.equal(samples,135414);assert.ok(r['hafnarfjordur:plymouth'].points.some(p=>p.x<0));assert.ok(r['cork:hafnarfjordur'].points.some(p=>p.x<0));
});
function reachable(src,to,removed=null){const q=[src],seen=new Set(q);for(let i=0;i<q.length;i++){let a=q[i];if(a===to)return true;for(const e of lanes){if(pair(...e)===removed||!e.includes(a))continue;const b=e.find(p=>p!==a);if(!seen.has(b)){seen.add(b);q.push(b);}}}return false;}
test('real alternative sea paths after Iceland outbound-edge failure and every Danish/Norwegian existing port has at least two legal lanes',()=>{
 const ports=new Set(lanes.flat());assert.ok(ports.size>=56);for(const id of ports)assert.ok(reachable('hafnarfjordur',id),id);
 for(const id of ['hafnarfjordur','torshavn','bergen','trondheim','oslo','copenhagen','aarhus','aalborg'])assert.ok(lanes.filter(e=>e.includes(id)).length>=2,id);
 assert.ok(lanes.filter(e=>e.includes('hafnarfjordur')).length>=5);
 for(const [dest,x] of Object.entries(proof.graph.destinations)){assert.ok(reachable('hafnarfjordur',dest),dest);assert.ok(reachable('hafnarfjordur',dest,x.excludedFirst),'alternative '+dest);}
 assert.ok(lanes.some(e=>pair(...e)==='aalborg:gothenburg'));assert.ok(lanes.some(e=>pair(...e)==='malmo:stockholm'));assert.ok(lanes.some(e=>pair(...e)==='torshavn:trondheim'));
});
