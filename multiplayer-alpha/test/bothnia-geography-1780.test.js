'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),terrain=require('../data/terrain-land-routes-1780.json'),geo=require('../data/land-travel-geography-1780.json');
const {preBothnia:priorData,proof}=require('./bothnia-geography-compat.cjs'),{makeWaterMask,strictCrossMask}=require('../scripts/generate-atlantic-access-1780.cjs'),{applyLandTravelGeography,landAccessPoint}=require('../land-travel-geography.cjs');
const before=priorData('world',world),oldAtlas=priorData('route-atlas-1780',atlas),oldTerrain=priorData('terrain-land-routes-1780',terrain),oldGeo=priorData('land-travel-geography-1780',geo);
const pair=(a,b)=>[a,b].sort().join(':'),points=d=>[...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]);
function graph(w){const server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8'),seaOnly=JSON.parse(server.match(/const seaOnly=(\[\[.*?\]\]);/)[1].replaceAll("'",'"')),blocked=new Set(seaOnly.map(e=>pair(...e))),v=structuredClone(w);for(const r of v.regions)r.neighbors=r.neighbors.filter(id=>!blocked.has(pair(r.id,id)));v.landWaypoints={...(v.splitRouteWaypoints||{}),'helsinki:stockholm':[{x:960,y:100},{x:810,y:100}]};applyLandTravelGeography(v);return v;}
function samples(pts,step,fn){let count=0;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/step));for(let j=0;j<=n;j++){count++;fn(a.x+(b.x-a.x)*j/n,a.y+(b.y-a.y)*j/n,a,b);}}return count;}
test('source pinned exact inverse, geography layers preserve all settlement and economic metadata, 122 IDs, unchanged political and legal routes',()=>{
 assert.equal(proof.source.sha256,'e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc');
 assert.deepEqual(Object.keys(proof.oldPaths).sort(),['abo','falun','helsinki','stockholm','uppsala']);assert.equal(world.regions.length,122);
 assert.deepEqual(world.regions.map(({path,...r})=>r),before.regions.map(({path,...r})=>r));
 assert.deepEqual(Object.keys(proof.sea).sort(),Object.keys(atlas.sea).filter(k=>JSON.stringify(atlas.sea[k])!==JSON.stringify(oldAtlas.sea[k])).sort());assert.deepEqual(Object.keys(proof.sea).sort(),['abo:stockholm','copenhagen:stockholm','gothenburg:stockholm','helsinki:stockholm','koenigsberg:stockholm','malmo:stockholm','st_petersburg:stockholm','stettin:stockholm']);assert.deepEqual(Object.keys(proof.terrain).sort(),['abo:helsinki','helsinki:st_petersburg']);
 assert.deepEqual(Object.keys(atlas.sea),Object.keys(oldAtlas.sea));assert.equal(Object.keys(atlas.sea).length,124);assert.deepEqual({...atlas.portApproaches,stockholm:oldAtlas.portApproaches.stockholm},oldAtlas.portApproaches);assert.deepEqual([atlas.portApproaches.stockholm.x,atlas.portApproaches.stockholm.y],[790.916,356.597]);assert.equal(atlas.portApproaches.stockholm.historicalGateway,true);assert.deepEqual(atlas.portApproaches.stockholm.stationaryWaterBox,proof.stationaryGateway.stationaryWaterBox);for(const [dx,dy]of [[0,0],[-.1,0],[.1,0],[0,-.1],[0,.1]])assert.ok(makeWaterMask(world.landPath)(790.916+dx,356.597+dy));assert.equal(makeWaterMask(world.landPath)(oldAtlas.portApproaches.stockholm.x,oldAtlas.portApproaches.stockholm.y),false);assert.equal(Object.keys(atlas.portApproaches).length,56);
 assert.deepEqual(geo.blocked,oldGeo.blocked);assert.deepEqual(geo.waypointOverrides,oldGeo.waypointOverrides);assert.deepEqual(geo.landAccessAnchors.stockholm,{x:782.73,y:350.38});assert.deepEqual({...geo.landAccessAnchors,stockholm:undefined},{...oldGeo.landAccessAnchors,stockholm:undefined});assert.ok(!makeWaterMask(world.landPath)(782.73,350.38));
 const edges=w=>new Set(graph(w).regions.flatMap(r=>r.landNeighbors.map(id=>pair(id,r.id))));assert.equal(edges(world).size,208);assert.deepEqual(edges(world),edges(before));
 for(const id of ['amsterdam','rotterdam','leeuwarden','edinburgh','gothenburg','malmo','copenhagen']){const a=world.regions.find(r=>r.id===id),b=before.regions.find(r=>r.id===id);assert.equal(a.x,b.x);assert.equal(a.y,b.y);if(!proof.oldPaths[id])assert.equal(a.path,b.path);}
 assert.equal(proof.physicalMetrics.sourceArc.vertices,3100);assert.equal(proof.islands.sourcePolygons.length,48);assert.ok(proof.islands.sourcePolygons.every(p=>p.oldLand===0&&p.modeled.length===0));assert.ok(proof.physicalMetrics.shared.every(q=>q[2].every(r=>r[1]==='SW')));assert.equal(proof.sharedSameOwnerSeams.length,3);assert.equal(terrain.records['abo:helsinki'].source,'period-great-coastal-road-1555-1780');assert.equal(terrain.records['helsinki:st_petersburg'].source,'period-great-coastal-road-1555-1780');
});
test('all actual 124 sea lanes and 56 offshore approaches are water-only: continuous exact coast intersections and dense .04 samples',()=>{
 const wet=makeWaterMask(world.landPath),cross=strictCrossMask(world.landPath);let count=0;
 for(const [key,r]of Object.entries(atlas.sea)){
  assert.deepEqual(r.points[0],oldAtlas.sea[key].points[0],key+' first approach');
  assert.deepEqual(r.points.at(-1),r.to==='stockholm'?{x:790.916,y:356.597}:oldAtlas.sea[key].points.at(-1),key+' last approach');
  for(let j=1;j<r.points.length;j++){assert.notDeepEqual(r.points[j-1],r.points[j],key);assert.equal(cross(r.points[j-1],r.points[j]).length,0,key+' exact coastline crossing');}
  count+=samples(r.points,.04,(x,y)=>assert.ok(wet(x,y),key+' sea point '+x+','+y));
 }assert.ok(count>550000);for(const [id,q]of Object.entries(atlas.portApproaches))assert.ok(wet(q.x,q.y),id+' dry harbor');
});
test('all 208 actual land roads preserve legally traversed province pairs, exact shore intersections and dry samples; Copenhagen land marker remains dry',()=>{
 const v=graph(world),by=new Map(v.regions.map(r=>[r.id,r])),wet=makeWaterMask(v.landPath),cross=strictCrossMask(v.landPath),seen=new Set();let count=0;
 for(const r of v.regions)for(const id of r.landNeighbors){const key=pair(id,r.id);if(seen.has(key))continue;seen.add(key);const [from,to]=key.split(':'),a=landAccessPoint(v,by.get(from)),b=landAccessPoint(v,by.get(to)),record=atlas.land[key]||terrain.records[key],via=record?(record.from===from?record.waypoints:record.waypoints.slice().reverse()):v.landWaypoints[key]||[],aw=makeWaterMask(a.path),bw=makeWaterMask(b.path),pts=[a,...via,b];for(let i=1;i<pts.length;i++)assert.equal(cross(pts[i-1],pts[i]).length,0,key+' exact coastline crossing');count+=samples(pts,.04,(x,y)=>assert.ok(!wet(x,y)&&(!aw(x,y)||!bw(x,y)),key+' unauthorized pair or water '+x+','+y));}
 assert.equal(seen.size,208);assert.ok(count>380000);const c=landAccessPoint(v,by.get('copenhagen'));assert.ok(!wet(c.x,c.y)&&!makeWaterMask(c.path)(c.x,c.y));assert.deepEqual([c.x,c.y],[646.06,444.26]);
});
test('current modified region ownership agrees with the base land mask; no new overlap, persistent dry land retains nation',()=>{
 const make=w=>w.regions.map(r=>{const p=points(r.path),box=[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))];return {r,box,wet:makeWaterMask(r.path)};}).filter(({box:b})=>b[0]<1000&&b[2]>700&&b[1]<440&&b[3]>100);
 const now=make(world),old=make(before),newWet=makeWaterMask(world.landPath),oldWet=makeWaterMask(before.landPath),members=(rs,x,y)=>rs.filter(({box:b,wet})=>b[0]<=x&&x<=b[2]&&b[1]<=y&&y<=b[3]&&!wet(x,y));
 let added=0,removed=0,n=0;
 for(let x=700.113;x<1000;x+=.25)for(let y=100.137;y<440;y+=.25){const a=oldWet(x,y),b=newWet(x,y),p=members(old,x,y),q=members(now,x,y);if(a!==b){if(a)added++;else removed++;assert.equal(q.length,b?0:1,'mask/territory mismatch at '+x+','+y);}if(p.length<2)assert.ok(q.length<2,'new territory overlap '+x+','+y);if(!a&&!b&&p.length===1&&q.length===1)assert.equal(q[0].r.owner,p[0].r.owner,'dry land national ownership changed');n++;}
 assert.equal(added,16771);assert.equal(removed,20783);assert.equal(n,1632000);
});
