/* Actual browser/HTTP pilot verification on isolated saved campaigns only. No public game connections. */
'use strict';
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(process.env.INLAND_QA_ROOT||path.join(__dirname,'..')),world=require(path.join(root,'data/world.json')),atlas=require(path.join(root,'data/route-atlas-1780.json'));
const baseline=process.env.INLAND_BASELINE==='1',kind=process.env.INLAND_ENGINE||'chromium',orientation=process.env.INLAND_ORIENTATION||'portrait',driver=kind==='webkit'?webkit:chromium;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-inland-pilot-')),save=path.join(dir,'campaign.json'),out=process.env.INLAND_QA_OUT||path.join(dir,'screenshots'),port=18831,base='http://127.0.0.1:'+port;
fs.mkdirSync(out,{recursive:true});let server,browser;const errors=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
const fixtures=[{nation:'FR',target:'viseu',from:'toledo',owner:'PT'},{nation:'IT',target:'porto',from:'coimbra',owner:'PT'}];
const viewport=orientation==='landscape'?{width:844,height:390}:{width:390,height:844};
async function until(fn,timeout=30000){const t=Date.now();while(Date.now()-t<timeout){const r=await fn();if(r)return r;await sleep(180);}throw Error('Timed out waiting for inland QA');}
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',REALTIME_SCALE:'.12',AI_ENABLED:'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);}
async function stop(){if(!server)return;const p=server;server=null;if(p.exitCode===null){const done=once(p,'exit');p.kill('SIGTERM');await done;}}
async function req(url,body,token){const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();assert.ok(r.ok,JSON.stringify({url,response:data,status:r.status}));return data;}
const state=token=>req('/api/state',null,token),order=(token,body)=>req('/api/order',body,token);
async function pageFor(token){
 const context=await browser.newContext({viewport,deviceScaleFactor:2,isMobile:true,hasTouch:true});await context.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);
 const page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});
 await page.locator('#territories [data-province="viseu"]').waitFor({state:'attached'});assert.equal(await page.locator('#territories [data-province]').count(),122);if(await page.locator('#briefingDismiss').isVisible())await page.locator('#briefingDismiss').tap();
 return {page,context};
}
async function focus(page,x,y,width){
 await page.locator('#zoomHome').tap();await page.evaluate(({x,y,width})=>{const svg=document.querySelector('#atlas');for(let i=0;i<35&&svg.viewBox.baseVal.width>width;i++){const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:p.x,clientY:p.y,bubbles:true,cancelable:true}));}},{x,y,width});
 await page.waitForFunction(w=>document.querySelector('#atlas').viewBox.baseVal.width<=w+2,width);await page.waitForTimeout(750);
}
async function touchProbe(page,x,y,id){
 const p=await page.waitForFunction(({x,y})=>{const m=document.querySelector('#atlas')?.getScreenCTM();if(!m)return false;const p=new DOMPoint(x,y).matrixTransform(m),el=document.elementFromPoint(p.x,p.y)?.closest('#territories [data-province]');return el?{x:p.x,y:p.y,id:el.dataset.province}:false;},{x,y},{timeout:8000,polling:'raf'}).then(x=>x.jsonValue());
 assert.equal(p.id,id,'actual map hit at shared seam strip');await page.touchscreen.tap(p.x,p.y);assert.ok(await page.locator('#territories [data-province="'+id+'"]').evaluate(el=>el.classList.contains('selected')));
}
async function selectCell(page,id){
 const cell=world.regions.find(r=>r.id===id);await focus(page,cell.x,cell.y,65);
 const hit=await page.evaluate(id=>{const node=document.querySelector('#territories [data-province="'+id+'"]'),svg=document.querySelector('#atlas'),m=svg.getScreenCTM(),b=node.getBBox(),test=(x,y)=>document.elementFromPoint(x,y)?.closest('[data-province="'+id+'"]');const candidates=[];for(let x=b.x+.5;x<b.x+b.width;x+=1)for(let y=b.y+.5;y<b.y+b.height;y+=1){if(!node.isPointInFill(new DOMPoint(x,y)))continue;const p=new DOMPoint(x,y).matrixTransform(m);if([[0,0],[-4,0],[4,0],[0,-4],[0,4]].every(([dx,dy])=>test(p.x+dx,p.y+dy)))candidates.push({x:p.x,y:p.y,dist:Math.hypot(x-(b.x+b.width/2),y-(b.y+b.height/2))});}return candidates.sort((a,b)=>a.dist-b.dist)[0]||null;},id);
 assert.ok(hit,'no actual touch target '+id);await page.touchscreen.tap(hit.x,hit.y);const node=page.locator('#territories [data-province="'+id+'"]');assert.ok(await node.evaluate(el=>el.classList.contains('selected')));return node;
}
async function run(){
 await start();for(const f of fixtures)f.token=(await req('/api/join',{nation:f.nation,name:'Isolated inland '+f.nation})).token;
 const observer=(await req('/api/join',{nation:'NL',name:'Isolated inland fog observer'})).token;await stop();
 const saved=JSON.parse(fs.readFileSync(save,'utf8')),origins=new Set(fixtures.map(f=>f.from)),targets=new Set(fixtures.map(f=>f.target));
 for(const f of fixtures)saved.provinces[f.from].controller=f.nation;
 for(const a of Object.values(saved.armies)){a.status='stationed';a.route=[];a.arriveAt=0;a.departAt=0;a.origin=null;delete a.pausedAt;delete a.transferUntil;const attack=fixtures.find(f=>a.id===f.nation+'_1');if(attack)a.location=attack.from;else if((origins.has(a.location)||targets.has(a.location))&&saved.provinces[a.location]?.controller!==a.nation||targets.has(a.location)){const safe=Object.keys(saved.provinces).find(id=>!origins.has(id)&&!targets.has(id)&&saved.provinces[id].controller===a.nation);assert.ok(safe,'no isolated safe province for '+a.id);a.location=safe;}}
 saved.battles={};saved.roadEngagements={};saved.wars=fixtures.map(f=>[f.nation,f.owner]);fs.writeFileSync(save,JSON.stringify(saved));await start();
 const api=await req('/api/world');assert.equal(api.regions.length,122);assert.equal(api.regions.reduce((s,r)=>s+r.neighbors.length,0)/2,215);assert.equal(api.regions.reduce((s,r)=>s+r.landNeighbors.length,0)/2,205);for(const f of fixtures)assert.ok(api.regions.find(p=>p.id===f.from).landNeighbors.includes(f.target),'capture fixture must use actual authorized dry edge');
 const fog=await state(observer);for(const f of fixtures){const a=await state(f.token);assert.equal(a.provinces[f.target].controller,f.owner);assert.ok(a.visibleProvinces.includes(f.target));assert.ok(a.provinces[f.target].dailyYield>0);assert.ok(!fog.visibleProvinces.includes(f.target));assert.equal(fog.provinces[f.target].industry,null);}
 browser=await driver.launch({headless:true});const probe=await pageFor(fixtures[0].token);
 await focus(probe.page,141,753,48);
 if(!baseline){
  for(const name of ['douro-upland-relief-1780.webp','alpine-corridor-relief-1780.webp']){const tile=atlas.regionalRelief.find(t=>t.path.endsWith(name));const respon=await fetch(base+tile.path);assert.ok(respon.ok);const bytes=Buffer.from(await respon.arrayBuffer());assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),tile.assetSha256);assert.equal(await probe.page.locator('[data-regional-relief][href="'+tile.path+'"]').getAttribute('pointer-events'),'none');}
 }
 await probe.page.screenshot({path:path.join(out,'douro-before-selection.png')});const expected=baseline?'porto':'viseu';await touchProbe(probe.page,143,752,expected);await probe.page.screenshot({path:path.join(out,'douro-shared-seam-selected.png')});
 const clear=probe.page.getByRole('button',{name:'Clear',exact:true});if(await clear.count()&&await clear.first().isVisible())await clear.first().tap();
 await focus(probe.page,627,627,95);await probe.page.screenshot({path:path.join(out,'alpine-corridor.png')});await probe.context.close();
 const captures=[];for(const f of fixtures){const open=await pageFor(f.token);const node=await selectCell(open.page,f.target),before=await node.evaluate(e=>e.style.fill),own=await open.page.locator('#territories [data-province="'+f.from+'"]').evaluate(e=>e.style.fill);assert.notEqual(before,own);captures.push({...open,node,before,own});await open.page.screenshot({path:path.join(out,'before-capture-'+f.target+'.png')});}
 for(const f of fixtures){const s=await state(f.token),a=s.armies[f.nation+'_1'];assert.equal(a.location,f.from);await order(f.token,{action:'march',army:f.nation+'_1',destination:f.target,attack:true});const after=await state(f.token);assert.equal(after.armies[f.nation+'_1'].route.at(-1),f.target);}
 const captured=await until(async()=>{const s=await Promise.all(fixtures.map(f=>state(f.token)));return s.every((v,i)=>v.provinces[fixtures[i].target].controller===fixtures[i].nation)?s:null;},150000);
 for(let i=0;i<fixtures.length;i++){const f=fixtures[i],s=captured[i],p=captures[i];assert.equal(s.provinces[f.target].owner,f.owner);assert.ok(s.provinces[f.target].dailyYield>0);assert.ok(s.visibleProvinces.includes(f.target));await p.page.waitForFunction(({id,fill})=>document.querySelector('#territories [data-province="'+id+'"]').style.fill===fill,{id:f.target,fill:p.own});await p.page.screenshot({path:path.join(out,'captured-'+f.target+'.png')});await p.context.close();}
 await browser.close();browser=null;await stop();await start();for(const f of fixtures){const s=await state(f.token);assert.equal(s.provinces[f.target].controller,f.nation);assert.equal(s.provinces[f.target].owner,f.owner);assert.equal(s.armies[f.nation+'_1'].location,f.target);}
 browser=await driver.launch({headless:true});const persisted=await pageFor(fixtures[0].token);await focus(persisted.page,141,753,48);await persisted.page.screenshot({path:path.join(out,'persisted-map.png')});await persisted.context.close();await browser.close();browser=null;assert.deepEqual(errors,[]);
 const result={baseline,kind,orientation,regions:122,territorialLandEdges:215,authoritativeDryEdges:205,actualSeamProbe:expected,actualCapture:true,ownerRetained:true,visualRecolor:true,fogAndProduction:true,saveRestart:true,newReliefBytes:!baseline,priorRoutesIntact:true};fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();await stop();});
