'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {preCanopy,after:canopyHtml,server:canopyServer}=require('./atlas-canopy-compat.cjs'),{preHomeFoothold,record:ai}=require('./ai-home-foothold-compat.cjs');
const root=path.resolve(__dirname,'..'),sha=buf=>crypto.createHash('sha256').update(buf).digest('hex');
test('combined source independently projects to exact #287 and #288 and both orders invert to #286',()=>{
 const server=fs.readFileSync(path.join(root,'server.js')),html=fs.readFileSync(path.join(root,'public/index.html'));
 assert.equal(sha(server),'03d0da4e40029f9262f36a9c53c8c9501985dca328abf1e502ac238503861135');
 assert.equal(sha(html),canopyHtml,'independently verified #287 client');
 const priorCanopy=preHomeFoothold(server,'server.js'),priorAI=preCanopy(server,'server.js');
 assert.equal(sha(priorCanopy),canopyServer.after,'exact #287 server');
 assert.equal(sha(priorAI),ai.after,'exact #288 server');
 assert.equal(sha(preCanopy(priorCanopy,'server.js')),canopyServer.before);
 assert.equal(sha(preHomeFoothold(priorAI,'server.js')),ai.before);
 assert.equal(canopyServer.before,ai.before,'exact common #286 ancestor');
});
