'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),world=require('./nara-seam-compat.cjs').preNaraWorld(require('./don-sector-compat.cjs').preDonWorld(require('./horyn-lim-sector-compat.cjs').preInlandWorld(require('./oresund-geography-compat.cjs').priorData('world',require('../data/world.json'))))),proof=require('../data/kaluga-tula-seam-1780-source.json'),{preKalugaWorld}=require('./kaluga-seam-compat.cjs'),{makeWaterMask}=require('../scripts/generate-atlantic-access-1780.cjs');
const blob=b=>crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const file=p=>require('./oresund-geography-compat.cjs').historicalBytes(path.join(__dirname,'..',p),fs.readFileSync(path.join(__dirname,'..',p)));
const points=d=>[...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]);
const key=p=>p.join(',');const edges=pp=>pp.slice(1).map((q,i)=>[key(pp[i]),key(q)].sort().join('|'));
const ext=pp=>{const m=new Map();for(const p of pp)for(const e of edges(p))m.set(e,(m.get(e)||0)+1);return [...m].filter(([e,n])=>n===1).map(([e])=>e).sort()};
const area=p=>Math.abs(p.slice(1).reduce((a,q,i)=>a+p[i][0]*q[1]-q[0]*p[i][1],0))/2;
const o=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const crosses=(a,b,c,d)=>o(a,b,c)*o(a,b,d)<-1e-9&&o(c,d,a)*o(c,d,b)<-1e-9;
test('1770s Kaluga–Tula local I–K trace exactly reproduces paired source polygons, restores exact prior world and preserves every other record',()=>{
 const old=preKalugaWorld(world);const baseWorld=require('./bohemian-compat.cjs').preBohemianWorld(require('./inland-compat.cjs').preInlandWorld(old));assert.equal(blob(Buffer.from(JSON.stringify(baseWorld,null,2)+'\n')),proof.base.world);
 const baseAtlas=require('./drina-compat.cjs').preDrinaAtlas(require('./inland-compat.cjs').preInlandAtlas(JSON.parse(file('data/route-atlas-1780.json'))));assert.equal(blob(Buffer.from(JSON.stringify(baseAtlas,null,2)+'\n')),proof.base.atlas);
 for(const [f,h] of [['data/terrain-land-routes-1780.json',proof.base.terrain],['data/land-travel-geography-1780.json',proof.base.landTravel]])assert.equal(blob(file(f)),h);
 const {registration:r}=proof,{projection:p}=r,xy=([x,y])=>{const lon=36.3333333333+(x-r.ferroX36_333)/r.scalePxPerLon+r.offset[0],lat=55-(y-r.y55)/r.scalePxPerLat+r.offset[1];return [+(p.xOffset+p.xScale*lon).toFixed(2),+(p.yOffset+p.yScale*Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))).toFixed(2)]};
 assert.deepEqual(proof.sourcePixelTrace.map(xy),proof.sourceMapTrace);const seam=proof.seam;assert.deepEqual(seam.slice(2,-2),proof.sourceMapTrace);assert.deepEqual(seam[1],proof.firstJoin);assert.deepEqual(seam.at(-2),proof.rejoin);assert.ok(proof.sourceMapTrace.length>=50);
 const oldRegions=proof.regions.map(id=>old.regions.find(p=>p.id===id)),cur=proof.regions.map(id=>world.regions.find(p=>p.id===id));
 for(let i=0;i<2;i++){assert.equal(cur[i].owner,'RU');assert.equal(cur[i].path,proof.newPaths[cur[i].id]);assert.deepEqual({...cur[i],path:null},{...oldRegions[i],path:null});assert.ok(!makeWaterMask(cur[i].path)(cur[i].x,cur[i].y));}
 assert.equal(world.regions.length,122);assert.equal(new Set(world.regions.map(p=>p.owner)).size,18);assert.deepEqual(world.regions.filter(r=>!proof.regions.includes(r.id)),old.regions.filter(r=>!proof.regions.includes(r.id)));
 const before=oldRegions.map(r=>points(r.path)),after=cur.map(r=>points(r.path));assert.deepEqual(ext(before),ext(after),'exact external perimeter changed');assert.deepEqual(edges(after[0]).filter(e=>edges(after[1]).includes(e)).sort(),edges(seam).sort());
 let total=0;for(let i=0;i<2;i++){assert.ok(Math.abs(area(before[i])-proof.areas.old[i])<1e-7);assert.ok(Math.abs(area(after[i])-proof.areas.new[i])<1e-7);total+=area(after[i])-area(before[i]);assert.ok(Math.abs(area(after[i])-area(before[i]))/area(before[i])<.003);for(const s of [after[i]])for(let j=0;j<s.length-1;j++)for(let k=j+2;k<s.length-1;k++){if(j===0&&k===s.length-2)continue;assert.ok(!crosses(s[j],s[j+1],s[k],s[k+1]),'self-intersection');}}assert.ok(Math.abs(total)<1e-7);
 const ow=oldRegions.map(r=>makeWaterMask(r.path)),nw=cur.map(r=>makeWaterMask(r.path)),land=makeWaterMask(world.landPath);let samples=0;
 for(let x=1237.031;x<1261.03;x+=.073)for(let y=461.017;y<491.01;y+=.079){const a=!nw[0](x,y),b=!nw[1](x,y);assert.ok(!(a&&b),'overlap '+x+','+y);assert.equal(a||b,!ow[0](x,y)||!ow[1](x,y),'gap/exterior '+x+','+y);if(a||b)assert.ok(!land(x,y));samples++;}assert.ok(samples>120000);
 const {oldKaluga:k,oldTula:t}=proof.probes;for(const [pt,b,a] of [[k,0,1],[t,1,0]]){assert.ok(!ow[b](pt.x,pt.y)&&ow[a](pt.x,pt.y)&&!nw[a](pt.x,pt.y)&&nw[b](pt.x,pt.y));}
});
