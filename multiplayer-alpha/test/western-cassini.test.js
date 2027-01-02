'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{preWesternCassini,records}=require('./western-cassini-compat.cjs');
const root=path.join(__dirname,'..'),read=p=>require('./western-atlas-combined-compat.cjs').preWesternAtlasCombined(fs.readFileSync(path.join(root,p)),p),sha=b=>crypto.createHash('sha256').update(b).digest('hex'),m=require('../docs/atlas-western-cassini-landscape.json'),prior=require('../docs/atlas-western-landscape.json');
test('Cassini source-backed western alternate preserves schematic art and all earlier runtime source',()=>{
 for(const [name,r] of Object.entries(records)){assert.equal(sha(read(name)),r.after);assert.equal(sha(preWesternCassini(read(name),name)),r.before);}
 const b=read('public'+m.path),old=read('public'+prior.path);assert.equal(sha(b),m.sha256);assert.equal(sha(old),prior.sha256);assert.equal(b.length,m.bytes);assert.ok(b.length<=200000);assert.ok(b.length-prior.bytes<=1000);
 assert.equal(sha(read('docs/sources/cassini/western-cassini-area-mask.png')),m.cassiniMaskSha256);
 assert.equal(m.cassiniDataSha256,'1c994f29a6f285e273f6eeb5ac869bee24d7606a8090734dfe93397553f6c551');assert.ok(m.sourceCoveragePixels>300000);assert.ok(m.sourceGroundedGrovePixels>70000);
 const html=read('public/index.html').toString();assert.ok(html.includes(m.path+'?v='+m.sha256.slice(0,16)));assert.ok(!html.includes(prior.path+'?v='+prior.sha256.slice(0,16)));assert.match(html,/French woods: Vallauri, Grel, Granier &amp; Dupouey, WWF 2012/);
});
