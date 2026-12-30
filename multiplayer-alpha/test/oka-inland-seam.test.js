'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {preKalugaRegion}=require('./kaluga-seam-compat.cjs');
const world=require('./french-don-gameplay-seams-compat.cjs').preFrenchDon('world',require('../data/world.json')),source=require('../data/inland-seam-oka-1780.json');
const before=[{"id":"moscow","name":"Moscow","owner":"RU","lat":55.75,"lon":37.62,"x":1267.44,"y":442.84,"path":"M1465.83,92.98 L1482.86,90.54 L1488.86,78.93 L1481.77,68.59 L1465.83,92.98Z M1237.18,442.84 L1253.82,461.66 L1291.01,461.66 L1469.51,116.36 L1464.35,113.17 L1464.20,95.48 L1237.18,442.84Z","terrain":"forest","resource":"timber","neighbors":["tver","kaluga","tula","ryazan"]},{"id":"tula","name":"Tula","owner":"RU","lat":54.19,"lon":37.62,"x":1267.44,"y":480.48,"path":"M1248.65,642.82 L1262.61,637.28 L1282.40,635.65 L1304.66,632.37 L1305.31,636.82 L1268.77,645.08 L1282.64,653.04 L1279.77,655.35 L1333.95,677.18 L1291.01,461.66 L1253.82,461.66 L1216.17,629.74 L1248.65,642.82Z","terrain":"forest","resource":"timber","neighbors":["moscow","kaluga","ryazan","ankara"]}];
const parse=d=>d.split('Z').filter(Boolean).map(r=>[...r.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(q=>[+q[1],+q[2]]));
const area=ps=>ps.reduce((s,p)=>s+Math.abs(p.slice(1).reduce((a,q,i)=>a+p[i][0]*q[1]-q[0]*p[i][1],0))/2,0);
const key=p=>p.map(x=>x.toFixed(2)).join(',');
const edges=pp=>pp.flatMap(p=>p.slice(1).map((q,i)=>[key(p[i]),key(q)].sort().join('|')).filter(e=>e.split('|')[0]!==e.split('|')[1]));
const exterior=pp=>{const m=new Map;for(const p of pp)for(const e of edges(p))m.set(e,(m.get(e)||0)+1);return [...m].filter(([e,n])=>n===1).map(([e])=>e).sort();};
const inside=(pp,x,y)=>pp.reduce((s,p)=>p.reduce((v,a,i)=>{const b=p[(i+1)%p.length];return ((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])?!v:v},s),false);
const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const proper=(a,b,c,d)=>orient(a,b,c)*orient(a,b,d)<-1e-9&&orient(c,d,a)*orient(c,d,b)<-1e-9;
test('Oka terrain-guided Moscow–Tula 1780 seam preserves the original region ids, owner/weights and pair partition',()=>{
 assert.equal(world.regions.length,122);const actual=before.map(r=>preKalugaRegion(world.regions.find(p=>p.id===r.id)));
 for(let i=0;i<before.length;i++){const {path:old,...metadata}=before[i],{path:newPath,...current}=actual[i];if(i===0)assert.deepEqual(current,metadata);else{const child=world.regions.find(r=>r.id==='taganrog');assert.equal(child.splitFrom,'tula');assert.deepEqual({...current,neighbors:current.neighbors.filter(n=>n!=='taganrog'),territoryWeight:undefined,baseYield:undefined},{...metadata,territoryWeight:undefined,baseYield:undefined});assert.ok(Math.abs(current.territoryWeight+child.territoryWeight-1)<1e-6);assert.equal(current.baseYield+child.baseYield,2);}assert.ok(inside(parse(newPath),actual[i].x,actual[i].y));}
 const old=before.map(r=>parse(r.path)),after=actual.map(r=>parse(r.path));after[1].push(...parse(world.regions.find(r=>r.id==='taganrog').path));assert.deepEqual(exterior(after),exterior(old),'pair exterior changed');
 assert.ok(Math.abs(after.reduce((s,p)=>s+area(p),0)-old.reduce((s,p)=>s+area(p),0))<1e-7,'pair area changed');
 for(let i=0;i<2;i++){assert.ok(Math.abs(area(after[i])-area(old[i]))/area(old[i])<.01,'same-owner strip exchange >1%');for(const p of after[i])for(let j=0;j<p.length-1;j++)for(let k=j+2;k<p.length-1;k++){if(j===0&&k===p.length-2)continue;assert.ok(!proper(p[j],p[j+1],p[k],p[k+1]),'self intersection');}}
 assert.equal(source.featureId,'1159120925');const seam=[source.fixedTripoints[0],...source.roundedProjectedNearestSubpath.slice(source.selectedIndices[0],source.selectedIndices[1]+1),source.fixedTripoints[1]];
 const ea=new Set(edges(after[0])),eb=new Set(edges(after[1]));assert.deepEqual([...ea].filter(e=>eb.has(e)).sort(),edges([seam]).sort(),'shared exact reverse seam mismatch');
 for(let x=1250.07;x<1293;x+=.13)for(let y=459.09;y<468;y+=.13){const a=inside(after[0],x,y),b=inside(after[1],x,y);assert.ok(!(a&&b),'overlap '+x+','+y);assert.equal(a||b,old.some(p=>inside(p,x,y)),'gap '+x+','+y);}
 assert.equal(inside(old[1],1270,463.5),true);assert.equal(inside(after[0],1270,463.5),true,'probe did not transfer within same faction');
});
