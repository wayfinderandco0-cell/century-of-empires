'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {proof,hash,blob,preMarmaraWorld,preMarmaraRegion}=require('./marmara-gulf-compat.cjs');
const {preHelsinkiWorld,preHelsinkiAtlas}=require('./helsinki-coast-compat.cjs');
const current=preHelsinkiWorld(require('../data/world.json')),atlas=preHelsinkiAtlas(require('../data/route-atlas-1780.json')),terrain=require('../data/terrain-land-routes-1780.json').records,engine=fs.readFileSync(require.resolve('../server.js'),'utf8');
const {applyLandTravelGeography,landAccessPoint}=require('../land-travel-geography.cjs');
const pair=(a,b)=>[a,b].sort().join(':');
function graph(w){
 w=structuredClone(w);const blocked=new Set(JSON.parse(engine.match(/const seaOnly=(\[.*?\]);/)[1].replaceAll("'",'"')).map(([a,b])=>pair(a,b)));
 for(const p of w.regions)p.neighbors=p.neighbors.filter(id=>!blocked.has(pair(p.id,id)));
 w.landWaypoints={...(w.splitRouteWaypoints||{}),'helsinki:stockholm':[{x:960,y:100},{x:810,y:100}]};
 applyLandTravelGeography(w);return w;
}
const coords=s=>[...s.matchAll(/(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/g)].map(m=>({x:Number(m[1]),y:Number(m[2])}));
const boundary=coords(proof.ground.newEdge),rings=[boundary,...proof.ground.islandRings.match(/M[^Z]+Z/g).map(coords)];
function bounds(r){return {x0:Math.min(...r.map(p=>p.x)),x1:Math.max(...r.map(p=>p.x)),y0:Math.min(...r.map(p=>p.y)),y1:Math.max(...r.map(p=>p.y))};}
function overlap(a,b){return a.x0<=b.x1&&a.x1>=b.x0&&a.y0<=b.y1&&a.y1>=b.y0;}
const bbox=bounds(boundary),cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function intersects(a,b,c,d){if(!overlap(bounds([a,b]),bounds([c,d])))return false;return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0;}
function winding(r,p){let n=0;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[j],b=r[i],z=cross(a,b,p);if(a.y<=p.y&&b.y>p.y&&z>0)n++;if(a.y>p.y&&b.y<=p.y&&z<0)n--;}return n;}
function unchangedPoint(p,label){if(!overlap(bbox,bounds([p])))return;assert.equal(winding(boundary,p),0,label+' in changed shoreline area');}
function unchangedLine(pts,label){for(const p of pts)unchangedPoint(p,label);for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];if(!overlap(bbox,bounds([a,b])))continue;for(const r of rings)for(let k=0,j=r.length-1;k<r.length;j=k++)assert.ok(!intersects(a,b,r[j],r[k]),label+' intersects reconstructed coast');}}
test('Marmara pilot reverses to exact verified world and changes no territory fields beyond shared coast',()=>{
 assert.equal(hash(current.landPath),proof.ground.afterSha256);const old=preMarmaraWorld(current);assert.equal(blob(old),proof.baseWorldBlob);
 assert.equal(current.regions.length,122);assert.equal(old.regions.length,122);
 assert.deepEqual({...current,landPath:old.landPath,regions:current.regions.map(preMarmaraRegion)},old);
 assert.deepEqual(coords(proof.ground.newEdge),coords(proof.region.newEdge));assert.equal(proof.ground.islandRings,proof.region.islandRings);
 assert.equal(proof.ground.islandAreas.length,6);
 assert.ok(proof.ground.removeArea>52&&proof.ground.removeArea<53);
 const p=current.regions.find(v=>v.id==='constantinople');assert.equal(p.owner,'OT');assert.equal(hash(p.path),proof.region.afterSha256);
});
test('all authoritative land edges, effective anchors and sea lanes remain unchanged and geometrically clear of the reconstructed coast',()=>{
 const old=graph(preMarmaraWorld(current)),now=graph(current),by=new Map(now.regions.map(p=>[p.id,p]));
 assert.deepEqual(now.regions.map(({path,...r})=>r),old.regions.map(({path,...r})=>r));assert.deepEqual(now.landAccessAnchors,old.landAccessAnchors);assert.deepEqual(now.landWaypoints,old.landWaypoints);
 const seen=new Set();for(const p of now.regions){const a=landAccessPoint(now,p);unchangedPoint(p,p.id+' town');unchangedPoint(a,p.id+' effective anchor');
  for(const id of p.landNeighbors){const q=by.get(id),k=pair(p.id,id);assert.ok(q.landNeighbors.includes(p.id));if(seen.has(k))continue;seen.add(k);
   const from=by.get(k.split(':')[0]),to=by.get(k.split(':')[1]);const via=atlas.land?.[k]?.waypoints||terrain[k]?.waypoints||now.landWaypoints[k]||[];
   unchangedLine([landAccessPoint(now,from),...via,landAccessPoint(now,to)],k);
  }
 }
 assert.equal(seen.size,207);
 const lanes=JSON.parse(engine.match(/const SEA_LANES=(\[.*?\])\.filter/)[1]).filter(v=>v.every(id=>by.has(id)));
 assert.equal(lanes.length,124);
 for(const [a,b] of lanes){const k=pair(a,b);assert.ok(atlas.sea[k]?.points?.length,k+' authoritative sea record');unchangedLine(atlas.sea[k].points,k);}
 for(const [id,p] of Object.entries(atlas.portApproaches))if(Number.isFinite(p.x)&&Number.isFinite(p.y))unchangedPoint(p,id+' port approach');
});
test('Gulf has a continuous source-grounded water opening; documented Princes island stations remain dry',()=>{
 const region=current.regions.find(v=>v.id==='constantinople'),proj=atlas.projection;
 const land=s=>s.match(/M[^Z]+Z/g).map(coords);
 const gp=land(current.landPath),rp=land(region.path);
 const point=(lon,lat)=>({x:proj.xScale*lon+proj.xOffset,y:proj.yScale*Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))+proj.yOffset});
 for(const [lon,lat] of [[29.1180,40.8521],[29.1232,40.8401]]){const p=point(lon,lat);assert.notEqual(gp.reduce((n,r)=>n+winding(r,p),0),0);assert.notEqual(rp.reduce((n,r)=>n+winding(r,p),0),0);}
 const water=point(29.63,40.73);assert.notEqual(winding(boundary,water),0);assert.equal(gp.reduce((n,r)=>n+winding(r,water),0),0);assert.equal(rp.reduce((n,r)=>n+winding(r,water),0),0);
});
