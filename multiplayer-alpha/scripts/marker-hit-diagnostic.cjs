/* Real UI draft checks in an isolated campaign. Only Node fixture setup issues orders; page checks must issue none. */
const {chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-draft-qa-'));
const out=process.env.DRAFT_QA_OUT||path.join(dir,'screenshots');fs.mkdirSync(out,{recursive:true});
const port=18792,base='http://127.0.0.1:'+port,world=require('../data/world.json');
const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let activeBrowser,activePage;const results=[];
async function order(token,body){const r=await fetch(base+'/api/order',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)});assert.ok(r.ok,'fixture order rejected: '+(await r.text()));}
async function tapArmy(page,id){
 const marker=page.locator('[data-army="'+id+'"]');await marker.waitFor({state:'attached'});
 let point=null;
 for(let attempt=0;attempt<4;attempt++){
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const scan=await marker.evaluate(g=>{
    const rect=g.getBoundingClientRect(),hits=[],blockers={},step=2;
    const left=Math.max(0,rect.left),right=Math.min(innerWidth,rect.right),top=Math.max(0,rect.top),bottom=Math.min(innerHeight,rect.bottom);
    let maxRun=0,best=null;
    for(let y=top+.5;y<bottom;y+=step){let run=[];
     for(let x=left+.5;x<right;x+=step){const e=document.elementFromPoint(x,y),a=e?.closest('[data-army]');if(a===g&&!e.closest('[data-commander-hit]')){run.push({x,y});hits.push({x,y});if(run.length>maxRun){maxRun=run.length;best=run[Math.floor(run.length/2)];}}else{const label=a?.dataset.army||e?.closest('[data-province]')?.dataset.province||e?.id||e?.tagName||'none';blockers[label]=(blockers[label]||0)+1;run=[]}}
    }
    return {id:g.dataset.army,rect:{left:rect.left,top:rect.top,width:rect.width,height:rect.height},hits:hits.length,maxHorizontalHitRun:maxRun*step,blockers,best,zoom:document.querySelector('#atlas')?.getScreenCTM()?.a}
  });
  console.log('MARKER_SCAN '+JSON.stringify({attempt,...scan}));
  if(scan.best&&scan.maxHorizontalHitRun>=8){point=scan.best;break;}
  if(attempt<3)await page.locator('#zoomIn').tap();
  else point=scan.best;
 }
 assert.ok(point,'could not find actual army tap target '+id);await page.touchscreen.tap(point.x,point.y);
}
async function tapProvince(page,id){
 const target=world.regions.find(r=>r.id===id);let point=null;
 for(let i=0;i<5&&!point;i++){
  point=await page.evaluate(({x,y,id})=>{const atlas=document.querySelector('#atlas'),m=atlas.getScreenCTM(),land=document.querySelector('[data-province="'+id+'"]');if(!land)return null;const b=land.getBBox();const points=[[x,y]];for(let ix=1;ix<10;ix++)for(let iy=1;iy<10;iy++)points.push([b.x+b.width*ix/10,b.y+b.height*iy/10]);for(const [px,py] of points){const s=new DOMPoint(px,py).matrixTransform(m);if(document.elementFromPoint(s.x,s.y)?.closest('[data-province="'+id+'"]'))return {x:s.x,y:s.y};}return null;},{x:target.x,y:target.y,id});
  if(!point)await page.locator('#zoomOut').tap();
 }
 assert.ok(point,'could not find province tap target '+id);await page.touchscreen.tap(point.x,point.y);
}
async function forceRefresh(page,selector){
 // The existing visibilitychange listener invokes real /api/state refresh, simulating app return.
 await page.evaluate(sel=>{window.__draftPrevious=document.querySelector(sel);if(!window.__draftPrevious)throw Error('Missing pre-refresh control '+sel);document.dispatchEvent(new Event('visibilitychange'));},selector);
 await page.waitForFunction(()=>window.__draftPrevious&&!window.__draftPrevious.isConnected);
}
async function run(){
 let healthy=false;for(let i=0;i<50;i++){try{if((await fetch(base+'/health')).ok){healthy=true;break}}catch{}await sleep(200);}assert.ok(healthy,'server did not start');
 let fixtureIdx=0;
 for(const [engine,kind] of [[chromium,'chromium'],[webkit,'webkit']]){
  const browser=await engine.launch({headless:true});activeBrowser=browser;
  for(const [orientation,viewport] of [['portrait',{width:390,height:844}],['landscape',{width:844,height:390}]]){
   const [nation,capital,dest]=[['FR','paris','lyon'],['GB','london','manchester'],['PR','berlin','stettin'],['AT','vienna','budapest']][fixtureIdx++];
   const join=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation,name:'Isolated draft QA '+nation})});assert.ok(join.ok);const {token}=await join.json();
   const lead=nation+'_1';await order(token,{action:'split_army',army:lead,amount:4});await order(token,{action:'split_army',army:lead,amount:4});
   const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
   const p=await ctx.newPage();activePage=p;p.setDefaultTimeout(15000);const errors=[],orders=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().endsWith('/api/order'))orders.push(r.method());});
   await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});await p.locator('#zoomHome').tap();
   await tapArmy(p,lead);await p.locator('#commandDeck').waitFor({state:'visible'});
   // Both operations are exposed distinctly, with a real eligible merge pair in the fixture.
   const merge=p.getByRole('button',{name:'Merge all compatible',exact:true});assert.ok(await merge.isEnabled());
   assert.ok(await p.getByRole('button',{name:'Group all troops',exact:true}).isVisible());
   assert.match(await p.locator('#actions').textContent(),/Group moves formations together without merging/);
   const commanderPanel=p.locator('[data-deck-draft="army-commanders"]');await commanderPanel.locator('summary').tap();assert.equal(await commanderPanel.getAttribute('open'),'');
   await forceRefresh(p,'[data-deck-draft="army-commanders"]');assert.equal(await commanderPanel.getAttribute('open'),'');
   await commanderPanel.locator('summary').tap();await forceRefresh(p,'[data-deck-draft="army-commanders"]');assert.equal(await commanderPanel.getAttribute('open'),null);
   await tapProvince(p,dest);
   const panel=p.locator('[data-deck-draft="additional-formations"]');await panel.waitFor({state:'attached'});await panel.locator('summary').tap();
   const checks=panel.locator('input[data-deck-draft^="additional:"]');assert.equal(await checks.count(),2);
   const chosenKey=await checks.first().getAttribute('data-deck-draft');const chosen=panel.locator('input[data-deck-draft="'+chosenKey+'"]');
   await chosen.check();await panel.locator('[data-deck-draft="merge-on-arrival"]').check();assert.ok(await chosen.isChecked());
   const before=await p.locator('#commandDeck').evaluate(e=>e.scrollTop);
   await forceRefresh(p,'[data-deck-draft="additional-formations"]');
   assert.ok(await chosen.isChecked(),'selected formation lost across live state refresh');assert.ok(await panel.locator('[data-deck-draft="merge-on-arrival"]').isChecked(),'merge choice lost');
   assert.equal(await panel.getAttribute('open'),'');assert.match(await panel.locator('p[aria-live="polite"]').textContent(),/^2 formations/);
   const after=await p.locator('#commandDeck').evaluate(e=>e.scrollTop);assert.ok(Math.abs(before-after)<=3,'command deck scroll jumped '+JSON.stringify({before,after}));
   await p.screenshot({path:path.join(out,kind+'-'+orientation+'-restored.png')});
   // Simulate one selected formation becoming ineligible from a different authorized local client.
   await order(token,{action:'march',army:chosenKey.slice('additional:'.length),destination:dest});
   await p.waitForFunction(k=>!document.querySelector('input[data-deck-draft="'+k+'"]'),chosenKey);
   assert.equal(await panel.locator('input[data-deck-draft^="additional:"]').count(),1);
   assert.match(await panel.locator('p[aria-live="polite"]').textContent(),/^1 formations/);
   // Cancel intentionally resets the selection context; revisiting must not resurrect the previous draft.
   await p.getByRole('button',{name:'Cancel',exact:true}).tap();await tapProvince(p,dest);await panel.waitFor({state:'attached'});
   assert.equal(await panel.getAttribute('open'),null);
   assert.equal(await panel.locator('input:checked').count(),0,'cancelled context retained old draft');
   await p.locator('#navMarket').tap();const amount=p.locator('[data-deck-draft="market-quantity:food"]');await amount.fill('37');await amount.evaluate(el=>el.blur());
   await forceRefresh(p,'[data-deck-draft="market-quantity:food"]');assert.equal(await amount.inputValue(),'37','market quantity reset on refresh');
   await p.screenshot({path:path.join(out,kind+'-'+orientation+'-market.png')});
   assert.equal(orders.length,0,'client issued unintended order');assert.equal(errors.length,0,errors.join('\n'));
   const result={kind,orientation,nation,restoredSelection:true,retainedDetails:true,retainedScroll:[before,after],staleFormationRemoved:true,cancelClearsDraft:true,marketQuantity:37,unintendedOrders:orders.length};results.push(result);console.log(JSON.stringify(result));
   await ctx.close();activePage=null;
  }await browser.close();activeBrowser=null;
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);process.exitCode=1;try{if(activePage)await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000});}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));}).finally(async()=>{if(activeBrowser)await activeBrowser.close();server.kill('SIGTERM');});
