'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const world=require('./abo-helsinki-compat.cjs').preFinnishWorld(require('./oresund-geography-compat.cjs').priorData('world',require('../data/world.json'))),atlas=require('./oresund-geography-compat.cjs').priorData('route-atlas-1780',require('../data/route-atlas-1780.json')),proof=require('../data/prague-brno-historical-seam-1780-source.json'),{preBohemianWorld,preBohemianAtlas}=require('./bohemian-compat.cjs'),{makeWaterMask}=require('../scripts/generate-atlantic-access-1780.cjs');
const terrain=require('./oresund-geography-compat.cjs').priorData('terrain-land-routes-1780',require('../data/terrain-land-routes-1780.json')),geo=require('./oresund-geography-compat.cjs').priorData('land-travel-geography-1780',require('../data/land-travel-geography-1780.json'));
const root=path.resolve(__dirname,'..'),file=p=>require('./allied-battle-compat.cjs').historicalBytes(p,require('./oresund-geography-compat.cjs').historicalBytes(path.join(root,p),fs.readFileSync(path.join(root,p)))),blob=b=>crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex'),json=v=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const points=d=>[...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]);
const edges=p=>p.slice(1).map((q,i)=>[p[i].join(','),q.join(',')].sort().join('|')),ext=pp=>{const m=new Map();for(const p of pp)for(const e of edges(p))m.set(e,(m.get(e)||0)+1);return [...m].filter(([,n])=>n===1).map(([e])=>e).sort();};
const area=p=>Math.abs(p.slice(1).reduce((a,q,i)=>a+p[i][0]*q[1]-q[0]*p[i][1],0))/2;
const o=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),crosses=(a,b,c,d)=>o(a,b,c)*o(a,b,d)<-1e-9&&o(c,d,a)*o(c,d,b)<-1e-9;
const old=preBohemianWorld(world),by=new Map(world.regions.map(r=>[r.id,r])),oldBy=new Map(old.regions.map(r=>[r.id,r]));
test('local Jäger 1789 chart source seam and ETOPO relief exactly reverse to exact #165 world/atlas/runtime, preserving all other records',()=>{
 assert.equal(blob(json(old)),proof.base.world);assert.equal(blob(json(preBohemianAtlas(atlas))),proof.base.atlas);
 for(const [f,h] of [['data/terrain-land-routes-1780.json',proof.base.terrain],['data/land-travel-geography-1780.json',proof.base.landTravel]])assert.equal(blob(file(f)),h);
 const served=require('./carpathian-relief-compat.cjs').preCarpathianServer(file('server.js').toString()),entry="'/assets/map/bohemian-moravian-highlands-1780.webp',";assert.equal(served.split(entry).length,2);assert.equal(blob(Buffer.from(served.replace(entry,''))),proof.base.server);
 assert.equal(blob(require('./camera-relief-compat.cjs').preCameraPriorityHtml(file('public/index.html'))),proof.base.ui);assert.equal(world.regions.length,122);
 for(const id of proof.regions){const a=by.get(id),b=oldBy.get(id);assert.equal(a.path,proof.newPaths[id]);assert.equal(b.path,proof.oldPaths[id]);assert.equal(a.owner,'AT');assert.deepEqual({...a,path:null},{...b,path:null});assert.ok(!makeWaterMask(a.path)(a.x,a.y));}
 assert.deepEqual(world.regions.filter(r=>!proof.regions.includes(r.id)),old.regions.filter(r=>!proof.regions.includes(r.id)));
});
test('the two local paths use exact opposite historical source reach and keep both external tripoints, union, ownership, and all source seats',()=>{
 const M=proof.registration.affine,P=proof.registration.projection,project=([x,y])=>{const lon=x*M[0][0]+y*M[1][0]+M[2][0],lat=x*M[0][1]+y*M[1][1]+M[2][1];return [+(P.xScale*lon+P.xOffset).toFixed(3),+(P.yOffset+P.yScale*Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))).toFixed(3)]};
 assert.deepEqual(proof.sourcePixelTrace.map(project),proof.sourceMapTrace);assert.deepEqual(proof.seam.slice(2,-2),proof.sourceMapTrace);assert.deepEqual(proof.seam[1],proof.firstJoin);assert.deepEqual(proof.seam.at(-2),proof.rejoin);assert.deepEqual([proof.seam[0],proof.seam.at(-1)],proof.oldSharedEdge);
 assert.equal(proof.source.license,'Public Domain Mark 1.0');assert.equal(proof.corroboration[0].date,1773);assert.equal(proof.source.date,1789);assert.equal(proof.sourcePixelTrace.length,10);
 const [a,b]=proof.oldSharedEdge;for(const p of [proof.firstJoin,proof.rejoin])assert.ok(Math.abs(o(a,b,p))<.0001,'connector lies on exact old shared segment');
 const before=proof.regions.map(id=>points(oldBy.get(id).path)),after=proof.regions.map(id=>points(by.get(id).path));assert.deepEqual(ext(before),ext(after),'external perimeter changed');assert.deepEqual(edges(after[0]).filter(e=>edges(after[1]).includes(e)).sort(),edges(proof.seam).sort(),'new shared seam must be exact in reverse');
 let delta=0;for(let i=0;i<2;i++){assert.ok(Math.abs(area(before[i])-proof.areas.old[i])<1e-7);assert.ok(Math.abs(area(after[i])-proof.areas.new[i])<1e-7);delta+=area(after[i])-area(before[i]);assert.ok(Math.abs(area(after[i])-area(before[i]))/area(before[i])<.0005);for(let j=0;j<after[i].length-1;j++)for(let k=j+2;k<after[i].length-1;k++){if(j===0&&k===after[i].length-2)continue;assert.ok(!crosses(after[i][j],after[i][j+1],after[i][k],after[i][k+1]));}}assert.ok(Math.abs(delta)<1e-7);
 const ow=proof.regions.map(id=>makeWaterMask(oldBy.get(id).path)),nw=proof.regions.map(id=>makeWaterMask(by.get(id).path)),land=makeWaterMask(world.landPath);let n=0,changed=0;
 for(let x=714.013;x<721;x+=.025)for(let y=586.017;y<592;y+=.025){const [a,b]=nw.map(f=>!f(x,y)),[u,v]=ow.map(f=>!f(x,y));assert.ok(!(a&&b),'overlap');assert.equal(a||b,u||v,'gap or exterior');if(a!==u){assert.ok(!land(x,y));changed++;}n++;}assert.equal(n,proof.offlinePartition.samples);assert.ok(changed>3000);
 for(const [q,i,j] of [[proof.probes.oldPrague,0,1],[proof.probes.oldBrno,1,0]])assert.ok(!ow[i](q.x,q.y)&&ow[j](q.x,q.y)&&!nw[j](q.x,q.y)&&nw[i](q.x,q.y));
});
test('all twelve adjacent authoritative dry routes retain their exact valid pair geometry',()=>{
 const land=makeWaterMask(world.landPath),keys=new Set();
 for(const id of proof.regions)for(const n of by.get(id).neighbors){const k=[id,n].sort().join(':');if(geo.blocked[k]||keys.has(k))continue;keys.add(k);const [i,j]=k.split(':'),a=by.get(i),b=by.get(j),p=r=>geo.landAccessAnchors[r.id]||r;
 const nodes=[p(a),...(atlas.land[k]?.waypoints||terrain.records[k]?.waypoints||geo.waypointOverrides[k]||world.splitRouteWaypoints?.[k]||[]),p(b)],masks=[makeWaterMask(a.path),makeWaterMask(b.path)],oldMasks=[makeWaterMask(oldBy.get(i).path),makeWaterMask(oldBy.get(j).path)];
 for(let z=1;z<nodes.length;z++){const u=nodes[z-1],v=nodes[z],steps=Math.max(1,Math.ceil(Math.hypot(v.x-u.x,v.y-u.y)*30));for(let t=0;t<=steps;t++){const x=u.x+(v.x-u.x)*t/steps,y=u.y+(v.y-u.y)*t/steps;assert.equal(masks.every(m=>m(x,y)),oldMasks.every(m=>m(x,y)),k+' route membership altered');}}
 }
 assert.equal(keys.size,12);assert.deepEqual([...keys].sort(),proof.offlinePartition.adjacentDryRoutes.map(x=>x.key).sort());
});
test('new restrained highland relief is one checksum-pinned 98 KB noninteractive CC0 asset, not new mechanics or a fabricated watershed',()=>{
 const t=atlas.regionalRelief.find(x=>x.path===proof.tile.path);assert.deepEqual(t,proof.tile);assert.deepEqual(atlas.sources[t.source],proof.reliefSource);
 const b=file('public'+t.path);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),t.assetSha256);assert.equal(b.subarray(8,12).toString(),'WEBP');assert.ok(b.length<100000);assert.equal(t.pixelWidth,325);assert.equal(t.pixelHeight,400);assert.equal(proof.reliefSource.license,'CC0-1.0');assert.ok(t.x>704,'new tile must not overlap earlier Alpine tile');
 assert.match(file('public/index.html').toString(),/'pointer-events':'none','data-regional-relief':'true'/);assert.ok(proof.terrainEvidence.heightMetres.every((z,i)=>z<Math.max(proof.terrainEvidence.sideA2km[i],proof.terrainEvidence.sideB2km[i])));
});
