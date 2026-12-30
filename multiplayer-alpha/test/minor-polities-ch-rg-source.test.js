'use strict';
const {preIberianRegion}=require('./iberian-compat.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const world=require('./britain-geography-compat.cjs').preBritain('world',require('../data/world.json')),atlas=require('./britain-geography-compat.cjs').preBritain('route-atlas-1780',require('../data/route-atlas-1780.json')),terrain=require('./britain-geography-compat.cjs').preBritain('terrain-land-routes-1780',require('../data/terrain-land-routes-1780.json')),proof=require('../data/minor-polities-ch-rg-source.json'),{migrateTerritoryState,baseProvinceYield}=require('../territory-expansion');
const by=new Map(world.regions.map(r=>[r.id,r]));
function rings(path){return (path.match(/M[^Z]+Z/g)||[]).map(r=>[...r.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(m=>[+m[1],+m[2]]))}
function inside(p,rs){let n=0;for(const q of rs){let c=false;for(let i=0,j=q.length-1;i<q.length;j=i++)if((q[i][1]>p[1])!==(q[j][1]>p[1])&&p[0]<(q[j][0]-q[i][0])*(p[1]-q[i][1])/(q[j][1]-q[i][1])+q[i][0])c=!c;if(c)n++;}return n%2===1}
const poly=new Map(world.regions.map(r=>[r.id,rings(preIberianRegion(r).path)])),coast=rings(world.landPath);
function area(rs){return rs.reduce((s,q)=>s+Math.abs(q.reduce((n,a,i)=>{const b=q[(i+1)%q.length];return n+a[0]*b[1]-a[1]*b[0]},0)/2),0)}
function samplePath(pts,step,predicate){for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/step));for(let j=0;j<=n;j++){const t=j/n,p=[a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t];assert.ok(predicate(p),'invalid route sample '+p.join(','));}}}
test('CH and RG source cores preserve donor union, old city anchors, and all major seats',()=>{
 assert.equal(proof.referenceYear,1780);assert.ok(world.regions.length>=109);
 assert.equal(world.regions.filter(r=>r.owner==='CH').length,2);assert.equal(world.regions.filter(r=>r.owner==='RG').length,1);
 for(const id of ['GB','FR','PR','AT','RU','ES','OT','SW','PL','NL','PT','IT'])assert.ok(world.regions.filter(r=>r.owner===id).length>=6,'lost major seat '+id);
 for(const [id,owner] of [['strasbourg','FR'],['dijon','FR'],['turin','SA'],['milan','IT'],['sarajevo','OT'],['berne','CH'],['zurich','CH'],['ragusa','RG']]){const r=by.get(id);assert.equal(r.owner,owner);assert.ok(inside([r.x,r.y],poly.get(id)),'missing city anchor '+id);assert.ok(inside([r.x,r.y],coast),'city outside existing land '+id);}
 for(const d of Object.values(proof.donors))assert.equal(d.unionError,0);
 for(const [donors,newIds,bbox,step] of [[['strasbourg','dijon','turin','milan'],['berne','zurich'],[480,620,576,662],.4],[['sarajevo'],['ragusa'],[750,711,800,733],.13]]){
  const orig=donors.map(id=>rings(proof.donors[id].beforePath)),after=[...donors,...newIds].map(id=>poly.get(id)),beforeArea=orig.reduce((s,r)=>s+area(r),0),afterArea=after.reduce((s,r)=>s+area(r),0);
  assert.ok(Math.abs(beforeArea-afterArea)<.001,'partition area changed '+donors.join(','));
  for(let x=bbox[0]+.037;x<bbox[2];x+=step)for(let y=bbox[1]+.053;y<bbox[3];y+=step){const p=[x,y],a=orig.filter(r=>inside(p,r)).length,b=after.filter(r=>inside(p,r)).length;assert.equal(b,a,'partition coverage changed at '+p.join(','));assert.ok(b<=1,'overlap at '+p.join(','));}
 }
 assert.ok(Math.abs(area(poly.get('berne'))-proof.swiss.westArea)<.001);assert.ok(Math.abs(area(poly.get('zurich'))-proof.swiss.eastArea)<.001);assert.ok(Math.abs(area(poly.get('ragusa'))-proof.ragusa.carvedArea)<.001);
 assert.ok(proof.swiss.sharedLength>25);assert.ok(proof.ragusa.borderWithSarajevo>40);
});
test('weighted territory and integer food production are conserved locally and never zero',()=>{
 const donorIds=Object.keys(proof.donors),ids=[...donorIds,'berne','zurich','ragusa'];
 const weight=ids.reduce((s,id)=>s+(by.get(id).territoryWeight??1),0),origWeight=donorIds.reduce((s,id)=>s+proof.donors[id].beforeWeight,0);
 assert.ok(Math.abs(weight-origWeight)<1e-9);
 assert.equal(ids.reduce((s,id)=>s+baseProvinceYield(id,by),0),donorIds.reduce((s,id)=>s+proof.donors[id].beforeYield,0));
 for(const id of ids){assert.ok((by.get(id).territoryWeight??1)>0);assert.ok(baseProvinceYield(id,by)>0);assert.equal(by.get(id).resource,'food');}
});
test('new legal edges are reciprocal, actual geographic land plus their own two regions only; false direct links removed',()=>{
 for(const k of proof.roads.removed){const [a,b]=k.split(':');assert.ok(!by.get(a).neighbors.includes(b)&&!by.get(b).neighbors.includes(a));assert.equal(world.splitRouteMigrations[k],'berne');assert.ok(!terrain.records[k]);assert.ok(!terrain.deferred[k]);}
 for(const k of [...proof.roads.added,...proof.roads.rerouted]){const r=terrain.records[k];assert.ok(r,'missing terrain record '+k);const a=by.get(r.from),b=by.get(r.to);assert.ok(a.neighbors.includes(b.id)&&b.neighbors.includes(a.id));samplePath([a,...r.waypoints,b],.05,p=>inside(p,coast)&&(inside(p,poly.get(a.id))||inside(p,poly.get(b.id))));}
 assert.ok(terrain.records['milan:strasbourg'].length>90);
});
test('Ragusa–Venice actual water corridor is wholly water and port approach is offshore',()=>{
 const r=atlas.sea['ragusa:venice'];assert.ok(r&&r.points.length>70);assert.deepEqual(r.points[0],{x:atlas.portApproaches.ragusa.x,y:atlas.portApproaches.ragusa.y});assert.deepEqual(r.points.at(-1),{x:atlas.portApproaches.venice.x,y:atlas.portApproaches.venice.y});samplePath(r.points,.05,p=>!inside(p,coast));
});
test('old active land routes migrate through Berne, new independent minor regions do not inherit parent occupation',()=>{
 const provinces=Object.fromEntries(world.regions.filter(r=>!['berne','zurich','ragusa'].includes(r.id)).map(r=>[r.id,{owner:r.owner,controller:r.owner,industry:0,fort:0,unrest:2,morale:100}]));
 provinces.strasbourg.controller='PR';provinces.sarajevo.controller='AT';const state={mapRevision:world.mapRevision-1,provinces,armies:{a:{id:'a',location:'dijon',route:['turin'],status:'marching'},b:{id:'b',location:'turin',route:['strasbourg'],status:'marching'}},commanders:{c:{id:'c',location:'strasbourg',travel:{route:['turin']}}}};
 const r=migrateTerritoryState(state,world);assert.deepEqual(state.armies.a.route,['berne','turin']);assert.deepEqual(state.armies.b.route,['berne','strasbourg']);assert.deepEqual(state.commanders.c.travel.route,['berne','turin']);assert.deepEqual(new Set(r.restartedArmies),new Set(['a','b']));assert.equal(state.provinces.berne.owner,'CH');assert.equal(state.provinces.zurich.owner,'CH');assert.equal(state.provinces.ragusa.owner,'RG');assert.equal(state.provinces.strasbourg.controller,'PR');assert.equal(state.provinces.sarajevo.controller,'AT');
});
