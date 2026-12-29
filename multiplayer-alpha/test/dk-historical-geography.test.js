'use strict';
const {preIberianRegion}=require('./iberian-compat.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const world=require('./oresund-geography-compat.cjs').priorData('world',require('../data/world.json')),atlas=require('./oresund-geography-compat.cjs').priorData('route-atlas-1780',require('../data/route-atlas-1780.json')),terrain=require('./oresund-geography-compat.cjs').priorData('terrain-land-routes-1780',require('../data/terrain-land-routes-1780.json')),proof=require('../data/dk-historical-geography-source.json');
const by=new Map(world.regions.map(r=>[r.id,r]));
function rings(d){return(d.match(/M[^Z]+Z/g)||[]).map(r=>[...r.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(m=>[+m[1],+m[2]])).map(q=>({q,b:[Math.min(...q.map(p=>p[0])),Math.min(...q.map(p=>p[1])),Math.max(...q.map(p=>p[0])),Math.max(...q.map(p=>p[1]))]}))}
function inside(p,rs){let n=0;for(const {q,b} of rs){if(p[0]<b[0]||p[0]>b[2]||p[1]<b[1]||p[1]>b[3])continue;let c=false;for(let i=0,j=q.length-1;i<q.length;j=i++)if((q[i][1]>p[1])!==(q[j][1]>p[1])&&p[0]<(q[j][0]-q[i][0])*(p[1]-q[i][1])/(q[j][1]-q[i][1])+q[i][0])c=!c;if(c)n++;}return n%2===1}
const poly=new Map(world.regions.map(r=>[r.id,rings(r.path)])),priorPoly=new Map(world.regions.map(r=>[r.id,rings(preIberianRegion(r).path)])),coast=rings(world.landPath);
const area=rs=>rs.reduce((s,{q})=>s+Math.abs(q.reduce((n,p,i)=>{const b=q[(i+1)%q.length];return n+p[0]*b[1]-p[1]*b[0]},0)/2),0);
function sample(pts,step,predicate){let count=1;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/step));for(let j=0;j<=n;j++){const f=j/n,p=[a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f];assert.ok(predicate(p),'invalid geographic route sample '+p.join(','));}count+=n;}return count;}
test('13 historical Nordic mainland cells preserve exact represented donor area, anchors, and prior IDs',()=>{
 assert.equal(proof.referenceYear,1780);assert.ok(world.regions.length>=122);
 assert.equal(by.get('oslo').owner,'DK');assert.equal(by.get('copenhagen').owner,'DK');assert.equal(by.get('oslo').name,'Christiania');
 const ids=[...proof.expectedDK,...proof.expectedSW];for(const id of ids){const r=by.get(id);assert.ok(r,id);assert.ok(inside([r.x,r.y],poly.get(id)),id+' settlement');assert.ok(inside([r.x,r.y],coast),id+' physical land');}
 const old=Object.values(proof.oldDonorPaths).reduce((n,p)=>n+area(rings(p)),0),newArea=Object.entries(proof.geometry.regions).reduce((n,[id,p])=>{assert.ok(Math.abs(area(priorPoly.get(id))-p.area)<.005,id);assert.equal(p.holes,0);return n+area(priorPoly.get(id));},0);
 assert.ok(Math.abs(old-newArea)<.005);assert.equal(proof.geometry.unionError,0);assert.equal(proof.geometry.overlapArea,0);
 assert.equal(proof.expectedDK.length,8);assert.equal(proof.expectedSW.length,7);
 for(const id of proof.expectedDK)assert.equal(by.get(id).owner,'DK');for(const id of proof.expectedSW)assert.equal(by.get(id).owner,'SW');
 for(const major of ['GB','FR','PR','AT','RU','ES','OT','SW','PL','NL','PT','IT','DK'])assert.ok(world.regions.filter(r=>r.owner===major).length>=6,major);
});
test('Atlantic source islands have real capturable polygons, historical port anchors and full viewport margin',()=>{
 assert.equal(atlas.viewport.x,-305);assert.equal(atlas.viewport.w,1805);assert.equal(atlas.viewport.y,-90);assert.equal(atlas.viewport.h,1015);
 for(const [id,key] of [['hafnarfjordur','iceland'],['torshavn','faroe']]){const r=by.get(id),p=proof.atlantic.countries[key];assert.equal(r.initialRegion,true);assert.equal(r.geographicName,proof.atlantic.geographicNames[id]);assert.equal(r.neighbors.length,0);assert.equal(r.resource,'food');assert.ok(world.landPath.includes(r.path));assert.equal(poly.get(id).length,p.components);assert.ok(Math.abs(area(poly.get(id))-p.area)<.005);for(const {b} of poly.get(id)){assert.ok(b[0]>=atlas.viewport.x+25);assert.ok(b[2]<atlas.viewport.x+atlas.viewport.w);assert.ok(b[1]>atlas.viewport.y);assert.ok(b[3]<atlas.viewport.y+atlas.viewport.h);}}
 assert.ok(atlas.northernContext.rings.length>0);
 for(const [key,r] of Object.entries(proof.relief)){const tile=atlas.regionalRelief.find(t=>t.path==='/assets/map/'+key+'-relief-1780.webp');assert.ok(tile);assert.equal(tile.assetSha256,r.sha256);const bytes=require('./oresund-geography-compat.cjs').historicalBytes(path.join(__dirname,'../public',tile.path),fs.readFileSync(path.join(__dirname,'../public',tile.path)));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),r.sha256);}
});
test('Nordic mainland and islands preserve aggregate territorial weight and prior timber output',()=>{
 const d=proof.expectedDK.map(id=>by.get(id)),s=proof.expectedSW.map(id=>by.get(id)),sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0);
 assert.ok(Math.abs(sum(d,'territoryWeight')-2.5)<1e-8);assert.ok(Math.abs(sum(s,'territoryWeight')-2.5)<1e-8);assert.equal(sum(d,'baseYield'),9);assert.equal(sum(s,'baseYield'),7);
 assert.equal(sum([...d,...s].filter(r=>r.resource==='timber'),'baseYield'),14);assert.equal(sum([...d,...s].filter(r=>r.resource==='food'),'baseYield'),2);
 for(const r of [...d,...s])assert.ok(r.territoryWeight>0&&Number.isInteger(r.baseYield)&&r.baseYield>=1);
});
test('seven new land routes are reciprocal and dense pair-confined, without Atlantic land shortcuts',()=>{
 for(const k of [...proof.landRoutes.new,...proof.landRoutes.changedExisting]){const [id,j]=k.split(':'),a=by.get(id),b=by.get(j),r=terrain.records[k];assert.ok(a.neighbors.includes(j)&&b.neighbors.includes(id));assert.ok(r,k);const start=by.get(r.from),end=by.get(r.to),pts=[start,...r.waypoints,end];sample(pts,.1,p=>inside(p,coast)&&(inside(p,poly.get(id))||inside(p,poly.get(j))));}
});
test('nine new period-context naval lanes stay entirely in water, including west-negative Iceland',()=>{
 let n=0;for(const [k,expected] of Object.entries(proof.navalRoutes)){const r=atlas.sea[k];assert.ok(r,k);assert.equal(r.validFromYear,1780);assert.equal(r.arcLengthProgress,true);assert.equal(r.points.length,expected.points);for(const id of [r.from,r.to]){assert.ok(atlas.portApproaches[id]);assert.ok(by.has(id));}assert.deepEqual(r.points[0],{x:atlas.portApproaches[r.from].x,y:atlas.portApproaches[r.from].y});assert.deepEqual(r.points.at(-1),{x:atlas.portApproaches[r.to].x,y:atlas.portApproaches[r.to].y});n+=sample(r.points,.1,p=>!inside(p,coast));}
 assert.ok(n>20000);assert.ok(atlas.portApproaches.aalborg.x>by.get('aalborg').x,'east Kattegat only');assert.ok(atlas.portApproaches.hafnarfjordur.x<0);
});

test('Exact scope of 122-region replay preserves route counts, Nordic source metadata and prior map',()=>{const r=proof.replay;assert.equal(r.baseRegions,113);assert.equal(r.regions,122);assert.equal(r.unchangedPriorRegions,107);assert.equal(r.oldLandPathPrefixPreserved,true);assert.equal(r.oldSeaRecords,94);assert.equal(r.expectedLegalSea,107);assert.equal(r.expectedMappedSea,103);assert.equal(r.expectedLegalLand,215);assert.equal(r.expectedAuthoredLand,36);assert.equal(r.expectedInferredLand,170);assert.equal(r.expectedMappedLand,206);assert.equal(r.unchangedDeferrals,true);assert.deepEqual(r.changedPriorTerrain,['gothenburg:oslo']);assert.ok(world.mapRevision>=12);assert.ok(terrain.legal>=r.expectedLegalLand);assert.ok(Object.keys(terrain.records).length>=r.expectedInferredLand);assert.ok(Object.keys(atlas.sea).length>=r.expectedMappedSea);for(const k of r.manualNewSea)assert.ok(atlas.routeGeneration.manualValidated.includes(k),k);});
