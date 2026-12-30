'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),world=require('./epte-seam-compat.cjs').preEpteWorld(require('./britain-geography-compat.cjs').preBritain('world',require('../data/world.json'))),atlas=require('./britain-geography-compat.cjs').preBritain('route-atlas-1780',require('../data/route-atlas-1780.json')),terrain=require('./britain-geography-compat.cjs').preBritain('terrain-land-routes-1780',require('../data/terrain-land-routes-1780.json')),proof=require('../data/west-france-historical-coast-source.json'),bristolProof=require('../data/deferred-naval-mapping-1780-source.json');
const by=new Map(world.regions.map(r=>[r.id,r]));
const rings=d=>d.split('M').filter(Boolean).map(s=>[...s.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]));
const windingCache=new WeakMap();
function winding(rs,x,y){let bins=windingCache.get(rs);if(!bins){bins=new Map();for(const r of rs)for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[j],b=r[i];if(a[1]===b[1])continue;for(let k=Math.floor(Math.min(a[1],b[1])/5);k<=Math.floor(Math.max(a[1],b[1])/5);k++){if(!bins.has(k))bins.set(k,[]);bins.get(k).push([a,b]);}}windingCache.set(rs,bins);}let n=0;for(const [a,b] of bins.get(Math.floor(y/5))||[]){if((a[1]<=y&&b[1]>y)||(a[1]>y&&b[1]<=y)){const c=(b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]);if(a[1]<=y&&b[1]>y&&c>0)n++;else if(a[1]>y&&b[1]<=y&&c<0)n--;}}return n!==0;}
const area=rs=>Math.abs(rs.reduce((n,r)=>n+r.reduce((m,p,i)=>{const q=r[(i+1)%r.length];return m+p[0]*q[1]-q[0]*p[1]},0)/2,0));
const coast=rings(world.landPath),poly=new Map(world.regions.map(r=>[r.id,rings(r.path)])),pair=(a,b)=>[a,b].sort().join(':');
function sample(pts,step,predicate){let count=0;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/step));for(let j=0;j<=n;j++){let f=j/n;assert.ok(predicate(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f),'invalid geographic route sample');count++;}}return count;}
test('western France source polygons retain all old IDs, anchors, owners, yield, route topology and remove only approved UK mainland ghost components',()=>{
 assert.equal(proof.referenceYear,1780);assert.ok(world.regions.length>=122);assert.ok(world.landPath.includes(proof.newGroundArc));assert.ok(!world.landPath.includes(proof.oldGroundArc));
 for(const r of proof.newRows){const live=by.get(r.id),o=proof.oldRows.find(x=>x.id===r.id);if(['bristol','plymouth'].includes(r.id)){assert.deepEqual({...live,path:null},{...r,path:null});assert.equal(live.path,bristolProof.bristol.newHomePaths[r.id]);}else assert.deepEqual(live,r);assert.deepEqual({...r,path:null},{...o,path:null});assert.ok(winding(coast,r.x,r.y)&&winding(poly.get(r.id),r.x,r.y),r.id);}
 const oldPly=proof.oldRows.find(r=>r.id==='plymouth'),oldBri=proof.oldRows.find(r=>r.id==='bristol');
 assert.deepEqual(poly.get('plymouth'),rings(bristolProof.bristol.newHomePaths.plymouth));assert.deepEqual(poly.get('bristol'),rings(bristolProof.bristol.newHomePaths.bristol));assert.ok(!by.get('plymouth').path.includes(oldPly.path.split('M').filter(Boolean)[0].trim()));assert.ok(!by.get('bristol').path.includes(oldBri.path.split('M').filter(Boolean)[1].trim()));
 assert.equal(by.get('nantes').owner,'FR');assert.equal(by.get('rouen').owner,'FR');
 for(const [id,x] of Object.entries(proof.coast.regionStats)){assert.ok(x.valid);assert.equal(poly.get(id).length,x.components);assert.ok(Math.abs(area(poly.get(id))-x.area)<.005,id);}
 assert.ok(proof.coast.gap<.00001&&proof.coast.extra<.00001);for(const x of Object.values(proof.coast.overlap))assert.ok(x<.00001);
 // Numerically verify no old or new province overlap in actual revised coastal strip; every source-corrected land sample in the old western strategic union plus additions has a single owner.
 const union=proof.newRows.filter(r=>['nantes','rouen','bordeaux'].includes(r.id)).map(r=>poly.get(r.id));
 for(let x=216.25;x<=350;x+=.75)for(let y=576.25;y<=660;y+=.75){const hits=union.filter(r=>winding(r,x,y)).length;assert.ok(hits<=1);if(hits)assert.ok(winding(coast,x,y),'region over sea');}
});
test('Paris–Orléans source seam uses exactly the same reversed vertices and conserves pair area',()=>{
 const p=proof.seam.points,fmt=q=>q.map(x=>x.toFixed(6)).join(','),forward=p.map(q=>'L'+fmt(q)).join(' '),reverse=p.slice().reverse().map(q=>'L'+fmt(q)).join(' ');
 assert.ok(by.get('paris').path.includes(forward));assert.ok(by.get('orleans').path.includes(reverse));
 const sum=['paris','orleans'].reduce((n,id)=>n+area(poly.get(id)),0);assert.ok(Math.abs(sum-proof.seam.geometry.oldUnion)<.005);assert.ok(proof.seam.geometry.gap===0&&proof.seam.geometry.overlap===0);
 for(let x=373.25;x<422;x+=.5)for(let y=601.25;y<629;y+=.5){const old=proof.oldRows.filter(r=>proof.seam.ids.includes(r.id)).some(r=>winding(rings(r.path),x,y)),newN=proof.seam.ids.filter(id=>winding(poly.get(id),x,y)).length;assert.equal(newN,old?1:0,'shared seam partition');}
});
test('only the two source-blocked sea paths change approach geometry; all final affected lanes water safe and Bordeaux–Nantes pair-safe',()=>{
 assert.equal(atlas.routeGeneration.manualValidated.includes('amsterdam:lisbon'),true);assert.ok(!atlas.routeGeneration.selectedLanes.some(p=>pair(...p)==='amsterdam:lisbon'));
 assert.deepEqual(atlas.sea['amsterdam:lisbon'],proof.routing.oldSea['amsterdam:lisbon']);
 for(const k of proof.routing.changedSea){const old=proof.routing.oldSea[k],r=atlas.sea[k];assert.deepEqual(r,proof.routing.newSea[k]);assert.deepEqual(r.points[0],old.points[0]);assert.deepEqual(r.points.at(-1),old.points.at(-1));assert.ok(sample(r.points,.04,(x,y)=>!winding(coast,x,y))>1000);}
 assert.ok(sample(atlas.sea['amsterdam:lisbon'].points,.04,(x,y)=>!winding(coast,x,y))>1000);
 const k='bordeaux:nantes',r=terrain.records[k],a=by.get(r.from),b=by.get(r.to);assert.deepEqual(r,proof.routing.newTerrain);
 assert.ok(sample([a,...r.waypoints,b],.04,(x,y)=>winding(coast,x,y)&&(winding(poly.get(a.id),x,y)||winding(poly.get(b.id),x,y)))>1000);
 assert.ok(proof.routing.dense.seaSamples>480000);assert.equal(proof.routing.dense.seaHits.length,0);assert.equal(proof.routing.dense.landHits,0);
});
