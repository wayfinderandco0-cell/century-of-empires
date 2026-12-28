/* Isolated fictional campaign checks for source-backed maritime and turnpike atlas expansion. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-route-expansion-qa-')),out=process.env.SEA_WAVE06_QA_OUT||path.join(dir,'screenshots');
fs.mkdirSync(out,{recursive:true});
const port=18872,base='http://127.0.0.1:'+port,sleep=ms=>new Promise(r=>setTimeout(r,ms));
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
 assert.ok(r.points.length>=14); const initial=p.locator('[data-fleet="'+f.fleet.id+'"]');await initial.waitFor({state:'attached'});
 const stationary=await initial.evaluate(g=>{const x=+g.dataset.mapX,y=+g.dataset.mapY;return {x,y,water:!document.querySelector('#ground').isPointInFill(new DOMPoint(x,y))};});assert.ok(stationary.water,'stationary fleet center on land');
 const approach=atlas.portApproaches[f.origin];assert.ok(Math.hypot(stationary.x-approach.x,stationary.y-approach.y)<75,'stationary fleet too far from geographic approach');
 await zoomAt(p,(r.points[0].x+r.points.at(-1).x)/2,(r.points[0].y+r.points.at(-1).y)/2,220);
 const beforeOrder=Date.now();await order(f.token,{action:'sail',fleet:f.fleet.id,destination:f.destination});const afterOrder=Date.now();
 const moving=await state(f.token),unit=moving.fleets[f.fleet.id];
 assert.deepEqual(unit.route,[f.destination],'new strategic sea lane must select direct route');
 const a=byId.get(f.origin),b=byId.get(f.destination),expectedMs=Math.max(1000,moving.navalTiming.baseMs*Math.max(30,Math.hypot(a.x-b.x,a.y-b.y))/120/(unit.convoySpeed||moving.navalTiming.speeds.transport));
 const inferredDeparture=unit.arriveAt-expectedMs;assert.ok(inferredDeparture>=beforeOrder-1&&inferredDeparture<=afterOrder+1,JSON.stringify({message:'unchanged center-distance travel ETA',beforeOrder,afterOrder,inferredDeparture,arriveAt:unit.arriveAt,expectedMs}));
 const line=p.locator('[data-atlas-fleet-route="'+f.fleet.id+'"]');await line.waitFor({state:'attached'});assert.deepEqual(parse(await line.getAttribute('points')),orientedSea(r,f.origin));
 const samples=[];for(let i=0;i<5;i++){const sample=await p.evaluate(id=>{const g=document.querySelector('[data-fleet="'+id+'"]');if(!g)return null;const x=+g.dataset.mapX,y=+g.dataset.mapY;return {x,y,water:!document.querySelector('#ground').isPointInFill(new DOMPoint(x,y))};},f.fleet.id);if(sample)samples.push(sample);await sleep(170);}
 assert.ok(samples.length>=3);assert.ok(samples.every(s=>s.water),'moving fleet entered land '+k);await p.screenshot({path:path.join(out,'voyage-'+k.replace(':','-')+'.png')});
 const arrived=await until(async()=>{const ship=(await state(f.token)).fleets[f.fleet.id];return ship&&ship.location===f.destination&&!ship.route.length?ship:null;});assert.equal(arrived.location,f.destination);
 results.push({voyage:k,points:r.points.length,actualArrival:arrived.location,waterSamples:samples,etaMs:expectedMs,stationary});console.log(JSON.stringify(results.at(-1)));await close(c);
}
async function visual(token,engine,viewport,label){
 const c=await open(engine,token,viewport),p=c.page;
 await p.locator('#zoomHome').tap(); await p.evaluate(()=>{const svg=document.querySelector('#atlas'),b=svg.getBoundingClientRect();for(let i=0;i<20;i++)svg.dispatchEvent(new WheelEvent('wheel',{deltaY:120,clientX:b.x+b.width/2,clientY:b.y+b.height/2,bubbles:true,cancelable:true}));});
 await p.screenshot({path:path.join(out,label+'-continent.png')});
 for(const [id,x,y] of [['dublin',170,498],['palermo',682,815],['barcelona',350,760],['edinburgh',270,428]]){
  await p.locator('#zoomHome').tap();await zoomAt(p,x,y,160);
  if(!process.env.BASELINE_ONLY){const removedAfrica=new Set([3,5,7,8,15,16]),arcs=require('../data/coast-wave-1780.json').arcs.map((a,i)=>({...a,i})).filter(a=>a.id===id);const actual=await p.evaluate(id=>({r:document.querySelector('#territories [data-province="'+id+'"]').getAttribute('d'),l:document.querySelector('#ground').getAttribute('d')}),id);assert.ok(arcs.every(a=>actual.l.includes(a.new)&&(removedAfrica.has(a.i)?!actual.r.includes(a.new):actual.r.includes(a.new))),'coast geometry or explicit regency fragment correction missing '+id);}
  await p.screenshot({path:path.join(out,label+'-'+id+'-region.png')});
  await zoomAt(p,x,y,80);await p.screenshot({path:path.join(out,label+'-'+id+'-close.png')});
 }
 await close(c);
}
async function run(){
 await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);
 const group=process.env.SEA_WAVE06_GROUP||'atlantic',api=await req('/api/world');assert.equal(api.regions.length,process.env.BASELINE_ONLY?95:102);assert.equal(api.routeAtlas.version,5);assert.equal(Object.keys(api.routeAtlas.land).length,process.env.BASELINE_ONLY?3:5);
 if(group==='visual'){let gb=await join('GB');await visual(gb,webkit,{width:390,height:844},'mobile');await visual(gb,chromium,{width:844,height:390},'landscape');return;}
 assert.equal(Object.keys(api.routeAtlas.sea).length,75);
 const groups={
 atlantic:[['GB','glasgow','plymouth'],['GB','dublin','lisbon'],['PT','porto','plymouth'],['FR','bordeaux','amsterdam']],
 northsea:[['PT','lisbon','amsterdam'],['FR','rouen','rotterdam'],['GB','edinburgh','rotterdam'],['FR','nantes','bordeaux']],
 baltic:[['NL','amsterdam','koenigsberg'],['RU','st_petersburg','koenigsberg'],['SW','stockholm','gothenburg']],
 mediterranean:[['IT','palermo','salonika'],['ES','valencia','palermo'],['FR','marseille','valencia'],['OT','izmir','naples'],['IT','venice','salonika']]
 };
 const entries=groups[group];assert.ok(entries);const tokens={};for(const [n] of entries)if(!tokens[n])tokens[n]=await join(n);
 for(let i=0;i<entries.length;i++){const [n,origin,destination]=entries[i],token=tokens[n],fleet=await build(token,origin);await voyage({token,origin,destination,fleet},i%2===0?webkit:chromium,i%2===0?{width:390,height:844}:{width:844,height:390});}
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);if(activePage)try{await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000})}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server.exitCode===null){const e=once(server,'exit');server.kill('SIGTERM');await e;}});
