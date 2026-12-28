/* Browser UI market checks on isolated campaign fixtures. No live service or account mutation. */
const {chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-market-qa-'));
const out=process.env.MARKET_QA_OUT||path.join(dir,'screenshots');fs.mkdirSync(out,{recursive:true});
const port=18797,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let activeBrowser,activePage;const results=[];
async function run(){
 let healthy=false;for(let i=0;i<50;i++){try{if((await fetch(base+'/health')).ok){healthy=true;break}}catch{}await sleep(200);}assert.ok(healthy,'server did not start');
 let idx=0;
 for(const [engine,kind] of [[chromium,'chromium'],[webkit,'webkit']]){
  const browser=await engine.launch({headless:true});activeBrowser=browser;
  for(const [orientation,viewport] of [['portrait',{width:390,height:844}],['landscape',{width:844,height:390}]]){
   const nation=['FR','GB','PR','AT'][idx++],join=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation,name:'Isolated market QA '+nation})});assert.ok(join.ok);const {token}=await join.json();
   const getState=async()=>await (await fetch(base+'/api/state',{headers:{authorization:'Bearer '+token}})).json();
   const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
   const p=await ctx.newPage();activePage=p;p.setDefaultTimeout(15000);const errors=[],orders=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().endsWith('/api/order'))orders.push(r.postDataJSON());});
   await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});await p.locator('#navMarket').tap();
   const row=p.locator('.marketRow').filter({has:p.locator('[data-deck-draft="market-quantity:food"]')});const amount=row.locator('input'),buy=row.getByRole('button',{name:/^Buy/}),sell=row.getByRole('button',{name:/^Sell/}),reason=row.locator('.marketLimit');
   assert.equal(await p.locator('.marketRow').count(),3);assert.match(await p.locator('.marketForecast').textContent(),/Daily treasury:.*Daily resources:/);assert.equal(await p.locator('#selectionTitle').textContent(),'Market exchange');const forecast=p.locator('[data-deck-draft="market-forecast"]');assert.equal(await forecast.getAttribute('open'),null);await forecast.locator('summary').tap();assert.equal(await forecast.getAttribute('open'),'');const forecastReply=p.waitForResponse(r=>r.url().endsWith('/api/state')&&r.request().method()==='GET');await p.evaluate(()=>{window.__forecastPrevious=document.querySelector('[data-deck-draft="market-forecast"]');document.dispatchEvent(new Event('visibilitychange'));});assert.ok((await forecastReply).ok());await p.waitForTimeout(1200);assert.ok(await p.evaluate(()=>window.__forecastPrevious===document.querySelector('[data-deck-draft="market-forecast"]')&&window.__forecastPrevious.isConnected),'clock-only refresh replaced market forecast');assert.equal(await forecast.getAttribute('open'),'');await forecast.locator('summary').tap();assert.equal(await forecast.getAttribute('open'),null);
   await p.screenshot({path:path.join(out,kind+'-'+orientation+'-opening.png')});
   const quote=(await getState()).market.food;assert.match(await row.locator('.marketQuote').textContent(),new RegExp('Per unit: Buy '+quote.buy+'◈ / Sell '+quote.sell+'◈'));
   // Real viewport layout: no market overflow, both controls at least 44px tall, all horizontal bounds within row.
   const size=await row.evaluate(el=>({w:el.clientWidth,scroll:el.scrollWidth,buttons:[...el.querySelectorAll('button')].map(b=>({w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height})),quote:el.querySelector('.marketQuote').getBoundingClientRect().width}));assert.ok(size.scroll<=size.w+2,JSON.stringify(size));assert.ok(size.buttons.every(b=>b.h>=43&&b.w>=40),JSON.stringify(size));
   await amount.fill('0');assert.ok(await buy.isDisabled()&&await sell.isDisabled());assert.match(await reason.textContent(),/whole quantity/);await p.screenshot({path:path.join(out,kind+'-'+orientation+'-disabled.png')});
   await amount.fill('100000');assert.ok(await buy.isDisabled());assert.match(await reason.textContent(),/Buy: Only|Buy: Not enough|Buy: Stockpile/);
   await row.getByRole('button',{name:'50',exact:true}).tap();assert.equal(await amount.inputValue(),'50');
   await row.getByRole('button',{name:'Max sell',exact:true}).tap();assert.equal(Number(await amount.inputValue()),Math.floor((await getState()).resources[nation].food));
   await amount.fill('3');await amount.evaluate(el=>el.blur());assert.ok(await buy.isEnabled());assert.match(await buy.textContent(),new RegExp('Buy '+3*quote.buy+'◈'));
   const marketReply=p.waitForResponse(r=>r.url().endsWith('/api/state')&&r.request().method()==='GET');await p.evaluate(()=>{window.__marketPrevious=document.querySelector('[data-deck-draft="market-quantity:food"]');document.dispatchEvent(new Event('visibilitychange'));});assert.ok((await marketReply).ok());await p.waitForTimeout(1200);assert.ok(await p.evaluate(()=>window.__marketPrevious===document.querySelector('[data-deck-draft="market-quantity:food"]')&&window.__marketPrevious.isConnected),'clock-only refresh replaced market quantity');assert.equal(await amount.inputValue(),'3');
   const remote=await fetch(base+'/api/order',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({action:'market_sell',resource:'food',amount:1})});assert.ok(remote.ok);const fresh=await getState();await p.waitForFunction(({stock,available})=>{const n=document.querySelector('[data-deck-draft="market-quantity:food"]')?.closest('.marketRow');return !window.__marketPrevious.isConnected&&n?.querySelector('.marketResource').textContent.includes(stock+' owned')&&n.querySelector('.marketQuote').textContent.includes(available+' for sale');},{stock:fresh.resources[nation].food,available:fresh.market.food.available});assert.equal(await amount.inputValue(),'3');assert.ok(await buy.isEnabled());assert.match(await buy.textContent(),new RegExp('Buy '+3*fresh.market.food.buy+'◈'));
   assert.equal(orders.length,0,'editing and refresh submitted an order');await p.screenshot({path:path.join(out,kind+'-'+orientation+'-market.png')});
   const before=await getState(),price=before.market.food.buy;
   const response=p.waitForResponse(r=>r.url().endsWith('/api/order')&&r.request().method()==='POST');await buy.tap();assert.ok((await response).ok(),'isolated purchase failed');const after=await getState();
   assert.deepEqual(orders,[{action:'market_buy',resource:'food',amount:3,price}]);assert.equal(after.resources[nation].food,before.resources[nation].food+3);assert.equal(after.treasury[nation],before.treasury[nation]-3*price);
   assert.equal(errors.length,0,errors.join('\n'));const result={kind,orientation,nation,unitQuote:true,quantityDraft:3,buttonHeight:size.buttons.map(b=>b.h),noOverflow:true,actualBuyVerified:true,orders:orders.length};results.push(result);console.log(JSON.stringify(result));await ctx.close();activePage=null;
  }await browser.close();activeBrowser=null;
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);process.exitCode=1;try{if(activePage)await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000});}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));}).finally(async()=>{if(activeBrowser)await activeBrowser.close();server.kill('SIGTERM');});
