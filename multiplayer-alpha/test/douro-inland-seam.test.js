'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json');
const old=[{"id":"viseu","name":"Viseu","owner":"PT","lat":40.66,"lon":-7.91,"x":138.59,"y":759.6,"path":"M153.72,784.27 L182.16,756.81 L183.62,743.54 L146.48,753.21 L128.47,757.90 L132.69,763.04 L136.90,768.85 L139.33,775.79 L143.24,781.13 L153.72,784.27Z","terrain":"plains","resource":"food","neighbors":["seville","porto","toledo","coimbra","evora","braganca"],"baseYield":1,"territoryWeight":0.234884,"splitFrom":"coimbra","history":{"district":"Beira, Portugal","year":1750,"source":"https://www.visitportugal.com/en/NR/exeres/2EAF7385-0513-485B-B138-100FD28F4083","evidence":"Historic city and first-half eighteenth-century baroque residence; 1778 Tomás López Portugal."}},{"id":"braganca","name":"Bragança","owner":"PT","lat":41.81,"lon":-6.76,"x":167.1,"y":738.42,"path":"M183.62,743.54 L185.42,727.14 L186.88,713.84 L184.47,705.25 L167.24,705.31 L136.90,701.86 L133.20,703.31 L137.64,714.95 L141.77,727.75 L142.62,741.41 L146.48,753.21 L183.62,743.54Z","terrain":"plains","resource":"food","neighbors":["bilbao","madrid","porto","toledo","viseu"],"baseYield":1,"territoryWeight":0.394779,"history":{"district":"Trás-os-Montes, Portugal","year":1763,"source":"https://www.cm-braganca.pt/uploads/writer_file/document/199/BragancaIntramuros.pdf#page=2","evidence":"Municipal study documents Seven Years War and eighteenth-century city; 1778 Tomás López Portugal."},"splitFrom":"porto"}],expectedSeam=[[183.62,743.54],[181.54,743.25],[179.9,743.88],[178.78,745],[175.96,746.47],[171.92,747.8],[168.84,749.44],[166.72,751.4],[164.07,752.24],[160.88,751.94],[159.06,751.31],[158.59,750.34],[155.1,749.9],[146.48,750.03],[146.48,753.21]];
const parse=d=>[...d.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(q=>[+q[1],+q[2]]);
const area=p=>Math.abs(p.slice(1).reduce((s,q,i)=>s+p[i][0]*q[1]-q[0]*p[i][1],0))/2;
const k=p=>p.map(x=>x.toFixed(2)).join(',');
const edges=p=>p.slice(1).map((q,i)=>[k(p[i]),k(q)].sort().join('|')).filter(e=>e.split('|')[0]!==e.split('|')[1]);
const unionEdges=pp=>{const counts=new Map;for(const p of pp)for(const e of edges(p))counts.set(e,(counts.get(e)||0)+1);return [...counts].filter(([e,n])=>n===1).map(([e])=>e).sort()};
const inside=(p,x,y)=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return ((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])?!s:s},false);
const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const proper=(a,b,c,d)=>orient(a,b,c)*orient(a,b,d)<-1e-9&&orient(c,d,a)*orient(c,d,b)<-1e-9;
test('Douro historic regional boundary remains an exact shared partition; no new owners, resources, topology or city positions',()=>{
 assert.equal(world.regions.length,107);const actual=old.map(o=>world.regions.find(r=>r.id===o.id));for(let i=0;i<old.length;i++){const {path:before,...meta}=old[i],{path:after,...newMeta}=actual[i];assert.deepEqual(newMeta,meta);assert.ok(inside(parse(after),actual[i].x,actual[i].y));}
 const before=old.map(r=>parse(r.path)),after=actual.map(r=>parse(r.path));assert.deepEqual(unionEdges(after),unionEdges(before),'exterior altered');
 assert.ok(Math.abs(after.reduce((s,p)=>s+area(p),0)-before.reduce((s,p)=>s+area(p),0))<1e-7,'combined area changed');
 for(let i=0;i<2;i++){assert.ok(Math.abs(area(after[i])-area(before[i]))/area(before[i])<.02,'local exchange >2%');const p=after[i];for(let j=0;j<p.length-1;j++)for(let k=j+2;k<p.length-1;k++){if(j===0&&k===p.length-2)continue;assert.ok(!proper(p[j],p[j+1],p[k],p[k+1]),'self-intersection');}}
 const seamEdges=edges(expectedSeam),aEdges=new Set(edges(after[0])),bEdges=new Set(edges(after[1]));assert.deepEqual([...aEdges].filter(e=>bEdges.has(e)).sort(),seamEdges.slice().sort(),'shared seam mismatch');
 const source=atlas.hydrography.rivers.Douro[0];for(const p of expectedSeam.slice(1,-2))assert.ok(source.some(q=>q[0]===p[0]&&q[1]===p[1]),'non-source coordinate '+p);
 // Dense full old/new pair union sampling. Every actual non-boundary point stays exactly one of two old-region locations.
 for(let x=128.51;x<187;x+=.23)for(let y=701.91;y<785;y+=.23){const b=before.some(p=>inside(p,x,y)),aa=inside(after[0],x,y),bb=inside(after[1],x,y);assert.ok(!(aa&&bb),'overlap '+x+','+y);assert.equal(aa||bb,b,'gap '+x+','+y);}
});
