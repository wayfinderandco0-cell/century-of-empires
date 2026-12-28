/* Isolated fictional campaign checks for source-backed maritime and turnpike atlas expansion. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-route-expansion-qa-')),out=process.env.LIVING_GEOGRAPHY_QA_OUT||path.join(dir,'screenshots');
fs.mkdirSync(out,{recursive:true});
const port=18892,base='http://127.0.0.1:'+port,sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',REALTIME_SCALE:'.25',AI_ENABLED:'0',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
let browser,activePage;const results=[];
async function until(fn,timeout=35000){const start=Date.now();while(Date.now()-start<timeout){const r=await fn();if(r)return r;await sleep(180);}throw Error('Timed out in route expansion QA');}
async function req(url,body,token){const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();assert.ok(r.ok,JSON.stringify({url,response:data,status:r.status}));return data;}
const state=token=>req('/api/state',null,token),order=(token,body)=>req('/api/order',body,token);
const pair=(a,b)=>[a,b].sort().join(':'),byId=new Map(world.regions.map(r=>[r.id,r])),parse=s=>s.trim().split(/\s+/).map(v=>v.split(',').map(Number));
function orientedSea(r,from){return (r.from===from?r.points:r.points.slice().reverse()).map(p=>[p.x,p.y]);}
async function join(nation){return (await req('/api/join',{nation,name:'Isolated routes '+nation})).token;}
async function build(token,origin){
 if(!((await state(token)).provinces[origin].shipyard||0)){await order(token,{action:'upgrade_building',province:origin,building:'shipyard'});await until(async()=>(await state(token)).provinces[origin].shipyard>=1);}
 await order(token,{action:'build_ship',province:origin,shipType:'transport'});return until(async()=>Object.values((await state(token)).fleets).find(f=>f.location===origin&&f.shipType==='transport'));
}
async function open(engine,token,viewport){browser=await engine.launch({headless:true});const context=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});await context.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);
 const page=await context.newPage();activePage=page;page.setDefaultTimeout(18000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});await page.locator('#zoomHome').tap();return {page,context,errors};}
async function close(c){assert.equal(c.errors.length,0,c.errors.join('\n'));await c.context.close();activePage=null;await browser.close();browser=null;}
async function zoomAt(page,x,y,target=220){await page.evaluate(({x,y,target})=>{const svg=document.querySelector('#atlas');for(let i=0;i<15&&svg.viewBox.baseVal.width>target;i++){const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:p.x,clientY:p.y,bubbles:true,cancelable:true}));}},{x,y,target});}
async function voyage(f,engine,viewport){
 const c=await open(engine,f.token,viewport),p=c.page,k=pair(f.origin,f.destination),r=atlas.sea[k],s=await state(f.token),lanePair=s.seaLanes.find(([a,b])=>pair(a,b)===k);
 assert.ok(lanePair);const lane=p.locator('[data-atlas-sea-key="'+k+'"]');await lane.waitFor({state:'attached'});assert.deepEqual(parse(await lane.getAttribute('points')),orientedSea(r,lanePair[0]));
 const initial=p.locator('[data-fleet="'+f.fleet.id+'"]');await initial.waitFor({state:'attached'});
 const stationary=await initial.evaluate(g=>{const x=+g.dataset.mapX,y=+g.dataset.mapY;return {x,y,water:!document.querySelector('#ground').isPointInFill(new DOMPoint(x,y))};});assert.ok(stationary.water,'stationary fleet center on land');
 const approach=atlas.portApproaches[f.origin];assert.ok(Math.hypot(stationary.x-approach.x,stationary.y-approach.y)<75,'stationary fleet too far from geographic approach');
 await zoomAt(p,(r.points[0].x+r.points.at(-1).x)/2,(r.points[0].y+r.points.at(-1).y)/2,220);
 const beforeOrder=Date.now();await order(f.token,{action:'sail',fleet:f.fleet.id,destination:f.destination});const afterOrder=Date.now();
 const moving=await state(f.token),unit=moving.fleets[f.fleet.id];
 assert.deepEqual(unit.route,[f.destination],'existing marine topology must select direct lane');
 const a=byId.get(f.origin),b=byId.get(f.destination),expectedMs=Math.max(1000,moving.navalTiming.baseMs*Math.max(30,Math.hypot(a.x-b.x,a.y-b.y))/120/(unit.convoySpeed||moving.navalTiming.speeds.transport));
 const inferredDeparture=unit.arriveAt-expectedMs;assert.ok(inferredDeparture>=beforeOrder-1&&inferredDeparture<=afterOrder+1,JSON.stringify({message:'unchanged center-distance travel ETA',beforeOrder,afterOrder,inferredDeparture,arriveAt:unit.arriveAt,expectedMs}));
 const line=p.locator('[data-atlas-fleet-route="'+f.fleet.id+'"]');await line.waitFor({state:'attached'});assert.deepEqual(parse(await line.getAttribute('points')),orientedSea(r,f.origin));
 const samples=[];for(let i=0;i<5;i++){const sample=await p.evaluate(id=>{const g=document.querySelector('[data-fleet="'+id+'"]');if(!g)return null;const x=+g.dataset.mapX,y=+g.dataset.mapY;return {x,y,water:!document.querySelector('#ground').isPointInFill(new DOMPoint(x,y))};},f.fleet.id);if(sample)samples.push(sample);await sleep(170);}
 assert.ok(samples.length>=3);assert.ok(samples.every(s=>s.water),'moving fleet entered land '+k);await p.screenshot({path:path.join(out,'voyage-'+k.replace(':','-')+'.png')});
 const arrived=await until(async()=>{const ship=(await state(f.token)).fleets[f.fleet.id];return ship&&ship.location===f.destination&&!ship.route.length?ship:null;});assert.equal(arrived.location,f.destination);
 results.push({voyage:k,points:r.points.length,actualArrival:arrived.location,waterSamples:samples,etaMs:expectedMs,stationary});console.log(JSON.stringify(results.at(-1)));await close(c);
}
async function visual(token,engine,viewport,name){
 const c=await open(engine,token,viewport),p=c.page;
 await zoomAt(p,210,410,200);
 const m=()=>p.evaluate(()=>{const svg=document.querySelector('#atlas'),g=document.querySelector('[data-province="glasgow"]'),shore=document.querySelector('#ground'),tile=document.querySelector('[data-regional-relief]');return {width:svg.viewBox.baseVal.width,g:g.getAttribute('d'),shore:shore.getAttribute('d'),tile:!!tile,nonInteractive:tile?getComputedStyle(tile).pointerEvents:null,opacity:tile?Number(getComputedStyle(tile).opacity):null}});
 const broad=await m();assert.ok(broad.width<=200);if(!process.env.BASELINE_ONLY){const pilot=require('../data/coast-pilot-west-scotland.json');assert.ok(broad.g.includes(pilot.rep)&&broad.shore.includes(pilot.rep));assert.ok(broad.tile);assert.equal(broad.nonInteractive,'none');}
 await p.screenshot({path:path.join(out,name+'-regional.png')});
 await zoomAt(p,207,415,70);const near=await m();assert.ok(near.width<=70);if(!process.env.BASELINE_ONLY)assert.equal(near.opacity,1);
 await p.screenshot({path:path.join(out,name+'-close.png')});
 if(!process.env.BASELINE_ONLY){const hit=await p.evaluate(()=>{const g=document.querySelector('[data-province="glasgow"]'),svg=document.querySelector('#atlas'),m=svg.getScreenCTM();const b=g.getBBox();for(let x=b.x+1;x<b.x+b.width;x+=2)for(let y=b.y+1;y<b.y+b.height;y+=2){const p=new DOMPoint(x,y);if(!g.isPointInFill(p))continue;const q=p.matrixTransform(m);if(document.elementFromPoint(q.x,q.y)?.closest('[data-province="glasgow"]'))return {x:q.x,y:q.y};}return null;});assert.ok(hit);await p.touchscreen.tap(hit.x,hit.y);await p.waitForFunction(()=>document.querySelector('[data-province="glasgow"]').classList.contains('selected'));}
 results.push({visual:name,regionalWidth:broad.width,closeWidth:near.width,regionalRelief:near.tile,realProvinceTap:!process.env.BASELINE_ONLY});await close(c);
}
async function run(){
 await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);
 const gb=await join('GB');
 for(const [engine,name] of [[webkit,'webkit'],[chromium,'chromium']])for(const [viewport,orient] of [[{width:390,height:844},'portrait'],[{width:844,height:390},'landscape']])await visual(gb,engine,viewport,name+'-'+orient);
 if(!process.env.BASELINE_ONLY){
 const tile=atlas.regionalRelief[0],asset=await fetch(base+tile.path);assert.ok(asset.ok);assert.equal(asset.headers.get('content-type'),'image/webp');const h=require('node:crypto').createHash('sha256').update(Buffer.from(await asset.arrayBuffer())).digest('hex');assert.equal(h,tile.assetSha256);
 const api=await req('/api/world');assert.equal(api.regions.length,110);assert.equal(api.routeAtlas.version,5);assert.equal(Object.keys(api.routeAtlas.sea).length,93);
 const sw=await join('SW'),nl=await join('NL');
 const f=[{token:gb,origin:'edinburgh',destination:'gothenburg'},{token:nl,origin:'amsterdam',destination:'gothenburg'},{token:sw,origin:'stockholm',destination:'koenigsberg'},{token:sw,origin:'helsinki',destination:'stettin'},{token:gb,origin:'dublin',destination:'glasgow'}];
 for(let i=0;i<f.length;i++){f[i].fleet=await build(f[i].token,f[i].origin);await voyage(f[i],i%2===0?webkit:chromium,i%2===0?{width:390,height:844}:{width:844,height:390});}
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);if(activePage)try{await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000})}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server.exitCode===null){const e=once(server,'exit');server.kill('SIGTERM');await e;}});
