'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),context=atlas.northernContext;
const area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0]},0)/2);
test('source-referenced northern physical context extends 70N frontier without altering gameplay extent or ownership',()=>{
 assert.deepEqual(atlas.viewport,{x:-305,y:-90,w:1805,h:1015});assert.equal(world.w,1500);assert.equal(world.h,925);
 assert.ok(world.regions.length===122);assert.ok(world.regions.filter(r=>r.owner==='SW').length>=6);
 assert.ok(world.regions.every(r=>[...r.path.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].every(m=>Number(m[2])>=0)));
 assert.ok(world.regions.some(r=>r.id==='helsinki'&&r.path.includes(',0.00')));
 assert.equal(context.referenceYear,1780);assert.equal(context.clipLatitude,70);assert.deepEqual(context.projection,atlas.projection);
 assert.equal(atlas.sources[context.source].sha256,'e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc');assert.equal(context.rings.length,34);
 const pts=context.rings.flatMap(r=>r.points);assert.ok(context.rings.every(r=>r.points.length>=3&&area(r.points)>=.25&&r.sourceRecord>=1&&r.sourcePoints>=r.points.length));
 assert.ok(pts.every(p=>p[0]>780&&p[0]<1120&&p[1]<=0&&p[1]>-65));assert.ok(Math.min(...pts.map(p=>p[1]))<=-48.5);
 assert.ok(atlas.viewport.y+40<Math.min(...pts.map(p=>p[1])));assert.ok(context.periodSources.some(s=>s.url.includes('archivesportaleurope')));
 assert.match(context.note,/Non-playable/);assert.match(context.note,/not be assigned to Sweden or Russia/);
 const tile=fs.readFileSync(path.join(__dirname,'../public',context.relief.path));assert.equal(crypto.createHash('sha256').update(tile).digest('hex'),context.relief.assetSha256);
 const server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');assert.ok(server.includes("'/assets/map/north-scandinavia-context.webp','/assets/map/iceland-relief-1780.webp','/assets/map/faroe-relief-1780.webp'].includes(p)"));
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');assert.match(html,/id="northernContext" pointer-events="none"/);assert.match(html,/landclipPath'\).setAttribute\('d',d\)/);
});
