/* Actual mobile production UI/orders in an isolated, seeded campaign only. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-production-qa-')),save=path.join(dir,'campaign.json');
const out=process.env.PRODUCTION_QA_OUT||path.join(dir,'screenshots');fs.mkdirSync(out,{recursive:true});
const port=18798,base='http://127.0.0.1:'+port,world=require('../data/world.json');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let server,activeBrowser,activePage;const results=[];
const fixture=[['FR','rouen','lyon','GB'],['GB','manchester','norwich','PR'],['PR','stettin','magdeburg','AT'],['AT','budapest','salzburg','FR']];
async function boot(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',REALTIME_SCALE:'0.6',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});for(let i=0;i<50;i++){try{if((await fetch(base+'/health')).ok)return;}catch{}await sleep(200);}throw Error('server did not start');}
async function stop(){if(!server||server.exitCode!==null)return;const exit=once(server,'exit');server.kill('SIGTERM');await exit;}
async function tapProvince(page,id){
 const target=world.regions.find(r=>r.id===id);let point=null;
 for(let i=0;i<6&&!point;i++){
  point=await page.evaluate(({x,y,id})=>{const atlas=document.querySelector('#atlas'),m=atlas.getScreenCTM(),land=document.querySelector('[data-province="'+id+'"]');if(!land)return null;const b=land.getBBox();const points=[[x,y]];for(let ix=1;ix<10;ix++)for(let iy=1;iy<10;iy++)points.push([b.x+b.width*ix/10,b.y+b.height*iy/10]);for(const [px,py] of points){const s=new DOMPoint(px,py).matrixTransform(m);if(document.elementFromPoint(s.x,s.y)?.closest('[data-province="'+id+'"]'))return {x:s.x,y:s.y};}return null;},{x:target.x,y:target.y,id});
  if(!point)await page.locator('#zoomOut').tap();
 }
 assert.ok(point,'no province tap target '+id);await page.touchscreen.tap(point.x,point.y);await page.waitForFunction(name=>document.querySelector('#selectionTitle')?.textContent===name,target.name);
}
async function show(locator){for(let i=0;i<5;i++){try{await locator.evaluate(e=>e.scrollIntoView({block:'nearest'}));return;}catch(e){if(i===4)throw e;await sleep(100);}}}
async function run(){
 await boot();await stop();const campaign=JSON.parse(fs.readFileSync(save,'utf8'));for(const [nation,own,occupied,legalOwner] of fixture){Object.assign(campaign.provinces[own],{barracks:1,industry:1,condition:{barracks:100,industry:100}});Object.assign(campaign.provinces[occupied],{owner:legalOwner,controller:nation,fort:1,condition:{fort:60}});}fs.writeFileSync(save,JSON.stringify(campaign));await boot();
 let idx=0;
 for(const [engine,kind] of [[chromium,'chromium'],[webkit,'webkit']]){
  const browser=await engine.launch({headless:true});activeBrowser=browser;
  for(const [orientation,viewport] of [['portrait',{width:390,height:844}],['landscape',{width:844,height:390}]]){
   const [nation,own,occupied]=fixture[idx++],join=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation,name:'Isolated production QA '+nation})});assert.ok(join.ok);const {token}=await join.json();const getState=async()=>await(await fetch(base+'/api/state',{headers:{authorization:'Bearer '+token}})).json();
   const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});const p=await ctx.newPage();activePage=p;p.setDefaultTimeout(15000);const errors=[],orders=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().endsWith('/api/order'))orders.push(r.postDataJSON());});
   await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});await p.locator('#zoomHome').tap();await tapProvince(p,own);
   const recruit=p.locator('[data-production-action="recruit:infantry:1"]'),level2=p.locator('[data-production-action="recruit:infantry:2"]'),recruitQueue=p.locator('[data-production-queue="Recruitment"]'),infraQueue=p.locator('[data-production-queue="Infrastructure"]');
   assert.match(await recruitQueue.textContent(),/Available/);assert.ok(await recruit.isEnabled());assert.ok(await level2.isDisabled());assert.match(await level2.locator('..').textContent(),/Requires Barracks level 2/);
   // A live state refresh may recreate the province deck between locator assertions. Measure
   // the current rendered card, not a detached element with a zero layout rectangle.
   const size=await p.waitForFunction(()=>{const button=document.querySelector('[data-production-action="recruit:infantry:1"]'),card=button?.parentElement;if(!card?.isConnected)return false;const w=card.clientWidth,scroll=card.scrollWidth,height=button.getBoundingClientRect().height;return w>0&&scroll>0&&height>0?{w,scroll,button:height}:false;},{},{timeout:5000,polling:'raf'}).then(handle=>handle.jsonValue());
   assert.ok(size.scroll<=size.w+2&&size.button>=43,JSON.stringify(size));await p.screenshot({path:path.join(out,kind+'-'+orientation+'-opening.png')});await show(recruit);await p.screenshot({path:path.join(out,kind+'-'+orientation+'-recruit.png')});
   async function order(button,expected){const before=orders.length,response=p.waitForResponse(r=>r.url().endsWith('/api/order')&&r.request().method()==='POST');await button.tap();assert.ok((await response).ok(),'production order rejected');assert.deepEqual(orders.slice(before),[expected]);}
   let before=await getState();await order(recruit,{action:'recruit',province:own,unitType:'infantry',unitLevel:1});let after=await getState();assert.equal(after.treasury[nation],before.treasury[nation]-22);assert.equal(after.resources[nation].food,before.resources[nation].food-6);assert.equal(after.resources[nation].iron,before.resources[nation].iron-4);
   await p.waitForFunction(()=>document.querySelector('[data-production-queue="Recruitment"]')?.textContent.includes('remaining'));assert.match(await recruitQueue.textContent(),/infantry L1.*remaining/);assert.ok(await recruit.isDisabled());assert.match(await recruit.locator('..').textContent(),/Recruitment queue is busy/);
   await p.locator('[data-production-tab="buildings"]').tap();const workshop=p.locator('[data-production-action="upgrade:industry"]'),roads=p.locator('[data-production-action="upgrade:roads"]');assert.ok(await workshop.isEnabled());assert.match(await workshop.locator('..').textContent(),/L1 → L2.*35◈.*12 timber.*5 iron/);
   await show(workshop);await p.screenshot({path:path.join(out,kind+'-'+orientation+'-build.png')});
   before=await getState();await order(workshop,{action:'build',province:own,building:'industry'});after=await getState();assert.equal(after.treasury[nation],before.treasury[nation]-35);assert.equal(after.resources[nation].timber,before.resources[nation].timber-12);assert.equal(after.resources[nation].iron,before.resources[nation].iron-5);await p.waitForFunction(()=>document.querySelector('[data-production-queue="Infrastructure"]')?.textContent.includes('remaining'));assert.match(await infraQueue.textContent(),/Workshop.*remaining/);assert.ok(await roads.isDisabled());assert.match(await roads.locator('..').textContent(),/Infrastructure queue is busy/);
   // In occupied but controlled province permanent construction/recruitment are unavailable; repair and temporary fortification remain legal.
   await p.locator('#zoomHome').tap();await tapProvince(p,occupied);await p.locator('[data-production-tab="buildings"]').tap();
   const occupiedWorkshop=p.locator('[data-production-action="upgrade:industry"]'),fort=p.locator('[data-production-action="upgrade:fort"]'),repair=p.locator('[data-production-action="repair:fort"]');assert.ok(await occupiedWorkshop.isDisabled());assert.match(await occupiedWorkshop.locator('..').textContent(),/Requires legal ownership/);assert.ok(await fort.isEnabled());assert.ok(await repair.isEnabled());assert.match(await repair.locator('..').textContent(),/60% condition.*40% damaged.*10◈.*4 timber.*3 iron/);
   await p.locator('[data-production-tab="recruitment"]').tap();assert.ok(await recruit.isDisabled());assert.match(await recruit.locator('..').textContent(),/Requires legal ownership/);
   await show(repair);await p.screenshot({path:path.join(out,kind+'-'+orientation+'-repair.png')});
   before=await getState();await order(repair,{action:'repair_building',province:occupied,building:'fort'});after=await getState();assert.equal(after.treasury[nation],before.treasury[nation]-10);assert.equal(after.resources[nation].timber,before.resources[nation].timber-4);assert.equal(after.resources[nation].iron,before.resources[nation].iron-3);await p.waitForFunction(()=>document.querySelector('[data-production-action="repair:fort"]')?.disabled);assert.ok(await repair.isDisabled());assert.match(await repair.locator('..').textContent(),/Infrastructure queue is busy/);
   assert.equal(orders.length,3);assert.equal(errors.length,0,errors.join('\n'));const result={kind,orientation,nation,actualRecruit:true,actualBuild:true,controlledRepair:true,legalOwnershipReason:true,queueReasons:true,orders:orders.length,noOverflow:true};results.push(result);console.log(JSON.stringify(result));await ctx.close();activePage=null;
  }await browser.close();activeBrowser=null;
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);process.exitCode=1;try{if(activePage)await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000});}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));}).finally(async()=>{if(activeBrowser)await activeBrowser.close();await stop();});
