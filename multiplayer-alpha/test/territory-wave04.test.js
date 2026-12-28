'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),terrain=require('../data/terrain-land-routes-1780.json'),coastProof=require('../data/dutch-historical-coast-1780.json'),{migrateTerritoryState,weightedTerritoryCount,baseProvinceYield}=require('../territory-expansion');
const prior={"amsterdam":{"id":"amsterdam","name":"Amsterdam","owner":"NL","lat":52.37,"lon":4.9,"x":456.2,"y":522.64,"path":"M492.66,496.66 L485.31,496.43 L451.39,506.13 L442.81,519.32 L453.61,530.40 L492.66,496.66Z","terrain":"plains","resource":"food","neighbors":["utrecht","rotterdam"],"baseYield":1,"territoryWeight":0.35},"rotterdam":{"id":"rotterdam","name":"Rotterdam","owner":"NL","lat":51.92,"lon":4.48,"x":445.79,"y":532.79,"path":"M456.13,581.52 L477.86,578.46 L485.27,570.16 L485.19,562.78 L453.61,530.40 L442.81,519.32 L429.68,539.49 L424.17,542.12 L456.13,581.52Z","terrain":"plains","resource":"food","neighbors":["lille","strasbourg","dijon","munster","amsterdam","utrecht"]},"utrecht":{"id":"utrecht","name":"Utrecht","owner":"NL","lat":52.09,"lon":5.12,"x":461.66,"y":528.96,"path":"M485.19,562.78 L494.22,496.71 L492.66,496.66 L453.61,530.40 L485.19,562.78Z","terrain":"plains","resource":"food","neighbors":["amsterdam","munster","rotterdam"],"baseYield":2,"territoryWeight":0.65,"splitFrom":"amsterdam","history":{"district":"Province of Utrecht, Dutch Republic","year":1778,"source":"https://www.rijksmuseum.nl/en/collection/object/Plattegrond-van-Utrecht--37f2501474f97be532c1e1b7b9935311","evidence":"Vinkeles 1778 city plan"}}},byId=new Map(world.regions.map(r=>[r.id,r])),pairs=[['amsterdam','leeuwarden'],['utrecht','nijmegen'],['rotterdam','breda']];
const pts=p=>p.split('Z').filter(Boolean).map(line=>[...line.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(q=>[+q[1],+q[2]]));
const signedArea=poly=>poly.reduce((sum,p,i)=>{const q=poly[(i+1)%poly.length];return sum+p[0]*q[1]-p[1]*q[0]},0)/2;const regionArea=r=>Math.abs(pts(r.path).reduce((n,p)=>n+signedArea(p),0));
const key=p=>p.map(x=>x.toFixed(4)).join(',');const edges=r=>new Set(pts(r.path).flatMap(poly=>poly.map((p,i)=>[key(p),key(poly[(i+1)%poly.length])].sort().join('|')).filter(s=>s.split('|')[0]!==s.split('|')[1])));
function contains(polys,x,y){let z=false;for(const poly of polys)for(let i=0,j=poly.length-1;i<poly.length;j=i++)if((poly[i][1]>y)!==(poly[j][1]>y)&&x<(poly[j][0]-poly[i][0])*(y-poly[i][1])/(poly[j][1]-poly[i][1])+poly[i][0])z=!z;return z;}
test('six distinct Dutch territories with conservative historical water removals, conserved tax weight and documented food floor',()=>{
 assert.equal(world.mapRevision,11);assert.equal(world.regions.length,113);assert.equal(new Set(world.regions.map(r=>r.id)).size,113);
 const dutch=world.regions.filter(r=>r.owner==='NL');
 assert.equal(dutch.length,6);assert.equal(weightedTerritoryCount(dutch.map(r=>[r.id,{}]),byId),2);assert.equal(dutch.reduce((n,r)=>n+baseProvinceYield(r.id,byId),0),6);
 for(const [a,b] of pairs){
 const p=byId.get(a),c=byId.get(b),old=prior[a];assert.equal(c.splitFrom,a);assert.equal(c.owner,'NL');assert.equal(c.resource,'food');assert.ok(c.history.year<=1780);assert.match(c.history.source,/^https:/);
 assert.ok(contains(pts(p.path),p.x,p.y));assert.ok(contains(pts(c.path),c.x,c.y));assert.ok([...edges(p)].filter(e=>edges(c).has(e)).length>=(b==='leeuwarden'?1:4));if(b==='leeuwarden'){assert.ok(!p.neighbors.includes(c.id)&&!c.neighbors.includes(p.id),'no direct land road across Zuiderzee');}
 const removed=(coastProof.stats.regionRemoved[a]||0)+(coastProof.stats.regionRemoved[b]||0);assert.ok(Math.abs(regionArea(old)-regionArea(p)-regionArea(c)-removed)<1,'only historical source water removed '+b);
 assert.ok(Math.abs((p.territoryWeight+c.territoryWeight)-(old.territoryWeight??1))<.000001);
 const oldPoly=pts(old.path)[0],land=pts(world.landPath);
 for(let x=Math.floor(Math.min(...oldPoly.map(p=>p[0])));x<=Math.max(...oldPoly.map(p=>p[0]));x+=.5)for(let y=Math.floor(Math.min(...oldPoly.map(p=>p[1])));y<=Math.max(...oldPoly.map(p=>p[1]));y+=.5){
  const before=contains(pts(old.path),x,y)&&contains(land,x,y),inParent=contains(pts(p.path),x,y),inChild=contains(pts(c.path),x,y);
  assert.ok(!(inParent&&inChild),'overlap '+b);if(before!==(inParent||inChild))assert.ok([[x+.02,y],[x-.02,y],[x,y+.02],[x,y-.02]].some(([u,v])=>(contains(pts(old.path),u,v)&&contains(land,u,v))!==before),'gap '+b);
 }
 }
});
test('Dutch roads share strategic borders and avoid water, unapproved direct Zuiderzee roads absent',()=>{
 const land=pts(world.landPath),seen=new Set();
 for(const r of world.regions.filter(r=>r.owner==='NL'))for(const n of r.neighbors){const s=byId.get(n),k=[r.id,n].sort().join(':');if(seen.has(k))continue;seen.add(k);assert.ok(s.neighbors.includes(r.id));assert.ok([...edges(r)].some(e=>edges(s).has(e)));const via=atlas.land[k]?.waypoints??terrain.records[k]?.waypoints??world.splitRouteWaypoints[k]??[],p=[r,...(r.id===k.split(':')[0]?via:via.slice().reverse()),s];for(let i=1;i<p.length;i++){let a=p[i-1],b=p[i],steps=Math.max(100,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)*20));for(let j=0;j<=steps;j++){let t=j/steps,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;assert.ok(contains(land,x,y),'water '+k);assert.ok(contains(pts(r.path),x,y)||contains(pts(s.path),x,y),'unrelated territory '+k);}}}
 assert.deepEqual(byId.get('leeuwarden').neighbors,['nijmegen']);assert.ok(world.splitRouteWaypoints['leeuwarden:nijmegen'].length);
});
test('v3 migration preserves occupation and recursively substitutes old routes',()=>{
 const provinces=Object.fromEntries(world.regions.filter(r=>!['leeuwarden','nijmegen','breda','evora','viseu','braganca','grodno','kielce','falun','varna','sinop','taganrog'].includes(r.id)).map(r=>[r.id,{owner:r.owner,controller:r.owner,industry:2,fort:1,morale:87,unrest:3}]));
 provinces.amsterdam.controller='FR';const state={mapRevision:3,provinces,armies:{a:{id:'a',location:'amsterdam',status:'marching',route:['munster']},r:{id:'r',location:'rotterdam',status:'marching',route:['strasbourg']}},commanders:{},treasury:{FR:90}};
 const r=migrateTerritoryState(state,world);assert.deepEqual(r.changed,['leeuwarden','nijmegen','breda','evora','viseu','braganca','grodno','kielce','falun','varna','sinop','taganrog']);assert.deepEqual(state.provinces.leeuwarden,{owner:'NL',controller:'FR',industry:0,fort:0,morale:87,unrest:3});assert.equal(state.provinces.amsterdam.industry,2);assert.equal(state.treasury.FR,90);assert.deepEqual(state.armies.a.route,['utrecht','nijmegen','munster']);assert.deepEqual(state.armies.r.route,['breda','strasbourg']);assert.equal(state.mapRevision,11);assert.equal(migrateTerritoryState(state,world).modified,false);
});
