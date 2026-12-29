'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const world=require('./oresund-geography-compat.cjs').priorData('world',require('../data/world.json')),atlas=require('./oresund-geography-compat.cjs').priorData('route-atlas-1780',require('../data/route-atlas-1780.json')),{buildSeaGeometry}=require('../scripts/generate-period-route-atlas.cjs');
const server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8'),byId=new Map(world.regions.map(r=>[r.id,r]));
const points=path=>[...path.matchAll(/M([^Z]+)Z/g)].map(m=>[...m[1].matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(q=>({x:+q[1],y:+q[2]})));
function inside(polys,x,y){let winding=0;for(const poly of polys)for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[j],b=poly[i],cross=(b.x-a.x)*(y-a.y)-(x-a.x)*(b.y-a.y);if(a.y<=y&&b.y>y&&cross>0)winding++;if(a.y>y&&b.y<=y&&cross<0)winding--;}return winding!==0;}
const coast=points(world.landPath),pair=(a,b)=>[a,b].sort().join(':');
const samples=(pts,fn)=>{for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*20));for(let j=0;j<=n;j++){const f=j/n;fn(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f);}}};
test('62 generated sea routes retain legal topology and water-only geometry, ordinary resampling or historical gateway',()=>{
 const raw=server.match(/const SEA_LANES=(\[\[.*?\]\])\.filter/)[1],lanes=JSON.parse(raw.replaceAll("'",'"'));
 assert.equal(lanes.length,124);assert.equal(Object.keys(atlas.sea).length,124);assert.equal(atlas.routeGeneration.selectedLanes.length,72);
 const existing=new Set(lanes.map(([a,b])=>pair(a,b)));
 for(const [a,b] of atlas.routeGeneration.selectedLanes){
  const key=pair(a,b),r=atlas.sea[key];assert.ok(existing.has(key));assert.ok(r);assert.equal(r.validFromYear,1780);assert.equal(r.from+':'+r.to,key);
  assert.ok(r.sources.every(id=>atlas.sources[id]));assert.ok(r.sourceYears.some(y=>y<=1780),'at least one source predates/on start '+key);assert.match(r.confidence,/schematic.*not a documented or georeferenced historical track/);
  const first=r.points[0],last=r.points.at(-1),A=atlas.portApproaches[r.from],B=atlas.portApproaches[r.to];assert.deepEqual(first,{x:A.x,y:A.y});assert.deepEqual(last,{x:B.x,y:B.y});
  samples(r.points,(x,y)=>assert.equal(inside(coast,x,y),false,'land crossing '+key+' '+x+','+y));const legs=r.points.slice(1).map((p,i)=>Math.hypot(p.x-r.points[i].x,p.y-r.points[i].y));
  const step=r.sampleStep||2;if(r.arcLengthProgress){assert.ok(key.startsWith('amsterdam:'));assert.ok(Math.min(...legs)>0&&Math.max(...legs)<2.1,'invalid local/sea samples '+key);assert.ok(r.gatewayPointCount>100);}else assert.ok(Math.min(...legs)>step*.75&&Math.max(...legs)<step*1.05&&Math.max(...legs)/Math.min(...legs)<1.2,'nonuniform arc samples '+key);
  assert.ok(Math.hypot(first.x-byId.get(r.from).x,first.y-byId.get(r.from).y)<55);assert.ok(Math.hypot(last.x-byId.get(r.to).x,last.y-byId.get(r.to).y)<55);
 }
 assert.ok(atlas.portApproaches.london.x>byId.get('london').x+25,'Thames approach must be east, not south coast');assert.ok(Math.abs(atlas.portApproaches.london.y-byId.get('london').y)<10);
 assert.ok(atlas.portApproaches.rouen.x<byId.get('rouen').x-20,'Seine mouth west of Rouen');assert.ok(atlas.portApproaches.dublin.x>byId.get('dublin').x,'Dublin Bay east');assert.ok(atlas.portApproaches.lisbon.x<byId.get('lisbon').x,'Tagus sea approach west');
 assert.ok(atlas.sea['bristol:dublin']&&atlas.portApproaches.bristol,'historical source Bristol Channel now supports a real mapped route');assert.ok(!atlas.routeGeneration.deferred['bristol:dublin']);assert.ok(atlas.routeGeneration.manualValidated.includes('bristol:dublin'));
 assert.ok(server.includes('const historical=atlasRouteRecord(\'sea\',pair,atlasCampaignYear())'));assert.ok(html.includes("const historical=activeAtlasRecord('sea',pair)"));
});
test('both period documented land corridors follow legal neighboring polygons and visible named towns',()=>{
 const pairs=['london:oxford','orleans:paris'];assert.equal(Object.keys(atlas.land).length,6);assert.equal(atlas.landmarks.length,10);
 for(const key of pairs){const r=atlas.land[key],a=byId.get(r.from),b=byId.get(r.to);assert.ok(a.neighbors.includes(b.id));assert.ok(b.neighbors.includes(a.id));assert.ok(r.validFromYear<=1780);assert.ok(r.sources.every(id=>atlas.sources[id]));
  samples([a,...r.waypoints,b],(x,y)=>{assert.ok(inside(coast,x,y),'land corridor water '+key);assert.ok(inside(points(a.path),x,y)||inside(points(b.path),x,y),'land corridor crosses unrelated cell '+key);});
  const landmarks=atlas.landmarks.filter(p=>p.routeKey===key);assert.ok(landmarks.length>=3);
  for(const p of landmarks){assert.ok(!byId.has(p.id));assert.ok(inside(points(byId.get(p.province).path),p.x,p.y));assert.ok(r.waypoints.some(q=>Math.abs(q.x-p.x)<.01&&Math.abs(q.y-p.y)<.01),p.name);assert.equal(p.labelMaxWidth,50);assert.equal(p.showMaxWidth,170);}
 }
 assert.ok(html.includes("data-atlas-label-max"));assert.ok(html.includes("activeAtlasRecord('portApproaches',p.id)"));
});
test('offline water geometry reproduces committed shared points without external dependencies',()=>{
 const r=buildSeaGeometry(world,atlas.routeGeneration.selectedLanes,atlas.routeGeneration.approachTargets);assert.equal(r.out.filter(x=>x.ok).length,72);for(const [k,v] of Object.entries(r.records))assert.deepEqual(v.points,atlas.sea[k].points,k);
});
