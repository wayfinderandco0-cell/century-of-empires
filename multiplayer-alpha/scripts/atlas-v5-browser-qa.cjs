/* Isolated browser QA for the 1780 physical atlas and two route pilots. Never touches production. */
const {chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const atlas=require('../data/route-atlas-1780.json'),world=require('../data/world.json');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-historical-atlas-qa-')),out=process.env.ATLAS_QA_OUT||path.join(dir,'screenshots');
fs.mkdirSync(out,{recursive:true});
const port=18791,base='http://127.0.0.1:'+port,scale='.25';
const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',REALTIME_SCALE:scale,SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
let activeBrowser,activePage;const results=[];const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function request(url,body,token){
 const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const data=await r.json();assert.ok(r.ok,JSON.stringify({url,response:data,status:r.status}));return data;
}
const state=token=>request('/api/state',null,token);
const order=(token,body)=>request('/api/order',body,token);
async function until(fn,timeout=30000){const start=Date.now();while(Date.now()-start<timeout){const r=await fn();if(r)return r;await sleep(200);}throw Error('timed out waiting for isolated server result');}
async function open(browser,token,viewport){
 const ctx=await browser.newContext({viewport,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const p=await ctx.newPage();activePage=p;p.setDefaultTimeout(15000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);
 await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});
 await p.locator('#atlas [data-atlas-relief]').waitFor({state:'attached'});return {p,ctx,errors};
}
async function metrics(p){
 return p.evaluate(async()=>{
  const relief=document.querySelector('[data-atlas-relief]'),image=new Image();image.src=relief.getAttribute('href');await image.decode();
  const a=document.querySelector('#atlas');
  const road=document.querySelector('[data-atlas-land-key="paris:rouen"]'),sea=document.querySelector('[data-atlas-sea-key="nantes:plymouth"]');
  const landmarks=[...document.querySelectorAll('[data-atlas-landmark]')].map(g=>({id:g.dataset.atlasLandmark,display:g.style.display,label:g.querySelector('text')?.style.display}));const shown=[...document.querySelectorAll('[data-atlas-landmark] text')].filter(t=>t.style.display!=='none'&&t.parentElement.style.display!=='none'),rects=shown.map(t=>t.getBoundingClientRect());const collisions=rects.flatMap((a,i)=>rects.slice(i+1).filter(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top));
  const border=document.querySelector('[data-atlas-border]');
  const ground=document.querySelector('#ground'),mask=document.querySelector('#coastalShelf'),ink=document.querySelector('[data-atlas-ink-key="nantes:plymouth"]'),province=document.querySelector('#territories [data-province]');
  const seaCurves=[...document.querySelectorAll('[data-atlas-ink-key]')];
  const compared=seaCurves.filter(p=>p.getAttribute('d').includes('Q')).length;
  let wet=true;
  // Nantes–Plymouth is a validated corridor; decoration must stay wet at sub-map-unit intervals.
  if(ink){const length=ink.getTotalLength();for(let t=0;t<=length;t+=.3)if(ground.isPointInFill(ink.getPointAtLength(t))){wet=false;break;}}
  const north=document.querySelector('[data-northern-context-land]')?.getAttribute('d'),outline=ground.getAttribute('d')+(north?' '+north:'');const visual={shelf:!!north&&document.querySelector('#seaMaskLand').getAttribute('d')===outline&&[...mask.querySelectorAll('path')].length===3&&[...mask.querySelectorAll('path')].every(p=>p.getAttribute('d')===outline),inkCurve:ink?.getAttribute('d')?.includes('Q'),compared,wet,fillOpacity:Number(getComputedStyle(province).fillOpacity),seaLineOpacity:Number(getComputedStyle(sea).strokeOpacity),coastMask:getComputedStyle(mask).pointerEvents};
  return {visual,relief:[image.naturalWidth,image.naturalHeight],provinces:document.querySelectorAll('#territories [data-province]').length,rivers:document.querySelectorAll('[data-atlas-river]').length,borderLength:border?.getAttribute('d')?.length||0,road:road?.getAttribute('points'),sea:sea?.getAttribute('points'),landmarks,collisions:collisions.length,width:a.viewBox.baseVal.width,seaLabelsHidden:[...document.querySelectorAll('.seaLabel')].every(n=>getComputedStyle(n).display==='none'),nonInteractive:['geography','rivers','nationalBorders','atlasLandmarks'].every(id=>getComputedStyle(document.getElementById(id)).pointerEvents==='none')};
 });
}
function parsePoints(s){return s.trim().split(/\s+/).map(p=>p.split(',').map(Number));}
function assertPilot(m){
 assert.equal(m.visual.shelf,true);assert.equal(m.visual.coastMask,'none');assert.ok(m.visual.inkCurve);assert.ok(m.visual.compared>=30);assert.ok(m.visual.wet);assert.ok(m.visual.fillOpacity<=.52);assert.equal(m.visual.seaLineOpacity,0);assert.deepEqual(m.relief,[3000,1850]);assert.equal(m.provinces,102);assert.equal(m.rivers,23);assert.ok(m.borderLength>100);assert.ok(m.nonInteractive);
 const rd=parsePoints(m.road),se=parsePoints(m.sea),rp=atlas.land['paris:rouen'],sp=atlas.sea['nantes:plymouth'];
 assert.equal(rd.length,rp.waypoints.length+2);assert.deepEqual(rd.slice(1,-1),rp.waypoints.map(q=>[q.x,q.y]));
 // Existing SEA_LANES data lists Plymouth first; rendering should reverse shared Nantes-first geometry exactly.
 assert.deepEqual(se,sp.points.slice().reverse().map(q=>[q.x,q.y]));
}
async function run(){
 await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);
 const image=await fetch(base+atlas.terrain.path);assert.ok(image.ok);assert.equal(image.headers.get('content-type'),'image/webp');const bytes=Buffer.from(await image.arrayBuffer());assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),atlas.terrain.assetSha256);
 const head=await fetch(base+atlas.terrain.path,{method:'HEAD'});assert.equal(+head.headers.get('content-length'),bytes.length);assert.equal((await fetch(base+atlas.terrain.path,{headers:{'if-none-match':head.headers.get('etag')}})).status,304);
 const api=await request('/api/world');assert.equal(api.regions.length,102);assert.equal(api.regions.reduce((n,r)=>n+r.neighbors.length,0)/2,202);assert.deepEqual(api.routeAtlas.sea['nantes:plymouth'].points,atlas.sea['nantes:plymouth'].points);
 assert.ok(!api.regions.find(r=>r.id==='plymouth').neighbors.includes('nantes'),'sea-only edge was accidentally reopened to land');
 const fr=(await request('/api/join',{nation:'FR',name:'Atlas QA France'})).token;
 const au=(await request('/api/join',{nation:'AT',name:'Atlas QA Austria'})).token;
 for(const [engine,kind] of [[chromium,'chromium'],[webkit,'webkit']]){
  const browser=await engine.launch({headless:true});activeBrowser=browser;
  for(const [orientation,viewport] of [['portrait',{width:390,height:844}],['landscape',{width:844,height:390}]]){
   const {p,ctx,errors}=await open(browser,fr,viewport);await p.locator('#zoomHome').click();
   const broad=await metrics(p);assertPilot(broad);assert.ok(broad.landmarks.every(l=>l.display==='none'));
   await p.screenshot({path:path.join(out,kind+'-'+orientation+'-overview.png')});
   for(let i=0;i<4;i++)await p.locator('#zoomIn').click();
   const regional=await metrics(p);assertPilot(regional);assert.ok(regional.width<=280);
   await p.screenshot({path:path.join(out,kind+'-'+orientation+'-regional.png')});
   for(let i=0;i<8;i++)await p.locator('#zoomIn').click();
   const close=await metrics(p);assertPilot(close);assert.equal(close.width,35);assert.equal(close.seaLabelsHidden,true,'close sea labels must not cover land');assert.ok(close.landmarks.every(l=>l.display===''),'every historically valid town dot remains visible');assert.ok(close.landmarks.some(l=>l.label===''),'close map retains optional town context');assert.equal(close.collisions,0,'visible atlas labels do not overlap');
   assert.equal(errors.length,0,errors.join('\n'));await p.screenshot({path:path.join(out,kind+'-'+orientation+'-close.png')});
   const result={kind,orientation,visual:close.visual,provinces:close.provinces,rivers:close.rivers,relief:close.relief,borderLength:close.borderLength,landPoints:parsePoints(close.road).length,seaPoints:parsePoints(close.sea).length,closeLandmarks:close.landmarks};results.push(result);console.log(JSON.stringify(result));await ctx.close();activePage=null;
  }
  if(kind==='webkit'){
   const {p,ctx,errors}=await open(browser,au,{width:390,height:844});await p.locator('#zoomHome').click();await p.locator('#zoomIn').click();
   const m=await metrics(p);assertPilot(m);await p.screenshot({path:path.join(out,'webkit-portrait-central-europe-relief.png')});assert.equal(errors.length,0,errors.join('\n'));await ctx.close();activePage=null;
  }
  await browser.close();activeBrowser=null;
 }
 await checkLand(fr);await checkSea();
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
async function checkLand(token){
 const browser=await webkit.launch({headless:true});activeBrowser=browser;const {p,ctx,errors}=await open(browser,token,{width:390,height:844});await p.locator('#zoomHome').click();
 const marker=p.locator('[data-army="FR_1"] > rect[fill="transparent"]').first();await marker.waitFor({state:'visible'});await marker.click({force:true});
 const routeLine=p.locator('[data-atlas-land-key="paris:rouen"][stroke="#83cab5"]');await routeLine.waitFor({state:'attached'});
 const target=world.regions.find(r=>r.id==='rouen');
 const hit=await p.evaluate(({x,y})=>{const m=document.querySelector('#atlas').getScreenCTM();for(const [dx,dy] of [[0,0],[-5,0],[5,0],[0,-5],[0,5],[-8,-8],[8,8],[8,-8],[-8,8],[-12,0],[12,0]]){const a=new DOMPoint(x+dx,y+dy).matrixTransform(m);if(document.elementFromPoint(a.x,a.y)?.closest('[data-province="rouen"]'))return {x:a.x,y:a.y};}return null;},target);
 assert.ok(hit,'Rouen tap target covered');await p.mouse.click(hit.x,hit.y);
 const preview=p.locator('#landRoads polyline[stroke="#83d3b2"]').first();await preview.waitFor({state:'attached'});assert.equal(parsePoints(await preview.getAttribute('points')).length,atlas.land['paris:rouen'].waypoints.length+2);
 await p.screenshot({path:path.join(out,'webkit-portrait-historical-road-preview.png')});
 await order(token,{action:'march',army:'FR_1',destination:'rouen'});
 const end=await until(async()=>{const s=await state(token);return s.armies.FR_1.location==='rouen'&&s.armies.FR_1.status==='stationed'?s.armies.FR_1:null;},25000);
 assert.equal(end.location,'rouen');assert.equal(errors.length,0,errors.join('\n'));
 const result={kind:'webkit',landRoute:'paris:rouen',previewPoints:atlas.land['paris:rouen'].waypoints.length+2,actualArrival:end.location};results.push(result);console.log(JSON.stringify(result));await ctx.close();activePage=null;await browser.close();activeBrowser=null;
}
async function checkSea(){
 const token=(await request('/api/join',{nation:'GB',name:'Atlas QA Britain'})).token;
 if(((await state(token)).provinces.plymouth.shipyard||0)<1){
  await order(token,{action:'upgrade_building',province:'plymouth',building:'shipyard'});await until(async()=>(await state(token)).provinces.plymouth.shipyard>=1,25000);
 }
 await order(token,{action:'build_ship',province:'plymouth',shipType:'transport'});
 const fleet=await until(async()=>Object.values((await state(token)).fleets).find(f=>f.nation==='GB'&&f.location==='plymouth'&&f.shipType==='transport'),30000);
 const browser=await webkit.launch({headless:true});activeBrowser=browser;const {p,ctx,errors}=await open(browser,token,{width:390,height:844});await p.locator('#zoomHome').click();
 const lane=p.locator('[data-atlas-sea-key="nantes:plymouth"]');await lane.waitFor({state:'attached'});assert.deepEqual(parsePoints(await lane.getAttribute('points')),atlas.sea['nantes:plymouth'].points.slice().reverse().map(q=>[q.x,q.y]));
 await order(token,{action:'sail',fleet:fleet.id,destination:'nantes'});
 const route=p.locator('[data-atlas-fleet-route="'+fleet.id+'"]');await route.waitFor({state:'attached'});assert.deepEqual(parsePoints(await route.getAttribute('points')),atlas.sea['nantes:plymouth'].points.slice().reverse().map(q=>[q.x,q.y]));
 const samples=[];for(let i=0;i<5;i++){const sample=await p.evaluate(id=>{const g=document.querySelector('[data-fleet="'+id+'"]');if(!g)return null;const x=+g.dataset.mapX,y=+g.dataset.mapY;return {x,y,water:!document.querySelector('#ground').isPointInFill(new DOMPoint(x,y))};},fleet.id);if(sample)samples.push(sample);await sleep(150);}
 assert.ok(samples.length>0);assert.ok(samples.every(s=>s.water),'a visible fleet was on land');
 const active=p.locator('[data-atlas-active-ink="'+fleet.id+'"]');await active.first().waitFor({state:'attached'});assert.ok((await active.first().getAttribute('d')).includes('Q'));await p.screenshot({path:path.join(out,'webkit-portrait-historical-sea-route.png')});
 const arrived=await until(async()=>{const f=(await state(token)).fleets[fleet.id];return f&&f.location==='nantes'&&!f.route.length?f:null;},22000);assert.equal(arrived.location,'nantes');
 assert.equal(errors.length,0,errors.join('\n'));
 const result={kind:'webkit',seaRoute:'plymouth:nantes',geometryPoints:atlas.sea['nantes:plymouth'].points.length,visibleWaterSamples:samples,actualArrival:arrived.location};results.push(result);console.log(JSON.stringify(result));await ctx.close();activePage=null;await browser.close();activeBrowser=null;
}
run().catch(async e=>{console.error(e);process.exitCode=1;try{if(activePage)await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000});}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));}).finally(async()=>{if(activeBrowser)await activeBrowser.close();server.kill('SIGTERM');});
