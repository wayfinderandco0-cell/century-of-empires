/* Isolated fictional campaign checks for source-backed maritime and turnpike atlas expansion. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-route-expansion-qa-')),out=process.env.TERRAIN_ROUTE_QA_OUT||path.join(dir,'screenshots');
fs.mkdirSync(out,{recursive:true});
const port=18894,base='http://127.0.0.1:'+port,sleep=ms=>new Promise(r=>setTimeout(r,ms));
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
const inferred=require('../data/terrain-land-routes-1780.json').records;
async function tapArmy(page,id){
 // Marker DOM is recreated on live state refresh; wait for a connected actual touch rectangle,
 // not a transient group bounding box including decorative flag/cartouche/shadow.
 const point=await page.waitForFunction(armyId=>{const g=document.querySelector('[data-army="'+armyId+'"]'),hitRect=g?.querySelector('rect[fill="transparent"]');const r=hitRect?.getBoundingClientRect();if(!g?.isConnected||!r?.width||!r?.height)return false;for(const [fx,fy] of [[.5,.58],[.4,.52],[.6,.52],[.3,.58],[.7,.58],[.5,.72],[.25,.70],[.75,.70]]){const x=r.left+r.width*fx,y=r.top+r.height*fy;const samples=[[0,0],[-2,0],[2,0],[0,-2],[0,2]];if(samples.every(([dx,dy])=>{const e=document.elementFromPoint(x+dx,y+dy);return e?.closest('[data-army]')===g&&!e.closest('[data-commander-hit]');}))return {x,y};}return false;},id,{timeout:10000,polling:'raf'}).then(h=>h.jsonValue());
 assert.ok(point,'could not find army tap target '+id);await page.touchscreen.tap(point.x,point.y);
}

async function tapProvince(page,id){const point=await page.evaluate(id=>{const n=document.querySelector('#territories [data-province="'+id+'"]'),s=document.querySelector('#atlas'),m=s.getScreenCTM(),b=n.getBBox(),out=[];for(let x=b.x+.5;x<b.x+b.width;x+=1)for(let y=b.y+.5;y<b.y+b.height;y+=1){if(!n.isPointInFill(new DOMPoint(x,y)))continue;const p=new DOMPoint(x,y).matrixTransform(m);if([[0,0],[3,0],[-3,0],[0,3],[0,-3]].every(([dx,dy])=>document.elementFromPoint(p.x+dx,p.y+dy)?.closest('[data-province="'+id+'"]')))out.push({x:p.x,y:p.y,d:Math.hypot(x-b.x-b.width/2,y-b.y-b.height/2)});}return out.sort((a,b)=>a.d-b.d)[0]||null;},id);assert.ok(point,'actual province target '+id);await page.touchscreen.tap(point.x,point.y);}

async function march(token,nation,from,to,engine,viewport){
 const c=await open(engine,token,viewport),p=c.page,k=pair(from,to),r=inferred[k],a=byId.get(from),b=byId.get(to),army=nation+'_1';
 assert.ok(r&&r.waypoints.length>0,'terrain inferred route expected '+k);
 // At a close source zoom, tap the intended actual formation. Recenter to destination, then actual province touch.
 await zoomAt(p,a.x,a.y,100);await tapArmy(p,army);
 await p.locator('#zoomHome').tap();await zoomAt(p,b.x,b.y,100);await tapProvince(p,to);
 const preview=p.locator('#landRoads polyline[stroke="#83d3b2"]').first();await preview.waitFor({state:'attached'});
 const via=r.from===from?r.waypoints:r.waypoints.slice().reverse(),expected=[a,...via,b].map(q=>[q.x,q.y]);assert.deepEqual(parse(await preview.getAttribute('points')),expected);
 await p.locator('#zoomHome').tap();await zoomAt(p,(a.x+b.x)/2,(a.y+b.y)/2,Math.max(110,Math.hypot(b.x-a.x,b.y-a.y)*1.8));
 await p.screenshot({path:path.join(out,'preview-'+k.replace(':','-')+'.png')});
 await order(token,{action:'march',army,destination:to});
 const moving=await state(token),u=moving.armies[army];assert.deepEqual(u.route,[to]);assert.ok(u.arriveAt>Date.now());
 const samples=[];for(let i=0;i<6;i++){const point=await p.evaluate(({id,from,to})=>{const g=document.querySelector('[data-army="'+id+'"]');if(!g?.isConnected)return null;const x=+g.dataset.mapX,y=+g.dataset.mapY,p=new DOMPoint(x,y),land=document.querySelector('#ground'),A=document.querySelector('[data-province="'+from+'"]'),B=document.querySelector('[data-province="'+to+'"]');return {x,y,land:land.isPointInFill(p),withinPair:A.isPointInFill(p)||B.isPointInFill(p)};},{id:army,from,to});if(point)samples.push(point);await sleep(150);}
 assert.ok(samples.length>=3);assert.ok(samples.every(p=>p.land&&p.withinPair),JSON.stringify({k,samples}));
 await p.screenshot({path:path.join(out,'moving-'+k.replace(':','-')+'.png')});const end=await until(async()=>{const s=await state(token),u=s.armies[army];return u.location===to&&u.status==='stationed'?u:null;});
 assert.equal(end.location,to);results.push({march:k,points:expected.length,actualArrival:end.location,samples});console.log(JSON.stringify(results.at(-1)));await close(c);
}
async function run(){
 await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);
 const api=await req('/api/world');assert.equal(Object.keys(api.routeAtlas.terrainLand).length,158);
 const sw=await join('SW'),pr=await join('PR'),nl=await join('NL');
 await order(sw,{action:'march',army:'SW_1',destination:'falun'});await until(async()=>{const u=(await state(sw)).armies.SW_1;return u.location==='falun'&&u.status==='stationed'?u:null;});await march(sw,'SW','falun','gothenburg',webkit,{width:390,height:844});
 await march(pr,'PR','berlin','potsdam',chromium,{width:844,height:390});
 await march(nl,'NL','amsterdam','utrecht',webkit,{width:390,height:844});
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);if(activePage)try{await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000})}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server.exitCode===null){const e=once(server,'exit');server.kill('SIGTERM');await e;}});
