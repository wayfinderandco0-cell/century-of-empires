'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const root=path.resolve(__dirname,'..'),world=require('./oresund-geography-compat.cjs').priorData('world',require('../data/world.json')),atlas=require('./oresund-geography-compat.cjs').priorData('route-atlas-1780',require('../data/route-atlas-1780.json')),proof=require('../data/inland-seam-porto-viseu-1780.json'),routes=require('./oresund-geography-compat.cjs').priorData('terrain-land-routes-1780',require('../data/terrain-land-routes-1780.json'));
const byId=new Map(world.regions.map(r=>[r.id,r])),oldById=new Map(proof.beforeRegions.map(r=>[r.id,r]));
const parse=d=>[...d.matchAll(/M([^Z]+)Z/g)].map(m=>[...m[1].matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(q=>[+q[1],+q[2]]));
const ringArea=p=>Math.abs(p.reduce((s,q,i)=>{const r=p[(i+1)%p.length];return s+q[0]*r[1]-r[0]*q[1]},0))/2;
const area=p=>p.reduce((s,q)=>s+ringArea(q),0),key=p=>p.map(x=>x.toFixed(4)).join(',');
const edges=pp=>pp.flatMap(p=>p.map((q,i)=>[key(q),key(p[(i+1)%p.length])].sort().join('|'))).filter(e=>e.split('|')[0]!==e.split('|')[1]);
const outer=ps=>{const m=new Map();for(const p of ps)for(const e of edges(p))m.set(e,(m.get(e)||0)+1);return [...m].filter(([e,n])=>n===1).map(([e])=>e).sort();};
const inside=(pp,x,y)=>pp.reduce((lit,p)=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])?!s:s;},lit),false);
const orientation=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),proper=(a,b,c,d)=>orientation(a,b,c)*orientation(a,b,d)<-1e-9&&orientation(c,d,a)*orientation(c,d,b)<-1e-9;
const gitBlob=s=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
test('only the source-backed Porto–Viseu–Bragança inland junction changed from the exact tested world; no anchors, ownership, economy, routes or other regions moved',()=>{
 const raw=require('./oresund-geography-compat.cjs').historicalBytes('data/world.json',fs.readFileSync(path.join(root,'data/world.json'))).toString('utf8');let reversed=raw;
 for(const id of proof.regionIds){
  const p=byId.get(id),old=oldById.get(id),{path:before,...meta}=old,{path:after,...actual}=p;assert.deepEqual(actual,meta);
  assert.equal(after.split(proof.newSeams[id]).length,2);assert.equal(after.replace(proof.newSeams[id],proof.oldSeams[id]),before);reversed=reversed.replace(after,before);
  assert.ok(inside(parse(after),p.x,p.y),id+' town anchor');
 }
 const restoredWorld=require('./bohemian-compat.cjs').preBohemianWorld(require('./kaluga-seam-compat.cjs').preKalugaWorld(JSON.parse(reversed)));
 assert.equal(gitBlob(JSON.stringify(restoredWorld,null,2)+'\n'),proof.replayBase.worldBlob,'reverse exact disjoint Kaluga and Douro source paths to exact prior world blob');
 const restoredAtlas=require('./drina-compat.cjs').preDrinaAtlas(require('./inland-compat.cjs').preInlandAtlas(atlas));assert.equal(gitBlob(JSON.stringify(restoredAtlas,null,2)+'\n'),proof.replayBase.atlasBlob,'reversed atlas exact #157 blob after both independent verified refinements');
 assert.equal(world.regions.length,122);assert.equal(byId.get('porto').owner,'PT');assert.equal(byId.get('viseu').owner,'PT');
});
test('the natural Douro reach is one shared gapless three-cell same-owner partition, with the earlier Viseu–Bragança reach preserved',()=>{
 const ids=proof.regionIds,before=ids.map(id=>parse(oldById.get(id).path)),after=ids.map(id=>parse(byId.get(id).path));assert.deepEqual(outer(after),outer(before));
 const oldTotal=before.reduce((n,p)=>n+area(p),0),newTotal=after.reduce((n,p)=>n+area(p),0);assert.ok(Math.abs(oldTotal-newTotal)<1e-7);
 for(let i=0;i<3;i++){assert.ok(Math.abs(area(after[i])-area(before[i]))/area(before[i])<.03,'bounded exchange exceeds 3%');for(const r of after[i])for(let j=0;j<r.length;j++)for(let k=j+2;k<r.length;k++){if(j===0&&k===r.length-1)continue;assert.ok(!proper(r[j],r[(j+1)%r.length],r[k],r[(k+1)%r.length]),'self intersection');}}
 const chainEdges=chain=>chain.slice(1).map((p,i)=>[key(chain[i]),key(p)].sort().join('|')).sort();
 const common=(i,j,pp)=>edges(pp[i]).filter(e=>new Set(edges(pp[j])).has(e)).sort();
 assert.deepEqual(common(0,1,after),chainEdges(proof.sharedWestChain),'Porto–Viseu exact shared source line');
 const removed=chainEdges([proof.fixedPreviousTripoint,proof.sharedEastChain.at(-1)])[0];
 const previousEast=common(1,2,before).filter(e=>e!==removed);
 assert.deepEqual(common(1,2,after),[...previousEast,...chainEdges(proof.sharedEastChain)].sort(),'earlier Bragança source reach must remain unchanged beyond the replaced stub');
 const oldPortoBragancaEdge=chainEdges(proof.portoBragancaOriginalEdge)[0],oldPortoBragancaRest=common(0,2,before).filter(e=>e!==oldPortoBragancaEdge);
 assert.deepEqual(common(0,2,after),[...oldPortoBragancaRest,...chainEdges([proof.portoBragancaOriginalEdge[0],proof.newTripoint])].sort(),'only exact original edge truncation to new tripoint; all other shared edges unchanged');
 function lineDist([a,b],q){return Math.abs(orientation(a,b,q))/Math.hypot(b[0]-a[0],b[1]-a[1]);}
 assert.ok(lineDist(proof.portoBragancaOriginalEdge,proof.newTripoint)<.0001);assert.ok(lineDist(proof.riverIntersectionSegment,proof.newTripoint)<.0001);
 let changed=0;for(let x=127.013;x<148;x+=.11)for(let y=748.027;y<759;y+=.11){const hits=after.filter(p=>inside(p,x,y)).length,was=before.some(p=>inside(p,x,y));assert.ok(hits<=1,'overlap');assert.equal(hits===1,was,'gap');if(inside(after[0],x,y)!==inside(before[0],x,y))changed++;}
 assert.ok(changed>1500,'meaningful actual geographic strip');assert.ok(inside(before[0],143,752));assert.ok(inside(after[1],143,752));assert.equal(ids[1],'viseu');
});
test('river seam and displayed river use pinned Natural Earth 10m coordinates, not arbitrary visual smoothing or modern roads',()=>{
 const [start,end]=proof.selectedSeamIndices;const source=proof.projectedSourcePoints.filter(p=>p[0]>=start&&p[0]<=end).map(p=>p.slice(1));
 assert.deepEqual(proof.sharedWestChain.slice(2,-2),source);
 const visible=atlas.hydrography.rivers.Douro[0];for(const p of [...source,proof.newTripoint,proof.sharedEastChain[1]])assert.ok(visible.some(q=>p[0]===q[0]&&p[1]===q[1]),'river graphic differs from true shared seam');
 assert.equal(proof.featureId,'1159116751');assert.equal(atlas.sources.naturalEarthDouro10m.sha256,proof.zipSha256);
});
test('every existing adjacent Porto/Viseu/Bragança authored or inferred route remains in its original two cells and land-safe',()=>{
 const land=parse(world.landPath),seen=new Set();
 for(const id of proof.regionIds)for(const n of byId.get(id).neighbors){const k=[id,n].sort().join(':');if(seen.has(k))continue;seen.add(k);
  const a=byId.get(k.split(':')[0]),b=byId.get(k.split(':')[1]),pair=[parse(a.path),parse(b.path)];
  const p=[a,...(atlas.land[k]?.waypoints||world.splitRouteWaypoints?.[k]||routes.records[k]?.waypoints||[]),b];
  for(let i=1;i<p.length;i++){const u=p[i-1],v=p[i],steps=Math.max(1,Math.ceil(Math.hypot(v.x-u.x,v.y-u.y)*20));for(let j=0;j<=steps;j++){const t=j/steps,x=u.x+(v.x-u.x)*t,y=u.y+(v.y-u.y)*t;assert.ok(inside(land,x,y),k+' water');assert.ok(pair.some(q=>inside(q,x,y)),k+' unrelated province');}}
 }
 assert.ok(seen.size>=7);
});
test('the two source-pinned lightweight real elevation overlays retain original atlas, game paths and pointer handling',()=>{
 for(const name of ['douro-upland-relief-1780.webp','alpine-corridor-relief-1780.webp']){
  const tile=atlas.regionalRelief.find(t=>t.path.endsWith(name));assert.ok(tile);const raw=fs.readFileSync(path.join(root,'public',tile.path.slice(1)));
  assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),tile.assetSha256);assert.equal(raw.subarray(8,12).toString(),'WEBP');assert.ok(raw.length<100000);
  assert.equal(atlas.sources[tile.source].license,'CC0-1.0');assert.ok(atlas.sources[tile.source].sha256);
 }
 assert.equal(atlas.terrain.assetSha256,'7ff6fd2311a0d0eab847dbae20aa0fab5523fbe14acb0695d828d7117dca34d2');
 const html=fs.readFileSync(path.join(root,'public/index.html'),'utf8');assert.match(html,/'pointer-events':'none','data-regional-relief':'true'/);
});
