'use strict';
// Two actual isolated game servers. Baseline is exact #292 runtime with prior world
// restored via byte-checked compatibility inverses, not a mocked DOM.
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {preAtlasForMarch}=require('../test/atlas-march-cumulative-compat.cjs'),{preWesternLandscape}=require('../test/western-landscape-compat.cjs'),{preChannelWorld}=require('../test/channel-coast-cutonly-compat.cjs'),{makeWaterMask}=require('./generate-atlantic-access-1780.cjs'),m=require('../docs/atlas-western-atlas-combined.json');
const root=path.resolve(__dirname,'..'),out=process.env.OUT||fs.mkdtempSync(path.join(os.tmpdir(),'coe-western-combined-')),engine=process.env.ENGINE||'chromium',sleep=ms=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync(out,{recursive:true});const baselineRoot=path.join(out,'baseline-runtime');
fs.mkdirSync(baselineRoot,{recursive:true});for(const name of fs.readdirSync(root)){if(/\.(?:js|cjs)$/.test(name)&&!name.includes('.test.'))fs.copyFileSync(path.join(root,name),path.join(baselineRoot,name));}
fs.cpSync(path.join(root,'data'),path.join(baselineRoot,'data'),{recursive:true});
fs.mkdirSync(path.join(baselineRoot,'public'),{recursive:true});fs.symlinkSync(path.join(root,'public/assets'),path.join(baselineRoot,'public/assets'),'dir');
fs.symlinkSync(path.join(root,'portrait-transfer'),path.join(baselineRoot,'portrait-transfer'),'dir');
for(const name of ['server.js','public/index.html'])fs.writeFileSync(path.join(baselineRoot,name),preAtlasForMarch(fs.readFileSync(path.join(root,name)),name));
const world=require('../data/world.json'),priorWorld=preChannelWorld(world);
fs.writeFileSync(path.join(baselineRoot,'data/world.json'),JSON.stringify(priorWorld,null,2)+'\n');
const oldWet=makeWaterMask(priorWorld.landPath),newWet=makeWaterMask(world.landPath),oldRegions=priorWorld.regions.filter(q=>['rouen','lille','nantes'].includes(q.id)).map(q=>[q.id,makeWaterMask(q.path)]);
// Test both an edge-adjacent sample and the largest stable removed-water interior.
// The inherited SVG stroke remains a touch affordance; check actual fill shape at
// the edge, but require real pointer hit transparency across the deep water sample.
let edge=null,cut=null;
for(let y=545;y<590;y+=.5)for(let x=310;x<422;x+=.5){
 const o=oldRegions.find(([id,fn])=>!fn(x,y));if(!o||oldWet(x,y)||!newWet(x,y))continue;
 let rad=0;for(let d=.5;d<=4;d+=.5){if(!Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8)*d,Math.sin(i*Math.PI/8)*d]).every(([dx,dy])=>!oldWet(x+dx,y+dy)&&newWet(x+dx,y+dy)&&!o[1](x+dx,y+dy)))break;rad=d;}
 if(rad>0&&!edge)edge={x,y,province:o[0],rad};
 if(rad>0&&(!cut||rad>cut.rad))cut={x,y,province:o[0],rad};
}
assert.ok(edge&&cut&&cut.rad>=3,'stable removed-sea interior and edge click samples');
const common={x:373,y:571,province:'rouen'};
assert.ok(!oldWet(common.x,common.y)&&!newWet(common.x,common.y)&&!oldRegions.find(([id])=>id===common.province)[1](common.x,common.y)&&!makeWaterMask(world.regions.find(r=>r.id===common.province).path)(common.x,common.y),'retained land probe belongs to same province');
const servers=[];let browser;
async function start(dir,port,label){
 const c=spawn(process.execPath,['server.js'],{cwd:dir,env:{...process.env,PORT:String(port),DAY_SEC:'86400',AI_ENABLED:'0',SAVE_FILE:path.join(out,label+'-campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});servers.push(c);
 const base='http://127.0.0.1:'+port;for(let i=0;i<160;i++){try{if((await fetch(base+'/health')).ok)return base}catch{}await sleep(100)}throw Error('server failed '+label);
}
(async()=>{
 const oldBase=await start(baselineRoot,18986,'baseline'),newBase=await start(root,18987,'candidate');
 const w0=await(await fetch(oldBase+'/api/world')).json(),w1=await(await fetch(newBase+'/api/world')).json();
 assert.equal(w0.worldVersion,'755f214134452fb43d9a1ec13b19aa5dae1333ab2fbdc93ebebf8254bae39361');assert.notEqual(w1.worldVersion,w0.worldVersion);
 assert.deepEqual(w0.landWaypoints,w1.landWaypoints);assert.deepEqual(w0.routeAtlas,w1.routeAtlas);
 browser=await(engine==='chromium'?chromium:webkit).launch(engine==='chromium'&&process.env.CHROMIUM_EXEC?{executablePath:process.env.CHROMIUM_EXEC,args:['--no-sandbox']}:{});
 async function run(label,base){
  const j=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation:'NL',name:'Isolated western combined atlas'})});assert.ok(j.ok);const {token}=await j.json();
  const ctx=await browser.newContext({viewport:{width:844,height:390},isMobile:true,deviceScaleFactor:2,hasTouch:true});await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);
  await ctx.addInitScript(()=>{window.__landscapeTrace=[];const orig=Element.prototype.setAttribute;Element.prototype.setAttribute=function(k,v){if(k==='href'&&this.hasAttribute('data-western-landscape'))window.__landscapeTrace.push({v,gesture:document.querySelector('#atlas')?.classList.contains('mapGestureActive')});return orig.apply(this,arguments)}});
  const p=await ctx.newPage(),errs=[],requests=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>{if(r.url().includes('western-cassini-channel-landscape'))requests.push(r.url())});
  await p.goto(base);await p.locator('#lobby').waitFor({state:'hidden',timeout:60000});await p.locator('#zoomHome').tap();
  await p.evaluate(()=>{const a=document.querySelector('#atlas');for(let i=0;i<20&&a.viewBox.baseVal.width>385;i++){const q=new DOMPoint(425,550).matrixTransform(a.getScreenCTM());a.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:q.x,clientY:q.y,bubbles:true,cancelable:true}));}});
  const box=await p.locator('#atlas').boundingBox(),q=await p.evaluate(()=>{const a=document.querySelector('#atlas'),m=new DOMPoint(425,551).matrixTransform(a.getScreenCTM());return {x:m.x,y:m.y}}),cx=box.x+box.width/2,cy=box.y+box.height/2;
  await p.mouse.move(cx,cy);await p.mouse.down();await p.mouse.move(cx+cx-q.x,cy+cy-q.y,{steps:12});await p.mouse.up();
  await p.waitForFunction(()=>{const v=document.querySelector('#atlas').viewBox.baseVal;return [...document.querySelectorAll('[data-regional-relief]')].filter(n=>{const x=+n.getAttribute('x'),y=+n.getAttribute('y'),w=+n.getAttribute('width'),h=+n.getAttribute('height');return x<v.x+v.width&&x+w>v.x&&y<v.y+v.height&&y+h>v.y;}).every(n=>!!n.getAttribute('href')&&(!n.hasAttribute('data-optional-relief')||n.hasAttribute('data-relief-loaded')));},null,{timeout:30000});
  if(label==='candidate'){await p.waitForFunction(()=>document.querySelector('[data-western-landscape]')?.hasAttribute('data-relief-loaded'),null,{timeout:30000});assert.equal(requests.length,1);assert.deepEqual(await p.evaluate(()=>window.__landscapeTrace.map(t=>t.gesture)),[false])}else assert.equal(requests.length,0);
  await sleep(650);
  const info=await p.evaluate(({cut,edge,common})=>{const a=document.querySelector('#atlas'),box=a.getBoundingClientRect();function probe(q){const pt=new DOMPoint(q.x,q.y).matrixTransform(a.getScreenCTM()),region=document.querySelector('#territories [data-province="'+q.province+'"]'),local=pt.matrixTransform(region.getScreenCTM().inverse()),hit=document.elementFromPoint(pt.x,pt.y);return {hit:hit?.closest('[data-province]')?.dataset.province||null,hitTag:hit?.tagName||null,hitClass:hit?.getAttribute('class')||null,fill:region.isPointInFill(local),stroke:region.isPointInStroke(local),visible:pt.x>box.left&&pt.x<box.right&&pt.y>box.top&&pt.y<box.bottom};}return {view:a.getAttribute('viewBox'),labels:[...document.querySelectorAll('.provinceLabel')].filter(n=>getComputedStyle(n).display!=='none').map(n=>n.dataset.cityId).sort(),territories:[...document.querySelectorAll('#territories [data-province]')].map(n=>[n.dataset.province,n.getAttribute('d'),n.style.fill]),roads:[...document.querySelectorAll('#staticLandRoads [data-atlas-land-key]')].map(n=>[n.dataset.atlasLandKey,n.getAttribute('points')]),ground:document.querySelector('#ground').getAttribute('d'),army:[...document.querySelectorAll('#units [data-army]')].map(n=>n.dataset.army),deep:probe(cut),edge:probe(edge),land:probe(common)}},{cut,edge,common});
  await p.screenshot({path:path.join(out,engine+'-'+label+'.png')});
  console.log(JSON.stringify({label,cut,edge,deep:info.deep,near:info.edge,land:info.land,view:info.view}));
  assert.ok(info.labels.includes('amsterdam'));assert.ok(info.deep.visible&&info.edge.visible);assert.equal(info.deep.fill,label==='baseline');assert.equal(info.edge.fill,label==='baseline');assert.equal(info.deep.hit,label==='baseline'?cut.province:null);
  assert.equal(info.edge.hit,label==='baseline'?edge.province:null,'new sea beside selected coastline must not be a clickable outline');
  assert.ok(info.land.visible&&info.land.fill);assert.equal(info.land.hit,common.province,'retained inland fill remains clickable');
  // Actual clickable army marker remains distinct from territory paths.
  const marker=p.locator('#units [data-army="NL_1"]').first();await marker.waitFor({state:'attached'});
  const touch=await marker.evaluate(g=>{const r=g.getBoundingClientRect();for(const [fx,fy] of [[.5,.5],[.3,.45],[.7,.45],[.4,.55],[.6,.55],[.2,.65],[.8,.65]]){const x=r.left+r.width*fx,y=r.top+r.height*fy,e=document.elementFromPoint(x,y);if(e?.closest('[data-army]')===g&&!e.closest('[data-commander-hit]'))return {x,y,id:g.dataset.army};}return null;});
  assert.ok(touch,'actual formation touch point remains selectable');
  await p.touchscreen.tap(touch.x,touch.y);assert.ok(await p.locator('#commandDeck').isVisible());
  info.armyTouch=touch.id;
  assert.deepEqual(errs,[]);await ctx.close();return info;
 }
 const a=await run('baseline',oldBase),b=await run('candidate',newBase);assert.equal(a.view,b.view);assert.deepEqual(a.labels,b.labels);assert.deepEqual(a.roads,b.roads);assert.deepEqual(a.army,b.army);assert.equal(a.armyTouch,b.armyTouch);
 assert.notEqual(a.ground,b.ground);
 assert.deepEqual(a.territories.map(t=>t[0]),b.territories.map(t=>t[0]));
 const changed=a.territories.filter((t,i)=>t[1]!==b.territories[i][1]).map(t=>t[0]).sort();assert.deepEqual(changed,['lille','nantes','rouen']);
 console.log(JSON.stringify({engine,out,view:b.view,regions:b.territories.length,roads:b.roads.length,cut,oldHit:a.deep,newHit:b.deep,edgeOld:a.edge,edgeNew:b.edge,worldVersions:[w0.worldVersion,w1.worldVersion],changed}));
 await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{browser?.close();for(const c of servers)c.kill();})
