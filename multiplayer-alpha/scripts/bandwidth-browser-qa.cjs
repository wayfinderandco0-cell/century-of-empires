'use strict';
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-bandwidth-browser-')),base='http://127.0.0.1:18972',kind=process.env.BANDWIDTH_ENGINE||'webkit',orientation=kind==='webkit'?'portrait':'landscape',viewport=orientation==='portrait'?{width:390,height:844}:{width:844,height:390};
const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:'18972',DAY_SEC:'86400',AI_ENABLED:'0',SAVE_FILE:path.join(dir,'save.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
let browser;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function req(url,body,token){const res=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});assert.ok(res.ok,url+' '+res.status);return res.json();}
async function run(){
 for(let i=0;i<100;i++){try{if((await req('/health')).ok)break;}catch{}if(i===99)throw Error('Server unavailable');await sleep(100);}
 browser=await (kind==='webkit'?webkit:chromium).launch({headless:true});const context=await browser.newContext({viewport,isMobile:true,hasTouch:true}),page=await context.newPage(),errors=[],requests=[];
 // Observe actual browser stream deliveries without accessing private closure variables
 // or changing the production page. The UI checks below separately prove acceptance.
 await context.addInitScript(()=>{
  window.__qaFrames={anon:0,auth:0,anonDelta:0,authDelta:0};
  const NativeEventSource=window.EventSource;
  window.EventSource=class extends NativeEventSource{constructor(...args){super(...args);if(!String(args[0]).includes('/api/events'))return;this.addEventListener('state',()=>window.__qaFrames.anon++);this.addEventListener('state-delta',()=>window.__qaFrames.anonDelta++);}};
  const originalFetch=window.fetch.bind(window);
  window.fetch=async(...args)=>{const response=await originalFetch(...args);if(!String(args[0]).includes('/api/events')||!response.body)return response;
   const source=response.body,originalReader=source.getReader.bind(source);
   source.getReader=(...options)=>{const reader=originalReader(...options),read=reader.read.bind(reader),decoder=new TextDecoder();let pending='';
    reader.read=async(...params)=>{const result=await read(...params);if(result.value){pending+=decoder.decode(result.value,{stream:true});let i;while((i=pending.indexOf('\n\n'))>=0){const frame=pending.slice(0,i);pending=pending.slice(i+2);if(frame.includes('event: state-delta\n'))window.__qaFrames.authDelta++;else if(frame.includes('event: state\n'))window.__qaFrames.auth++;}}return result;};return reader;};return response;};
 });
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{const u=new URL(r.url());if(u.pathname==='/api/state'||u.pathname==='/api/events')requests.push({path:u.pathname,delta:u.searchParams.get('delta'),token:u.searchParams.has('token')});});
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#nations [data-nation="GB"]').waitFor();await page.waitForFunction(()=>window.__qaFrames.anon>0&&window.__qaFrames.anonDelta>0);
 await page.locator('#playerName').fill('Local bandwidth QA');await page.locator('#nations [data-nation="GB"]').tap();await page.locator('#join').tap();await page.locator('#lobby').waitFor({state:'hidden',timeout:35000});await page.waitForFunction(()=>window.__qaFrames.auth>0&&window.__qaFrames.authDelta>0&&/Great Britain/.test(document.querySelector('#hudNation').textContent));
 const key=await page.evaluate(()=>sessionStorage.getItem('coe_alpha_token')||localStorage.getItem('coe_alpha_token'));assert.match(key,/^[0-9a-f]{40}$/);
 const count=()=>requests.filter(r=>r.path==='/api/state').length,before=count();await page.waitForTimeout(8000);assert.equal(count(),before,'healthy compact stream suppresses redundant polling');
 const second=(await req('/api/join',{nation:'PR',name:'Other test player'})).token;await page.waitForFunction(()=>/2 commanders/.test(document.querySelector('#selectionInfo').textContent));assert.match(await page.locator('#hudNation').textContent(),/Great Britain/);assert.equal(count(),before,'second seat reached UI without polling');
 // A failed stream constructor/request must not disable polling and cannot leak another seat.
 const fallbackContext=await browser.newContext({viewport,isMobile:true,hasTouch:true});await fallbackContext.addInitScript(t=>sessionStorage.setItem('coe_alpha_token',t),key);const fallback=await fallbackContext.newPage();let polls=0;fallback.on('request',r=>{if(new URL(r.url()).pathname==='/api/state')polls++;});await fallback.route('**/api/events*',r=>r.abort().catch(()=>{}));await fallback.goto(base,{waitUntil:'domcontentloaded'});await fallback.locator('#lobby').waitFor({state:'hidden',timeout:35000});await fallback.waitForTimeout(8000);assert.ok(polls>=2);assert.match(await fallback.locator('#hudNation').textContent(),/Great Britain/);await fallbackContext.close();
 await req('/api/quit',{confirm:true},key);await page.locator('#lobby').waitFor({state:'visible',timeout:20000});await page.waitForFunction(()=>/Spectator/.test(document.querySelector('#hudNation').textContent)&&document.querySelector('#hudMoney').textContent==='—'&&document.querySelector('#nations [data-nation=PR]').classList.contains('taken'));assert.equal(await page.evaluate(()=>!!sessionStorage.getItem('coe_alpha_token')),false);assert.equal(errors.length,0,errors.join('\n'));assert.ok(requests.filter(r=>r.path==='/api/events').every(r=>r.delta==='1'&&!r.token));await req('/api/quit',{confirm:true},second);
 console.log(JSON.stringify({kind,orientation,healthyNoRedundantPoll:true,pollFallback:polls,actualJoin:true,privateRevocation:true,reconnectPrivacy:true,errors}));await context.close();
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server.exitCode===null){const done=once(server,'exit');server.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});});
