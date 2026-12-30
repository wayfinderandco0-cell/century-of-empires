'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const world=require('./iberia-geography-compat.cjs').preIberia('world',require('../data/world.json')),{migrateTerritoryState,weightedTerritoryCount,baseProvinceYield}=require('../territory-expansion');
const byId=new Map(world.regions.map(r=>[r.id,r])),prior={"madrid":{"id":"madrid","name":"Madrid","owner":"ES","lat":40.42,"lon":-3.7,"x":242.98,"y":763.98,"path":"M182.16,756.81 L217.42,793.92 L280.24,791.23 L284.18,772.34 L275.62,745.93 L186.88,713.84 L182.16,756.81Z","terrain":"plains","resource":"food","neighbors":["seville","valencia","zaragoza","bilbao","granada","porto"]},"porto":{"id":"porto","name":"Porto","owner":"PT","lat":41.15,"lon":-8.61,"x":121.24,"y":750.63,"path":"M153.72,784.27 L182.16,756.81 L186.88,713.84 L184.47,705.25 L167.24,705.31 L136.90,701.86 L101.83,715.61 L111.96,723.80 L110.71,737.12 L111.80,743.37 L116.76,750.00 L117.31,757.77 L112.13,768.71 L111.43,771.61 L153.72,784.27Z","terrain":"plains","resource":"food","neighbors":["madrid","seville","bilbao","lisbon"]},"amsterdam":{"id":"amsterdam","name":"Amsterdam","owner":"NL","lat":52.37,"lon":4.9,"x":456.2,"y":522.64,"path":"M485.19,562.78 L494.22,496.71 L485.31,496.43 L451.39,506.13 L442.81,519.32 L485.19,562.78Z","terrain":"plains","resource":"food","neighbors":["munster","rotterdam"]},"prague":{"id":"prague","name":"Prague","owner":"AT","lat":50.08,"lon":14.43,"x":692.48,"y":573.29,"path":"M663.03,555.87 L650.93,579.93 L692.72,609.68 L707.80,603.69 L715.42,594.43 L725.76,564.72 L720.61,549.89 L677.46,547.32 L672.19,549.81 L663.03,555.87Z","terrain":"plains","resource":"food","neighbors":["berlin","potsdam","breslau","frankfurt_oder","halle","vienna","graz","salzburg","brno"]}};
const pts=p=>p.split('Z').filter(Boolean).map(line=>[...line.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(q=>[+q[1],+q[2]]));
const area=poly=>Math.abs(poly.reduce((sum,p,i)=>{const q=poly[(i+1)%poly.length];return sum+p[0]*q[1]-p[1]*q[0]},0)/2);
const key=p=>p.map(x=>x.toFixed(2)).join(',');const edges=r=>new Set(pts(r.path).flatMap(poly=>poly.map((p,i)=>[key(p),key(poly[(i+1)%poly.length])].sort().join('|')).filter(s=>s.split('|')[0]!==s.split('|')[1])));
function contains(polys,x,y){let z=false;for(const poly of polys)for(let i=0,j=poly.length-1;i<poly.length;j=i++)if((poly[i][1]>y)!==(poly[j][1]>y)&&x<(poly[j][0]-poly[i][0])*(y-poly[i][1])/(poly[j][1]-poly[i][1])+poly[i][0])z=!z;return z;}
const pairs=[['madrid','toledo'],['porto','coimbra'],['prague','pilsen']];
test('four period anchored provinces partition the 82-cell schematic map exactly and preserve strategic economy',()=>{
 assert.equal(world.mapRevision,12);assert.equal(world.regions.length,122);assert.equal(new Set(world.regions.map(r=>r.id)).size,122);assert.equal(world.regions.reduce((s,r)=>s+r.neighbors.length,0)/2,241);
 for(const [parentId,childId] of pairs){
  const old=prior[parentId],a=require('./bohemian-compat.cjs').preBohemianRegion(byId.get(parentId)),b=byId.get(childId),group=parentId==='porto'?[a,b,byId.get('braganca'),byId.get('viseu')]:[a,b];assert.equal(b.splitFrom,a.id);assert.equal(a.owner,b.owner);assert.equal(a.resource,b.resource);assert.ok(b.history.year<=1780);assert.match(b.history.source,/^https:/);
  assert.ok(contains(pts(a.path),a.x,a.y));assert.ok(contains(pts(b.path),b.x,b.y));
  const oldArea=pts(old.path).reduce((s,p)=>s+area(p),0),newArea=group.flatMap(r=>pts(r.path)).reduce((s,p)=>s+area(p),0);assert.ok(Math.abs(newArea-oldArea)<1,'rounding-only area delta '+childId);
  const oldPoly=pts(old.path)[0];for(let x=Math.floor(Math.min(...oldPoly.map(p=>p[0])));x<=Math.max(...oldPoly.map(p=>p[0]));x+=1)for(let y=Math.floor(Math.min(...oldPoly.map(p=>p[1])));y<=Math.max(...oldPoly.map(p=>p[1]));y+=1){
   const before=contains(pts(old.path),x,y),ownership=group.filter(r=>contains(pts(r.path),x,y)).length;assert.ok(ownership<=1,'overlap '+childId);
   if(before!==(ownership===1))assert.ok([[x+.02,y],[x-.02,y],[x,y+.02],[x,y-.02]].some(([u,v])=>contains(pts(old.path),u,v)!==before),'non-rounding gap '+childId);
  }
  assert.equal(weightedTerritoryCount(group.map(r=>[r.id,{}]),byId),1);
  if(parentId==='porto'){assert.equal(world.regions.filter(r=>r.owner==='PT').reduce((s,r)=>s+baseProvinceYield(r.id,byId),0),6);}else assert.equal(baseProvinceYield(parentId,byId)+baseProvinceYield(childId,byId),2+[...parentId].reduce((n,c)=>n+c.charCodeAt(0),0)%3);
 }
});
test('all affected legal parent and child routes stay on land and within two actually adjacent polygons',()=>{
 const land=pts(world.landPath),seen=new Set();
 for(const id of pairs.flat())for(const n of byId.get(id).neighbors){
  const pair=[id,n].sort().join(':');if(seen.has(pair))continue;seen.add(pair);const a=byId.get(id),b=byId.get(n);
  assert.ok(b.neighbors.includes(id),'asymmetric '+pair);assert.ok([...edges(a)].some(e=>edges(b).has(e)),'missing shared border '+pair);
  const way=world.splitRouteWaypoints?.[pair]||[],p=[a,...(id===pair.split(':')[0]?way:[...way].reverse()),b];
  for(let i=1;i<p.length;i++){const x=p[i-1],y=p[i],n=Math.max(100,Math.ceil(Math.hypot(y.x-x.x,y.y-x.y)*20));for(let j=0;j<=n;j++){const t=j/n,u=x.x+(y.x-x.x)*t,v=x.y+(y.y-x.y)*t;assert.ok(contains(land,u,v),'water '+pair);assert.ok(contains(pts(a.path),u,v)||contains(pts(b.path),u,v),'third territory '+pair);}}
 }
 assert.ok(!byId.get('potsdam').neighbors.includes('prague'));assert.ok(byId.get('potsdam').neighbors.includes('pilsen'));assert.ok(byId.get('pilsen').neighbors.includes('prague'));assert.equal(world.splitRouteMigrations['potsdam:prague'],'pilsen');
});
test('v2 save migrates all four new owners and occupiers without duplicates and handles chained old route legs',()=>{
 const provinces=Object.fromEntries(world.regions.filter(r=>!['toledo','coimbra','utrecht','pilsen','leeuwarden','nijmegen','breda','evora','viseu','braganca','grodno','kielce','falun','varna','sinop','taganrog'].includes(r.id)).map(r=>[r.id,{owner:r.owner,controller:r.owner,industry:2,fort:1,morale:87,unrest:3}]));
 provinces.madrid.controller='FR';const state={version:1,mapRevision:2,provinces,armies:{a:{id:'a',location:'madrid',status:'marching',route:['seville']},b:{id:'b',location:'amsterdam',status:'marching',route:['munster']}},commanders:{},treasury:{FR:90}};
 const r=migrateTerritoryState(state,world);assert.deepEqual(r.changed,['toledo','coimbra','utrecht','pilsen','leeuwarden','nijmegen','breda','evora','viseu','braganca','grodno','kielce','falun','varna','sinop','taganrog']);assert.deepEqual(state.provinces.toledo,{owner:'ES',controller:'FR',industry:0,fort:0,morale:87,unrest:3});assert.equal(state.provinces.madrid.industry,2);assert.equal(state.treasury.FR,90);assert.deepEqual(state.armies.a.route,['toledo','seville']);assert.deepEqual(state.armies.b.route,['utrecht','nijmegen','munster']);assert.equal(state.mapRevision,12);assert.equal(migrateTerritoryState(state,world).modified,false);
 const chained={mapRevision:1,provinces:{},armies:{a:{id:'a',location:'a',status:'marching',route:['c']}}};const fictitious={mapRevision:3,regions:[],splitRouteMigrations:{'a:c':'b','b:c':'d'}};
 assert.deepEqual(migrateTerritoryState(chained,fictitious).restartedArmies,['a']);assert.deepEqual(chained.armies.a.route,['b','d','c']);
 const cyclic={mapRevision:1,regions:[],splitRouteMigrations:{'a:c':'b','a:b':'c'}};assert.throws(()=>migrateTerritoryState({mapRevision:0,provinces:{},armies:{a:{id:'a',location:'a',status:'marching',route:['c']}}},cyclic),/Cyclic territory route migration/);
});
