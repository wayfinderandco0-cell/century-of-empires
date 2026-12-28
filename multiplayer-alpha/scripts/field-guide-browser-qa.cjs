/* Validate the Field Guide through the real game entry point in isolated mobile browser contexts. Never production. */
const {chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-guide-qa-'));
const out=process.env.GUIDE_QA_OUT||path.join(dir,'screenshots');fs.mkdirSync(out,{recursive:true});
const port=18791,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let activeBrowser,activePage;const results=[];
async function checkGuide(page,source){
 const guide=page.locator('#fieldGuideDialog');
 await guide.waitFor({state:'visible'});
 assert.equal(await guide.getAttribute('aria-labelledby'),'fieldGuideTitle');
 assert.equal(await guide.locator('#fieldGuideTitle').textContent(),'Field Guide');
 assert.match(await guide.textContent(),/Time keeps moving/);
 const size=await guide.evaluate(el=>{const r=el.getBoundingClientRect(),c=el.querySelector('#closeFieldGuide').getBoundingClientRect();return {width:r.width,height:r.height,vw:window.innerWidth,vh:window.innerHeight,closeW:c.width,closeH:c.height,scrollHeight:el.scrollHeight,clientHeight:el.clientHeight};});
 assert.ok(size.width<=size.vw&&size.height<=size.vh,source+': dialog extends outside screen '+JSON.stringify(size));
 assert.ok(size.closeW>=44&&size.closeH>=44,source+': close button too small');
 const sea=guide.getByText('Armies and naval forces',{exact:true});await sea.tap();
 assert.equal(await sea.locator('..').getAttribute('open'),'');
 assert.match(await sea.locator('..').textContent(),/Select a fleet/);
 await guide.locator('#closeFieldGuide').scrollIntoViewIfNeeded();
 await page.screenshot({path:path.join(out,source+'-guide.png')});
 await guide.locator('#closeFieldGuide').tap();
 // Native dialog close dispatches its close event asynchronously; wait for the listener to remove it.
 await guide.waitFor({state:'detached'});
 assert.equal(await guide.count(),0,source+': guide did not close');
 return size;
}
async function run(){
 let healthy=false;for(let i=0;i<50;i++){try{if((await fetch(base+'/health')).ok){healthy=true;break}}catch{}await sleep(200);}assert.ok(healthy,'local server did not start');
 let nationIdx=0;
 for(const [engine,kind] of [[chromium,'chromium'],[webkit,'webkit']]){
  const browser=await engine.launch({headless:true});activeBrowser=browser;
  for(const [orientation,viewport] of [['portrait',{width:390,height:844}],['landscape',{width:844,height:390}]]){
   const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
   const p=await ctx.newPage();activePage=p;p.setDefaultTimeout(15000);
   const errors=[],orders=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().endsWith('/api/order'))orders.push(r.method());});
   await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#nations button').first().waitFor({state:'visible'});
   const lobby=p.locator('#lobby');await lobby.waitFor({state:'visible'});await p.locator('#fieldGuideLobby').tap();
   const lobbySize=await checkGuide(p,kind+'-'+orientation+'-lobby');
   assert.ok(await lobby.isVisible(),'closing the guide left the lobby');
   // Join a fresh nation through the on-screen controls; no API state manipulation.
   const nation=['France','Great Britain','Prussia','Austria'][nationIdx++];const choice=lobby.locator('#nations button').filter({hasText:nation}).first();await choice.tap();
   await p.locator('#playerName').fill('Guide QA '+kind+' '+orientation);
   await p.locator('#join').tap();await lobby.waitFor({state:'hidden'});
   await p.locator('#navMore').tap();const guideButton=p.getByRole('button',{name:'Field Guide',exact:true});await guideButton.waitFor({state:'visible'});
   assert.match(await p.locator('#detail').textContent(),/Move or Attack/);
   const before=await p.locator('#hudNation').textContent();await guideButton.tap();
   const playSize=await checkGuide(p,kind+'-'+orientation+'-play');
   assert.equal(await p.locator('#hudNation').textContent(),before,'opening guide changed player');
   assert.equal(orders.length,0,'guide unexpectedly issued orders');assert.equal(errors.length,0,errors.join('\n'));
   const result={kind,orientation,nation,lobbySize,playSize,guideSentOrders:orders.length};results.push(result);console.log(JSON.stringify(result));
   await ctx.close();activePage=null;
  }await browser.close();activeBrowser=null;
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);process.exitCode=1;try{if(activePage)await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000});}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));}).finally(async()=>{if(activeBrowser)await activeBrowser.close();server.kill('SIGTERM');});
