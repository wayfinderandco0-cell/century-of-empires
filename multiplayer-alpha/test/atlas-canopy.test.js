'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),{preCanopy,before,after,server:serverProof}=require('./atlas-canopy-compat.cjs');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f)),sha=b=>crypto.createHash('sha256').update(b).digest('hex'),m=require('../docs/atlas-woodland-canopy.json'),atlas=require('../data/route-atlas-1780.json'),html=require('./atlas-painted-groves-compat.cjs').preGroves(read('public/index.html')),server=require('./atlas-painted-groves-compat.cjs').preGroves(require('./ai-home-foothold-compat.cjs').preHomeFoothold(read('server.js'),'server.js'),'server.js');
test('painted canopy changes only the exact #286 visual renderer and a read-only versioned tile handler',()=>{
 assert.equal(sha(html),after);assert.equal(sha(preCanopy(html)),before);
 assert.equal(sha(server),serverProof.after);assert.equal(sha(preCanopy(server,'server.js')),serverProof.before);
 assert.equal(m.sourceAssetSha256,atlas.terrain.assetSha256);assert.equal(m.sourceArchiveSha256,atlas.terrain.sourceSha256);
 assert.ok(html.length<preCanopy(html).length);assert.ok(zlib.gzipSync(html).length<zlib.gzipSync(preCanopy(html)).length);
 assert.match(html.toString(),/Painted woodland · schematic forest terrain/);
 assert.doesNotMatch(html.toString(),/const atlasWoodlandSeeds=|data-woodland-ink|data-woodland-hatch/);
});
test('all organic canopy tiles are small, content-pinned and same-origin immutable only for exact version',()=>{
 const tiles=JSON.parse(html.toString().match(/const atlasCanopyTiles=(\[\[.*?\]\]);/)[1]);assert.equal(tiles.length,m.assets.length);
 let bytes=0;for(const a of m.assets){const file=read('public'+a.path);assert.equal(sha(file),a.sha256);assert.equal(file.length,a.bytes);assert.equal(file.subarray(0,4).toString(),'RIFF');assert.equal(file.subarray(8,12).toString(),'WEBP');assert.ok(a.bytes<140000);assert.ok(a.width===250&&a.height===185);
  assert.ok(tiles.some(t=>t[0]===a.x&&t[1]===a.y&&t[2]===a.path+'?v='+a.sha256));assert.ok(server.toString().includes(JSON.stringify(a.path)+':'+JSON.stringify(a.sha256)));bytes+=file.length;}
 assert.equal(bytes,m.totalBytes);assert.ok(bytes<900000);
 assert.match(server.toString(),/url\.searchParams\.get\('v'\)===digest\?'public,max-age=31536000,immutable':'no-cache'/);
});
test('no sprite icons, no extra startup fetch, and no canvas or image rebuild during map gestures',()=>{
 const s=html.toString(),render=s.slice(s.indexOf('function renderAtlasWoodland('),s.indexOf('// Existing overview-critical island relief')),sync=s.slice(s.indexOf('function syncAtlasWoodland('),s.indexOf('function renderAtlasWoodland('));
 assert.match(render,/el\('image'/);assert.doesNotMatch(render,/el\('path'|setAttribute\('href'|fetch\(/);
 assert.match(render,/'pointer-events':'none','aria-hidden':'true'/);
 assert.match(sync,/!n\.isConnected\|\|!atlasWoodlandVisible\(\)\|\|mapGestureActive/);assert.match(sync,/setTimeout\(/);
 assert.match(sync,/if\(tile\.hasAttribute\('href'\)\)continue/);assert.match(sync,/x\+250<=cam\.x\|\|x>=cam\.x\+cam\.w\|\|y\+185<=cam\.y\|\|y>=cam\.y\+cam\.h/);
 assert.match(s,/#atlas\.mapOnlyOverview #atlasWoodland,#atlas\.mapGestureActive #atlasWoodland\{display:none!important\}/);
 assert.match(s,/cam\.w<=250&&cam\.h<=440&&!mapOnlyOverview\(\)/);assert.match(s,/mapGestureZoomed=false;mapGestureNeedsRender=false;syncAtlasWoodland\(\);queueVisibleOptionalRelief/);
});
