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
 // Marker DOM is recreated on live state refresh; wait for a connected actual touch rectangle,
 // not a transient group bounding box including decorative flag/cartouche/shadow.
 const point=await page.waitForFunction(armyId=>{const g=document.querySelector('[data-army="'+armyId+'"]'),hitRect=g?.querySelector('rect[fill="transparent"]');const r=hitRect?.getBoundingClientRect();if(!g?.isConnected||!r?.width||!r?.height)return false;for(const [fx,fy] of [[.5,.58],[.4,.52],[.6,.52],[.3,.58],[.7,.58],[.5,.72],[.25,.70],[.75,.70]]){const x=r.left+r.width*fx,y=r.top+r.height*fy;const samples=[[0,0],[-2,0],[2,0],[0,-2],[0,2]];if(samples.every(([dx,dy])=>{const e=document.elementFromPoint(x+dx,y+dy);return e?.closest('[data-army]')===g&&!e.closest('[data-commander-hit]');}))return {x,y};}return false;},id,{timeout:10000,polling:'raf'}).then(h=>h.jsonValue());
 assert.ok(point,'could not find army tap target '+id);await page.touchscreen.tap(point.x,point.y);
}
async function tapProvince(page,id){
 const target=world.regions.find(r=>r.id===id);let point=null;
 for(let i=0;i<5&&!point;i++){
  point=await page.evaluate(({x,y,id})=>{const atlas=document.querySelector('#atlas'),m=atlas.getScreenCTM(),land=document.querySelector('[data-province="'+id+'"]');if(!land||!m)return null;const b=land.getBBox(),points=[[x,y]],markers=[...atlas.querySelectorAll('[data-army],[data-fleet],[data-independent-commander]')].map(g=>g.getBoundingClientRect()).filter(r=>r.width&&r.height);for(let ix=1;ix<20;ix++)for(let iy=1;iy<20;iy++)points.push([b.x+b.width*ix/20,b.y+b.height*iy/20]);let best=null;for(const [px,py] of points){const s=new DOMPoint(px,py).matrixTransform(m);if(markers.some(r=>s.x>r.left-7&&s.x<r.right+7&&s.y>r.top-7&&s.y<r.bottom+7))continue;const samples=[[0,0],[3,0],[-3,0],[0,3],[0,-3]];if(!samples.every(([dx,dy])=>document.elementFromPoint(s.x+dx,s.y+dy)?.closest('[data-province="'+id+'"]')))continue;const d=Math.min(...markers.map(r=>Math.hypot(Math.max(r.left-s.x,0,s.x-r.right),Math.max(r.top-s.y,0,s.y-r.bottom))),1e6);if(!best||d>best.clearance)best={x:s.x,y:s.y,clearance:d};}return best;},{x:target.x,y:target.y,id});
  if(!point)await page.locator('#zoomOut').tap();
 }
 assert.ok(point,'could not find province tap target '+id);await page.touchscreen.tap(point.x,point.y);
}
async function forceRefresh(page,selector,expectStable=true){
 // Simulate app return and verify an actual state response without requiring an unnecessary DOM replacement.
 const reply=page.waitForResponse(r=>r.url().endsWith('/api/state')&&r.request().method()==='GET');
 await page.evaluate(sel=>{window.__draftPrevious=document.querySelector(sel);if(!window.__draftPrevious)throw Error('Missing pre-refresh control '+sel);document.dispatchEvent(new Event('visibilitychange'));},selector);
 assert.ok((await reply).ok());await page.waitForTimeout(1200);assert.ok(await page.locator(selector).count());
 if(expectStable){const same=await page.evaluate(sel=>window.__draftPrevious===document.querySelector(sel)&&window.__draftPrevious.isConnected,selector);const trace=await page.evaluate(()=>({states:(window.__draftTrace||[]).slice(-12),details:(window.__draftDetail||[]).slice(-10)}));console.log(JSON.stringify({diagnostic:'forceRefresh',selector,same,...trace}));assert.ok(same,'clock-only network refresh replaced a live command control');}
}
async function run(){
 let healthy=false;for(let i=0;i<50;i++){try{if((await fetch(base+'/health')).ok){healthy=true;break}}catch{}await sleep(200);}assert.ok(healthy,'server did not start');
 let fixtureIdx=0;
 for(const [engine,kind] of [[chromium,'chromium']]){
  const browser=await engine.launch({headless:true});activeBrowser=browser;
  for(const [orientation,viewport] of [['portrait',{width:390,height:844}],['landscape',{width:844,height:390}]]){
   const [nation,capital,dest,staleDest]=[['FR','paris','lyon','rouen'],['GB','london','manchester','norwich'],['PR','berlin','stettin','magdeburg'],['AT','vienna','budapest','graz']][fixtureIdx++];
   const join=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation,name:'Isolated draft QA '+nation})});assert.ok(join.ok);const {token}=await join.json();
   const lead=nation+'_1';await order(token,{action:'split_army',army:lead,amount:4});await order(token,{action:'split_army',army:lead,amount:4});
   const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
   const p=await ctx.newPage();activePage=p;p.setDefaultTimeout(15000);const errors=[],orders=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().endsWith('/api/order'))orders.push(r.method());});
   await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);await p.route(base+'/',async route=>{const response=await route.fetch();let html=await response.text();const stateProbe=';state=x;stateVerifiedToken=sourceToken;',detailProbe='function updateDetail(){if(!state)return;';assert.equal(html.split(stateProbe).length,2);assert.equal(html.split(detailProbe).length,2);html=html.replace(stateProbe,';window.__draftTrace??=[];window.__draftTrace.push({revisionBefore:state?.revision,revisionAfter:x.revision,changed:[...new Set([...Object.keys(state||{}),...Object.keys(x||{})])].filter(k=>k!==\'serverTime\'&&k!==\'elapsedDays\'&&JSON.stringify(state?.[k])!==JSON.stringify(x?.[k])),stableDeck,clockOnly,activeMap,sameSeat,mapFramePainted,armySelected,at:performance.now()});state=x;stateVerifiedToken=sourceToken;').replace(detailProbe,'function updateDetail(){if(!state)return;window.__draftDetail??=[];window.__draftDetail.push({at:performance.now(),armySelected,formationTarget,formationTargetArmy,context:deckContextKey(),previous:deckDraftContext,reason:new Error().stack?.split(\'\\n\').slice(1,4)});');await route.fulfill({response,body:html});});await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});await p.locator('#zoomHome').tap();for(let i=0;i<4&&await p.locator('#atlas.mapOnlyOverview').count();i++)await p.locator('#zoomIn').tap();assert.equal(await p.locator('#atlas.mapOnlyOverview').count(),0,'regional military detail must be reached before selecting a unit');
   await tapArmy(p,lead);await p.locator('#commandDeck').waitFor({state:'visible'});
   // Broad map presents one display stack with a real, accessible per-formation picker.
   const fixtureState=await (await fetch(base+'/api/state',{headers:{authorization:'Bearer '+token}})).json();
   const localIds=Object.values(fixtureState.armies).filter(a=>a.nation===nation&&a.location===capital&&a.status==='stationed').map(a=>a.id).sort();
   assert.equal(localIds.length,3);const broad=p.locator('[data-overview-stack="true"][data-army="'+lead+'"]');
   await broad.waitFor({state:'attached'});assert.deepEqual((await broad.getAttribute('data-army-members')).split(',').sort(),localIds);
   const pick=p.locator('[data-deck-draft="local-formations"]');await pick.waitFor({state:'attached'});assert.equal(await pick.locator('[data-local-formation]').count(),3);
   for(const id of localIds){const b=pick.locator('[data-local-formation="'+id+'"]');await b.tap();assert.equal(await b.getAttribute('aria-pressed'),'true');}
   await pick.locator('[data-local-formation="'+lead+'"]').tap();assert.equal(await pick.locator('[data-local-formation="'+lead+'"]').getAttribute('aria-pressed'),'true');
   // At close zoom, each formation remains an actual map marker with a usable independent hit surface.
   await p.locator('#deckToggle').tap();
   for(let i=0;i<12;i++){const width=await p.locator('#atlas').evaluate(s=>s.viewBox.baseVal.width);if(width<=122)break;await p.locator('#zoomIn').tap();}
   await p.waitForFunction(ids=>ids.every(id=>document.querySelector('[data-army="'+id+'"]'))&&document.querySelector('#atlas').viewBox.baseVal.width<=140,localIds);
   const hitWidths={};for(const id of localIds){
    // The real view may still be recomputing position after rapid zoom/render updates.
    // Measure only an independently hittable current marker, with no weaker target threshold.
    const width=await p.waitForFunction(armyId=>{const el=document.querySelector('[data-army="'+armyId+'"]');const rect=el?.querySelector('rect[fill="transparent"]')?.getBoundingClientRect();if(!rect?.width||!rect?.height)return false;let best=0;for(let fy of [.35,.5,.65]){let max=0,run=0;for(let x=rect.left+1;x<rect.right-1;x+=1){const hit=document.elementFromPoint(x,rect.top+rect.height*fy);if(hit?.closest('[data-army]')===el&&!hit.closest('[data-commander-hit]')){run++;max=Math.max(max,run);}else run=0;}best=Math.max(best,max);}return best>=24?best:false;},id,{timeout:5000,polling:'raf'}).then(handle=>handle.jsonValue());
    assert.ok(width>=24,'close formation hit width too narrow '+id+' '+width);hitWidths[id]=width;
    await tapArmy(p,id);assert.equal(await p.locator('[data-local-formation="'+id+'"]').getAttribute('aria-pressed'),'true','actual close map tap selected wrong formation '+id);
   }
   await p.screenshot({path:path.join(out,kind+'-'+orientation+'-close-formations.png')});
   await p.locator('#zoomHome').tap();await p.locator('#deckToggle').tap();await p.locator('[data-local-formation="'+lead+'"]').tap();assert.equal(await p.locator('[data-local-formation="'+lead+'"]').getAttribute('aria-pressed'),'true');
   console.log(JSON.stringify({kind,orientation,nation,broadPicker:localIds.length,closeHitWidths:hitWidths,actualTouchSelection:true}));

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
   // A real semantic update must rebuild live resource information while restoring the draft.
   const foodBefore=(await(await fetch(base+'/api/state',{headers:{authorization:'Bearer '+token}})).json()).resources[nation].food;
   await p.evaluate(()=>{window.__semanticPrevious=document.querySelector('[data-deck-draft="additional-formations"]')});await order(token,{action:'market_buy',resource:'food',amount:1});
   await p.waitForFunction(food=>!window.__semanticPrevious.isConnected&&document.querySelector('#reserveBar').textContent.includes('Food '+food),foodBefore+1);
   assert.ok(await chosen.isChecked());assert.ok(await panel.locator('[data-deck-draft="merge-on-arrival"]').isChecked());assert.equal(await panel.getAttribute('open'),'');assert.match(await panel.locator('p[aria-live="polite"]').textContent(),/^2 formations/);
   const after=await p.locator('#commandDeck').evaluate(e=>e.scrollTop);assert.ok(Math.abs(before-after)<=3,'command deck scroll jumped '+JSON.stringify({before,after}));
   await p.screenshot({path:path.join(out,kind+'-'+orientation+'-restored.png')});
   // Move one selected formation away via another authorized local client. Use a separate
   // friendly destination so its arriving map marker cannot intercept the subsequent true
   // touch on the original destination when verifying cancellation (notably in WebKit).
   assert.notEqual(staleDest,dest);assert.equal(world.regions.find(r=>r.id===staleDest).owner,nation);
   await order(token,{action:'march',army:chosenKey.slice('additional:'.length),destination:staleDest});
   await p.waitForFunction(k=>!document.querySelector('input[data-deck-draft="'+k+'"]'),chosenKey);
   assert.equal(await panel.locator('input[data-deck-draft^="additional:"]').count(),1);
   assert.match(await panel.locator('p[aria-live="polite"]').textContent(),/^1 formations/);
   // Cancel intentionally resets the selection context; revisiting must not resurrect the previous draft.
   await p.getByRole('button',{name:'Cancel',exact:true}).tap();await tapProvince(p,dest);await panel.waitFor({state:'attached'});
   assert.equal(await panel.getAttribute('open'),null);
   assert.equal(await panel.locator('input:checked').count(),0,'cancelled context retained old draft');
   await p.locator('#navMarket').tap();const amount=p.locator('[data-deck-draft="market-quantity:food"]');await amount.fill('37');await amount.evaluate(el=>el.blur());
   await forceRefresh(p,'[data-deck-draft="market-quantity:food"]',false);assert.equal(await amount.inputValue(),'37','market quantity reset on refresh');
   await p.screenshot({path:path.join(out,kind+'-'+orientation+'-market.png')});
   assert.equal(orders.length,0,'client issued unintended order');assert.equal(errors.length,0,errors.join('\n'));
   const result={kind,orientation,nation,restoredSelection:true,retainedDetails:true,retainedScroll:[before,after],staleFormationRemoved:true,cancelClearsDraft:true,marketQuantity:37,unintendedOrders:orders.length};results.push(result);console.log(JSON.stringify(result));
   await ctx.close();activePage=null;
  }await browser.close();activeBrowser=null;
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);process.exitCode=1;try{if(activePage)await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000});}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));}).finally(async()=>{if(activeBrowser)await activeBrowser.close();server.kill('SIGTERM');});
