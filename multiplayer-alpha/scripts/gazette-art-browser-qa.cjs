/* Actual same-origin Gazette artwork in an isolated disposable campaign and mobile browser. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{recordGazette}=require('../gazette.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-gazette-art-')),root=path.join(__dirname,'..'),save=path.join(dir,'campaign.json'),base='http://127.0.0.1:18947',out=process.env.GAZETTE_ART_OUT||path.join(dir,'proof');fs.mkdirSync(out,{recursive:true});
let server,browser;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,timeout=20000){const end=Date.now()+timeout;while(Date.now()<end){try{const r=await fn();if(r)return r;}catch{}await sleep(100);}throw Error('Timed out');}
async function req(url,body,token){const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();assert.ok(r.ok,JSON.stringify(d));return d;}
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:'18947',DAY_SEC:'86400',REALTIME_SCALE:'.01',AI_ENABLED:'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await wait(async()=>(await fetch(base+'/health')).ok);}
async function stop(){if(server?.exitCode===null){const p=once(server,'exit');server.kill('SIGTERM');await p;}server=null;}
const state=token=>req('/api/state',null,token);
const order=(token,b)=>req('/api/order',b,token);
async function verifyImage(card,expected){
 await card.scrollIntoViewIfNeeded();const img=card.locator('img').first();await img.waitFor({state:'visible'});
 await wait(async()=>await img.evaluate(i=>i.complete&&i.naturalWidth>0&&i.naturalHeight>0));
 const dimensions=await img.evaluate(async i=>{await i.decode();const r=i.getBoundingClientRect();return {width:i.naturalWidth,height:i.naturalHeight,src:new URL(i.currentSrc).pathname,alt:i.alt,lazy:i.loading,visible:getComputedStyle(i).opacity==='1',layoutWidth:r.width,layoutHeight:r.height};});
 assert.ok(dimensions.width>100&&dimensions.height>100&&dimensions.layoutWidth>0&&dimensions.layoutHeight>0&&dimensions.visible,JSON.stringify(dimensions));
 assert.equal(dimensions.lazy,'lazy');if(expected)assert.equal(dimensions.src,expected);
 assert.match(dimensions.alt,/historical illustration|historical likeness unverified/i);
 const frame=card.locator('[data-gazette-art-status]');assert.equal(await frame.getAttribute('data-gazette-art-status'),'loaded');assert.equal(await frame.locator('svg').evaluate(x=>getComputedStyle(x).visibility),'hidden');
 return dimensions;
}
async function openGazette(p){await p.locator('#navMore').tap();await p.locator('#moreMenu').getByRole('button',{name:'News Gazette',exact:true}).tap();await p.locator('#gazette').waitFor({state:'visible'});}
(async()=>{try{
 await start();const pr=(await req('/api/join',{nation:'PR',name:'Gazette Prussia QA'})).token,pl=(await req('/api/join',{nation:'PL',name:'Gazette Poland QA'})).token,gb=(await req('/api/join',{nation:'GB',name:'Gazette Britain QA'})).token;
 const names=(await state(pr)).nations;await stop();
 const game=JSON.parse(fs.readFileSync(save,'utf8'));game.wars=[];game.alliances=[];game.treaties=[];game.gazette=[];
 for(const [id,a] of Object.entries(game.armies))if(['PR','PL'].includes(a.nation))delete game.armies[id];
 const unit=(id,nation,location,troops)=>({id,nation,location,unitType:'infantry',unitLevel:1,troops,morale:100,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
 game.armies.PR_GAZ_QA=unit('PR_GAZ_QA','PR','breslau',40);game.armies.PL_GAZ_QA=unit('PL_GAZ_QA','PL','warsaw',20);
 // Older public dispatches pass through the exact production Gazette event classifier.
 const oldNews=[
  {message:'Peace agreed between Great Britain and France.'},
  {message:'Great Britain ship sunk with 42 embarked troops.',report:'battle',nations:['GB','FR'],cargo:{troops:42}},
  {message:'ROYAL MARRIAGE: Two fictional dynasties were joined in marriage.'},
  {message:'ROYAL COURT: Christian VII has died.',gazettePerson:{id:'ruler_dk',name:'Christian VII'}},
  {message:'Great Britain allied with France.'},
  {message:'Great Britain victorious near PRIVATE_DEST: attacker losses 20, defender losses 12.',military:true,province:'private',nations:['GB','FR']},
  {message:'Great Britain issued a march to SECRET_DEST.',courseNation:'GB',report:'movement'},
 ];
 for(let i=0;i<4;i++)for(const e of oldNews)recordGazette(game,{...e,at:Date.now()-(200-i)*1000,campaignDay:i},names);
 fs.writeFileSync(save,JSON.stringify(game));await start();
 // Actual public order paths, including the exact reported occupation and declaration headlines.
 await order(pr,{action:'treaty_offer',target:'GB',type:'trade'});await order(gb,{action:'treaty_accept',target:'PR',type:'trade'});
 await order(pr,{action:'declare_war',target:'PL'});
 await order(pr,{action:'march',army:'PR_GAZ_QA',destination:'lublin',waypoints:['krakow'],attack:true});
 await wait(async()=>{const s=await state(pr);return s.provinces.lublin.controller==='PR'&&s.provinces.krakow.controller==='PR'&&s.armies.PR_GAZ_QA.status==='stationed';},30000);
 await order(pr,{action:'march',army:'PR_GAZ_QA',destination:'krakow'});
 await wait(async()=>{const s=await state(pr);return s.armies.PR_GAZ_QA.location==='krakow'&&s.armies.PR_GAZ_QA.status==='stationed';});
 await order(pl,{action:'march',army:'PL_GAZ_QA',destination:'lublin',attack:true});
 await wait(async()=>{const s=await state(pl);return s.provinces.lublin.controller==='PL'&&s.armies.PL_GAZ_QA.status==='stationed';});
 const before=(await state(pr)).gazette;assert.equal(JSON.stringify(before),JSON.stringify((await state(pl)).gazette));assert.equal(JSON.stringify(before),JSON.stringify((await state()).gazette));
 for(const text of ['Poland occupies Lublin.','Prussia occupies Lublin.','Prussia occupies Krakow.','War declared: Prussia and Poland.'])assert.ok(before.some(e=>e.message.includes(text)),text);
 assert.doesNotMatch(JSON.stringify(before),/SECRET_DEST|PRIVATE_DEST|embarked troops|cargo/);
 // Art is a small, immutable, same-origin, path-whitelisted cacheable resource, not campaign data.
 const categories=['occupation','war','commerce','peace','naval','court'];let bytes=0;
 for(const k of categories){
  const url=base+'/assets/gazette/'+k+'-v1.webp',r=await fetch(url),header=await fetch(url,{method:'HEAD'}),body=Buffer.from(await r.arrayBuffer());
  assert.equal(r.status,200);assert.equal(header.status,200);assert.equal(r.headers.get('content-type'),'image/webp');assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.match(r.headers.get('cache-control'),/immutable/);assert.equal(Number(header.headers.get('content-length')),body.length);assert.equal(body.toString('ascii',0,4),'RIFF');assert.equal(body.toString('ascii',8,12),'WEBP');assert.ok(body.length<30000);
  const cached=await fetch(url,{headers:{'if-none-match':r.headers.get('etag')}});assert.equal(cached.status,304);bytes+=body.length;
 }
 assert.ok(bytes<90000);assert.equal((await fetch(base+'/assets/gazette/private-v1.webp')).status,404);
 const engineName=process.env.GAZETTE_QA_ENGINE||'webkit',engine=engineName==='chromium'?chromium:webkit;
 browser=await engine.launch({headless:true,...(engineName==='chromium'&&process.env.COECHECK_CHROMIUM_PATH?{executablePath:process.env.COECHECK_CHROMIUM_PATH,args:['--no-sandbox']}: {})});
 const make=async()=>{const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3});await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),pr);return ctx;};
 const ctx=await make(),page=await ctx.newPage(),errors=[],external=[],artRequests=[],portraitRequests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().includes('/assets/gazette/'))artRequests.push(r.url());if(/\/assets\/(?:history|portraits)\//.test(r.url()))portraitRequests.push(r.url());if(/https:\/\/(?:commons|upload|thumb)\.wikimedia\.org\//.test(r.url()))external.push(r.url());});
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});const dismiss=page.locator('#briefingDialog button').filter({hasText:/Continue|Dismiss|Begin/}).first();if(await dismiss.isVisible())await dismiss.tap();assert.equal(artRequests.length,0,'no Gazette images before Gazette opens');assert.equal(portraitRequests.length,0,'no local portraits requested before opening any details');assert.equal(external.length,0);
 await openGazette(page);const gaz=page.locator('#gazette'),cards=gaz.locator('article');
 const expected=[
  ['Poland occupies Lublin','occupation'],['Prussia occupies Lublin','occupation'],['Prussia occupies Krakow','occupation'],['War declared: Prussia and Poland','war'],
  ['accepted a trade agreement','commerce'],['Peace agreed between Great Britain and France','peace'],['lost a ship in naval combat','naval'],['Two fictional dynasties','court'],
 ];
 const details=[];
 for(const [message,kind] of expected){const card=cards.filter({hasText:message}).first();assert.equal(await card.count(),1,message);const dims=await verifyImage(card,'/assets/gazette/'+kind+'-v1.webp');assert.match(await card.locator('[data-gazette-credit]').innerText(),/Historical illustration, not this event/i);details.push({message,kind,...dims});}
 const named=cards.filter({hasText:'Christian VII has died'}).first();const portrait=await verifyImage(named,'/assets/history/ruler_dk.webp');assert.match(await named.locator('[data-gazette-credit]').innerText(),/Generated character likeness/);
 assert.equal(external.length,0);assert.deepEqual(errors,[]);
 // Show top four exact dispatches after all have decoded; capture actual user entrypoint.
 await gaz.locator('.panel').evaluate(p=>p.scrollTop=0);await page.screenshot({path:path.join(out,'exact-war-occupation-iphone.png')});
 // Reopen and scroll to a previously off-screen event; no source redirect or broken image.
 await gaz.getByRole('button',{name:'Close',exact:true}).tap();await gaz.waitFor({state:'hidden'});await openGazette(page);await verifyImage(cards.filter({hasText:'lost a ship in naval combat'}).first(),'/assets/gazette/naval-v1.webp');assert.equal(external.length,0);await page.screenshot({path:path.join(out,'reopened-scrolled-gazette.png')});await ctx.close();
 // Intentional local image failure must leave visible period engraving and no broken image icon.
 const failed=await make(),p=await failed.newPage();await p.route('**/assets/gazette/war-v1.webp',r=>r.abort());await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});const dismiss2=p.locator('#briefingDialog button').filter({hasText:/Continue|Dismiss|Begin/}).first();if(await dismiss2.isVisible())await dismiss2.tap();await openGazette(p);
 const bad=p.locator('#gazette article').filter({hasText:'War declared: Prussia and Poland'}).first();await bad.scrollIntoViewIfNeeded();const frame=bad.locator('[data-gazette-art-status]');await wait(async()=>await frame.getAttribute('data-gazette-art-status')==='fallback');await sleep(400);assert.equal(await frame.getAttribute('data-gazette-art-status'),'fallback');assert.equal(await frame.locator('img').count(),0);assert.equal(await frame.locator('svg').evaluate(x=>getComputedStyle(x).visibility),'visible');assert.match(await bad.locator('[data-gazette-credit]').innerText(),/engraving shown/);await p.screenshot({path:path.join(out,'visible-failure-fallback.png')});await failed.close();
 assert.equal(JSON.stringify((await state(pr)).gazette),JSON.stringify(before));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({engineName,bytes,allSixSceneImagesDecoded:true,actualOccupationAndWarEvents:true,cachedAndWhitelisted:true,localNamedPortrait:portrait,zeroExternalArtRequests:true,visibleErrorFallback:true,scrollAndReopen:true,details},null,2));
}finally{if(browser)await browser.close();await stop();}})().catch(e=>{console.error(e);fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:e.message,stack:e.stack},null,2));process.exitCode=1;});
