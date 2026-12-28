'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),terrain=require('../data/terrain-land-routes-1780.json'),proof=require('../data/combined-naval-atlas-1780-source.json'),deferred=require('../data/deferred-naval-mapping-1780-source.json'),{buildAtlanticRoutes,makeWaterMask}=require('../scripts/generate-atlantic-access-1780.cjs');
const sha=o=>crypto.createHash('sha256').update(JSON.stringify(o),'utf8').digest('hex'),pair=(a,b)=>[a,b].sort().join(':'),server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8'),lanes=JSON.parse(server.match(/const SEA_LANES=(\[\[.*?\]\])/)[1]);
test('combined closed-scope geographic correction retains all122 region IDs and non-path ownership/resource/anchor metadata, exact124 route records',()=>{
 const e=proof.expected,h=proof.hashes;assert.equal(world.regions.length,e.regions);assert.equal(lanes.length,e.legalSea);assert.equal(Object.keys(atlas.sea).length,e.mappedSea);assert.equal(atlas.routeGeneration.selectedLanes.length,e.selectedSea);assert.equal(atlas.routeGeneration.manualValidated.length,e.manualSea);
 for(const r of world.regions){assert.equal(sha(r),h.expectedRegions[r.id],r.id+' exact revised source');assert.equal(sha({...r,path:null}),h.baselineRegionMeta[r.id],r.id+' ownership, settlement, resource, yield, route topology');}
 for(const [k,r] of Object.entries(atlas.sea))assert.equal(sha(r),h.expectedSea[k],k+' exact geometry');
 assert.deepEqual(Object.keys(h.baselineRegions).filter(k=>h.baselineRegions[k]!==h.expectedRegions[k]),e.oldRegionPathsChanged);
 assert.deepEqual(Object.keys(h.baselineSea).filter(k=>h.baselineSea[k]!==h.expectedSea[k]),e.oldMappedRecordsChanged);
 for(const e of lanes)assert.ok(atlas.sea[pair(...e)],pair(...e)+' legal port path must be mapped');assert.equal(terrain.legal,e.legalLand);assert.equal(terrain.authored,e.landAuthored);assert.equal(Object.keys(terrain.records).length,e.landInferred);assert.equal(Object.keys(terrain.deferred).length,e.landDeferred);
});
test('Bristol–Plymouth actual source route replaces last avoidable port bridge; geometric strait remains',()=>{
 const other={...world,landPath:world.landPath.replace(deferred.westernFrance.newGroundArc,deferred.westernFrance.oldGroundArc)},r=buildAtlanticRoutes(world,atlas,proof.bristolAlternative.plan,other)['bristol:plymouth'];assert.deepEqual(r.points,atlas.sea['bristol:plymouth'].points);assert.equal(r.samples,4021);assert.equal(atlas.sea['bristol:plymouth'].arcLengthProgress,true);
 const ports=[...new Set(lanes.flat())];assert.equal(ports.length,56);for(const p of ports)assert.ok(lanes.filter(e=>e.includes(p)).length>=2,p);
 function reachable(remove){const seen=new Set([ports[0]]),q=[ports[0]];for(let i=0;i<q.length;i++)for(const e of lanes){if(pair(...e)===remove||!e.includes(q[i]))continue;const n=e.find(x=>x!==q[i]);if(!seen.has(n)){seen.add(n);q.push(n);}}return seen.size;}
 for(const e of lanes)assert.equal(reachable(pair(...e)),56,'no single legal sea edge disconnects a port');
 assert.equal(proof.graph.bridges.length,0);assert.deepEqual(proof.graph.articulation,['constantinople']);assert.equal(proof.dense.total,663989);assert.equal(proof.dense.oldTotal,663632);assert.equal(proof.dense.hits.length,0);
});
