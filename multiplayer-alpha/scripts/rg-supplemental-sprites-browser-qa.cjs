'use strict';
// Isolated actual game server + real Chromium landscape/WebKit portrait. Never use a deployed URL.
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),
 fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),world=require('../data/world.json'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-rg-art-')),
 save=path.join(dir,'campaign.json'),out=process.env.RG_SPRITE_QA_OUT||path.join(dir,'results'),port=process.env.RG_SPRITE_QA_PORT||'19146',
 base='http://127.0.0.1:'+port,asset='/assets/land/land-units-RG.webp',mtAsset='/assets/land/land-units-MT.webp',maAsset='/assets/land/land-units-MA.webp',chAsset='/assets/land/land-units-CH.webp',saAsset='/assets/land/land-units-SA.webp',dkAsset='/assets/land/land-units-DK.webp',sleep=ms=>new Promise(r=>setTimeout(r,ms));
const kinds=['infantry','cavalry','artillery'],units=kinds.flatMap((kind,row)=>[1,2,3].map(level=>({id:'RG_qa_'+row+'_'+level,kind,row,level,site:'ragusa'})));
fs.mkdirSync(out,{recursive:true});let server,browser,page;const results=[];
async function until(fn,ms=45000){const end=Date.now()+ms;while(Date.now()<end){const v=await fn();if(v)return v;await sleep(140);}throw Error('Timeout');}
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:port,AI_ENABLED:'0',DAY_SEC:'86400',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:['ignore','inherit','inherit']});await until(async()=>{try{return(await fetch(base+'/health')).ok}catch{return false}});}
async function stop(){if(!server)return;const s=server;server=null;if(s.exitCode===null){const end=once(s,'exit');s.kill('SIGTERM');await end;}}
async function req(u,b,t){const r=await fetch(base+u,{method:b?'POST':'GET',headers:{...(b?{'content-type':'application/json'}:{}),...(t?{authorization:'Bearer '+t}:{})},...(b?{body:JSON.stringify(b)}:{})});const j=await r.json();assert.ok(r.ok,JSON.stringify(j));return j;}
const state=t=>req('/api/state',null,t);
async function open(engine,viewport,token){browser=await engine.launch({headless:true,...(engine===chromium&&process.env.RG_SPRITE_CHROMIUM_PATH?{executablePath:process.env.RG_SPRITE_CHROMIUM_PATH}:{})});const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);page=await ctx.newPage();page.setDefaultTimeout(30000);return ctx;}
async function close(ctx){await ctx.close();await browser.close();browser=page=null;}
async function wide(){for(let i=0;i<12;i++)await page.locator('#zoomOut').tap();await page.waitForFunction(()=>document.querySelector('#atlas').classList.contains('mapOnlyOverview'));}
async function zoom(id,limit=100){const s=world.regions.find(r=>r.id===id);assert.ok(s,id);await page.evaluate(({x,y,limit})=>{const svg=document.querySelector('#atlas');for(let i=0;i<22&&svg.viewBox.baseVal.width>limit;i++){const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:p.x,clientY:p.y,bubbles:true,cancelable:true}));}},{x:s.x,y:s.y,limit});await page.waitForFunction(()=>!document.querySelector('#atlas').classList.contains('mapOnlyOverview'));}
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
// The production artwork caches are lexical bindings inside the client IIFE, not window globals.
// Independently decode exact local atlas bytes as data URI, not a second game URL request.
async function expectedAtlasCell(u,nation){const supplemental=['DK','SA','CH','MA','MT','RG'].includes(nation),assetPath=nation==='RG'?asset:nation==='MT'?mtAsset:nation==='MA'?maAsset:nation==='CH'?chAsset:nation==='SA'?saAsset:nation==='DK'?dkAsset:'/assets/land/land-units-atlas.webp',source='data:image/webp;base64,'+fs.readFileSync(path.join(root,'public',assetPath)).toString('base64'),e=supplemental?{x:(u.level-1)*128,y:u.row*128,w:128,h:128}:JSON.parse(fs.readFileSync(path.join(root,'public/assets/land/land-units-atlas.json'),'utf8'))['prussia/'+u.kind+'-'+u.level];assert.ok(e,'Missing reference atlas cell');return page.evaluate(async({source,e,supplemental})=>{const img=new Image();await new Promise((yes,no)=>{img.onload=yes;img.onerror=no;img.src=source;});const w=supplemental?384:1536,h=supplemental?384:1152;if(img.naturalWidth!==w||img.naturalHeight!==h)throw Error('Reference atlas dimensions');const c=document.createElement('canvas');c.width=c.height=128;c.getContext('2d').drawImage(img,e.x+.5,e.y+.5,e.w-1,e.h-1,0,0,128,128);return c.toDataURL('image/png');},{source,e,supplemental});}
// Pan/zoom redraws the SVG asynchronously; read the exact atlas cell and its layout in
// the same poll. A compact coastal marker can intentionally hide the full art,
// but every mainland assertion must observe a real on-screen sprite, not just href.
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
 assert.equal(details.href,expected);assert.equal(details.tag,'land');if(requireOnScreen)assert.ok(details.onScreen,JSON.stringify(details));return {...details,href:undefined,hash:hash(expected)};
}

async function verifyHome(u){
 const cell=await checkCell(u,'RG',false);
 const gsel='[data-army="'+u.id+'"]';
 const info=await page.waitForFunction(({gsel,site})=>{const g=document.querySelector(gsel),ground=document.querySelector('#ground'),region=document.querySelector('#territories [data-province="'+site+'"]');if(!g||!ground||!region||!g.dataset.landGrounding||g.dataset.landGrounding==='unavailable')return false;
 const x=+g.dataset.mapX,y=+g.dataset.mapY,s=+g.dataset.landScale,token=g.dataset.landGrounding==='token',dry=(n,x,y)=>n.isPointInFill(new DOMPoint(x,y));
 const target=g.querySelector(token?'[data-land-compact-token]':'[data-land-stationary-art]'),r=target?.getBoundingClientRect(),ratio=token?Number(g.querySelector('[data-land-token-core]')?.getAttribute('transform')?.match(/scale\(([^)]+)\)/)?.[1]):1,samples=token?[[0,0],[-2.6*ratio,0],[2.6*ratio,0],[0,-2.6*ratio],[0,2.6*ratio]]:[[0,0],[0,15],[-13,15],[13,15],[0,19]];
 if(!r||!r.width||!r.height)return false;return{grounding:g.dataset.landGrounding,token,dry:samples.every(([dx,dy])=>dry(ground,x+dx*s,y+dy*s)),footInProvince:dry(region,x,y+(token?0:15*s)),visible:getComputedStyle(g).visibility!=='hidden'&&getComputedStyle(target).display!=='none'};
 },{gsel,site:u.site},{timeout:15000}).then(h=>h.jsonValue());
 assert.ok(info.dry&&info.footInProvince&&info.visible,JSON.stringify(info));
 const touch=await page.waitForFunction(gsel=>{const g=document.querySelector(gsel);if(!g)return false;
 for(const r0 of g.querySelectorAll('rect[fill="transparent"]')){const r=r0.getBoundingClientRect();if(!r.width||!r.height)continue;for(const y of [.5,.3,.7,.15,.85])for(const x of [.5,.25,.75,.1,.9]){const px=r.left+r.width*x,py=r.top+r.height*y,el=document.elementFromPoint(px,py);if(el?.closest(gsel)===g&&!el.closest('[data-commander-hit]'))return{x:px,y:py};}}return false;},gsel,{timeout:15000}).then(h=>h.jsonValue());
 await page.touchscreen.tap(touch.x,touch.y);await page.waitForFunction(()=>document.querySelector('#selectionTitle')?.textContent?.includes('Ragusa'));
 return {...info,selected:true,homeHash:cell.hash};
}
async function run(){
 await start();const dk=(await req('/api/join',{nation:'DK',name:'RG allied artwork observer'})).token,pr=(await req('/api/join',{nation:'PR',name:'Original atlas isolated fixture'})).token;await stop();
 const initial=JSON.parse(fs.readFileSync(save));for(const [id,a]of Object.entries(initial.armies))if(['RG','MT','MA','CH','SA'].includes(a.nation))delete initial.armies[id];
 for(const c of Object.values(initial.commanders||{}))if(['RG','MT','MA','CH','SA'].includes(c.nation)){delete c.army;delete c.fleet;}
 initial.armies.DK_1.location='aalborg';for(const c of Object.values(initial.commanders||{}))if(c.army==='DK_1')c.location='aalborg';
 initial.alliances=(initial.alliances||[]).filter(a=>!(a.includes('DK')&&['RG','MT','MA','CH','SA'].some(n=>a.includes(n))));
 const mt={id:'MT_previous_sprite_qa',kind:'infantry',row:0,level:1,site:'valletta'},sa={id:'SA_previous_sprite_qa',kind:'infantry',row:0,level:1,site:'turin'},ch={id:'CH_previous_sprite_qa',kind:'infantry',row:0,level:1,site:'zurich'},ma={id:'MA_previous_sprite_qa',kind:'infantry',row:0,level:1,site:'fez'};
 const formation=(u,nation)=>({id:u.id,nation,location:u.site,troops:12,morale:100,route:[],status:'stationed',unitType:u.kind,unitLevel:u.level,origin:null,departAt:0,arriveAt:0});
 const mainland=u=>({...u,id:u.id+'_mainland',site:'aarhus'});
 async function fixture(u,mode='RG'){
  await stop();const snapshot=structuredClone(initial),rgAllied=mode==='RG'||mode==='all',oldAllied=mode==='all';
  if(rgAllied)snapshot.alliances.push(['DK','RG']);if(oldAllied)snapshot.alliances.push(['DK','SA'],['DK','CH'],['DK','MA'],['DK','MT']);
  snapshot.armies[u.id]=formation(u,'RG');if(rgAllied)snapshot.armies[mainland(u).id]=formation(mainland(u),'RG');snapshot.armies[mt.id]=formation(mt,'MT');snapshot.armies[sa.id]=formation(sa,'SA');snapshot.armies[ch.id]=formation(ch,'CH');snapshot.armies[ma.id]=formation(ma,'MA');
  fs.writeFileSync(save,JSON.stringify(snapshot));await start();
  const d=await state(dk),p=await state(pr);assert.equal(d.alliances.some(a=>a.includes('DK')&&a.includes('RG')),rgAllied);for(const n of ['MT','MA','CH','SA'])assert.equal(d.alliances.some(a=>a.includes('DK')&&a.includes(n)),oldAllied);assert.equal(d.provinces[u.site].controller,'RG');
  if(rgAllied){for(const f of [u,mainland(u)]){assert.equal(d.armies[f.id].unitLevel,u.level);assert.equal(d.armies[f.id].unitType,u.kind);assert.equal(d.armies[f.id].location,f.site);assert.equal(d.armies[f.id].nation,'RG');}assert.equal(d.provinces.aarhus.controller,'DK');}
  else assert.ok(!d.armies[u.id],'unallied DK unexpectedly receives distant hidden RG fixture');
  if(oldAllied){assert.equal(d.armies[mt.id].nation,'MT');assert.equal(d.armies[sa.id].nation,'SA');assert.equal(d.armies[ch.id].nation,'CH');assert.equal(d.armies[ma.id].nation,'MA');}
  else if(!rgAllied){assert.ok(!d.armies[mt.id]);assert.ok(!d.armies[sa.id]);assert.ok(!d.armies[ch.id]);assert.ok(!d.armies[ma.id]);}
  assert.ok(!p.armies[u.id],'unallied Prussia unexpectedly receives distant hidden RG home fixture');
 }
 await fixture(units[0],'none');const p=(await state(pr)).armies.PR_1,d=(await state(dk)).armies.DK_1;assert.ok(p&&d);
 const ref=a=>({id:a.id,kind:a.unitType||'infantry',row:kinds.indexOf(a.unitType||'infantry'),level:a.unitLevel||1,site:a.location}),original=ref(p),previous=ref(d);
 const assets=[['RG',asset],['MT',mtAsset],['MA',maAsset],['CH',chAsset],['SA',saAsset],['DK',dkAsset]],http={};for(const [tag,url]of assets){const r=await fetch(base+url);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/^image\/webp/);const etag=r.headers.get('etag');assert.ok(etag);assert.equal((await r.arrayBuffer()).byteLength,fs.statSync(path.join(root,'public',url)).size);assert.equal((await fetch(base+url,{headers:{'if-none-match':etag}})).status,304);http[tag]={etag,status304:true};}assert.equal((await fetch(base+'/assets/land/land-units-XX.webp')).status,404);
 const empty=()=>({RG:0,MT:0,MA:0,CH:0,SA:0,DK:0});
 for(const [name,engine,viewport]of [['chromium-landscape',chromium,{width:844,height:390}],['webkit-portrait',webkit,{width:390,height:844}]].filter(x=>!process.env.RG_SPRITE_ENGINE||x[0].startsWith(process.env.RG_SPRITE_ENGINE))){
  await fixture(units[0],'none');let ctx=await open(engine,viewport,pr),reqs=empty(),errors=[];const watch=()=>{page.on('request',r=>{for(const [nation,url]of assets)if(r.url()===base+url)reqs[nation]++;});page.on('pageerror',e=>errors.push(e.message));};
  async function enter(){await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});await wide();}
  watch();await enter();await zoom(original.site);const originalArt=await checkCell(original,'PR');assert.ok(originalArt.onScreen,JSON.stringify(originalArt));assert.deepEqual(reqs,empty());assert.deepEqual(errors,[]);await close(ctx);
  ctx=await open(engine,viewport,dk);reqs=empty();errors=[];watch();await enter();await page.waitForTimeout(500);assert.deepEqual(reqs,empty());await zoom(previous.site);const previousArt=await checkCell(previous,'DK');assert.ok(previousArt.onScreen,JSON.stringify(previousArt));assert.deepEqual(reqs,{...empty(),DK:1});assert.deepEqual(errors,[]);await close(ctx);
  const cells=[],requestCounts=[];let coexistence=null;
  for(const u of units){
    await fixture(u,u===units.at(-1)?'all':'RG');ctx=await open(engine,viewport,dk);reqs=empty();errors=[];watch();await enter();await page.waitForTimeout(500);assert.deepEqual(reqs,empty(),'supplement atlas downloaded at overview '+u.id);
    await zoom(u.site,40);console.log('Checking '+name+' '+u.id+' '+u.site);const home=await verifyHome(u);console.log('Home '+JSON.stringify(home));await page.screenshot({path:path.join(out,name+'-'+u.kind+'-'+u.level+'-ragusa.png')});
    // Same historical cell, visible on a lawful allied mainland. This isolated hypothetical
    // location is a test-only rendering fixture, not a historical Ragusan deployment.
    await wide();await zoom(mainland(u).site);const c={...u,...await checkCell(mainland(u),'RG'),home};assert.ok(c.onScreen,'mainland sprite was not visible: '+JSON.stringify(c));assert.equal(c.hash,home.homeHash);cells.push(c);console.log(JSON.stringify(c));assert.equal(reqs.RG,1,'RG atlas requested more than once '+u.id);assert.ok(Object.values(reqs).every(n=>n<=1),'prior atlas duplicated '+u.id);assert.deepEqual(errors,[]);await page.screenshot({path:path.join(out,name+'-'+u.kind+'-'+u.level+'-allied.png')});
    if(u===units.at(-1)){
      await wide();await zoom(previous.site);const dkAgain=await checkCell(previous,'DK');assert.ok(dkAgain.onScreen);assert.equal(dkAgain.hash,previousArt.hash);
      await wide();await zoom(sa.site);const saArt=await checkCell(sa,'SA');assert.ok(saArt.onScreen);
      await wide();await zoom(ch.site);const chArt=await checkCell(ch,'CH');assert.ok(chArt.onScreen);
      await wide();await zoom(ma.site);const maArt=await checkCell(ma,'MA');assert.ok(maArt.onScreen);
      await wide();await zoom(mt.site,40);const mtArt=await checkCell(mt,'MT',false); // Valletta may use compact marker; exact cell href still verified.
      await wide();await zoom(mainland(u).site);const rgAgain=await checkCell(mainland(u),'RG');assert.ok(rgAgain.onScreen);assert.equal(rgAgain.hash,c.hash);assert.equal(new Set([rgAgain.hash,mtArt.hash,maArt.hash,chArt.hash,saArt.hash,dkAgain.hash]).size,6);assert.deepEqual(reqs,{RG:1,MT:1,MA:1,CH:1,SA:1,DK:1});assert.deepEqual(errors,[]);coexistence={RG:rgAgain.hash,MT:mtArt.hash,MA:maArt.hash,CH:chArt.hash,SA:saArt.hash,DK:dkAgain.hash};
    }
    requestCounts.push({...reqs});await close(ctx);
  }
  assert.equal(cells.length,9);assert.equal(new Set(cells.map(c=>c.hash)).size,9);assert.ok(coexistence);results.push({name,originalArt,previousArt,cells,requestCounts,coexistence});
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({http,unknown404:true,results},null,2));console.log('PASS '+out);
}
run().catch(async e=>{console.error(e);if(page)try{await page.screenshot({path:path.join(out,'failure.png')})}catch{}process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();await stop();});
