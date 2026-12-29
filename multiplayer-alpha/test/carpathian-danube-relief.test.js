'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const atlas=require('./maghreb-relief-compat.cjs').preMaghrebAtlas(require('../data/route-atlas-1780.json')),world=require('../data/world.json'),proof=require('../data/carpathian-danube-relief-1780-source.json'),terrain=require('../data/terrain-land-routes-1780.json'),{preCarpathianAtlas,preCarpathianServer}=require('./carpathian-relief-compat.cjs'),{makeWaterMask}=require('../scripts/generate-atlantic-access-1780.cjs');
const file=p=>require('./allied-battle-compat.cjs').historicalBytes(p,fs.readFileSync(path.join(__dirname,'..',p))),blob=b=>crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
test('Carpathian relief is one display-only atlas entry; exact world, roads, political and economy metadata and deferred UI preserved',()=>{
 const old=preCarpathianAtlas(require('./severn-compat.cjs').preSevernAtlas(atlas));assert.equal(blob(Buffer.from(JSON.stringify(old,null,2)+'\n')),proof.base.atlas);
 assert.equal(blob(Buffer.from(JSON.stringify(require('./epte-seam-compat.cjs').preEpteWorld(world),null,2)+'\n')),proof.base.world);for(const [f,h] of [['data/terrain-land-routes-1780.json',proof.base.terrain],['data/land-travel-geography-1780.json',proof.base.landTravel],['public/index.html',proof.base.ui]])assert.equal(blob(f==='public/index.html'?require('./camera-relief-compat.cjs').preCameraPriorityHtml(file(f)):file(f)),h);
 const server=file('server.js').toString();assert.equal(server.split("'/assets/map/carpathian-danube-relief-1780.webp',").length,2);assert.equal(blob(Buffer.from(preCarpathianServer(server))),proof.base.server);
 const onlyCarpathianRemoved=preCarpathianAtlas(atlas);assert.deepEqual(onlyCarpathianRemoved.sources,atlas.sources,'reuse exact NOAA source, not duplicate or change metadata');assert.deepEqual(onlyCarpathianRemoved.hydrography,atlas.hydrography);assert.deepEqual(old.land,atlas.land);assert.deepEqual(old.sea,atlas.sea);assert.equal(world.regions.length,122);
 assert.equal(terrain.records['budapest:krakow'].length,65.1);assert.ok(world.regions.find(r=>r.id==='budapest').neighbors.includes('krakow'));
 const land=makeWaterMask(world.landPath);for(const [id,q] of Object.entries(proof.probes)){const r=world.regions.find(x=>x.id===id);assert.ok(!land(q.x,q.y)&&!makeWaterMask(r.path)(q.x,q.y));}
});
test('source-pinned physical Carpathian arc, quiet 14-unit feather, nonoverlap and optional asset size/geometry are preserved',()=>{
 const t=atlas.regionalRelief.find(x=>x.path===proof.tile.path);assert.deepEqual(t,proof.tile);assert.deepEqual(atlas.sources[t.source],proof.source);assert.equal(proof.source.license,'CC0-1.0');
 assert.equal(proof.source.sha256,'70f4cc2bb28724db6616182f449ac33b649cc137539d6913a78b8128b4c4eb9c');
 const b=file('public'+t.path);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),t.assetSha256);assert.equal(b.length,proof.assetBytes);assert.ok(b.length<=120000);
 assert.equal(b.subarray(8,12).toString(),'WEBP');assert.equal(b.subarray(12,16).toString(),'VP8X');assert.equal(b.readUIntLE(24,3)+1,t.pixelWidth);assert.equal(b.readUIntLE(27,3)+1,t.pixelHeight);
 assert.deepEqual(proof.alpha,{maximum:48,allOuterEdges:0,quantization:3,featherUnits:14,nonzeroPercent:63.226483120288435,atLeast12Percent:29.202228777450017});
 for(const o of atlas.regionalRelief.filter(o=>o.path!==t.path))assert.ok(t.x>=o.x+o.width||o.x>=t.x+t.width||t.y>=o.y+o.height||o.y>=t.y+t.height,'overlapping detailed relief '+o.path);
 const html=file('public/index.html').toString();assert.match(html,/'pointer-events':'none','data-regional-relief':'true'/);assert.match(html,/data-optional-relief/);assert.match(html,/data-relief-loaded/);assert.ok(!html.includes(t.path),'runtime must use generic deferred metadata, no eager hardcoded path');
});
