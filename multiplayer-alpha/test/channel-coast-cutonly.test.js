'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),crypto=require('node:crypto'),fs=require('node:fs');
const world=require('../data/world.json'),proof=require('../data/channel-coast-cutonly-1780-source.json');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
test('source-backed cut only has exact inverse; every untouched province and strategic property preserved',()=>{
 assert.equal(sha(JSON.stringify(require("./sweden-sector-compat.cjs").preSwedenWorld(world),null,2)+'\n'),proof.candidateWorldSha256);
 assert.equal(sha(world.landPath),proof.candidateGroundSha256);
 assert.equal(world.landPath.split(proof.newEdge).length,2);
 const prior=require("./sweden-sector-compat.cjs").preSwedenWorld(world);const old={...prior,landPath:prior.landPath.replace(proof.newEdge,proof.oldEdge),regions:prior.regions.map(r=>{const q=proof.regions[r.id];if(!q)return r;assert.equal(r.path,q.newPath);return {...r,path:q.oldPath};})};
 assert.equal(sha(old.landPath),proof.baseGroundSha256);
 assert.equal(sha(JSON.stringify(old,null,2)+'\n'),proof.baseWorldSha256);
 assert.equal(proof.area.gained,0);assert.ok(proof.area.lost>227&&proof.area.lost<228);
 assert.equal(proof.routesChecked.sea,124);assert.equal(proof.routesChecked.anchors,122);assert.equal(proof.intersections.length,0);
});
const {makeWaterMask}=require('../scripts/generate-atlantic-access-1780.cjs'),{preChannelWorld}=require('./channel-coast-cutonly-compat.cjs'),{applyLandTravelGeography,landAccessPoint}=require('../land-travel-geography.cjs');
const atlas=require('../data/route-atlas-1780.json'),terrain=require('../data/terrain-land-routes-1780.json');
function scope(x,y){return x>=300&&x<=422&&y>=540&&y<=592;}
test('dense scan of the exact changed corridor preserves all dry ownership outside the removed coastline',()=>{
 const old=preChannelWorld(world),land0=makeWaterMask(old.landPath),land1=makeWaterMask(world.landPath);
 const ids=['nantes','rouen','lille'];
 const masks=w=>ids.map(id=>makeWaterMask(w.regions.find(q=>q.id===id).path));
 const p0=masks(old),p1=masks(world);
 let removed=0,retained=0;
 for(let x=300.037;x<422;x+=.25)for(let y=540.013;y<592;y+=.25){
  const [wet0,wet1]=[land0(x,y),land1(x,y)];assert.ok(!wet0||wet1,'unexpected dry gain');
  const r0=p0.map(p=>!p(x,y)),r1=p1.map(p=>!p(x,y));
  if(!wet0&&wet1){removed++;assert.ok(!r1.some(Boolean),'new ownership over removed sea');}
  if(!wet0&&!wet1){retained++;assert.deepEqual(r1,r0,'dry ownership changed');}
 }
 assert.ok(removed>3500&&retained>1000,{removed,retained});
});
test('actual 207 legal road routes and 124 sea lanes have identical old/new surface membership and province identity in affected corridor',()=>{
 const old=preChannelWorld(world),land0=makeWaterMask(old.landPath),land1=makeWaterMask(world.landPath),a=structuredClone(world);
 const seaOnly=JSON.parse(fs.readFileSync(require.resolve('../server.js'),'utf8').match(/const seaOnly=(\[\[.*?\]\]);/)[1].replaceAll("'",'"')),pair=(a,b)=>[a,b].sort().join(':'),blocked=new Set(seaOnly.map(x=>pair(...x)));
 for(const r of a.regions)r.neighbors=r.neighbors.filter(id=>!blocked.has(pair(r.id,id)));
 a.landWaypoints={...(a.splitRouteWaypoints||{}),'helsinki:stockholm':[{x:960,y:100},{x:810,y:100}]};applyLandTravelGeography(a);
 const by=new Map(a.regions.map(r=>[r.id,r])),roads=new Map();for(const r of a.regions)for(const id of r.landNeighbors){const k=pair(r.id,id);if(roads.has(k))continue;const [from,to]=k.split(':'),record=atlas.land[k]||terrain.records[k],via=record?(record.from===from?record.waypoints:record.waypoints.slice().reverse()):a.landWaypoints[k]||[];roads.set(k,[landAccessPoint(a,by.get(from)),...via,landAccessPoint(a,by.get(to))]);}
 assert.equal(roads.size,207);assert.equal(Object.keys(atlas.sea).length,124);
 const ids=['nantes','rouen','lille'],masks=w=>ids.map(id=>makeWaterMask(w.regions.find(q=>q.id===id).path)),p0=masks(old),p1=masks(world);
 let checked=0;for(const [k,q]of [...roads,...Object.entries(atlas.sea).map(([k,p])=>[k,p.points])])for(let i=1;i<q.length;i++){
  const u=q[i-1],v=q[i];if(Math.max(u.x,v.x)<300||Math.min(u.x,v.x)>422||Math.max(u.y,v.y)<540||Math.min(u.y,v.y)>592)continue;
  const steps=Math.max(1,Math.ceil(Math.hypot(v.x-u.x,v.y-u.y)/.075));for(let j=0;j<=steps;j++){let x=u.x+(v.x-u.x)*j/steps,y=u.y+(v.y-u.y)*j/steps;if(!scope(x,y))continue;assert.equal(land0(x,y),land1(x,y),k);assert.deepEqual(p0.map(m=>m(x,y)),p1.map(m=>m(x,y)),k+' route hit membership');checked++;}
 }
 assert.ok(checked>1000,checked);
});
