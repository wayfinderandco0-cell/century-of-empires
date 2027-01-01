'use strict';
const test=require('node:test'),fs=require('fs'),path=require('path'),assert=require('assert/strict'),{priorData,proof,blob}=require('./prussian-uplands-seams-compat.cjs'),w=require('./balkan-upland-seam-compat.cjs').priorData('world',require('../data/world.json')),base=priorData('world',w),atlas=require('./helsinki-coast-compat.cjs').preHelsinkiAtlas(require('../data/route-atlas-1780.json')),terrain=require('../data/terrain-land-routes-1780.json'),{makeWaterMask,strictCrossMask}=require('../scripts/generate-atlantic-access-1780.cjs'),{applyLandTravelGeography,landAccessPoint}=require('../land-travel-geography.cjs'),wet=makeWaterMask(w.landPath),cross=strictCrossMask(w.landPath),v={meta:proof.features};
test('source-pinned two Prussian upland sectors retain exact prior exterior, same-owner topology and source deviation under .04 map units',()=>{
assert.equal(blob(w),proof.blob.world.new);assert.equal(blob(base),proof.blob.world.old);assert.equal(w.landPath,base.landPath);
assert.deepEqual(w.regions.map(({path,...r})=>r),base.regions.map(({path,...r})=>r));
const changed=new Set(proof.features.flatMap(m=>m.ids));
assert.deepEqual(w.regions.filter(r=>!changed.has(r.id)),base.regions.filter(r=>!changed.has(r.id)));
const by=new Map(w.regions.map(r=>[r.id,r])),ob=new Map(base.regions.map(r=>[r.id,r]));
for(const m of proof.features){
 const [a,b]=m.ids.map(id=>by.get(id));assert.equal(a.owner,'PR');assert.equal(b.owner,'PR');
 const f=m.arc.join(' L'),r=m.arc.slice().reverse().join(' L');
 // The Harz continuation shares the pre-existing terminus. The existing endpoint already remains in both original strings at its original precision.
 const arc=m.ids[0]==='magdeburg'?m.arc.slice(0,-1):m.arc;
 const forward=arc.join(' L'),reverse=arc.slice().reverse().join(' L');
 assert.ok((a.path.includes(forward)&&b.path.includes(reverse))||(a.path.includes(reverse)&&b.path.includes(forward)));
 assert.ok(m.maxVertexDeviation<.04&&m.maxBackSampleDeviation<.04);
 assert.ok(m.sourceCatchments.every(q=>!/kanal|fluter|graben|polder/i.test(q.name)));
}
const boundary=(regions)=>{const edges=new Map();for(const r of regions)for(const ring of r.path.split('M').filter(Boolean)){const pts=[...ring.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]].join(','));for(let i=0;i<pts.length;i++){const x=pts[i],y=pts[(i+1)%pts.length];if(x===y)continue;const key=[x,y].sort().join('|'),dir=x<y?1:-1;edges.set(key,(edges.get(key)||0)+dir);}}return [...edges].filter(([,d])=>d!==0).sort();}
assert.deepEqual(boundary([...changed].map(id=>by.get(id))),boundary([...changed].map(id=>ob.get(id))),'exact three-sector outer boundary');
assert.equal(proof.source.license,'CC BY 4.0');
});
test('source lobe exchange is gap-free and confined to its original dry same-owner pair; 144796 probes',()=>{
const by=new Map(w.regions.map(r=>[r.id,r])),ob=new Map(base.regions.map(r=>[r.id,r]));
for(const z of v.meta){const [x0,y0,x1,y1]=z.box,ow=z.ids.map(id=>makeWaterMask(ob.get(id).path)),nw=z.ids.map(id=>makeWaterMask(by.get(id).path)),third=w.regions.filter(r=>!z.ids.includes(r.id)).map(r=>makeWaterMask(r.path));let changes=0,samples=0,delta=[0,0];for(let x=x0-.317;x<x1+.4;x+=.04)for(let y=y0-.129;y<y1+.4;y+=.04){const a=ow.map(f=>!f(x,y)),b=nw.map(f=>!f(x,y));assert.equal(a.filter(Boolean).length,b.filter(Boolean).length,z.ids.join(":")+' gap '+x+' '+y);assert.ok(b.filter(Boolean).length<=1,z.ids.join(":")+' pair overlap '+x+' '+y);if(a[0]!==b[0]){assert.ok(!wet(x,y));assert.ok(third.every(f=>f(x,y)),z.ids.join(":")+' third membership '+x+' '+y);changes++;delta[0]+=Number(b[0])-Number(a[0]);delta[1]+=Number(b[1])-Number(a[1]);}samples++;}assert.deepEqual([samples,changes],z.ids[0]==='potsdam'?[91120,15375]:[53676,17370]);console.log(z.ids.join(":"),samples,changes,delta.map(i=>i*.04*.04));}
});
test('all existing dry anchors and 207 roads/124 lanes remain legal, with exact unchanged sampling counts',()=>{
const w=structuredClone(require('./balkan-upland-seam-compat.cjs').priorData('world',require('../data/world.json'))),by=new Map(w.regions.map(r=>[r.id,r])),ob=new Map(base.regions.map(r=>[r.id,r]));
const server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8'),pair=(a,b)=>[a,b].sort().join(':'),seaOnly=JSON.parse(server.match(/const seaOnly=(\[\[.*?\]\]);/)[1].replaceAll("'","\"")),blocked=new Set(seaOnly.map(e=>pair(...e)));for(const r of w.regions)r.neighbors=r.neighbors.filter(id=>!blocked.has(pair(r.id,id)));w.landWaypoints={...(w.splitRouteWaypoints||{}),'helsinki:stockholm':[{x:960,y:100},{x:810,y:100}]};applyLandTravelGeography(w);let anchors=0;for(const r of w.regions){const po=landAccessPoint(w,r);assert.ok(!wet(po.x,po.y)&&!makeWaterMask(r.path)(po.x,po.y),r.id+' land anchor');assert.equal(makeWaterMask(r.path)(r.x,r.y),makeWaterMask(ob.get(r.id).path)(r.x,r.y),r.id+' unchanged raw town membership');anchors++;}
const seen=new Set();function sample(pts,fn){let k=0;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/.04));assert.equal(cross(a,b).length,0);for(let j=0;j<=n;j++){k++;fn(a.x+(b.x-a.x)*j/n,a.y+(b.y-a.y)*j/n);}}return k;}
let ns=0,nl=0;for(const [key,rec]of Object.entries(atlas.sea))ns+=sample(rec.points,(x,y)=>assert.ok(wet(x,y),key));for(const r of w.regions)for(const id of r.landNeighbors){const key=pair(r.id,id);assert.ok(by.get(id).landNeighbors.includes(r.id));if(seen.has(key))continue;seen.add(key);const [from,to]=key.split(':'),p=landAccessPoint(w,by.get(from)),q=landAccessPoint(w,by.get(to)),record=atlas.land[key]||terrain.records[key],via=record?(record.from===from?record.waypoints:record.waypoints.slice().reverse()):w.landWaypoints[key]||[],aw=makeWaterMask(p.path),bw=makeWaterMask(q.path);nl+=sample([p,...via,q],(x,y)=>assert.ok(!wet(x,y)&&(!aw(x,y)||!bw(x,y)),key+' '+x+' '+y));}assert.deepEqual({anchors,roads:seen.size,sea:ns,land:nl},{anchors:122,roads:207,sea:666576,land:384813});
});
