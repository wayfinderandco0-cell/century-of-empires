/* Actual mobile diplomatic decisions in a disposable local campaign. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-diplomacy-qa-'));
const out=process.env.DIPLOMACY_QA_OUT||path.join(dir,'screenshots');fs.mkdirSync(out,{recursive:true});
const port=18799,base='http://127.0.0.1:'+port,server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let activeBrowser,activePage;const results=[];
async function join(nation){const r=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation,name:'Isolated diplomacy QA '+nation})});assert.ok(r.ok,'join '+nation);return (await r.json()).token;}
async function apiOrder(token,body){const r=await fetch(base+'/api/order',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});assert.ok(r.ok,'fixture order rejected: '+(await r.text()));}
async function run(){
 let healthy=false;for(let i=0;i<50;i++){try{if((await fetch(base+'/health')).ok){healthy=true;break}}catch{}await sleep(200);}assert.ok(healthy);
 let idx=0;
 for(const [engine,kind] of [[chromium,'chromium'],[webkit,'webkit']]){
  const browser=await engine.launch({headless:true});activeBrowser=browser;
  for(const [orientation,viewport] of [['portrait',{width:390,height:844}],['landscape',{width:844,height:390}]]){
   const [nation,partner]=[['FR','NL'],['GB','PT'],['PR','PL'],['AT','IT']][idx++],token=await join(nation),other=await join(partner),getState=async()=>await(await fetch(base+'/api/state',{headers:{authorization:'Bearer '+token}})).json();
   for(const type of ['non_aggression','passage'])await apiOrder(other,{action:'treaty_offer',target:nation,type});
   await apiOrder(other,{action:'offer_alliance',target:nation});await apiOrder(other,{action:'trade_offer',target:nation,resource:'food',amount:2,price:5});
   const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2}),p=await ctx.newPage();activePage=p;p.setDefaultTimeout(15000);const errors=[],orders=[],dialogs=[];let confirmNext=true;p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().endsWith('/api/order'))orders.push(r.postDataJSON());});p.on('dialog',async d=>{dialogs.push({type:d.type(),message:d.message(),accepted:confirmNext});if(confirmNext)await d.accept();else await d.dismiss();});
   await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});await p.locator('#navDiplomacy').tap();
   const list=p.locator('#diplomacyList'),row=list.locator('details.dipNation[data-nation="'+partner+'"]'),priority=row.locator('[data-dip-decisions="'+partner+'"]'),action=(cmd,scope=row)=>scope.locator('[data-dip-action="'+cmd+'"]'),treaty=type=>row.locator('[data-dip-treaty="'+type+'"]');
   assert.equal(await list.locator('.dipGroupHeading').first().textContent(),'Needs your decision');assert.equal(await list.locator('details[data-nation]').first().getAttribute('data-nation'),partner);assert.match(await row.locator('summary').first().textContent(),/4 decisions/);await row.locator('summary').first().tap();
   assert.match(await priority.textContent(),/Decisions needing review.*Non-aggression pact.*Offer received.*Right of passage.*Offer received.*Accept alliance.*Offer received: Buy 2 food/);assert.ok(await priority.locator('[data-dip-action="treaty_accept"]').first().isVisible());
   const widths=await priority.evaluate(e=>({w:e.clientWidth,scroll:e.scrollWidth,buttons:[...e.querySelectorAll('button')].map(b=>({height:b.getBoundingClientRect().height,width:b.getBoundingClientRect().width}))}));assert.ok(widths.scroll<=widths.w+2&&widths.buttons.every(b=>b.height>=43&&b.width>=40),JSON.stringify(widths));await p.screenshot({path:path.join(out,kind+'-'+orientation+'-decisions.png')});
   async function order(button,expected){await p.evaluate(tag=>{window.__priorDip=document.querySelector('details[data-nation="'+tag+'"]')},partner);let i=orders.length;const response=p.waitForResponse(r=>r.url().endsWith('/api/order')&&r.request().method()==='POST');await button.tap();assert.ok((await response).ok(),'isolated action rejected');assert.deepEqual(orders.slice(i),[expected]);await p.waitForFunction(()=>window.__priorDip&&!window.__priorDip.isConnected);}
   async function cancelConfirm(button,match){const n=orders.length,d=dialogs.length;confirmNext=false;await button.tap();assert.equal(orders.length,n);assert.equal(dialogs.length,d+1);assert.match(dialogs.at(-1).message,match);confirmNext=true;}
   await order(action('treaty_accept',treaty('non_aggression')),{action:'treaty_accept',target:partner,type:'non_aggression'});assert.match(await treaty('non_aggression').textContent(),/Active agreement/);
   await order(action('treaty_reject',treaty('passage')),{action:'treaty_reject',target:partner,type:'passage'});assert.match(await treaty('passage').textContent(),/Not agreed/);
   await order(action('reject_alliance'),{action:'reject_alliance',target:partner});
   let before=await getState();const trade=before.tradeOffers.find(o=>o.from===partner&&o.to===nation);
   await order(action('trade_accept'),{action:'trade_accept',offer:trade.id});let after=await getState();assert.equal(after.treasury[nation],before.treasury[nation]-5);assert.equal(after.resources[nation].food,before.resources[nation].food+2);
   assert.ok(await action('declare_war').isDisabled());assert.match(await row.textContent(),/End active treaties before declaring war/);await p.screenshot({path:path.join(out,kind+'-'+orientation+'-active.png')});
   await cancelConfirm(action('treaty_end',treaty('non_aggression')),/one campaign day/);
   await order(action('treaty_end',treaty('non_aggression')),{action:'treaty_end',target:partner,type:'non_aggression'});assert.match(await treaty('non_aggression').textContent(),/Ending.*notice already given/);assert.ok(await action('declare_war').isDisabled());
   await cancelConfirm(action('treaty_break',treaty('non_aggression')),/10 morale points/);
   before=await getState();const lead=Object.values(before.armies).find(a=>a.nation===nation);await order(action('treaty_break',treaty('non_aggression')),{action:'treaty_end',target:partner,type:'non_aggression',immediate:true});after=await getState();assert.equal(after.armies[lead.id].morale,Math.max(0,lead.morale-10));assert.ok(await action('declare_war').isEnabled());
   await order(action('treaty_offer',treaty('trade')),{action:'treaty_offer',target:partner,type:'trade'});assert.match(await treaty('trade').textContent(),/Awaiting response.*Sent by you/);
   await order(action('treaty_reject',treaty('trade')),{action:'treaty_reject',target:partner,type:'trade'});
   await cancelConfirm(action('declare_war'),/Declare war on.*starts hostilities/);
   await order(action('declare_war'),{action:'declare_war',target:partner});assert.ok((await getState()).wars.some(w=>w.includes(nation)&&w.includes(partner)));assert.match(await row.locator('summary').first().textContent(),/At war/);
   await apiOrder(other,{action:'offer_peace',target:nation});await p.locator('#closeDiplomacy').tap();await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForFunction(async({partner})=>{const t=localStorage.getItem('coe_alpha_token');const s=await (await fetch('/api/state',{headers:{authorization:'Bearer '+t}})).json();return s.peaceOffers.some(o=>o.from===partner);},{partner});
   // Wait for the normal SSE/refresh path, then reopen via actual nav touch.
   await sleep(1200);await p.locator('#navDiplomacy').tap();if(await row.getAttribute('open')===null)await row.locator('summary').first().tap();await cancelConfirm(action('accept_peace'),/Accept peace.*White peace/);await order(action('accept_peace'),{action:'accept_peace',target:partner});assert.ok(!(await getState()).wars.some(w=>w.includes(nation)&&w.includes(partner)));
   await apiOrder(other,{action:'offer_alliance',target:nation});await p.locator('#closeDiplomacy').tap();await sleep(1200);await p.locator('#navDiplomacy').tap();if(await row.getAttribute('open')===null)await row.locator('summary').first().tap();await order(action('accept_alliance'),{action:'accept_alliance',target:partner});assert.ok((await getState()).alliances.some(w=>w.includes(nation)&&w.includes(partner)));
   await cancelConfirm(action('leave_alliance'),/Relations decrease by 20 and reliability by 8/);await order(action('leave_alliance'),{action:'leave_alliance',target:partner});
   const aid=row.locator('details').filter({has:p.getByText('Request resource aid',{exact:true})});await aid.locator('summary').tap();assert.ok(await aid.getByRole('button',{name:'Request aid',exact:true}).isDisabled());assert.match(await aid.textContent(),/only available to AI nations/);
   assert.equal(orders.length,12);assert.equal(errors.length,0,errors.join('\n'));const result={kind,orientation,nation,partner,receivedGrouped:true,actualTreatyTradeAlliancePeace:true,activeWarBlock:true,confirmedMoraleLoss:true,cancelledConfirmations:dialogs.filter(x=>!x.accepted).length,orders:orders.length,noOverflow:true};results.push(result);console.log(JSON.stringify(result));await ctx.close();activePage=null;
  }await browser.close();activeBrowser=null;
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);process.exitCode=1;try{if(activePage)await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000});}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));}).finally(async()=>{if(activeBrowser)await activeBrowser.close();server.kill('SIGTERM');});
