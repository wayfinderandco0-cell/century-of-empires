'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),terrain=require('../data/terrain-land-routes-1780.json'),proof=require('../data/deferred-naval-mapping-1780-source.json'),{makeWaterMask,buildAtlanticRoutes}=require('../scripts/generate-atlantic-access-1780.cjs');
const server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8'),lanes=JSON.parse(server.match(/const SEA_LANES=(\[\[.*?\]\])/)[1]),pair=(a,b)=>[a,b].sort().join(':'),by=new Map(world.regions.map(r=>[r.id,r]));
const pointArea=s=>Math.abs(s.split('M').filter(Boolean).reduce((total,ring)=>{const p=[...ring.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]);return total+p.reduce((v,q,i)=>{const r=p[(i+1)%p.length];return v+q[0]*r[1]-r[0]*q[1]},0)/2},0));
test('historically grounded Bristol Channel real coast and outer King Road approach preserve both GB home cells and metadata',()=>{
 assert.equal(proof.referenceYear,1780);assert.ok(world.landPath.includes(proof.bristol.newGroundRing));assert.ok(!world.landPath.includes(proof.bristol.oldGroundRing));
 for(const old of proof.bristol.oldHomeRows){const r=by.get(old.id);assert.deepEqual({...r,path:null},{...old,path:null});assert.ok(r.path.includes(proof.bristol.newHomePaths[r.id]));assert.ok(!makeWaterMask(world.landPath)(r.x,r.y));assert.ok(!makeWaterMask(r.path)(r.x,r.y));assert.equal(r.owner,'GB');}
 assert.deepEqual(atlas.portApproaches.bristol,proof.bristol.approach);assert.ok(makeWaterMask(world.landPath)(atlas.portApproaches.bristol.x,atlas.portApproaches.bristol.y));assert.ok(proof.bristol.approachAnchorDistance<5);assert.equal(proof.bristol.overlap,0);assert.equal(proof.bristol.gap,0);assert.equal(proof.bristol.extra,0);
 for(const [k,r] of Object.entries(proof.bristol.stats))assert.ok(Math.abs(pointArea(proof.bristol.newHomePaths[k])-r.area)<.005,k);
});
test('all 123 prior legal lanes are mapped without topology changes; former deferred routes exact source-water paths',()=>{
 assert.equal(proof.oldLegalCount,123);assert.equal(proof.oldMappedCount,119);assert.equal(proof.newMappedCount,123);assert.ok(lanes.length>=123);for(const e of lanes)assert.ok(atlas.sea[pair(...e)],pair(...e));for(const k of proof.priorMappedKeys)assert.ok(atlas.sea[k]);for(const k of proof.newMappedKeys){assert.ok(atlas.routeGeneration.manualValidated.includes(k));assert.ok(!atlas.routeGeneration.deferred[k]);assert.equal(atlas.sea[k].arcLengthProgress,true);assert.equal(atlas.sea[k].validFromYear,1780);}
 const {oldGroundArc,newGroundArc}=proof.westernFrance;const other=world.landPath.includes(oldGroundArc)?{...world,landPath:world.landPath.replace(oldGroundArc,newGroundArc)}:world.landPath.includes(newGroundArc)?{...world,landPath:world.landPath.replace(newGroundArc,oldGroundArc)}:null;
 const r=buildAtlanticRoutes(world,atlas,proof.plans,other);let count=0;for(const [k,v] of Object.entries(r)){assert.deepEqual(v.points,atlas.sea[k].points,k);assert.equal(v.samples,proof.validation.newRoutes[k].samples);count+=v.samples;}assert.equal(count,27461);
 for(const [k,r] of Object.entries(proof.terrain.newRecords))assert.deepEqual(terrain.records[k],r,k);assert.ok(terrain.legal>=215);assert.ok(Object.keys(terrain.records).length>=170);
});
test('dense closed-ring water validation for all mapped source paths in exact old/new French coastline combinations',()=>{
 const {oldGroundArc,newGroundArc,oldSea,newSea}=proof.westernFrance,old=world.landPath.includes(oldGroundArc),now=world.landPath.includes(newGroundArc);assert.ok(old||now);
 const coastLive=old?world.landPath:world.landPath.replace(newGroundArc,oldGroundArc),coastFrance=now?world.landPath:world.landPath.replace(oldGroundArc,newGroundArc),wet1=makeWaterMask(coastLive),wet2=makeWaterMask(coastFrance);
 let total1=0,total2=0;function sample(r,wet){let n=0;for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i],m=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/.04));for(let j=0;j<=m;j++){const x=a.x+(b.x-a.x)*j/m,y=a.y+(b.y-a.y)*j/m;assert.ok(wet(x,y),'actual land crossing '+r.from+':'+r.to);n++;}}return n;}
 for(const k of [...proof.priorMappedKeys,...proof.newMappedKeys]){total1+=sample(oldSea[k]||atlas.sea[k],wet1);total2+=sample(newSea[k]||atlas.sea[k],wet2);}
 assert.equal(total1,659611);assert.equal(total2,659968);
});
