const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path'),world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),records=require('../data/terrain-land-routes-1780.json'),dem=require('../data/elevation-grid-1780-source.json'),{buildTerrainLandRoutes}=require('../scripts/generate-terrain-land-routes.cjs');
test('source-backed terrain-guided routes reproduce exact data, preserve authorized adjacency and existing routes',()=>{
 const root=path.join(__dirname,'..'),b=fs.readFileSync(path.join(root,'data/elevation-grid-1780.i16le'));assert.equal(crypto.createHash('sha256').update(b).digest('hex'),dem.binSha);const values=Array.from({length:b.length/2},(_,i)=>b.readInt16LE(i*2));
 const server=fs.readFileSync(path.join(root,'server.js'),'utf8'),blocked=JSON.parse(server.match(/const seaOnly=(\[\[.*?\]\]);/)[1].replaceAll("'",'"'));
 const result=buildTerrainLandRoutes(world,atlas,{...dem,values},blocked);assert.deepEqual(result.records,records.records);assert.deepEqual(result.deferred,records.deferred);assert.equal(result.legal,records.legal);assert.equal(result.authored,records.authored);
 assert.equal(records.legal,202);assert.equal(records.authored,35);assert.equal(Object.keys(records.records).length,158);assert.equal(Object.keys(records.deferred).length,9);
 assert.equal(Object.values(records.records).filter(r=>r.waypoints.length).length,152);
 for(const [k,r] of Object.entries(records.records)){assert.ok(!atlas.land[k]&&!world.splitRouteWaypoints?.[k]);assert.match(r.confidence,/inferred, not surveyed/);assert.equal(r.validFromYear,1780);assert.ok(world.regions.find(x=>x.id===r.from).neighbors.includes(r.to));}
});
