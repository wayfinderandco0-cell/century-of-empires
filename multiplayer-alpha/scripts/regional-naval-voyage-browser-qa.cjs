/* Actual regional and formerly deferred 1780 naval paths plus Bristol coastal alternative. Isolated campaign only. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),proof=require('../data/atlantic-access-1780-source.json'),regional=require('../data/regional-naval-access-1780-source.json'),deferred=require('../data/deferred-naval-mapping-1780-source.json'),combined=require('../data/combined-naval-atlas-1780-source.json'),root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-regional-naval-qa-')),out=process.env.REGIONAL_NAVAL_VOYAGE_QA_OUT||path.join(dir,'screenshots');
fs.mkdirSync(out,{recursive:true});
const port=18922,base='http://127.0.0.1:'+port,sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',REALTIME_SCALE:['bristolplymouth','abo'].includes(process.env.REGIONAL_NAVAL_VOYAGE_GROUP||'bristoldublin')?'.75':'.35',AI_ENABLED:'0',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
let browser,activePage;const results=[];
async function until(fn,timeout=75000){const start=Date.now();while(Date.now()-start<timeout){const r=await fn();if(r)return r;await sleep(180);}throw Error('Timed out in route expansion QA');}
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
 const exact=regional.validation[k]?.points||deferred.validation.newRoutes[k]?.points||(k==='bristol:plymouth'?106:null);assert.equal(r.points.length,exact);assert.ok(r.points.length>=13);assert.equal(r.arcLengthProgress,true);assert.equal(r.validFromYear,1780); const initial=p.locator('[data-fleet="'+f.fleet.id+'"]');await initial.waitFor({state:'attached'});
 const stationary=await initial.evaluate(g=>{const x=+g.dataset.mapX,y=+g.dataset.mapY;return {x,y,water:!document.querySelector('#ground').isPointInFill(new DOMPoint(x,y))};});assert.ok(stationary.water,'stationary fleet center on land');
 const approach=atlas.portApproaches[f.origin];assert.ok(Math.hypot(stationary.x-approach.x,stationary.y-approach.y)<75,'stationary fleet too far from geographic approach');

 await zoomAt(p,(r.points[0].x+r.points.at(-1).x)/2,(r.points[0].y+r.points.at(-1).y)/2,220);
 const beforeOrder=Date.now();await order(f.token,{action:'sail',fleet:f.fleet.id,destination:f.destination});const afterOrder=Date.now();
 const moving=await state(f.token),unit=moving.fleets[f.fleet.id];
 assert.deepEqual(unit.route,[f.destination],'new strategic sea lane must select direct route');
 const a=byId.get(f.origin),b=byId.get(f.destination),expectedMs=Math.max(1000,moving.navalTiming.baseMs*Math.max(30,Math.hypot(a.x-b.x,a.y-b.y))/120/(unit.convoySpeed||moving.navalTiming.speeds.transport));
 const inferredDeparture=unit.arriveAt-expectedMs;assert.ok(inferredDeparture>=beforeOrder-1&&inferredDeparture<=afterOrder+1,JSON.stringify({message:'unchanged center-distance travel ETA',beforeOrder,afterOrder,inferredDeparture,arriveAt:unit.arriveAt,expectedMs}));
 const line=p.locator('[data-atlas-fleet-route="'+f.fleet.id+'"]');const routeCheck=(async()=>{await line.waitFor({state:'attached'});assert.deepEqual(parse(await line.getAttribute('points')),orientedSea(r,f.origin));})();
 const samples=[];let arrived=null,motionShot=false;const start=Date.now();while(Date.now()-start<Math.max(75000,expectedMs+10000)){const snap=await state(f.token),ship=snap.fleets[f.fleet.id];if(ship&&ship.location===f.destination&&!ship.route.length){arrived=ship;break;}const sample=await p.evaluate(id=>{const g=document.querySelector('[data-fleet="'+id+'"]');if(!g)return null;const x=+g.dataset.mapX,y=+g.dataset.mapY;return {x,y,water:!document.querySelector('#ground').isPointInFill(new DOMPoint(x,y))};},f.fleet.id);if(sample){samples.push(sample);const distinct=new Set(samples.map(q=>q.x.toFixed(3)+':'+q.y.toFixed(3)));if(distinct.size>=2&&!motionShot&&expectedMs>3000){motionShot=true;await p.screenshot({path:path.join(out,'moving-'+k.replace(':','-')+'.png')});}}await sleep(90);}await routeCheck;assert.ok(arrived,'actual arrival '+k);assert.ok(samples.length>=3);assert.ok(new Set(samples.map(q=>q.x.toFixed(3)+':'+q.y.toFixed(3))).size>=2,'actual distinct moving fleet positions '+k);assert.ok(samples.every(s=>s.water),'moving fleet entered land '+k);if(f.origin==='bristol')assert.equal(atlas.portApproaches.bristol.x,267);await p.screenshot({path:path.join(out,'voyage-'+k.replace(':','-')+'.png')});
 results.push({voyage:k,points:r.points.length,actualArrival:arrived.location,waterSamples:samples,etaMs:expectedMs,stationary});console.log(JSON.stringify(results.at(-1)));await close(c);
}
async function run(){
 await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);
 const api=await req('/api/world');assert.equal(api.regions.length,122);assert.equal(api.routeAtlas.viewport.x,-305);assert.equal(Object.keys(api.routeAtlas.sea).length,124);
 const group=process.env.REGIONAL_NAVAL_VOYAGE_GROUP||'bristoldublin',groups={abo:['SW','abo','helsinki'],ragusa:['IT','naples','ragusa'],sinop:['OT','constantinople','sinop'],bristoldublin:['GB','bristol','dublin'],barcelona:['ES','barcelona','lisbon'],seville:['ES','seville','valencia'],venice:['IT','naples','venice'],bristolplymouth:['GB','bristol','plymouth']};const e=groups[group];assert.ok(e);const [nation,origin,destination]=e,token=await join(nation),fleet=await build(token,origin);const landscape=['ragusa','bristoldublin','seville','bristolplymouth'].includes(group);await voyage({token,origin,destination,fleet},landscape?chromium:webkit,landscape?{width:844,height:390}:{width:390,height:844});
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);if(activePage)try{await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000})}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server.exitCode===null){const e=once(server,'exit');server.kill('SIGTERM');await e;}});
