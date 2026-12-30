'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{preNordicHtml,preNordicServer,preNordicAtlas,proof}=require('./nordic-baltic-relief-compat.cjs'),atlas=require('./western-europe-relief-compat.cjs').preWesternReliefAtlas(require('../data/route-atlas-1780.json'));
const root=path.join(__dirname,'..'),read=n=>{const b=fs.readFileSync(path.join(root,n)),w=require('./western-europe-relief-compat.cjs');return n==='server.js'?w.preWesternReliefServer(b):n==='data/route-atlas-1780.json'?Buffer.from(JSON.stringify(w.preWesternReliefAtlas(JSON.parse(b)),null,2)+'\n'):require('./bothnia-geography-compat.cjs').historicalBytes(n,b);},blob=b=>crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
test('continuous source-pinned detail-only Nordic-Baltic relief restores exact tested source and preserves all gameplay geometry',()=>{
 for(const [n,h]of Object.entries(proof.blob))assert.equal(blob(read(n)),h.new,n);
 assert.equal(blob(preNordicHtml(read('public/index.html'))),proof.blob['public/index.html'].old);
 assert.equal(blob(preNordicServer(read('server.js'))),proof.blob['server.js'].old);
 const old=preNordicAtlas(atlas);assert.equal(blob(Buffer.from(JSON.stringify(old,null,2)+'\n')),proof.blob['data/route-atlas-1780.json'].old);
 assert.deepEqual(old.land,atlas.land);assert.deepEqual(old.sea,atlas.sea);assert.deepEqual(old.hydrography,atlas.hydrography);assert.deepEqual(old.portApproaches,atlas.portApproaches);
 assert.equal(Object.keys(atlas.sea).length,124);assert.equal(Object.keys(atlas.portApproaches).length,56);
 assert.deepEqual(proof.projection,atlas.projection);assert.equal(proof.source.license,'CC0-1.0');assert.equal(proof.sourceTiles.length,6);assert.deepEqual(proof.tiles,atlas.regionalRelief.slice(-6));assert.equal(proof.render.maxAlpha,45);assert.equal(proof.render.outerFeatherMapUnits,16);
 for(const n of ['data/world.json','data/terrain-land-routes-1780.json','data/land-travel-geography-1780.json'])assert.equal(proof.blob[n].old,proof.blob[n].new);
});
test('six contiguous non-overlapping, noninteractive, cacheable measured relief tiles have exact hashes and bounded total transfer',()=>{
 const tiles=proof.tiles;let total=0,area=0;for(const t of tiles){assert.equal(t.detailOnly,true);assert.equal(t.pixelWidth,t.width*3);assert.equal(t.pixelHeight,t.height*3);const b=read('public'+t.path);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),t.assetSha256);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<300000);total+=b.length;area+=t.width*t.height;for(const o of atlas.regionalRelief.filter(o=>o.path!==t.path))assert.ok(t.x>=o.x+o.width||o.x>=t.x+t.width||t.y>=o.y+o.height||o.y>=t.y+t.height,'no overlap '+o.path);}
 assert.equal(total,874504);assert.equal(total,proof.render.bytes);assert.equal(area,720*480);const html=read('public/index.html').toString(),server=read('server.js').toString();assert.ok(html.includes("tile.detailOnly&&mapOnlyOverview()"));assert.ok(html.includes("terrain.hasAttribute('data-detail-relief')&&mapOnlyOverview()?'0'"));for(const t of tiles)assert.ok(server.includes("'"+t.path+"'"));assert.ok(html.includes("pointer-events':'none','data-regional-relief':'true'"));
});
