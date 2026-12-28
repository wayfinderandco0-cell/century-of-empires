/* Isolated fictional campaign QA; never touches the live campaign. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const world=require('../data/world.json'),root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-territory-pilot-qa-')),save=path.join(dir,'campaign.json'),out=process.env.TERRITORY_QA_OUT||path.join(dir,'screenshots');
fs.mkdirSync(out,{recursive:true});
const port=18823,base='http://127.0.0.1:'+port,sleep=ms=>new Promise(r=>setTimeout(r,ms));
let server,browser;
async function awaitUntil(fn,timeout=30000){const start=Date.now();while(Date.now()-start<timeout){const r=await fn();if(r)return r;await sleep(200);}throw Error('Timed out waiting for territory pilot');}
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',REALTIME_SCALE:'.25',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await awaitUntil(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);}
async function stop(){if(!server)return;const p=server;server=null;if(p.exitCode===null){const e=once(p,'exit');p.kill('SIGTERM');await e;}}
async function req(url,body,token){const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();assert.ok(r.ok,JSON.stringify({url,response:data,status:r.status}));return data;}
const state=token=>req('/api/state',null,token),order=(token,body)=>req('/api/order',body,token);
async function session(engine,token,id,label){
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await context.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);
 const page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});
 const cell=world.regions.find(r=>r.id===id),node=page.locator('#territories [data-province="'+id+'"]'),owned=page.locator('#territories [data-province="'+(id==='oxford'?'bristol':'lyon')+'"]');
 await node.waitFor({state:'attached'});assert.equal(await page.locator('#territories [data-province]').count(),110);
 await page.locator('#zoomHome').click();
 await page.evaluate(({x,y})=>{const svg=document.querySelector('#atlas');for(let i=0;i<15&&svg.viewBox.baseVal.width>100;i++){const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:p.x,clientY:p.y,bubbles:true,cancelable:true}));}},cell);await page.waitForTimeout(250);
 assert.ok(await page.locator('.seaLabel').evaluateAll(nodes=>nodes.every(n=>getComputedStyle(n).display==='none')),'sea labels must not obscure close territory selection');
 const hit=await page.evaluate(id=>{const node=document.querySelector('#territories [data-province="'+id+'"]'),svg=document.querySelector('#atlas'),m=svg.getScreenCTM(),b=node.getBBox();for(let dx=b.x+1;dx<b.x+b.width;dx+=2)for(let dy=b.y+1;dy<b.y+b.height;dy+=2){if(!node.isPointInFill(new DOMPoint(dx,dy)))continue;const p=new DOMPoint(dx,dy).matrixTransform(m);if(document.elementFromPoint(p.x,p.y)?.closest('[data-province="'+id+'"]'))return {x:p.x,y:p.y};}return null;},id);
 assert.ok(hit,'new territory cannot be selected by its visible polygon');await page.mouse.click(hit.x,hit.y);assert.ok(await node.evaluate(el=>el.classList.contains('selected')));
 const before=await node.evaluate(el=>el.style.fill),friendly=await owned.evaluate(el=>el.style.fill);assert.notEqual(before,friendly);
 await page.screenshot({path:path.join(out,label+'-before-'+id+'.png')});return {context,page,node,before,friendly,errors,id,label};
}
async function after(s){await s.page.waitForFunction(({id,fill})=>document.querySelector('#territories [data-province="'+id+'"]').style.fill===fill,{id:s.id,fill:s.friendly});assert.notEqual(await s.node.evaluate(el=>el.style.fill),s.before);await s.page.screenshot({path:path.join(out,s.label+'-captured-'+s.id+'.png')});assert.equal(s.errors.length,0,s.errors.join('\n'));await s.context.close();}
async function run(){
 await start();
 const gb=(await req('/api/join',{nation:'GB',name:'Territory QA Britain'})).token,fr=(await req('/api/join',{nation:'FR',name:'Territory QA France'})).token,at=(await req('/api/join',{nation:'AT',name:'Territory QA Austria'})).token;
 const fresh=await state(gb);assert.equal(Object.keys(fresh.provinces).length,110);assert.equal(fresh.provinces.oxford.controller,'GB');
 // Simulate a v1 saved campaign lacking the cells. Fictional staging only: preserve actual legal ownership.
 await stop();const data=JSON.parse(fs.readFileSync(save,'utf8'));for(const r of world.regions)if(r.splitFrom)delete data.provinces[r.id];delete data.mapRevision;
 data.provinces.bristol.controller='FR';data.provinces.lyon.controller='GB';
 data.armies.FR_1.location='bristol';data.armies.GB_1.location='lyon';data.armies.FR_1.status='stationed';data.armies.GB_1.status='stationed';data.wars=[['GB','FR']];
 fs.writeFileSync(save,JSON.stringify(data));await start();
 const firstFR=await state(fr),firstGB=await state(gb),firstAT=await state(at);
 assert.equal(firstFR.provinces.oxford.controller,'GB');assert.equal(firstGB.provinces.orleans.controller,'FR');
 assert.ok(firstFR.visibleProvinces.includes('oxford'));assert.ok(firstGB.visibleProvinces.includes('orleans'));assert.ok(!firstAT.visibleProvinces.includes('oxford'));assert.equal(firstAT.provinces.oxford.industry,null);
 assert.ok(firstFR.provinces.oxford.dailyYield>0);assert.ok(firstGB.provinces.orleans.dailyYield>0);
 const api=await req('/api/world');assert.equal(api.regions.length,110);assert.equal(api.regions.reduce((s,r)=>s+r.neighbors.length,0)/2,203);
 const contexts=[];browser=await webkit.launch({headless:true});contexts.push(await session(webkit,fr,'oxford','webkit'),await session(webkit,gb,'orleans','webkit'));
 await order(fr,{action:'march',army:'FR_1',destination:'oxford',attack:true});await order(gb,{action:'march',army:'GB_1',destination:'orleans',attack:true});
 const result=await awaitUntil(async()=>{
  const f=await state(fr),g=await state(gb);
  return f.provinces.oxford.controller==='FR'&&g.provinces.orleans.controller==='GB'?[f,g]:null;
 },30000);
 assert.equal(result[0].provinces.oxford.owner,'GB');assert.equal(result[1].provinces.orleans.owner,'FR');
 assert.ok(result[0].visibleProvinces.includes('oxford'));assert.ok(result[1].visibleProvinces.includes('orleans'));
 assert.ok(result[0].provinces.oxford.dailyYield>0);assert.ok(result[1].provinces.orleans.dailyYield>0);
 for(const s of contexts)await after(s);await browser.close();browser=null;
 await stop();await start();const persistedFR=await state(fr),persistedGB=await state(gb);
 assert.equal(persistedFR.provinces.oxford.controller,'FR');assert.equal(persistedGB.provinces.orleans.controller,'GB');assert.equal(persistedFR.provinces.oxford.owner,'GB');assert.equal(persistedGB.provinces.orleans.owner,'FR');assert.equal(persistedFR.armies.FR_1.location,'oxford');assert.equal(persistedGB.armies.GB_1.location,'orleans');
 browser=await chromium.launch({headless:true});const context=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2});await context.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),fr);const page=await context.newPage();await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});await page.locator('#zoomHome').click();
 assert.equal(await page.locator('#territories [data-province]').count(),110);await page.screenshot({path:path.join(out,'chromium-landscape-persisted-campaign.png')});await browser.close();browser=null;
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({provinces:110,legalLandEdges:203,captured:['oxford','orleans'],independentOwnership:true,visibleProduction:true,fog:true,webKitPolygonSelection:true,webKitControllerRecolor:true,chromiumReload:true,legacyMigrated:true,savedReload:true},null,2));
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();await stop();});
