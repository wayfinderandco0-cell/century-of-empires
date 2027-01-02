'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{preWesternAtlasCombined,records}=require('./western-atlas-combined-compat.cjs');
const root=path.join(__dirname,'..'),read=p=>require('./atlas-march-cumulative-compat.cjs').preMarchForAtlas(fs.readFileSync(path.join(root,p)),p),sha=b=>crypto.createHash('sha256').update(b).digest('hex'),m=require('../docs/atlas-western-atlas-combined.json'),prior=require('../docs/atlas-western-cassini-landscape.json'),proof=require('../docs/atlas-western-atlas-combined-mask-proof.json');
test('combined historical illustration exactly reverses independently of coast source and preserves immutable prior artwork',()=>{
 for(const [name,r] of Object.entries(records)){assert.equal(sha(read(name)),r.after);assert.equal(sha(preWesternAtlasCombined(read(name),name)),r.before);}
 const b=read('public'+m.path),old=read('public'+prior.path);assert.equal(sha(b),m.sha256);assert.equal(sha(old),prior.sha256);assert.equal(b.length,m.bytes);assert.ok(b.length<=200000&&b.length-prior.bytes<1000);
 assert.equal(sha(require("./sweden-sector-compat.cjs").bytes(require("./sweden-sector-compat.cjs").preSwedenWorld(JSON.parse(read("data/world.json"))))),m.coastWorldSha256);assert.equal(sha(read('data/channel-coast-cutonly-1780-source.json')),m.coastSourceSha256);
 assert.equal(proof.newAssetSha256,m.sha256);assert.equal(proof.oldAssetSha256,prior.sha256);assert.ok(proof.cutPixels>3500);assert.ok(proof.oldArtPixelsOnCut>500);assert.equal(proof.newArtPixelsOnCut,0);assert.equal(proof.preservedBaked,59);
 for(const a of require('../docs/atlas-period-baked.json').assets){assert.equal(sha(read('public'+a.path)),a.sha256);assert.equal(sha(read('public'+a.sourcePath)),a.sourceSha256)}
 assert.equal(sha(read('public'+require('../docs/atlas-brandenburg-woodland.json').path)),proof.preservedBrandenburg);
 const html=read('public/index.html').toString();assert.ok(html.includes(m.path+'?v='+m.sha256.slice(0,16)));assert.ok(!html.includes(prior.path+'?v='+prior.sha256.slice(0,16)));assert.match(html,/#atlas #territories path\[data-province="lille"\],#atlas #territories path\[data-province="rouen"\],#atlas #territories path\[data-province="nantes"\]\{pointer-events:visibleFill\}/);
});
