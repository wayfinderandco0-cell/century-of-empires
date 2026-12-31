'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {proof,hash,blob,preHelsinkiWorld,preHelsinkiAtlas}=require('./helsinki-coast-compat.cjs');
const w=require('../data/world.json'),a=require('../data/route-atlas-1780.json'),script=fs.readFileSync(require.resolve('../server.js'),'utf8');
const {applyLandTravelGeography,landAccessPoint}=require('../land-travel-geography.cjs'),terrain=require('../data/terrain-land-routes-1780.json').records;
const pair=(a,b)=>[a,b].sort().join(':');
function graph(w){w=structuredClone(w);const blocked=new Set(JSON.parse(script.match(/const seaOnly=(\[.*?\]);/)[1].replaceAll("'","\"")).map(([a,b])=>pair(a,b)));for(const p of w.regions)p.neighbors=p.neighbors.filter(id=>!blocked.has(pair(p.id,id)));w.landWaypoints={...(w.splitRouteWaypoints||{}),'helsinki:stockholm':[{x:960,y:100},{x:810,y:100}]};applyLandTravelGeography(w);return w;}
const coords=s=>[...s.matchAll(/(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/g)].map(m=>({x:Number(m[1]),y:Number(m[2])}));
const newDelta=[coords(proof.ground.newEdge),...proof.ground.islandRings.match(/M[^Z]+Z/g).map(coords)];
const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function winding(r,p){let n=0;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[j],b=r[i],z=cross(a,b,p);if(a.y<=p.y&&b.y>p.y&&z>0)n++;if(a.y>p.y&&b.y<=p.y&&z<0)n--;}return n;}
const bounds=r=>({x0:Math.min(...r.map(p=>p.x)),x1:Math.max(...r.map(p=>p.x)),y0:Math.min(...r.map(p=>p.y)),y1:Math.max(...r.map(p=>p.y))});
function overlap(a,b){return a.x0<=b.x1&&a.x1>=b.x0&&a.y0<=b.y1&&a.y1>=b.y0;}
const bbox=bounds(newDelta.flat());
function intersects(a,b,c,d){if(!overlap(bounds([a,b]),bounds([c,d])))return false;return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0;}
function clear(pts,key){for(const p of pts)assert.ok(!newDelta.some(r=>winding(r,p)),key+' within new land');for(let i=1;i<pts.length;i++){const x=pts[i-1],y=pts[i];if(!overlap(bbox,bounds([x,y])))continue;for(const r of newDelta)for(let j=0,k=r.length-1;j<r.length;k=j++)assert.ok(!intersects(x,y,r[k],r[j]),key+' crosses new shoreline');}}
test('Helsinki narrow shared island and coast patch reverses to the exact qualified world and atlas',()=>{
 assert.equal(blob(w),proof.candidateWorldBlob);assert.equal(blob(a),proof.candidateAtlasBlob);
 const old=preHelsinkiWorld(w),oldA=preHelsinkiAtlas(a);assert.equal(blob(old),proof.baseWorldBlob);assert.equal(blob(oldA),proof.baseAtlasBlob);
 assert.equal(w.regions.length,122);assert.deepEqual(w.regions.map(({path,...r})=>r),old.regions.map(({path,...r})=>r));
 assert.equal(w.regions.find(r=>r.id==='helsinki').owner,'SW');assert.equal(hash(w.landPath),proof.ground.afterSha256);assert.equal(proof.region.newEdge,proof.ground.newEdge);assert.equal(proof.region.islandRings,proof.ground.islandRings);
 assert.ok(proof.ground.addedArea>.68&&proof.ground.addedArea<.70);assert.ok(proof.ground.removedArea<1e-6);
 assert.equal(Object.keys(a.sea).length,124);assert.equal(Object.keys(a.portApproaches).length,56);assert.deepEqual(Object.keys(a.sea),Object.keys(oldA.sea));
});
test('all 207 effective roads, 122 settlement/access anchors and 124 sea lanes avoid the new shore',()=>{
 const old=graph(preHelsinkiWorld(w)),now=graph(w),by=new Map(now.regions.map(r=>[r.id,r]));
 assert.deepEqual(now.landAccessAnchors,old.landAccessAnchors);assert.deepEqual(now.landWaypoints,old.landWaypoints);
 const seen=new Set();for(const r of now.regions){clear([r,landAccessPoint(now,r)],r.id);for(const id of r.landNeighbors){const k=pair(r.id,id);assert.ok(by.get(id).landNeighbors.includes(r.id));if(seen.has(k))continue;seen.add(k);const [from,to]=k.split(':');const via=a.land[k]?.waypoints||terrain[k]?.waypoints||now.landWaypoints[k]||[];clear([landAccessPoint(now,by.get(from)),...via,landAccessPoint(now,by.get(to))],k);}}
 assert.equal(seen.size,207);const lanes=JSON.parse(script.match(/const SEA_LANES=(\[.*?\])\.filter/)[1]).filter(v=>v.every(id=>by.has(id)));assert.equal(lanes.length,124);
 for(const [f,t] of lanes)clear(a.sea[pair(f,t)].points,pair(f,t));for(const [k,p] of Object.entries(a.portApproaches))clear([p],k);
});
test('real fleet position function aligns new docked and both-direction route endpoints; old city ETA and point-count continuity remain',()=>{
 const now=graph(w),BYID=new Map(now.regions.map(r=>[r.id,r])),ROUTE_ATLAS=a,WORLD=now,SHIPS={frigate:{speed:1}},REALTIME_SCALE=1;
 const names=['seaDistance','seaLegTime','routePosition','seaArcPoint','fleetPosition'];
 const extracted=names.map(n=>{const lines=script.split('\n');const i=lines.findIndex(l=>l.startsWith('function '+n+'('));assert.ok(i>=0,n);return lines[i];}).join('\n');
 const ctx={BYID,WORLD,ROUTE_ATLAS,SHIPS,REALTIME_SCALE,atlasCampaignYear:()=>1780,atlasRouteRecord:(kind,k)=>a[kind]?.[k],seaGeometry:(f,t)=>{const r=a.sea[pair(f,t)];return r.from===f?r.points:[...r.points].reverse();}};
 vm.createContext(ctx);vm.runInContext('const seaArcLengths=new WeakMap();\n'+extracted,ctx);
 const target=a.portApproaches.helsinki,oldA=preHelsinkiAtlas(a);assert.equal(target.stationaryAtApproach,true);assert.notEqual(BYID.get('helsinki').x,target.x);
 const at=100000;for(const [k,r] of Object.entries(a.sea).filter(([k])=>k.includes('helsinki'))){const oth=k.split(':').find(x=>x!=='helsinki'),dur=ctx.seaLegTime('helsinki',oth,1);assert.equal(r.points.length,oldA.sea[k].points.length);assert.ok(dur>0);
 const idle=ctx.fleetPosition({location:'helsinki',shipType:'frigate',route:[]},at);const go=ctx.fleetPosition({location:'helsinki',shipType:'frigate',route:[oth],arriveAt:at+dur},at);const arrive=ctx.fleetPosition({location:oth,shipType:'frigate',route:['helsinki'],arriveAt:at},at);
 for(const p of [idle,go,arrive]){assert.ok(Math.abs(p.x-target.x)<1e-6,k);assert.ok(Math.abs(p.y-target.y)<1e-6,k);}
 }
});
