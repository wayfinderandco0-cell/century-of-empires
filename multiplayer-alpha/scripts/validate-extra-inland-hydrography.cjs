'use strict';
// Current authoritative graph is unchanged. Audit actual rendered path and formation margin
// against every reviewed natural lake; do not classify decorative lakes as sea travel.
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{makeWaterMask,strictCrossMask}=require('./generate-atlantic-access-1780.cjs'),{applyLandTravelGeography,landAccessPoint}=require('../land-travel-geography.cjs');
const w=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),terrain=require('../data/terrain-land-routes-1780.json'),detail=atlas.hydrography.extraInlandDetail,world=structuredClone(w),ground=makeWaterMask(w.landPath),seaOnly=JSON.parse(fs.readFileSync(path.join(__dirname,'../server.js'),'utf8').match(/const seaOnly=(\[\[.*?\]\]);/)[1].replaceAll("'",'"')),pair=(a,b)=>[a,b].sort().join(':'),blocked=new Set(seaOnly.map(e=>pair(...e)));
for(const r of world.regions)r.neighbors=r.neighbors.filter(id=>!blocked.has(pair(r.id,id)));world.landWaypoints={...(world.splitRouteWaypoints||{}),'helsinki:stockholm':[{x:960,y:100},{x:810,y:100}]};applyLandTravelGeography(world);
const by=new Map(world.regions.map(r=>[r.id,r])),roads={},seen=new Set();
for(const r of world.regions)for(const id of r.landNeighbors){const key=pair(r.id,id);if(seen.has(key))continue;seen.add(key);const [from,to]=key.split(':'),a=landAccessPoint(world,by.get(from)),b=landAccessPoint(world,by.get(to)),record=atlas.land[key]||terrain.records[key],via=record?(record.from===from?record.waypoints:record.waypoints.slice().reverse()):world.landWaypoints[key]||[];roads[key]=[a,...via,b];}
const paths={...roads,...Object.fromEntries(Object.entries(atlas.sea).map(([k,r])=>['sea:'+k,r.points]))},anchors=[...world.regions.map(r=>({...landAccessPoint(world,r),id:r.id})),...atlas.landmarks,...Object.entries(atlas.portApproaches).map(([id,p])=>({...p,id:'port:'+id}))],dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y),pointSeg=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len)):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);},segDistance=(a,b,c,d)=>Math.min(pointSeg(a,c,d),pointSeg(b,c,d),pointSeg(c,a,b),pointSeg(d,a,b)),rings=d=>d.split('M').filter(Boolean).map(s=>[...s.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>({x:+m[1],y:+m[2]})));
assert.equal(Object.keys(roads).length,207);assert.equal(Object.keys(atlas.sea).length,124);assert.equal(Object.keys(atlas.portApproaches).length,56);assert.equal(world.regions.length,122);
const summaries={};let lakeSamples=0,riverSamples=0;
for(const [name,d] of Object.entries(detail.lakes)){
 const rr=rings(d),pts=rr.flat(),lake=makeWaterMask(d),cross=strictCrossMask(d),box={x0:Math.min(...pts.map(p=>p.x)),x1:Math.max(...pts.map(p=>p.x)),y0:Math.min(...pts.map(p=>p.y)),y1:Math.max(...pts.map(p=>p.y))},segments=rr.flatMap(r=>r.map((a,i)=>[a,r[(i+1)%r.length]]));
 const within=(a,b,margin=10)=>Math.max(a.x,b.x)>=box.x0-margin&&Math.min(a.x,b.x)<=box.x1+margin&&Math.max(a.y,b.y)>=box.y0-margin&&Math.min(a.y,b.y)<=box.y1+margin;
 let routeClear=Infinity,anchorClear=Infinity;
 for(const [key,route] of Object.entries(paths))for(let i=1;i<route.length;i++){
  const a=route[i-1],b=route[i];if(!within(a,b))continue;
  assert.ok(lake(a.x,a.y)&&lake(b.x,b.y)&&cross(a,b).length===0,name+' crossing '+key);
  for(const [c,d]of segments){const v=segDistance(a,b,c,d);routeClear=Math.min(routeClear,v);assert.ok(v>=10,name+' path clearance '+key+' '+v);}
 }
 for(const p of anchors){if(!within(p,p,12))continue;assert.ok(lake(p.x,p.y),name+' anchor in lake '+p.id);for(const [c,d]of segments){const v=pointSeg(p,c,d);anchorClear=Math.min(anchorClear,v);assert.ok(v>=12,name+' marker clearance '+p.id+' '+v);}}
 for(const [a,b] of segments){let n=Math.max(1,Math.ceil(dist(a,b)/.20));for(let j=0;j<=n;j++){assert.ok(!ground(a.x+(b.x-a.x)*j/n,a.y+(b.y-a.y)*j/n),name+' source shoreline crosses outside existing dry ground');lakeSamples++;}}
 for(let x=box.x0+.137;x<box.x1;x+=.35)for(let y=box.y0+.159;y<box.y1;y+=.35)if(!lake(x,y)){assert.ok(!ground(x,y),name+' source lake outside existing continental coverage');lakeSamples++;}
 summaries[name]={vertices:pts.length,routeClearanceAtLeast:Number.isFinite(routeClear)?routeClear:10,anchorClearanceAtLeast:Number.isFinite(anchorClear)?anchorClear:12};
}
for(const [name,parts]of Object.entries(detail.rivers)){
 assert.ok(!atlas.hydrography.rivers[name]&&!atlas.hydrography.detailRivers[name]);
 for(const pts of parts)for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],k=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/.20));for(let j=0;j<=k;j++){assert.ok(!ground(a[0]+(b[0]-a[0])*j/k,a[1]+(b[1]-a[1])*j/k),name+' river leaves existing dry ground');riverSamples++;}}
}
const result={roads:207,seaLanes:124,ports:56,regions:122,riverSamples,lakeSamples,summaries};console.log(JSON.stringify(result,null,2));module.exports=result;
