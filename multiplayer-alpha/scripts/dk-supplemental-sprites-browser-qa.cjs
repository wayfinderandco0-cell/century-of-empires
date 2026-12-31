'use strict';
// Isolated actual game server + real Chromium landscape/WebKit portrait. Never use a deployed URL.
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),
 fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),world=require('../data/world.json'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-dk-art-')),
 save=path.join(dir,'campaign.json'),out=process.env.DK_SPRITE_QA_OUT||path.join(dir,'results'),port=process.env.DK_SPRITE_QA_PORT||'19137',
 base='http://127.0.0.1:'+port,asset='/assets/land/land-units-DK.webp',sleep=ms=>new Promise(r=>setTimeout(r,ms));
const kinds=['infantry','cavalry','artillery'],sites=['aalborg','aarhus','oslo'],units=kinds.flatMap((kind,row)=>[1,2,3].map(level=>({id:'DK_qa_'+row+'_'+level,kind,row,level,site:sites[level-1]})));
fs.mkdirSync(out,{recursive:true});let server,browser,page;const results=[];
async function until(fn,ms=45000){const end=Date.now()+ms;while(Date.now()<end){const v=await fn();if(v)return v;await sleep(140);}throw Error('Timeout');}
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:port,AI_ENABLED:'0',DAY_SEC:'86400',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:['ignore','inherit','inherit']});await until(async()=>{try{return(await fetch(base+'/health')).ok}catch{return false}});}
async function stop(){if(!server)return;const s=server;server=null;if(s.exitCode===null){const end=once(s,'exit');s.kill('SIGTERM');await end;}}
async function req(u,b,t){const r=await fetch(base+u,{method:b?'POST':'GET',headers:{...(b?{'content-type':'application/json'}:{}),...(t?{authorization:'Bearer '+t}:{})},...(b?{body:JSON.stringify(b)}:{})});const j=await r.json();assert.ok(r.ok,JSON.stringify(j));return j;}
const state=t=>req('/api/state',null,t);
async function open(engine,viewport,token){browser=await engine.launch({headless:true,...(engine===chromium&&process.env.DK_SPRITE_CHROMIUM_PATH?{executablePath:process.env.DK_SPRITE_CHROMIUM_PATH}:{})});const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);page=await ctx.newPage();page.setDefaultTimeout(30000);return ctx;}
async function close(ctx){await ctx.close();await browser.close();browser=page=null;}
async function wide(){for(let i=0;i<12;i++)await page.locator('#zoomOut').tap();await page.waitForFunction(()=>document.querySelector('#atlas').classList.contains('mapOnlyOverview'));}
async function zoom(id,limit=100){const s=world.regions.find(r=>r.id===id);assert.ok(s,id);await page.evaluate(({x,y,limit})=>{const svg=document.querySelector('#atlas');for(let i=0;i<22&&svg.viewBox.baseVal.width>limit;i++){const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:p.x,clientY:p.y,bubbles:true,cancelable:true}));}},{x:s.x,y:s.y,limit});await page.waitForFunction(()=>!document.querySelector('#atlas').classList.contains('mapOnlyOverview'));}
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
// The production artwork caches are lexical bindings inside the client IIFE, not window globals.
// Independently decode exact local atlas bytes as data URI, not a second game URL request.
async function expectedAtlasCell(u,nation){const assetPath=nation==='DK'?asset:'/assets/land/land-units-atlas.webp',source='data:image/webp;base64,'+fs.readFileSync(path.join(root,'public',assetPath)).toString('base64'),e=nation==='DK'?{x:(u.level-1)*128,y:u.row*128,w:128,h:128}:JSON.parse(fs.readFileSync(path.join(root,'public/assets/land/land-units-atlas.json'),'utf8'))['prussia/'+u.kind+'-'+u.level];assert.ok(e,'Missing reference atlas cell');return page.evaluate(async({source,e,nation})=>{const img=new Image();await new Promise((yes,no)=>{img.onload=yes;img.onerror=no;img.src=source;});const w=nation==='DK'?384:1536,h=nation==='DK'?384:1152;if(img.naturalWidth!==w||img.naturalHeight!==h)throw Error('Reference atlas dimensions');const c=document.createElement('canvas');c.width=c.height=128;c.getContext('2d').drawImage(img,e.x+.5,e.y+.5,e.w-1,e.h-1,0,0,128,128);return c.toDataURL('image/png');},{source,e,nation});}
async function checkCell(u,nation,requireOnScreen=true){
 const expected=await expectedAtlasCell(u,nation),sel='[data-army="'+u.id+'"] [data-formation-sprite="land"]';
 const details=await page.waitForFunction(({sel,expected,requireOnScreen})=>{
  const map=document.querySelector('#atlas')?.getBoundingClientRect();if(!map)return false;
  for(const n of document.querySelectorAll(sel)){
   if(n.getAttribute('href')!==expected)continue;
   const g=n.closest('[data-army]'),r=n.getBoundingClientRect(),style=getComputedStyle(n),onScreen=r.width>0&&r.height>0&&r.right>map.left&&r.left<map.right&&r.bottom>map.top&&r.top<map.bottom&&style.display!=='none'&&style.visibility!=='hidden';
   if(requireOnScreen&&!onScreen)continue;
   return {href:n.getAttribute('href'),width:r.width,height:r.height,onScreen,tag:n.getAttribute('data-formation-sprite'),id:g.dataset.army,tooltip:g.querySelector('title')?.textContent};
  }
  return false;
 },{sel,expected,requireOnScreen},{timeout:15000}).then(h=>h.jsonValue());
 assert.equal(details.href,expected);assert.equal(details.tag,'land');assert.equal(details.id,u.id);if(requireOnScreen)assert.ok(details.onScreen,JSON.stringify(details));return {...details,href:undefined,hash:hash(expected)};
}
async function run(){
 await start();const dk=(await req('/api/join',{nation:'DK',name:'DK sprite isolated fixture'})).token,pr=(await req('/api/join',{nation:'PR',name:'Original atlas isolated fixture'})).token;await stop();
 const initial=JSON.parse(fs.readFileSync(save));for(const [id,a]of Object.entries(initial.armies))if(a.nation==='DK')delete initial.armies[id];
 for(const c of Object.values(initial.commanders||{}))if(c.nation==='DK'){delete c.army;delete c.fleet;}
 // The actual server legitimately groups uncommanded formations at a province, so put one
 // fixture on each of three mainland sites and restart between rows (three real sessions).
 async function fixture(row){await stop();const snapshot=structuredClone(initial),selected=units.filter(u=>u.row===row);
  for(const u of selected)snapshot.armies[u.id]={id:u.id,nation:'DK',location:u.site,troops:12,morale:100,route:[],status:'stationed',unitType:u.kind,unitLevel:u.level,origin:null,departAt:0,arriveAt:0};
  fs.writeFileSync(save,JSON.stringify(snapshot));await start();
  const d=await state(dk);for(const u of selected){assert.equal(d.armies[u.id].unitLevel,u.level);assert.equal(d.armies[u.id].unitType,u.kind);assert.equal(d.armies[u.id].location,u.site);}assert.equal(new Set(selected.map(u=>u.site)).size,3);
  return selected;
 }
 await fixture(0);
 const pstate=await state(pr),p=pstate.armies.PR_1;assert.ok(p);const original={id:p.id,kind:p.unitType||'infantry',row:kinds.indexOf(p.unitType||'infantry'),level:p.unitLevel||1,site:p.location};
 const a=await fetch(base+asset);assert.equal(a.status,200);assert.match(a.headers.get('content-type'),/^image\/webp/);const etag=a.headers.get('etag');assert.ok(etag);assert.equal((await a.arrayBuffer()).byteLength,fs.statSync(path.join(root,'public',asset)).size);assert.equal((await fetch(base+asset,{headers:{'if-none-match':etag}})).status,304);assert.equal((await fetch(base+'/assets/land/land-units-XX.webp')).status,404);
 for(const [name,engine,viewport]of [['chromium-landscape',chromium,{width:844,height:390}],['webkit-portrait',webkit,{width:390,height:844}]].filter(x=>!process.env.DK_SPRITE_ENGINE||x[0].startsWith(process.env.DK_SPRITE_ENGINE))){
  let ctx=await open(engine,viewport,pr),requests=0,errors=[];page.on('request',r=>{if(r.url()===base+asset)requests++;});page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});await wide();await zoom(original.site);const originalArt=await checkCell(original,'PR');assert.ok(originalArt.onScreen,JSON.stringify(originalArt));assert.equal(requests,0,'DK asset fetched while viewing unrelated Prussian formation');assert.deepEqual(errors,[]);await close(ctx);
  const cells=[],requestCounts=[];
  for(const [row,kind]of kinds.entries()){
   const selected=await fixture(row);
   ctx=await open(engine,viewport,dk);requests=0;errors=[];page.on('request',r=>{if(r.url()===base+asset)requests++;});page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});await wide();await page.waitForTimeout(800);assert.equal(requests,0,'supplement downloaded in map-only view: '+kind);await page.screenshot({path:path.join(out,name+'-'+kind+'-overview.png')});
   for(const u of selected){await wide();await zoom(u.site);console.log('Checking '+name+' '+u.id+' '+u.site);const c={...u,...await checkCell(u,'DK')};assert.ok(c.onScreen,'sprite was not visible: '+JSON.stringify(c));cells.push(c);console.log(JSON.stringify(c));await page.screenshot({path:path.join(out,name+'-'+kind+'-'+u.site+'.png')});}
   assert.equal(requests,1,'unexpected additional DK atlas network request: '+kind);assert.deepEqual(errors,[]);requestCounts.push(requests);await close(ctx);
  }
  assert.equal(new Set(cells.map(c=>c.hash)).size,9);assert.equal(cells.length,9);assert.deepEqual(requestCounts,[1,1,1]);results.push({name,originalArt,cells,requestCounts});
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({http:{etag,status304:true,unknown404:true},results},null,2));console.log('PASS '+out);
}
run().catch(async e=>{console.error(e);if(page)try{await page.screenshot({path:path.join(out,'failure.png')})}catch{}process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();await stop();});
