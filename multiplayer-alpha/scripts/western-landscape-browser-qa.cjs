'use strict';
// Isolated actual game entry point, same camera/controls in both browsers.
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {preWesternLandscape}=require('../test/western-landscape-compat.cjs'),m=require('../docs/atlas-western-landscape.json');
const root=path.resolve(__dirname,'..'),out=process.env.OUT||fs.mkdtempSync(path.join(os.tmpdir(),'coe-western-landscape-')),port=18983,base='http://127.0.0.1:'+port,engine=process.env.ENGINE||'chromium',sleep=ms=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync(out,{recursive:true});const baseline=preWesternLandscape(fs.readFileSync(path.join(root,'public/index.html'))).toString(),{fastestDomesticRoute}=require('../fastest-domestic-route.cjs');
let server,browser;
(async()=>{server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',AI_ENABLED:'0',SAVE_FILE:path.join(out,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
 for(let i=0;i<160;i++){try{if((await fetch(base+'/health')).ok)break}catch{}await sleep(100)}
 const j=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation:'NL',name:'Isolated western landscape'})});assert.ok(j.ok);const {token}=await j.json();
 browser=await(engine==='chromium'?chromium:webkit).launch(engine==='chromium'&&process.env.CHROMIUM_EXEC?{executablePath:process.env.CHROMIUM_EXEC,args:['--no-sandbox']}:{});
 async function run(label){const ctx=await browser.newContext({viewport:{width:844,height:390},isMobile:true,deviceScaleFactor:2,hasTouch:true});await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);
  if(label==='baseline')await ctx.route(base+'/',async route=>{const r=await route.fetch(),html=await r.text(),boot=html.match(/<script type="application\/json" id="publicLobbyBootstrap">[\s\S]*?<\/script>/)?.[0];assert.ok(boot);await route.fulfill({status:200,contentType:'text/html',body:baseline.replace('/* DOMESTIC_FASTEST_ROUTE_V1 */',()=>fastestDomesticRoute.toString()+'\nconst domesticFastestScale=1;').replace('<script type="application/json" id="publicLobbyBootstrap">{}</script>',boot)})});
  const p=await ctx.newPage(),errs=[],requests=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>{if(r.url().includes(m.path))requests.push(r.url())});
  await p.goto(base);await p.locator('#lobby').waitFor({state:'hidden',timeout:60000});await p.locator('#zoomHome').tap();
  await p.evaluate(()=>{const a=document.querySelector('#atlas');for(let i=0;i<20&&a.viewBox.baseVal.width>385;i++){const q=new DOMPoint(425,550).matrixTransform(a.getScreenCTM());a.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:q.x,clientY:q.y,bubbles:true,cancelable:true}));}});
  const box=await p.locator('#atlas').boundingBox(),q=await p.evaluate(()=>{const a=document.querySelector('#atlas'),m=new DOMPoint(425,551).matrixTransform(a.getScreenCTM());return {x:m.x,y:m.y}}),cx=box.x+box.width/2,cy=box.y+box.height/2;
  await p.mouse.move(cx,cy);await p.mouse.down();await p.mouse.move(cx+cx-q.x,cy+cy-q.y,{steps:12});await p.mouse.up();
  await p.waitForFunction(()=>{const v=document.querySelector('#atlas').viewBox.baseVal;return [...document.querySelectorAll('[data-regional-relief]')].filter(n=>{const x=+n.getAttribute('x'),y=+n.getAttribute('y'),w=+n.getAttribute('width'),h=+n.getAttribute('height');return x<v.x+v.width&&x+w>v.x&&y<v.y+v.height&&y+h>v.y;}).every(n=>!!n.getAttribute('href')&&(!n.hasAttribute('data-optional-relief')||n.hasAttribute('data-relief-loaded')));},null,{timeout:30000});
  if(label==='candidate'){await p.waitForFunction(()=>document.querySelector('[data-western-landscape]')?.hasAttribute('data-relief-loaded'),null,{timeout:30000});assert.equal(requests.length,1)}
  await sleep(650);
  const info=await p.evaluate(()=>{const a=document.querySelector('#atlas');return {view:a.getAttribute('viewBox'),labels:[...document.querySelectorAll('.provinceLabel')].filter(n=>getComputedStyle(n).display!=='none').map(n=>n.dataset.cityId).sort(),territories:[...document.querySelectorAll('#territories [data-province]')].map(n=>[n.dataset.province,n.getAttribute('d'),n.style.fill]),roads:[...document.querySelectorAll('#staticLandRoads [data-atlas-land-key]')].map(n=>[n.dataset.atlasLandKey,n.getAttribute('points')]),ground:document.querySelector('#ground').getAttribute('d'),army:[...document.querySelectorAll('#units [data-army]')].map(n=>n.dataset.army)}});
  assert.ok(info.labels.includes('amsterdam'));await p.screenshot({path:path.join(out,engine+'-'+label+'.png')});assert.deepEqual(errs,[]);await ctx.close();return info;
 }
 const a=await run('baseline'),b=await run('candidate');assert.deepEqual(a,b,'same viewport, labels, terrain geometry, roads, and troops');console.log(JSON.stringify({engine,out,view:b.view,regions:b.territories.length,roads:b.roads.length}));await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{browser?.close();server?.kill()})
