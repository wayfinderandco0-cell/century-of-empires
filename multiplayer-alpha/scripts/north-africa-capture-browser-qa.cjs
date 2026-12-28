/* Six real minimum-faction strategic-capture regression cases in an isolated fictional saved v4 campaign, never production. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const world=require('../data/world.json'),root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-wave05-qa-')),save=path.join(dir,'campaign.json'),out=process.env.AFRICA_QA_OUT||path.join(dir,'screenshots');
fs.mkdirSync(out,{recursive:true});const port=18847,base='http://127.0.0.1:'+port,sleep=ms=>new Promise(r=>setTimeout(r,ms));
let server,browser;
const fixtures=[{nation:'ES',target:'algiers',from:'tunis',owner:'OT'},{nation:'ES',target:'tunis',from:'algiers',owner:'OT'},{nation:'ES',target:'tripoli',from:'tunis',owner:'OT'}];
async function until(fn,timeout=30000){const start=Date.now();while(Date.now()-start<timeout){const r=await fn();if(r)return r;await sleep(200);}throw Error('Timed out waiting for wave 05');}
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',REALTIME_SCALE:'.25',AI_ENABLED:'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);}
async function stop(){if(!server)return;const p=server;server=null;if(p.exitCode===null){const e=once(p,'exit');p.kill('SIGTERM');await e;}}
async function req(url,body,token){let r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();assert.ok(r.ok,JSON.stringify({url,response:data,status:r.status}));return data;}
const state=token=>req('/api/state',null,token),order=(token,body)=>req('/api/order',body,token);
async function open(f){
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});await context.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),f.token);
 const page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',err=>errors.push(err.message));await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});
 const cell=world.regions.find(r=>r.id===f.target),node=page.locator('#territories [data-province="'+f.target+'"]'),friendly=page.locator('#territories [data-province="'+f.from+'"]');
 await node.waitFor({state:'attached'});assert.equal(await page.locator('#territories [data-province]').count(),104);await page.locator('#zoomHome').tap();
 await page.evaluate(({x,y})=>{const svg=document.querySelector('#atlas');for(let i=0;i<15&&svg.viewBox.baseVal.width>100;i++){const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:p.x,clientY:p.y,bubbles:true,cancelable:true}));}},cell);await page.waitForTimeout(250);
 const hit=await page.evaluate(id=>{const node=document.querySelector('#territories [data-province="'+id+'"]'),svg=document.querySelector('#atlas'),m=svg.getScreenCTM(),b=node.getBBox(),test=(x,y)=>document.elementFromPoint(x,y)?.closest('[data-province="'+id+'"]');const candidates=[];for(let x=b.x+.5;x<b.x+b.width;x+=1)for(let y=b.y+.5;y<b.y+b.height;y+=1){if(!node.isPointInFill(new DOMPoint(x,y)))continue;const p=new DOMPoint(x,y).matrixTransform(m);if([[0,0],[-4,0],[4,0],[0,-4],[0,4]].every(([dx,dy])=>test(p.x+dx,p.y+dy)))candidates.push({x:p.x,y:p.y,dist:Math.hypot(x-(b.x+b.width/2),y-(b.y+b.height/2))});}return candidates.sort((a,b)=>a.dist-b.dist)[0]||null;},f.target);
 assert.ok(hit,'no actual touch target for '+f.target);await page.touchscreen.tap(hit.x,hit.y);await page.waitForFunction(id=>document.querySelector('#territories [data-province="'+id+'"]')?.classList.contains('selected')===true,f.target);assert.ok(await node.evaluate(el=>el.classList.contains('selected')),'real touch selected wrong territory '+f.target);
 const before=await node.evaluate(el=>el.style.fill),ownColor=await friendly.evaluate(el=>el.style.fill);assert.notEqual(before,ownColor);await page.screenshot({path:path.join(out,'before-'+f.target+'.png')});return {f,page,context,node,errors,before,ownColor};
}

async function run(){
 await start();const attacker=(await req('/api/join',{nation:'ES',name:'Isolated North Africa QA'})).token,observer=(await req('/api/join',{nation:'NL',name:'Isolated fog observer'})).token;await stop();
 const saved=JSON.parse(fs.readFileSync(save,'utf8'));for(const f of fixtures)delete saved.provinces[f.target];saved.mapRevision=5;fs.writeFileSync(save,JSON.stringify(saved));await start();
 const api=await req('/api/world');assert.equal(api.regions.length,104);assert.equal(api.regions.reduce((s,r)=>s+r.neighbors.length,0)/2,202);
 for(const f of fixtures)assert.equal((await state(attacker)).provinces[f.target].owner,'OT');
 await stop();const migrated=JSON.parse(fs.readFileSync(save,'utf8'));browser=await webkit.launch({headless:true});
 for(const f of fixtures){
  f.token=attacker;const scenario=structuredClone(migrated);scenario.provinces[f.from].controller='ES';scenario.provinces[f.from].owner='ES';scenario.wars=[['ES','OT']];Object.assign(scenario.armies.ES_1,{location:f.from,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});scenario.battles={};scenario.roadEngagements={};fs.writeFileSync(save,JSON.stringify(scenario));await start();
  const visible=await state(attacker),fog=await state(observer);assert.equal(visible.provinces[f.target].owner,'OT');assert.ok(visible.visibleProvinces.includes(f.target));assert.ok(visible.provinces[f.target].dailyYield>0);assert.ok(!fog.visibleProvinces.includes(f.target));assert.equal(fog.provinces[f.target].industry,null);
  const p=await open(f);assert.ok(await p.page.locator('[data-historical-regency="'+f.target+'"]').isVisible());assert.match(await p.page.locator('[data-historical-regency="'+f.target+'"]').textContent(),/Autonomous local administration/);
  await order(attacker,{action:'march',army:'ES_1',destination:f.target,attack:true});
  const live=await until(async()=>{const s=await state(attacker);return s.provinces[f.target].controller==='ES'?s:null;},120000);
  assert.equal(live.provinces[f.target].owner,'OT');assert.ok(live.provinces[f.target].dailyYield>0);assert.ok(live.visibleProvinces.includes(f.target));
  await p.page.waitForFunction(({id,fill})=>document.querySelector('#territories [data-province="'+id+'"]').style.fill===fill,{id:f.target,fill:p.ownColor});assert.notEqual(await p.node.evaluate(e=>e.style.fill),p.before);assert.equal(p.errors.length,0,p.errors.join('\n'));await p.page.screenshot({path:path.join(out,'captured-'+f.target+'.png')});await p.context.close();
  await stop();await start();const persisted=await state(attacker);assert.equal(persisted.provinces[f.target].controller,'ES');assert.equal(persisted.provinces[f.target].owner,'OT');assert.equal(persisted.armies.ES_1.location,f.target);await stop();
 }
 await browser.close();browser=null;fs.writeFileSync(path.join(out,'capture-results.json'),JSON.stringify({provinces:104,legalLandEdges:202,captured:fixtures.map(({target,nation,owner})=>({target,nation,owner})),actualWebKitTouchSelection:true,controllerRecolor:true,fog:true,production:true,migratedV5:true,persistedRestart:true,autonomyContext:true},null,2));
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();await stop();});