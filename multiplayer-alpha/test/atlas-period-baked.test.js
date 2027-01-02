'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{preBakedPigments,before,after,server:serverProof}=require('./atlas-period-baked-compat.cjs');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f)),sha=b=>crypto.createHash('sha256').update(b).digest('hex'),m=require('../docs/atlas-period-baked.json'),html=require('./brandenburg-woodland-compat.cjs').preBrandenburg(read('public/index.html')),server=require('./ai-home-foothold-compat.cjs').preHomeFoothold(read('server.js'),'server.js');
test('exact baked source reverses to V6 visual renderer and V4 asset-only server; no runtime pigment filters',()=>{
 assert.equal(sha(html),after);assert.equal(sha(preBakedPigments(html)),before);
 assert.equal(sha(server),serverProof.after);assert.equal(sha(preBakedPigments(server,'server.js')),serverProof.before);
 assert.doesNotMatch(html.toString(),/id="atlasPeriodPigment"|id="atlasGrovePigment"|filter:url\(#atlas(?:Period|Grove)Pigment\)/);
 assert.match(html.toString(),/function periodBakedAsset\(path\)/);
 assert.match(html.toString(),/base\.setAttribute\('href',periodBakedAsset\(atlas\.terrain\.path\)\)/);
 assert.match(html.toString(),/if\(IMMEDIATE_REGIONAL_RELIEF\.has\(tile\.path\)\)node\.setAttribute\('href',periodBakedAsset\(tile\.path\)\)/);
 assert.match(html.toString(),/b\.nodes\.push\(\{node,path:periodBakedAsset\(tile\.path\),tile,requested:false\}\)/);
 assert.match(html.toString(),/'data-canopy-src':periodBakedAsset\(src\)/);
});
test('all 59 replacement assets are pinned, at or below individual source byte budget with no new alpha coverage',()=>{
 const sourceMap=JSON.parse(html.toString().match(/const periodBakedDigests=(\{[^\n]+\});/)[1]);let bytes=0,old=0;
 assert.equal(m.assets.length,59);assert.equal(Object.keys(sourceMap).length,59);
 for(const a of m.assets){const f=read('public'+a.path),s=read('public'+a.sourcePath);assert.equal(sha(f),a.sha256);assert.equal(sha(s),a.sourceSha256);assert.equal(f.length,a.bytes);assert.equal(s.length,a.sourceBytes);assert.ok(f.length<=s.length);
  assert.equal(sourceMap[path.basename(a.sourcePath)],a.sha256.slice(0,16));assert.ok(server.toString().includes(JSON.stringify(a.path)+':'+JSON.stringify(a.sha256)));
  assert.equal(a.newAlphaCoverage,0);assert.ok(a.meanCompositedRgbError<5&&a.p95CompositedRgbError<=15);if(a.kind==='grove')assert.equal(a.alphaEqual,true);
  bytes+=f.length;old+=s.length;}
 assert.equal(bytes,m.totalBytes);assert.equal(old,m.sourceBytes);assert.ok(bytes<=old);
 assert.match(server.toString(),/url\.searchParams\.get\('v'\)===digest\.slice\(0,16\)\?'public,max-age=31536000,immutable':'no-cache'/);
});
