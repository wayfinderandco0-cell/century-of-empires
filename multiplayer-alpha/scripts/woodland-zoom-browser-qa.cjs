'use strict';
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{preWoodlandZoom}=require('../test/woodland-zoom-compat.cjs');
const root=path.join(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-woodzoom-')),out=process.env.WOODLAND_QA_OUT||path.join(tmp,'proof'),port=18991,base='http://127.0.0.1:'+port,engine=process.env.WOODLAND_QA_ENGINE||'chromium',sleep=ms=>new Promise(r=>setTimeout(r,ms));fs.mkdirSync(out,{recursive:true});
let srv,browser;
async function run(label,token){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});await ctx.addInitScript(token=>localStorage.setItem('coe_alpha_token',token),token);
 const p=await ctx.newPage();const errors=[],requests=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().includes('/assets/map/'))requests.push(r.url())});
 if(label==='baseline')await p.route(base+'/',async route=>{const r=await route.fetch();const html=await r.text();const boot=html.match(/<script type="application\/json" id="publicLobbyBootstrap">[\s\S]*?<\/script>/)[0];const {fastestDomesticRoute}=require('../fastest-domestic-route.cjs');await route.fulfill({status:200,contentType:'text/html',body:require('../test/brandenburg-woodland-compat.cjs').preBrandenburg(preWoodlandZoom(fs.readFileSync(path.join(root,'public/index.html')))).toString().replace('/* DOMESTIC_FASTEST_ROUTE_V1 */',()=>fastestDomesticRoute.toString()+'\nconst domesticFastestScale=1;').replace('<script type="application/json" id="publicLobbyBootstrap">{}</script>',()=>boot)});});
 try{
 await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});await p.locator('#atlas [data-atlas-relief]').waitFor({state:'attached'});
 // Real camera wheel input, then actual drag to north Europe.
 await p.evaluate(()=>{const a=document.querySelector('#atlas');for(let i=0;i<20&&a.viewBox.baseVal.width>145;i++){const q=new DOMPoint(755,330).matrixTransform(a.getScreenCTM());a.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:q.x,clientY:q.y,bubbles:true,cancelable:true}));}});
 const b=await p.locator('#atlas').boundingBox(),q=await p.evaluate(()=>{const a=document.querySelector('#atlas'),m=new DOMPoint(755,330).matrixTransform(a.getScreenCTM());return{x:m.x,y:m.y};}),cx=b.x+b.width/2,cy=b.y+b.height/2;
 await p.mouse.move(cx,cy);await p.mouse.down();await p.mouse.move(cx+(cx-q.x),cy+(cy-q.y),{steps:12});await p.mouse.up();
 await p.waitForFunction(()=>{const a=document.querySelector('#atlas'),v=a.viewBox.baseVal,tiles=[...document.querySelectorAll('#atlasWoodland image')].filter(n=>{const x=+n.getAttribute('x'),y=+n.getAttribute('y');return x<v.x+v.width&&x+250>v.x&&y<v.y+v.height&&y+185>v.y;});return tiles.length&&tiles.every(n=>n.hasAttribute('data-canopy-loaded'));});
 await sleep(350);
 const snap=()=>p.evaluate(()=>{let d=document.querySelector('#atlasWoodland'),l=document.querySelector('#atlasWoodlandOverview'),a=document.querySelector('#atlas');return{view:a.getAttribute('viewBox'),d:getComputedStyle(d).display,detail:+getComputedStyle(d).opacity,low:l?+getComputedStyle(l).opacity:0,gesture:a.classList.contains('mapGestureActive'),labels:document.querySelectorAll('.provinceLabel').length,regions:document.querySelectorAll('#territories [data-province]').length};});
 const close=await snap();await p.screenshot({path:path.join(out,engine+'-'+label+'-close.png')});
 const rows=[];
 for(let i=0;i<5;i++){
 const start=requests.length;
 await p.evaluate(()=>{window._f=[];window._running=true;window._last=performance.now();window._start=window._last;function tick(t){if(!window._running)return;window._f.push(t-window._last);window._last=t;requestAnimationFrame(tick)}requestAnimationFrame(tick);});
 const d=i%2?-1:1;await p.mouse.move(cx,cy);await p.mouse.down();await p.mouse.move(cx+d*45,cy+d*28,{steps:24});const during=await snap();if(i===0)await p.screenshot({path:path.join(out,engine+'-'+label+'-drag.png')});
 const end=requests.length;const metric=await p.evaluate(()=>{window._running=false;let a=window._f.sort((a,b)=>a-b);return{fps:a.length*1000/(performance.now()-window._start),p95:a[Math.floor((a.length-1)*.95)]||0};});await p.mouse.up();await sleep(380);
 assert.equal(during.gesture,true);assert.equal(during.regions,122);assert.equal(during.d,'none');assert.equal(end,start,'no new map artwork during drag');if(label==='candidate')assert.ok(during.low>.7,'fallback visible during drag');
 rows.push({during,metric});
 }
 // repeated actual button crossing, through medium and back.
 const zoom=[];for(let j=0;j<2;j++){for(let i=0;i<5;i++){await p.locator('#zoomOut').tap();zoom.push(await snap());}for(let i=0;i<5;i++){await p.locator('#zoomIn').tap();zoom.push(await snap());}}
 const middle=zoom.find(x=>+x.view.split(' ')[2]>250&&+x.view.split(' ')[2]<450);assert.ok(middle);if(label==='candidate')assert.ok(middle.low>0);assert.deepEqual(errors,[]);return{close,rows,zoom,requests:requests.length};
 }finally{await ctx.close();}
}
(async()=>{srv=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',REALTIME_SCALE:'1',AI_ENABLED:'0',SAVE_FILE:path.join(tmp,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});for(let i=0;i<120;i++){try{if((await fetch(base+'/health')).ok)break}catch{}await sleep(200)}const j=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation:'PR',name:'Woodland zoom QA'})});assert.ok(j.ok);const {token}=await j.json();browser=await (engine==='chromium'?chromium:webkit).launch(engine==='chromium'&&process.env.CHROMIUM_EXEC?{executablePath:process.env.CHROMIUM_EXEC,args:['--no-sandbox']}:{headless:true});const a=await run('baseline',token),b=await run('candidate',token);assert.equal(a.close.view,b.close.view);const median=(r,key)=>r.rows.map(x=>x.metric[key]).sort((a,b)=>a-b)[2];const result={engine,baseline:a,candidate:b,metrics:{baseline:{fps:median(a,'fps'),p95:median(a,'p95')},candidate:{fps:median(b,'fps'),p95:median(b,'p95')}}};fs.writeFileSync(path.join(out,engine+'-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result.metrics));})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(srv)srv.kill()});
