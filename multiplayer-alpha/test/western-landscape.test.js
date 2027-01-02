'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm'),{preWesternLandscape,records}=require('./western-landscape-compat.cjs');
const root=path.join(__dirname,'..'),read=p=>require('./western-cassini-compat.cjs').preWesternCassini(fs.readFileSync(path.join(root,p)),p),sha=b=>crypto.createHash('sha256').update(b).digest('hex'),m=require('../docs/atlas-western-landscape.json');
test('western landscape ornament is reversible, source informed and payload bounded',()=>{
 for(const [name,r] of Object.entries(records)){assert.equal(sha(read(name)),r.after);assert.equal(sha(preWesternLandscape(read(name),name)),r.before);}
 const b=read('public'+m.path);assert.equal(sha(b),m.sha256);assert.equal(b.length,m.bytes);assert.ok(b.length<200000&&m.centers>300);
 assert.equal(sha(read('public/assets/map/atlas-relief-1780.webp')),m.sourceSha256);assert.equal(sha(read('docs/art/painted-groves-source.webp')),m.groveSourceSha256);
 const html=read('public/index.html').toString();assert.match(html,/data-western-landscape/);assert.ok(html.includes(m.path+'?v='+m.sha256.slice(0,16)));assert.match(html,/landscapeTile=\{x:238,y:462,width:350,height:204,detailOnly:true\}/);assert.match(html,/b.nodes.push\(\{node:landscapeNode,path:/);
 });
test('actual optional loader never requests texture during gestures or far/overview camera',()=>{
 const s=read('public/index.html').toString(),code=s.slice(s.indexOf('function loadVisibleOptionalRelief('),s.indexOf('function queueVisibleOptionalRelief('));
 const attrs=[],tile={...m,detailOnly:true},node={isConnected:true,addEventListener(){},setAttribute(k,v){attrs.push([k,v])}},entry={node,tile,requested:false,path:m.path},world={},batch={started:true,world,nodes:[entry]};
 const ctx={world,optionalReliefBatch:batch,mapReady:true,state:{player:'NL'},mapGestureActive:true,cam:{x:380,y:510,w:200,h:120},mapOnlyOverview(){return ctx.cam.w>=600},requestAnimationFrame:f=>f(),setTimeout:()=>{}};vm.createContext(ctx);vm.runInContext(code,ctx);ctx.loadVisibleOptionalRelief();
 assert.equal(attrs.length,0);ctx.mapGestureActive=false;ctx.cam={x:900,y:100,w:200,h:200};ctx.loadVisibleOptionalRelief();assert.equal(attrs.length,0);
 ctx.cam={x:0,y:0,w:1500,h:925};ctx.loadVisibleOptionalRelief();assert.equal(attrs.length,0);ctx.cam={x:350,y:500,w:200,h:120};ctx.loadVisibleOptionalRelief();assert.deepEqual(attrs,[['href',m.path]]);
 ctx.mapGestureActive=true;ctx.loadVisibleOptionalRelief();ctx.mapGestureActive=false;ctx.loadVisibleOptionalRelief();assert.equal(attrs.length,1);
});
