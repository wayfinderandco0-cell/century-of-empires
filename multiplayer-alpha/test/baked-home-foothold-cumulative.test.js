'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {preCanopy}=require('./atlas-canopy-compat.cjs'),{preBakedPigments,after:visualHtml,server:visualServer}=require('./atlas-period-baked-compat.cjs'),{preHomeFoothold,record:ai}=require('./ai-home-foothold-compat.cjs');
const root=path.resolve(__dirname,'..'),sha=buf=>crypto.createHash('sha256').update(buf).digest('hex');
test('combined exact V7 and #288 independently project to both qualified standalones and common #286 in either order',()=>{
 const {preBrandenburg}=require('./brandenburg-woodland-compat.cjs');const server=preBrandenburg(fs.readFileSync(path.join(root,'server.js')),'server.js'),html=preBrandenburg(fs.readFileSync(path.join(root,'public/index.html')));
 assert.equal(sha(server),'630395ed613fef4c533433a0d7a4b5d8d0f35ea9a7b20af047483c879ef8e75d');
 assert.equal(sha(html),visualHtml,'exact qualified V7 baked atlas client');
 const visual=preHomeFoothold(server,'server.js'),military=preCanopy(server,'server.js');
 assert.equal(sha(visual),visualServer.after,'exact V7 server');
 assert.equal(sha(military),ai.after,'exact #288 server');
 assert.equal(sha(preBakedPigments(server,'server.js')),'83058aeb6c1f97d841977465b6bb7cb72fdfc95c43821e9b259debbbf09ad89f','exact intermediate V4 AI projection');
 assert.equal(sha(preCanopy(visual,'server.js')),ai.before);
 assert.equal(sha(preHomeFoothold(military,'server.js')),ai.before);
});
