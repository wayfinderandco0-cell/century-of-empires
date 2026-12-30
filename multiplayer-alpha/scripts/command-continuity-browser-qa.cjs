/* Isolated mobile map LOD and navigation marks, exact live game entry and screenshots. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-command-continuity-qa-')),out=process.env.CONTINUITY_QA_OUT||path.join(dir,'results'),base='http://127.0.0.1:18917',sleep=ms=>new Promise(r=>setTimeout(r,ms)),baseline=process.env.LOD_BASELINE==='1';fs.mkdirSync(out,{recursive:true});let server,browser,page;const results=[];
async function until(fn,timeout=60000){const s=Date.now();while(Date.now()-s<timeout){const v=await fn();if(v)return v;await sleep(130);}throw Error('Timed out');}
async function req(url,body,token){const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();assert.ok(r.ok,JSON.stringify({url,status:r.status,data}));return data;}
const state=t=>req('/api/state',null,t),order=(t,b)=>req('/api/order',b,t),byId=id=>world.regions.find(r=>r.id===id);
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:'18917',DAY_SEC:'86400',REALTIME_SCALE:'1',AI_ENABLED:'0',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);}
async function stop(){if(!server)return;const p=server;server=null;if(p.exitCode===null){const e=once(p,'exit');p.kill('SIGTERM');await e;}}
async function zoomAt(id,width){const r=byId(id);return zoomPoint(r.x,r.y,width);}
async function zoomPoint(x,y,width){await page.evaluate(({x,y,width})=>{const svg=document.querySelector('#atlas');for(let i=0;i<20&&svg.viewBox.baseVal.width>width;i++){const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:p.x,clientY:p.y,bubbles:true,cancelable:true}));}},{x,y,width});}
async function tapFormation(selector){const point=await page.waitForFunction(sel=>{const g=document.querySelector(sel),n=g?.querySelector('rect[fill="transparent"]');if(!n)return false;const r=n.getBoundingClientRect();for(let y of [.5,.4,.6,.3,.7])for(let x of [.5,.3,.7,.2,.8]){const px=r.left+r.width*x,py=r.top+r.height*y,h=document.elementFromPoint(px,py);if(h?.closest(sel)===g&&!h.closest('[data-commander-hit]'))return{x:px,y:py};}return false;},selector,{timeout:15000}).then(h=>h.jsonValue());await page.touchscreen.tap(point.x,point.y);}
async function tapProvince(id){const point=await page.waitForFunction(id=>{const n=document.querySelector('#territories [data-province="'+id+'"]'),svg=document.querySelector('#atlas');if(!n||!svg)return false;const r=svg.getBoundingClientRect(),v=svg.viewBox.baseVal,m=svg.getScreenCTM(),key=[id,r.x,r.y,r.width,r.height,v.x,v.y,v.width,v.height,m?.a,m?.d,m?.e,m?.f].join(':');if(window.__qaStableProvinceTap?.key!==key){window.__qaStableProvinceTap={key,at:performance.now()};return false;}if(performance.now()-window.__qaStableProvinceTap.at<70)return false;const b=n.getBBox();for(let i=1;i<15;i++)for(let j=1;j<15;j++){const p=new DOMPoint(b.x+b.width*i/15,b.y+b.height*j/15);if(!n.isPointInFill(p))continue;const q=p.matrixTransform(m),x=Math.round(q.x),y=Math.round(q.y);if([[0,0],[-2,0],[2,0],[0,-2],[0,2]].every(([dx,dy])=>document.elementFromPoint(x+dx,y+dy)?.closest('[data-province="'+id+'"]')===n))return{x,y};}return false;},id,{timeout:15000}).then(h=>h.jsonValue());await page.touchscreen.tap(point.x,point.y);}

async function screenshot(name){await page.screenshot({path:path.join(out,name+'.png')});}
async function run(){
 await start();
 const token=(await req('/api/join',{nation:'GB',name:'Isolated command continuity QA'})).token;
 const initial=await state(token),army=Object.values(initial.armies).find(a=>a.nation==='GB'&&a.location==='london');assert.ok(army);
 const engineName=process.env.LOD_ENGINE||'webkit',engine=engineName==='webkit'?webkit:chromium,orientation=process.env.LOD_ORIENTATION||'portrait',viewport=orientation==='portrait'?{width:390,height:844}:{width:844,height:390};
 browser=await engine.launch({headless:true});const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
 await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);page=await ctx.newPage();const errors=[],orders=[];page.on('pageerror',e=>errors.push(e.message));
 let held=false,release,first=true;const gate=new Promise(resolve=>release=resolve);
 await page.route('**/api/order',async route=>{const data=route.request().postDataJSON();orders.push(data);if(first&&['march','march_province_army'].includes(data.action)){first=false;held=true;await gate;}await route.continue();});
 try{
  await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});await page.waitForTimeout(300);
  const point=()=>page.locator('[data-army="'+army.id+'"]').evaluate(g=>({x:+g.dataset.mapX,y:+g.dataset.mapY}));
  let p=await point();await zoomPoint(p.x,p.y,230);if(await page.locator('.mapLegend[open]').count())await page.locator('.mapLegend summary').tap();
  await tapFormation('[data-army="'+army.id+'"]');await tapProvince('oxford');await page.getByRole('button',{name:/Move to Oxford/}).tap();await until(()=>held);
  // The first POST is deliberately held before the server gets it; a real map touch selects a newer draft.
  await tapProvince('norwich');await page.getByRole('button',{name:/Move to Norwich/}).waitFor();await screenshot('new-draft-while-older-order-pending');
  await page.getByRole('button',{name:/Move to Norwich/}).tap();await page.getByText('This formation already has an order awaiting a response. Choose another formation or wait a moment.',{exact:true}).waitFor();
  assert.equal(orders.length,1,'conflicting newer order must not reach the server during in-flight first order');
  const reply=page.waitForResponse(r=>r.url().endsWith('/api/order')&&r.request().method()==='POST');release();assert.ok((await reply).ok());
  const pendingPreview=page.locator('#actions[data-map-target] [data-moving-course] small');await pendingPreview.waitFor({state:'visible'});assert.match(await pendingPreview.innerText(),/March to Norwich/);assert.equal(await page.locator('[data-map-proposed-course][data-proposed-destination="norwich"]').count(),1);
  await until(async()=>{const a=(await state(token)).armies[army.id];return a?.location==='oxford'&&!a.route.length;},35000);
  await page.getByRole('button',{name:/Move to Norwich/}).waitFor();assert.equal(await page.locator('#actions[data-map-command][data-map-target]').count(),1);await screenshot('arrival-keeps-selected-target');
  await page.getByRole('button',{name:'Cancel target',exact:true}).tap();await page.locator('#actions[data-map-command]:not([data-map-target])').waitFor({state:'visible'});await page.getByRole('button',{name:'Move / Attack',exact:true}).waitFor();assert.equal((await state(token)).armies[army.id].location,'oxford');assert.equal(orders.length,1);
  // The actual server now starts a fresh march. Pause halfway and then redirect via one real map order.
  await order(token,{action:'march',army:army.id,destination:'london'});await sleep(700);await order(token,{action:'pause_movement',army:army.id});
  await page.reload({waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});await page.waitForTimeout(300);p=await point();await zoomPoint(p.x,p.y,180);
  await tapFormation('[data-army="'+army.id+'"]');await tapProvince('oxford');assert.equal(await page.getByRole('button',{name:'Execute march',exact:true}).count(),1);await screenshot('paused-map-execute-one-command');
  const last=orders.length;await page.getByRole('button',{name:'Execute march',exact:true}).tap();
  await until(async()=>{const a=(await state(token)).armies[army.id];return !a.pausedAt&&(a.route[0]==='oxford'||a.location==='oxford'&&!a.route.length);},30000);
  await page.locator('#actions[data-map-command]').waitFor({state:'detached'});assert.equal(orders.slice(last).length,1,'paused map Execute must emit one atomic order, not a separate resume');
  assert.equal(orders[last].action,'redirect');assert.equal(orders[last].startMovement,true);assert.equal(await page.locator('#actions[data-map-command]').count(),0);
  await until(async()=>{const a=(await state(token)).armies[army.id];return a.location==='oxford'&&!a.route.length;},30000);
  const final=await state(token);assert.equal(final.armies[army.id].troops,army.troops);assert.deepEqual(final.wars,initial.wars);assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({engineName,orientation,firstOrder:orders[0],followupDraft:'norwich',arrived:'oxford',singlePausedRedirect:orders[last],noExtraOrder:true,errors},null,2));
 }catch(e){if(page)try{await page.screenshot({path:path.join(out,'failure.png'),timeout:5000})}catch{}throw e;}finally{release();await ctx.close();}
}
run().catch(async e=>{console.error(e);fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:e.message,stack:e.stack},null,2));if(page)try{await page.screenshot({path:path.join(out,'failure.png'),timeout:5000})}catch{}process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();await stop();});
