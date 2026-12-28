/* Isolated fictional campaign checks for source-backed maritime and turnpike atlas expansion. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-route-expansion-qa-')),out=process.env.ROUTE_EXPANSION_QA_OUT||path.join(dir,'screenshots');
fs.mkdirSync(out,{recursive:true});
const port=18831,base='http://127.0.0.1:'+port,sleep=ms=>new Promise(r=>setTimeout(r,ms));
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
async function tapArmy(page,id){const node=page.locator('[data-army="'+id+'"]');await node.waitFor({state:'attached'});const point=await node.evaluate(g=>{const r=g.querySelector('rect[fill="transparent"]').getBoundingClientRect();for(const [fx,fy] of [[.5,.5],[.3,.45],[.7,.45],[.4,.55],[.6,.55]]){const x=r.left+r.width*fx,y=r.top+r.height*fy;if(document.elementFromPoint(x,y)?.closest('[data-army]')===g)return {x,y}}return null;});assert.ok(point,'actual army target');await page.touchscreen.tap(point.x,point.y);}
async function tapProvince(page,id){const point=await page.evaluate(id=>{const n=document.querySelector('#territories [data-province="'+id+'"]'),s=document.querySelector('#atlas'),m=s.getScreenCTM(),b=n.getBBox(),out=[];for(let x=b.x+.5;x<b.x+b.width;x+=1)for(let y=b.y+.5;y<b.y+b.height;y+=1){if(!n.isPointInFill(new DOMPoint(x,y)))continue;const p=new DOMPoint(x,y).matrixTransform(m);if([[0,0],[3,0],[-3,0],[0,3],[0,-3]].every(([dx,dy])=>document.elementFromPoint(p.x+dx,p.y+dy)?.closest('[data-province="'+id+'"]')))out.push({x:p.x,y:p.y,d:Math.hypot(x-b.x-b.width/2,y-b.y-b.height/2)});}return out.sort((a,b)=>a.d-b.d)[0]||null;},id);assert.ok(point,'actual province target '+id);await page.touchscreen.tap(point.x,point.y);}
async function march(token,nation,from,to){
 const c=await open(webkit,token,{width:390,height:844}),p=c.page,k=pair(from,to),r=atlas.land[k],a=byId.get(from),b=byId.get(to);await zoomAt(p,(a.x+b.x)/2,(a.y+b.y)/2,115);
 const army=nation+'_1';await tapArmy(p,army);await tapProvince(p,to);const preview=p.locator('#landRoads polyline[stroke="#83d3b2"]').first();await preview.waitFor({state:'attached'});
 const via=r.from===from?r.waypoints:r.waypoints.slice().reverse(),expected=[a,...via,b].map(q=>[q.x,q.y]);assert.deepEqual(parse(await preview.getAttribute('points')),expected);assert.equal(await p.locator('[data-route-direction]').count(),1);assert.equal(await p.locator('[data-route-direction="'+from+':'+to+'"]').count(),1);assert.equal(await p.locator('[data-route-stop="'+to+'"]').count(),1);
 const ids=atlas.landmarks.filter(z=>z.routeKey===k).map(z=>z.id);
 for(const id of ids){const n=p.locator('[data-atlas-landmark="'+id+'"]');await n.waitFor({state:'attached'});assert.equal(await n.evaluate(e=>getComputedStyle(e).pointerEvents),'none');}
 await zoomAt(p,(a.x+b.x)/2,(a.y+b.y)/2,48);
 const placement=await p.evaluate(ids=>{const rect=n=>{const r=n.getBoundingClientRect();return r.width&&r.height?{left:r.left,right:r.right,top:r.top,bottom:r.bottom}:null;},overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top,view=document.querySelector('#atlas').getBoundingClientRect(),records=ids.map(id=>{const g=document.querySelector('[data-atlas-landmark="'+id+'"]'),label=g.querySelector('text'),dot=g.querySelector('circle');return {id,dot:rect(dot),label:label.style.display!=='none'?rect(label):null,interactive:getComputedStyle(g).pointerEvents!=='none'}}),others=[...document.querySelectorAll('.provinceLabel,[data-army],[data-fleet],[data-atlas-landmark] circle')].map(rect).filter(Boolean),visible=records.filter(r=>r.label);return {records,viewport:{left:view.left,right:view.right,top:view.top,bottom:view.bottom},collisions:visible.flatMap((r,i)=>[...visible.slice(i+1).filter(s=>overlaps(r.label,s.label)).map(s=>[r.id,s.id]),...others.filter(o=>overlaps(r.label,o)).map(()=>[r.id,'priority'])])};},ids);
 assert.ok(placement.records.every(r=>r.dot&&!r.interactive),'all town dots remain noninteractive');assert.ok(placement.records.some(r=>r.label),'optional route context remains visible');assert.equal(placement.collisions.length,0,JSON.stringify(placement.collisions));console.log('LABEL_PLACEMENT '+JSON.stringify({road:k,...placement}));
 await p.screenshot({path:path.join(out,'road-'+k.replace(':','-')+'.png')});
 await order(token,{action:'march',army,destination:to});const end=await until(async()=>{const s=await state(token),u=s.armies[army];return u.location===to&&u.status==='stationed'?u:null;});
 assert.equal(end.location,to);results.push({march:k,points:expected.length,actualArrival:end.location,landmarks:ids});console.log(JSON.stringify(results.at(-1)));await close(c);
}
async function run(){
 await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);
 const api=await req('/api/world');assert.equal(api.regions.length,102);assert.equal(api.routeAtlas.version,5);assert.equal(Object.keys(api.routeAtlas.sea).length,75);assert.equal(Object.keys(api.routeAtlas.land).length,5);
 const gb=await join('GB'),sw=await join('SW'),fr=await join('FR'),pt=await join('PT');
 const f=[{token:gb,origin:'london',destination:'amsterdam'},{token:sw,origin:'stockholm',destination:'copenhagen'},{token:fr,origin:'marseille',destination:'naples'},{token:pt,origin:'lisbon',destination:'seville'}];
 await Promise.all(f.map(async x=>{x.fleet=await build(x.token,x.origin);}));
 for(let i=0;i<f.length;i++)await voyage(f[i],i<2?webkit:chromium,i%2===0?{width:390,height:844}:{width:844,height:390});
 await march(gb,'GB','london','oxford');await march(fr,'FR','paris','orleans');
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);if(activePage)try{await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000})}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server.exitCode===null){const e=once(server,'exit');server.kill('SIGTERM');await e;}});
