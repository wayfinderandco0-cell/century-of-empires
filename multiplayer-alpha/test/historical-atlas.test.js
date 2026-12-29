'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const root=path.join(__dirname,'..'),world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),server=fs.readFileSync(path.join(root,'server.js'),'utf8'),html=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const points=path=>[...path.matchAll(/M([^Z]+)Z/g)].map(m=>[...m[1].matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(q=>({x:+q[1],y:+q[2]})));
function inside(polys,x,y){let winding=0;for(const poly of polys)for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[j],b=poly[i],cross=(b.x-a.x)*(y-a.y)-(x-a.x)*(b.y-a.y);if(a.y<=y&&b.y>y&&cross>0)winding++;if(a.y>y&&b.y<=y&&cross<0)winding--;}return winding!==0;}
const coast=points(world.landPath),byId=new Map(world.regions.map(p=>[p.id,p]));
function checkSurface(pts,land){for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*5));for(let j=0;j<=n;j++){const f=j/n;assert.equal(inside(coast,a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f),land,'invalid surface on segment '+i+' fraction '+f);}}}
test('source-pinned original atlas relief file and natural rivers contain no transport or modern political layers',()=>{
 const b=fs.readFileSync(path.join(root,'public',atlas.terrain.path.slice(1)));assert.equal(crypto.createHash('sha256').update(b).digest('hex'),atlas.terrain.assetSha256);assert.equal(b.subarray(8,12).toString(),'WEBP');
 assert.equal(atlas.terrain.width,3000);assert.equal(atlas.terrain.height,1850);assert.equal(Object.keys(atlas.hydrography.rivers).length,27);
 for(const [name,parts] of Object.entries(atlas.hydrography.rivers)){assert.doesNotMatch(name,/canal|reservoir/i);assert.ok(parts.length>0);for(const part of parts)assert.ok(part.length>=2);}
 assert.equal(world.regions.length,122);assert.equal(atlas.sources.denis1776.year,1776);
});
test('three reference towns on a period-documented route are inside existing territories, not new province IDs',()=>{
 const route=atlas.land['paris:rouen'];assert.ok(byId.get('paris').neighbors.includes('rouen'));assert.ok(byId.get('rouen').neighbors.includes('paris'));
 assert.ok(route.sources.includes('denis1776'));assert.equal(route.validFromYear,1776);assert.equal(route.confirmedThroughYear,1791);
 for(const p of atlas.landmarks.filter(p=>!p.routeKey||p.routeKey==='paris:rouen')){assert.ok(!byId.has(p.id));assert.ok(inside(points(byId.get(p.province).path),p.x,p.y));assert.ok(inside(coast,p.x,p.y));assert.ok(route.waypoints.some(q=>Math.abs(q.x-p.x)<.01&&Math.abs(q.y-p.y)<.01),p.name);}
 checkSurface([byId.get('paris'),...route.waypoints,byId.get('rouen')],true);
});
test('smooth maritime pilot remains entirely on water and keeps the existing sea-only connection',()=>{
 const r=atlas.sea['nantes:plymouth'];assert.equal(r.from,'nantes');assert.equal(r.to,'plymouth');assert.equal(r.validFromYear,1780);assert.ok(r.points.length>70);
 checkSurface(r.points,false);
 const segmentLengths=r.points.slice(1).map((p,i)=>Math.hypot(p.x-r.points[i].x,p.y-r.points[i].y));
 assert.ok(segmentLengths.every(d=>d>1&&d<2.1),'resampling should avoid speed jumps');
 assert.ok(server.includes("['plymouth','nantes']"));
 assert.ok(server.includes("const blockedLand=new Set(seaOnly"));
 assert.ok(server.includes("const historical=atlasRouteRecord('sea',pair,atlasCampaignYear())"));
 assert.ok(html.includes("const historical=activeAtlasRecord('sea',pair)"));
});
test('future route and town records can be gated by historical year without changing ownership',()=>{
 const declaration=server.split('\n').find(l=>l.startsWith('function atlasRouteRecord('));
 const c={ROUTE_ATLAS:{land:{x:{validFromYear:1790,validToYear:1800},y:{validFromYear:1776}}}};vm.createContext(c);vm.runInContext(declaration,c);
 assert.equal(c.atlasRouteRecord('land','x',1780),null);assert.ok(c.atlasRouteRecord('land','x',1790));assert.equal(c.atlasRouteRecord('land','x',1801),null);assert.ok(c.atlasRouteRecord('land','y',1780));
 assert.ok(html.includes('year>=Number(g.dataset.atlasFrom)'));
});
test('shared national borders follow current controller and vanish when both provinces are controlled by one faction',()=>{
 const start=html.indexOf('function atlasBoundaryEdges('),end=html.indexOf('function updateAtlasBorders(',start);assert.ok(start>0&&end>start);const c={};vm.createContext(c);vm.runInContext(html.slice(start,end),c);
 const a={id:'a',path:'M0,0 L10,0 L10,10 L0,10 L0,0Z'},b={id:'b',path:'M10,0 L20,0 L20,10 L10,10 L10,0Z'};
 const edges=c.atlasBoundaryEdges([a,b]);assert.equal(edges.length,1);assert.equal(c.atlasNationalBorderPath(edges,{a:{owner:'FR',controller:'FR'},b:{owner:'GB',controller:'GB'}}).length>0,true);assert.equal(c.atlasNationalBorderPath(edges,{a:{owner:'FR',controller:'FR'},b:{owner:'GB',controller:'FR'}}),'');
});
