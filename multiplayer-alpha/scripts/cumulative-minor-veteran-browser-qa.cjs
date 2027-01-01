'use strict';
// Isolated actual game server + real Chromium landscape/WebKit portrait. Never use a deployed URL.
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),
 fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),world=require('../data/world.json'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-minor-veteran-qa-')),
 save=path.join(dir,'campaign.json'),out=process.env.CUMULATIVE_MINOR_QA_OUT||path.join(dir,'results'),port=process.env.CH_SPRITE_QA_PORT||'19142',
 base='http://127.0.0.1:'+port,asset='/assets/land/land-units-CH.webp',saAsset='/assets/land/land-units-SA.webp',dkAsset='/assets/land/land-units-DK.webp',sleep=ms=>new Promise(r=>setTimeout(r,ms));
const kinds=['infantry','cavalry','artillery'],units=kinds.flatMap((kind,row)=>[1,2,3].map(level=>({id:'CH_qa_'+row+'_'+level,kind,row,level,site:kind==='cavalry'?'berne':'zurich'})));
fs.mkdirSync(out,{recursive:true});let server,browser,page;const results=[];
async function until(fn,ms=45000){const end=Date.now()+ms;while(Date.now()<end){const v=await fn();if(v)return v;await sleep(140);}throw Error('Timeout');}
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:port,AI_ENABLED:'0',DAY_SEC:'86400',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:['ignore','inherit','inherit']});await until(async()=>{try{return(await fetch(base+'/health')).ok}catch{return false}});}
async function stop(){if(!server)return;const s=server;server=null;if(s.exitCode===null){const end=once(s,'exit');s.kill('SIGTERM');await end;}}
async function req(u,b,t){const r=await fetch(base+u,{method:b?'POST':'GET',headers:{...(b?{'content-type':'application/json'}:{}),...(t?{authorization:'Bearer '+t}:{})},...(b?{body:JSON.stringify(b)}:{})});const j=await r.json();assert.ok(r.ok,JSON.stringify(j));return j;}
const state=t=>req('/api/state',null,t);
async function open(engine,viewport,token){browser=await engine.launch({headless:true,...(engine===chromium&&process.env.CH_SPRITE_CHROMIUM_PATH?{executablePath:process.env.CH_SPRITE_CHROMIUM_PATH}:{})});const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);page=await ctx.newPage();page.setDefaultTimeout(30000);return ctx;}
async function close(ctx){await ctx.close();await browser.close();browser=page=null;}
async function wide(){for(let i=0;i<12;i++)await page.locator('#zoomOut').tap();await page.waitForFunction(()=>document.querySelector('#atlas').classList.contains('mapOnlyOverview'));}
async function zoom(id,limit=100){const s=world.regions.find(r=>r.id===id);assert.ok(s,id);await page.evaluate(({x,y,limit})=>{const svg=document.querySelector('#atlas');for(let i=0;i<22&&svg.viewBox.baseVal.width>limit;i++){const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:p.x,clientY:p.y,bubbles:true,cancelable:true}));}},{x:s.x,y:s.y,limit});await page.waitForFunction(()=>!document.querySelector('#atlas').classList.contains('mapOnlyOverview'));}
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
// The production artwork caches are lexical bindings inside the client IIFE, not window globals.
// Independently decode exact local atlas bytes as data URI, not a second game URL request.
async function expectedAtlasCell(u,nation){const supplemental=['DK','SA','CH'].includes(nation),assetPath=nation==='CH'?asset:nation==='SA'?saAsset:nation==='DK'?dkAsset:'/assets/land/land-units-atlas.webp',source='data:image/webp;base64,'+fs.readFileSync(path.join(root,'public',assetPath)).toString('base64'),e=supplemental?{x:(u.level-1)*128,y:u.row*128,w:128,h:128}:JSON.parse(fs.readFileSync(path.join(root,'public/assets/land/land-units-atlas.json'),'utf8'))['prussia/'+u.kind+'-'+u.level];assert.ok(e,'Missing reference atlas cell');return page.evaluate(async({source,e,supplemental})=>{const img=new Image();await new Promise((yes,no)=>{img.onload=yes;img.onerror=no;img.src=source;});const w=supplemental?384:1536,h=supplemental?384:1152;if(img.naturalWidth!==w||img.naturalHeight!==h)throw Error('Reference atlas dimensions');const c=document.createElement('canvas');c.width=c.height=128;c.getContext('2d').drawImage(img,e.x+.5,e.y+.5,e.w-1,e.h-1,0,0,128,128);return c.toDataURL('image/png');},{source,e,supplemental});}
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
 await start();const dk=(await req('/api/join',{nation:'DK',name:'Swiss sprite and private veteran QA'})).token;await stop();
 const g=JSON.parse(fs.readFileSync(save)),u={id:'CH_veteran_qa',kind:'infantry',row:0,level:3,site:'zurich'};
 for(const [id,a] of Object.entries(g.armies))if(a.nation==='CH')delete g.armies[id];
 g.alliances=(g.alliances||[]).filter(a=>!a.includes('DK')||!a.includes('CH'));g.alliances.push(['DK','CH']);
 g.armies[u.id]={id:u.id,nation:'CH',location:u.site,troops:12,morale:100,route:[],status:'stationed',unitType:u.kind,unitLevel:u.level,origin:null,departAt:0,arriveAt:0,battleExperience:6};
 fs.writeFileSync(save,JSON.stringify(g));await start();
 const observed=(await state(dk)).armies[u.id];assert.ok(observed);assert.equal(observed.unitLevel,3);assert.equal(observed.battleExperience,undefined,'private enemy or allied veteran rating does not leak');
 for(const [name,engine,viewport] of [['chromium-landscape',chromium,{width:844,height:390}],['webkit-portrait',webkit,{width:390,height:844}]].filter(x=>!process.env.CH_SPRITE_ENGINE||x[0].startsWith(process.env.CH_SPRITE_ENGINE))){
  const ctx=await open(engine,viewport,dk),requests=[],errors=[];
  page.on('request',r=>{const p=new URL(r.url()).pathname;if(p===asset||p.startsWith('/assets/history/'))requests.push(p);});page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});await wide();await page.waitForTimeout(600);assert.deepEqual(requests,[]);
  await zoom(u.site,100);const art=await checkCell(u,'CH');assert.ok(art.onScreen);const marker=page.locator('[data-army="'+u.id+'"]');assert.equal(await marker.locator('[data-veteran-stripes]').count(),0);assert.deepEqual(requests,[asset]);assert.equal(await page.locator('#atlas image[href*="/assets/history/"]').count(),0);await page.screenshot({path:path.join(out,name+'-visible-swiss-no-private-veteran.png')});
  await page.locator('#navDiplomacy').tap();assert.deepEqual(requests,[asset],'closed diplomacy does not assign any historical portrait URL');const row=page.locator('#diplomacyList details[data-nation="CH"]');await row.locator(':scope > summary').tap();await row.getByText('Historical leadership · 1780',{exact:true}).tap();assert.deepEqual(requests,[asset],'closed Swiss figure remains deferred');const figure=row.locator('[data-minor-historical-figure="ch_niklaus_friedrich_von_steiger"]');await figure.locator(':scope > summary').tap();assert.match(await figure.innerText(),/reference only|Historical context only/i);assert.match(await figure.innerText(),/no new commander, ruler, dynastic candidate or gameplay modifier/);
  const portrait=figure.locator('img[data-character-id="ch_niklaus_friedrich_von_steiger"]');await portrait.scrollIntoViewIfNeeded();await portrait.waitFor({state:'visible'});await until(()=>portrait.evaluate(i=>i.complete&&i.naturalWidth===320&&i.naturalHeight===400));assert.equal(await portrait.getAttribute('src'),'/assets/history/ch_niklaus_friedrich_von_steiger.webp');assert.deepEqual(requests,[asset,'/assets/history/ch_niklaus_friedrich_von_steiger.webp']);assert.equal(await page.locator('#atlas image[href*="/assets/history/"]').count(),0);assert.deepEqual(errors,[]);await page.screenshot({path:path.join(out,name+'-on-demand-swiss-reference.png')});results.push({name,swissSpriteHash:art.hash,privateVeteran:true,lazySwissReference:true});await close(ctx);
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));console.log('PASS '+out);
}
run().catch(async e=>{console.error(e);fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({message:e.message,stack:e.stack},null,2));if(page)try{await page.screenshot({path:path.join(out,'failure.png')})}catch{}process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();await stop();});
