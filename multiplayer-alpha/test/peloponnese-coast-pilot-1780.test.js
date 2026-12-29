'use strict';
const {preDrinaAtlas}=require('./drina-compat.cjs'),{preInlandAtlas}=require('./inland-compat.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),terrain=require('../data/terrain-land-routes-1780.json'),proof=require('../data/peloponnese-coast-pilot-1780-source.json'),{prePeloponneseWorld}=require('./peloponnese-compat.cjs'),{makeWaterMask,strictCrossMask}=require('../scripts/generate-atlantic-access-1780.cjs');
const blob=b=>crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const file=p=>fs.readFileSync(path.join(__dirname,'..',p));
const points=s=>[...s.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]);
test('Morea retains all world records and territory economics, improves matching ground and playable shore, previous exact world recovered',()=>{
 const old=prePeloponneseWorld(world),r=world.regions.find(p=>p.id===proof.id),o=old.regions.find(p=>p.id===proof.id);
 assert.equal(blob(Buffer.from(JSON.stringify(old,null,2)+'\n')),proof.base.world);assert.equal(blob(Buffer.from(JSON.stringify(preDrinaAtlas(preInlandAtlas(atlas)),null,2)+'\n')),proof.base.atlas);assert.equal(blob(file('data/terrain-land-routes-1780.json')),proof.base.terrain);
 assert.equal(world.regions.length,122);assert.equal(new Set(world.regions.map(p=>p.owner)).size,18);assert.equal(r.owner,'OT');assert.deepEqual({...r,path:null},{...o,path:null});assert.equal(r.path,proof.newPath);
 let rebuilt=o.path;for(const a of proof.changes){assert.equal(rebuilt.split(a.oldRegionArc).length,2);rebuilt=rebuilt.replace(a.oldRegionArc,a.newRegionArc);const g=points(a.newGroundArc),p=points(a.newRegionArc);assert.ok(JSON.stringify(g)===JSON.stringify(p)||JSON.stringify(g)===JSON.stringify(p.slice().reverse()));assert.ok(p.length>10);}
 assert.equal(rebuilt,r.path);const wet=makeWaterMask(world.landPath),oldWet=makeWaterMask(old.landPath),rWet=makeWaterMask(r.path),oWet=makeWaterMask(o.path);let pt=proof.validation.oldFalseLandPoint;assert.ok(wet(pt.x,pt.y)&&!oldWet(pt.x,pt.y)&&rWet(pt.x,pt.y)&&!oWet(pt.x,pt.y));
 for(const q of [r,proof.validation.coastHit,proof.validation.coreHit]){assert.ok(!wet(q.x,q.y)&&!rWet(q.x,q.y)&&!oldWet(q.x,q.y),JSON.stringify(q));assert.deepEqual(world.regions.filter(t=>!makeWaterMask(t.path)(q.x,q.y)).map(t=>t.id),[proof.id]);}
 const approach=atlas.portApproaches[r.id];assert.ok(wet(approach.x,approach.y)&&oldWet(approach.x,approach.y));
});
test('every 1780 mapped sea route and adjacent land route remains physically valid with exact previous ETA geometry',()=>{
 const old=prePeloponneseWorld(world),by=new Map(world.regions.map(r=>[r.id,r])),oldBy=new Map(old.regions.map(r=>[r.id,r]));assert.equal(Object.keys(atlas.sea).length,124);
 for(const [mask,regions] of [[world.landPath,by],[old.landPath,oldBy]]){let n=0;const wet=makeWaterMask(mask),cross=strictCrossMask(mask);for(const [key,route] of Object.entries(atlas.sea)){for(let i=1;i<route.points.length;i++){const a=route.points[i-1],b=route.points[i];assert.equal(cross(a,b).length,0,key+' proper shoreline crossing');const count=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/.04));for(let j=0;j<=count;j++){n++;assert.ok(wet(a.x+(b.x-a.x)*j/count,a.y+(b.y-a.y)*j/count),key+' dense water');}}}assert.equal(n,663997);
 for(const [key,route] of Object.entries(terrain.records).filter(([k])=>k.split(':').includes(proof.id))){const a=regions.get(route.from),b=regions.get(route.to),aw=makeWaterMask(a.path),bw=makeWaterMask(b.path),pts=[{x:a.x,y:a.y},...route.waypoints,{x:b.x,y:b.y}];for(let i=1;i<pts.length;i++){const p=pts[i-1],q=pts[i],count=Math.max(1,Math.ceil(Math.hypot(q.x-p.x,q.y-p.y)/.04));for(let j=0;j<=count;j++){const x=p.x+(q.x-p.x)*j/count,y=p.y+(q.y-p.y)*j/count;assert.ok(!wet(x,y)&&(!aw(x,y)||!bw(x,y)),key+' on geographic land and legal pair');}}}
 }
});
