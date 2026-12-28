/* Isolated fictional campaign checks for source-backed maritime and turnpike atlas expansion. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-dutch-gateway-qa-')),out=process.env.DUTCH_GATEWAY_QA_OUT||path.join(dir,'screenshots');
fs.mkdirSync(out,{recursive:true});
const port=18885,base='http://127.0.0.1:'+port,sleep=ms=>new Promise(r=>setTimeout(r,ms));
let server;const save=path.join(dir,'campaign.json');
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',REALTIME_SCALE:'.5',AI_ENABLED:'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);}
async function stop(){if(!server)return;const p=server;server=null;if(p.exitCode===null){const e=once(p,'exit');p.kill('SIGTERM');await e;}}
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
async function stackedAmsterdam(token){
 const first=await build(token,'amsterdam');await order(token,{action:'build_ship',province:'amsterdam',shipType:'transport'});
 const ships=await until(async()=>{const s=await state(token),x=Object.values(s.fleets).filter(f=>f.location==='amsterdam'&&f.shipType==='transport');return x.length>=2&&x[0].fleetGroup&&x[0].fleetGroup===x[1].fleetGroup?x.slice(0,2):null;},75000);
 await order(token,{action:'fleet_split',fleet:ships[0].id,shipType:'transport',amount:1});
 const after=await until(async()=>{const s=await state(token),A=s.fleets[ships[0].id],B=s.fleets[ships[1].id];return A&&B&&A.detachedAtPort==='amsterdam'&&A.fleetGroup!==B.fleetGroup?[A,B]:null;});
 const c=await open(webkit,token,{width:390,height:844}),p=c.page;await zoomAt(p,458,522.75,70);
 const checks=[];for(const f of after){const g=p.locator('[data-fleet="'+f.id+'"]');await g.waitFor({state:'attached'});const target=await p.waitForFunction(id=>{const g=document.querySelector('[data-fleet="'+id+'"]'),rr=g?.querySelector('rect[fill="transparent"]')?.getBoundingClientRect();if(!g||!rr?.width)return false;const x=+g.dataset.mapX,y=+g.dataset.mapY,water=!document.querySelector('#ground').isPointInFill(new DOMPoint(x,y));for(const [a,b]of [[.5,.5],[.35,.5],[.65,.5],[.5,.35],[.5,.65]]){const q={x:rr.left+rr.width*a,y:rr.top+rr.height*b};if(document.elementFromPoint(q.x,q.y)?.closest('[data-fleet="'+id+'"]'))return {x,y,water,tap:q};}return false;},f.id,{timeout:15000}).then(h=>h.jsonValue());
  assert.ok(target.water&&target.x>=456&&target.x<=480&&target.y>=506&&target.y<=528,'stationary fleet outside historic basin');await p.touchscreen.tap(target.tap.x,target.tap.y);await p.locator('[data-fleet="'+f.id+'"] ellipse[stroke="#ffe6a0"]').waitFor({state:'attached'});checks.push({id:f.id,...target});}
 assert.ok(Math.hypot(checks[0].x-checks[1].x,checks[0].y-checks[1].y)>=2.4,'separated stationary fleet centers');await p.screenshot({path:path.join(out,'amsterdam-separated-fleets.png')});
 const landHit=await p.evaluate(()=>{const node=document.querySelector('#territories [data-province="amsterdam"]'),svg=document.querySelector('#atlas'),m=svg.getScreenCTM(),b=node.getBBox();for(let x=b.x+.5;x<b.x+b.width;x+=.5)for(let y=b.y+.5;y<b.y+b.height;y+=.5){if(!node.isPointInFill(new DOMPoint(x,y)))continue;const p=new DOMPoint(x,y).matrixTransform(m);if(document.elementFromPoint(p.x,p.y)?.closest('[data-province="amsterdam"]'))return {x:p.x,y:p.y};}return null;});assert.ok(landHit,'land remains independently selectable');await p.touchscreen.tap(landHit.x,landHit.y);assert.ok(await p.locator('#territories [data-province="amsterdam"]').evaluate(el=>el.classList.contains('selected')));
 await p.screenshot({path:path.join(out,'amsterdam-land-selected.png')});await close(c);results.push({stationaryAmsterdamFleetSelection:true,detachedShips:checks,landSelected:true});return after[0];
}
async function movingSample(p,id,record,ship,timing,from,to){
 if(!ship?.route?.length)return null;const duration=Math.max(1000,timing.baseMs*Math.max(30,Math.hypot(from.x-to.x,from.y-to.y))/120/(ship.convoySpeed||timing.speeds[ship.shipType]||1));
 return p.evaluate(({id,record,ship,duration})=>{const g=document.querySelector('[data-fleet="'+id+'"]');if(!g)return null;const progress=Math.max(0,Math.min(1,1-(ship.arriveAt-(ship.pausedAt||Date.now()))/duration)),t=ship.location===record.from?progress:1-progress,points=record.points,ds=[0];for(let i=1;i<points.length;i++)ds.push(ds.at(-1)+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));const v=t*ds.at(-1);let i=0;while(i<ds.length-2&&ds[i+1]<v)i++;const f=(v-ds[i])/(ds[i+1]-ds[i]||1),expected={x:points[i].x+(points[i+1].x-points[i].x)*f,y:points[i].y+(points[i+1].y-points[i].y)*f},x=+g.dataset.mapX,y=+g.dataset.mapY;return {x,y,progress,paused:!!ship.pausedAt,water:!document.querySelector('#ground').isPointInFill(new DOMPoint(x,y)),expectedWater:!document.querySelector('#ground').isPointInFill(new DOMPoint(expected.x,expected.y)),distanceFromExpected:Math.hypot(x-expected.x,y-expected.y)};},{id,record,ship,duration});
}
async function voyage(f,engine,viewport,doRestart=false){
 let c=await open(engine,f.token,viewport),p=c.page,k=pair(f.origin,f.destination),r=atlas.sea[k],s=await state(f.token),lanePair=s.seaLanes.find(([a,b])=>pair(a,b)===k);
 assert.ok(lanePair&&r.arcLengthProgress);const lane=p.locator('[data-atlas-sea-key="'+k+'"]');await lane.waitFor({state:'attached'});assert.deepEqual(parse(await lane.getAttribute('points')),orientedSea(r,lanePair[0]));
 const initial=p.locator('[data-fleet="'+f.fleet.id+'"]');await initial.waitFor({state:'attached'});
 const stationary=await initial.evaluate(g=>{const x=+g.dataset.mapX,y=+g.dataset.mapY;return {x,y,water:!document.querySelector('#ground').isPointInFill(new DOMPoint(x,y))};});assert.ok(stationary.water);
 const approach=atlas.portApproaches[f.origin];assert.ok(Math.hypot(stationary.x-approach.x,stationary.y-approach.y)<75);if(f.origin==='amsterdam'){assert.ok(stationary.x>=456&&stationary.x<=480&&stationary.y>=506&&stationary.y<=528,'Amsterdam marker must stay in historic basin');}
 await zoomAt(p,458,522.75,160);
 const beforeOrder=Date.now();await order(f.token,{action:'sail',fleet:f.fleet.id,destination:f.destination});const afterOrder=Date.now();
 const moving=await state(f.token),unit=moving.fleets[f.fleet.id];assert.deepEqual(unit.route,[f.destination]);
 const a=byId.get(f.origin),b=byId.get(f.destination),expectedMs=Math.max(1000,moving.navalTiming.baseMs*Math.max(30,Math.hypot(a.x-b.x,a.y-b.y))/120/(unit.convoySpeed||moving.navalTiming.speeds.transport));const inferredDeparture=unit.arriveAt-expectedMs;
 assert.ok(inferredDeparture>=beforeOrder-1&&inferredDeparture<=afterOrder+1,'unchanged authoritative center-distance ETA');
 const line=p.locator('[data-atlas-fleet-route="'+f.fleet.id+'"]');await line.waitFor({state:'attached'});assert.deepEqual(parse(await line.getAttribute('points')),orientedSea(r,f.origin));await p.screenshot({path:path.join(out,'sailing-'+k.replace(':','-')+'.png')});
 let restart=null;if(doRestart){
  await sleep(700);await order(f.token,{action:'pause_movement',fleet:f.fleet.id});const ss=await state(f.token),old=ss.fleets[f.fleet.id];assert.ok(old.pausedAt&&old.route.length);const before=await until(async()=>{const q=await movingSample(p,f.fleet.id,r,old,ss.navalTiming,a,b);return q?.paused&&q.distanceFromExpected<.15?q:null;});assert.ok(before.water&&before.expectedWater);
  await p.screenshot({path:path.join(out,'paused-before-restart.png')});await close(c);await stop();await start();
  const restored=(await state(f.token)).fleets[f.fleet.id];assert.deepEqual(restored.route,old.route);assert.equal(restored.pausedAt,old.pausedAt);assert.equal(restored.arriveAt,old.arriveAt);
  c=await open(engine,f.token,viewport);p=c.page;await zoomAt(p,458,522.75,160);const after=await until(async()=>{const q=await movingSample(p,f.fleet.id,r,restored,ss.navalTiming,a,b);return q?.paused&&q.distanceFromExpected<.15?q:null;});assert.ok(after.water&&after.expectedWater);assert.ok(Math.hypot(after.x-before.x,after.y-before.y)<.15,'paused exact trajectory after restart');await p.screenshot({path:path.join(out,'paused-after-restart.png')});
  await order(f.token,{action:'resume_movement',fleet:f.fleet.id});const resumed=(await state(f.token)).fleets[f.fleet.id];assert.ok(!resumed.pausedAt);assert.ok(resumed.arriveAt>=old.arriveAt);restart={pausedSaved:true,routeSame:true,arrivalSameWhilePaused:true,pausePositionSame:true,resumed:true};
 }
 const samples=[];let arrived=null;const start=Date.now();while(Date.now()-start<75000){const snap=await state(f.token),ship=snap.fleets[f.fleet.id];if(ship&&ship.location===f.destination&&!ship.route.length){arrived=ship;break;}const q=await movingSample(p,f.fleet.id,r,ship,snap.navalTiming,a,b);if(q)samples.push(q);await sleep(120);}
 assert.ok(arrived,'actual voyage arrival '+k);assert.ok(samples.length>=5,'actual trajectory samples '+k);assert.ok(samples.every(q=>q.water&&q.expectedWater&&q.distanceFromExpected<3.5),'moving fleet geometry disagreement or land '+k);assert.ok(samples.some(q=>q.progress<.4)&&samples.some(q=>q.progress>.65),'both voyage sides sampled '+k);
 await p.screenshot({path:path.join(out,'arrival-'+k.replace(':','-')+'.png')});await close(c);results.push({voyage:k,actualArrival:arrived.location,etaMs:expectedMs,stationary,waterSamples:samples,arcLengthProgress:true,restart});console.log(JSON.stringify({voyage:k,arrived:arrived.location,samples:samples.length,maxError:Math.max(...samples.map(q=>q.distanceFromExpected)),restart}));
}
async function visual(token,engine,viewport,label){
 const c=await open(engine,token,viewport),p=c.page;for(const [id,x,y]of [['netherlands',460,525],['zuiderzee',466,516],['rotterdam',444,535],['marsdiep',453,509]]){await p.locator('#zoomHome').tap();await zoomAt(p,x,y,145);await p.screenshot({path:path.join(out,label+'-'+id+'-regional.png')});await zoomAt(p,x,y,70);await p.screenshot({path:path.join(out,label+'-'+id+'-close.png')});}await close(c);
}
async function run(){
 await start();const api=await req('/api/world');assert.equal(api.regions.length,95);const group=process.env.DUTCH_GATEWAY_GROUP||'west';
 if(group==='visual'){const nl=await join('NL');await visual(nl,webkit,{width:390,height:844},'mobile');await visual(nl,chromium,{width:844,height:390},'landscape');return;}
 assert.equal(Object.keys(api.routeAtlas.sea).length,62);const groups={west:[['NL','amsterdam','london'],['NL','rotterdam','amsterdam'],['SW','gothenburg','amsterdam']],east:[['FR','bordeaux','amsterdam'],['PT','lisbon','amsterdam'],['PR','koenigsberg','amsterdam']],restart:[['NL','amsterdam','copenhagen']]};const entries=groups[group];assert.ok(entries);const tokens={};for(const [n]of entries)if(!tokens[n])tokens[n]=await join(n);
 for(let i=0;i<entries.length;i++){const [n,origin,destination]=entries[i],token=tokens[n],fleet=group==='restart'?await stackedAmsterdam(token):await build(token,origin);await voyage({token,origin,destination,fleet},i%2===0?webkit:chromium,i%2===0?{width:390,height:844}:{width:844,height:390},group==='restart');}
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);if(activePage)try{await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000})}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();await stop();});
