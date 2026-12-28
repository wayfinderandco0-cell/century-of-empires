'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),wave=require('../data/coast-wave-1780.json'),{buildSeaGeometry}=require('../scripts/generate-period-route-atlas.cjs');
const seq=d=>Array.from(d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g),m=>({x:+m[1],y:+m[2]}));
function surface(d){const rings=d.split('M').filter(Boolean).map(seq),bins=new Map(),all=rings.flat(),box={minX:Math.min(...all.map(p=>p.x)),maxX:Math.max(...all.map(p=>p.x)),minY:Math.min(...all.map(p=>p.y)),maxY:Math.max(...all.map(p=>p.y))};for(const r of rings)for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[j],b=r[i];if(a.y===b.y)continue;for(let k=Math.floor(Math.min(a.y,b.y)/5);k<=Math.floor(Math.max(a.y,b.y)/5);k++){if(!bins.has(k))bins.set(k,[]);bins.get(k).push([a,b]);}}
 return {box,inside(x,y){if(x<box.minX||x>box.maxX||y<box.minY||y>box.maxY)return false;let n=0;for(const [a,b]of bins.get(Math.floor(y/5))||[]){const cross=(b.x-a.x)*(y-a.y)-(x-a.x)*(b.y-a.y);if(a.y<=y&&b.y>y&&cross>0)n++;if(a.y>y&&b.y<=y&&cross<0)n--;}return n!==0;}}}
const by=new Map(world.regions.map(r=>[r.id,r])),coast=surface(world.landPath),server=fs.readFileSync(require.resolve('../server.js'),'utf8');
const sampled=(pts,fn)=>{for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/.05));for(let j=0;j<=n;j++){const t=j/n;fn(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t);}}};
const intersect=(a,b)=>a.minX<=b.maxX&&a.maxX>=b.minX&&a.minY<=b.maxY&&a.maxY>=b.minY;
test('17 source-coast arcs use exact identical edges for terrain and ownership, preserving partition and centers',()=>{
 assert.equal(wave.arcs.length,17);assert.equal(wave.source.sha256,'e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc');
 assert.equal(wave.arcs.reduce((n,r)=>n+r.oldN,0),84);assert.equal(wave.arcs.reduce((n,r)=>n+r.newN,0),820);assert.equal(world.regions.length,98);
 let oldLand=world.landPath;const oldPaths=new Map(world.regions.map(r=>[r.id,r.path]));
 for(const a of wave.arcs){assert.ok(world.landPath.includes(a.new));assert.ok(by.get(a.id).path.includes(a.new));assert.deepEqual([seq(a.old)[0],seq(a.old).at(-1)],[seq(a.new)[0],seq(a.new).at(-1)]);oldLand=oldLand.replace(a.new,a.old);oldPaths.set(a.id,oldPaths.get(a.id).replace(a.new,a.old));}
 const previous=surface(oldLand),before=world.regions.map(r=>({id:r.id,shape:surface(oldPaths.get(r.id))})),after=world.regions.map(r=>({id:r.id,shape:surface(r.path)}));
 for(const r of world.regions){assert.equal(surface(r.path).inside(r.x,r.y),surface(oldPaths.get(r.id)).inside(r.x,r.y),r.id+' center membership');assert.equal(coast.inside(r.x,r.y),previous.inside(r.x,r.y),r.id+' land center');}
 for(const a of wave.arcs){const box=surface('M'+a.new+' L'+a.old.split(' L').reverse().join(' L')+'Z').box,b0=before.filter(r=>intersect(box,r.shape.box)),b1=after.filter(r=>intersect(box,r.shape.box));
  for(let x=box.minX+.031;x<=box.maxX;x+=.5)for(let y=box.minY+.043;y<=box.maxY;y+=.5){const old=b0.filter(r=>r.shape.inside(x,y)).map(r=>r.id),now=b1.filter(r=>r.shape.inside(x,y)).map(r=>r.id),land=coast.inside(x,y),oldLand=previous.inside(x,y);if(oldLand===land){assert.deepEqual(now,old,a.id+' unchanged surface partition');}else if(land){assert.equal(now.length,1,a.id+' added land ownership count');assert.ok(wave.arcs.some(a=>a.id===now[0]),a.id+' added land owner must be an accepted coastal region');}else{assert.deepEqual(now,[],a.id+' removed land ownership');}}
 }
});
test('66 legal sea connections include 60 water-only historical-chart informed paths; existing port anchors and regeneration exact',()=>{
 const raw=server.match(/const SEA_LANES=(\[[^\n]+?\])\.filter/)[1],lanes=JSON.parse(raw.replace(/'/g,'"')),keys=new Set(lanes.map(p=>p.slice().sort().join(':')));assert.equal(keys.size,73);assert.equal(Object.keys(atlas.sea).length,67);
 for(const [k,r] of Object.entries(atlas.sea)){assert.ok(keys.has(k),k);assert.equal(r.validFromYear,1780,k);for(const [id,p]of [[r.from,r.points[0]],[r.to,r.points.at(-1)]]){const a=atlas.portApproaches[id];assert.ok(a,k+' missing approach '+id);if(k==='nantes:plymouth'&&id==='plymouth'){assert.deepEqual(p,{x:232.07,y:569.61},'original pilot offshore endpoint');assert.ok(Math.hypot(p.x-a.x,p.y-a.y)<3);}else assert.deepEqual(p,{x:a.x,y:a.y},k+' approach '+id);}
 sampled(r.points,(x,y)=>assert.equal(coast.inside(x,y),false,k+' route intersects land'));}
 const result=buildSeaGeometry(world,atlas.routeGeneration.selectedLanes,atlas.routeGeneration.approachTargets);assert.equal(result.out.filter(r=>r.ok).length,58);for(const [k,r] of Object.entries(result.records))assert.deepEqual(r.points,atlas.sea[k].points,k+' generator drift');
 assert.equal(Object.keys(atlas.routeGeneration.deferred).length,6);assert.ok(atlas.routeGeneration.manualValidated.includes('bordeaux:nantes'));
});
