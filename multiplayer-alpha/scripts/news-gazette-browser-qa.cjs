// Isolated real browser navigation. No public host or external picture requests.
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-gazette-qa-')),root=path.join(__dirname,'..'),base='http://127.0.0.1:18947';
let server;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn){for(let i=0;i<200;i++){try{const r=await fn();if(r)return r;}catch{}await sleep(100);}throw Error('Timed out');}
async function req(url,body,token){const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();assert.ok(r.ok,JSON.stringify(d));return d;}
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:'18947',DAY_SEC:'86400',AI_ENABLED:'0',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await wait(async()=>(await fetch(base+'/health')).ok);}
async function stop(){if(server?.exitCode===null){const p=once(server,'exit');server.kill('SIGTERM');await p;}}
(async()=>{try{await start();
 const gb=(await req('/api/join',{nation:'GB',name:'Gazette A'})).token,fr=(await req('/api/join',{nation:'FR',name:'Gazette B'})).token;
 const order=(token,b)=>req('/api/order',b,token);
 await order(gb,{action:'treaty_offer',target:'FR',type:'trade'});await order(fr,{action:'treaty_accept',target:'GB',type:'trade'});await order(gb,{action:'declare_war',target:'ES'});
 const s=await req('/api/state',null,gb),a=Object.values(s.armies).find(u=>u.nation==='GB'&&u.location==='london');
 await order(gb,{action:'march',army:a.id,destination:'oxford'});
 for(const [engine,name,viewport] of [[chromium,'chromium',{width:667,height:345}],[webkit,'webkit',{width:375,height:568}]].filter(x=>!process.env.GAZETTE_QA_ENGINE||x[1]===process.env.GAZETTE_QA_ENGINE)){
  const browser=await engine.launch({headless:true,...(name==='chromium'&&process.env.COECHECK_CHROMIUM_PATH?{executablePath:process.env.COECHECK_CHROMIUM_PATH,args:['--no-sandbox']}: {})});try{
   const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),fr);const page=await ctx.newPage(),errors=[],art=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://commons.wikimedia.org/**',r=>{art.push(r.request().url());return r.abort();});
   await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});assert.equal(art.length,0,'no Gazette art at startup');
   await page.locator('#navMore').tap();const menu=page.locator('#moreMenu');await menu.getByRole('button',{name:'News Gazette',exact:true}).tap();
   const g=page.locator('#gazette');await g.waitFor();const text=await g.innerText();assert.match(text,/accepted a trade agreement/);assert.match(text,/War declared:/);assert.doesNotMatch(text,/Oxford|issued a march|embarked troops/);assert.deepEqual(errors,[]);
   await page.reload();await page.locator('#lobby').waitFor({state:'hidden'});await page.locator('#navMore').tap();await page.locator('#moreMenu').getByRole('button',{name:'News Gazette',exact:true}).tap();assert.match(await page.locator('#gazette').innerText(),/accepted a trade agreement/);assert.deepEqual(errors,[]);console.log(name,'passed');
  }finally{await browser.close();}
 }
 await stop();await start();const restored=await req('/api/state',null,fr);assert.match(JSON.stringify(restored.gazette),/accepted a trade agreement/);assert.doesNotMatch(JSON.stringify(restored.gazette),/Oxford/);
}finally{await stop();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
