/* Isolated mobile map LOD and navigation marks, exact live game entry and screenshots. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-veteran-qa-')),out=process.env.VETERAN_QA_OUT||path.join(dir,'results'),base='http://127.0.0.1:18931',sleep=ms=>new Promise(r=>setTimeout(r,ms)),baseline=process.env.LOD_BASELINE==='1';fs.mkdirSync(out,{recursive:true});let server,browser,page;const results=[];
async function until(fn,timeout=60000){const s=Date.now();while(Date.now()-s<timeout){const v=await fn();if(v)return v;await sleep(130);}throw Error('Timed out');}
async function req(url,body,token){const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();assert.ok(r.ok,JSON.stringify({url,status:r.status,data}));return data;}
const state=t=>req('/api/state',null,t),order=(t,b)=>req('/api/order',b,t),byId=id=>world.regions.find(r=>r.id===id);
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:'18931',DAY_SEC:'86400',REALTIME_SCALE:'1',AI_ENABLED:'0',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}},20000);}
async function stop(){if(!server)return;const p=server;server=null;if(p.exitCode===null){const e=once(p,'exit');p.kill('SIGTERM');await e;}}
async function zoomAt(id,width){const r=byId(id);return zoomPoint(r.x,r.y,width);}
async function zoomPoint(x,y,width){await page.evaluate(({x,y,width})=>{const svg=document.querySelector('#atlas');for(let i=0;i<20&&svg.viewBox.baseVal.width>width;i++){const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:p.x,clientY:p.y,bubbles:true,cancelable:true}));}},{x,y,width});}
async function tapFormation(selector){const point=await page.waitForFunction(sel=>{const g=document.querySelector(sel),n=g?.querySelector('rect[fill="transparent"]');if(!n)return false;const r=n.getBoundingClientRect();for(let y of [.5,.4,.6,.3,.7])for(let x of [.5,.3,.7,.2,.8]){const px=r.left+r.width*x,py=r.top+r.height*y,h=document.elementFromPoint(px,py);if(h?.closest(sel)===g&&!h.closest('[data-commander-hit]'))return{x:px,y:py};}return false;},selector,{timeout:15000}).then(h=>h.jsonValue());await page.touchscreen.tap(point.x,point.y);}
async function tapProvince(id){const point=await page.waitForFunction(id=>{const n=document.querySelector('#territories [data-province="'+id+'"]'),svg=document.querySelector('#atlas');if(!n||!svg)return false;const r=svg.getBoundingClientRect(),v=svg.viewBox.baseVal,m=svg.getScreenCTM(),key=[id,r.x,r.y,r.width,r.height,v.x,v.y,v.width,v.height,m?.a,m?.d,m?.e,m?.f].join(':');if(window.__qaStableProvinceTap?.key!==key){window.__qaStableProvinceTap={key,at:performance.now()};return false;}if(performance.now()-window.__qaStableProvinceTap.at<70)return false;const b=n.getBBox();for(let i=1;i<15;i++)for(let j=1;j<15;j++){const p=new DOMPoint(b.x+b.width*i/15,b.y+b.height*j/15);if(!n.isPointInFill(p))continue;const q=p.matrixTransform(m),x=Math.round(q.x),y=Math.round(q.y);if([[0,0],[-2,0],[2,0],[0,-2],[0,2]].every(([dx,dy])=>document.elementFromPoint(x+dx,y+dy)?.closest('[data-province="'+id+'"]')===n))return{x,y};}return false;},id,{timeout:15000}).then(h=>h.jsonValue());await page.touchscreen.tap(point.x,point.y);}

async function screenshot(name){await page.screenshot({path:path.join(out,name+'.png')});}

async function run(){
 await start();const token=(await req('/api/join',{nation:'GB',name:'Veteran QA'})).token;
 await stop();const save=path.join(dir,'campaign.json'),g=JSON.parse(fs.readFileSync(save));
 const a=Object.values(g.armies).find(a=>a.nation==='GB'&&a.location==='london');assert.ok(a);a.battleExperience=3;
 const ship={id:'veteran_ship',nation:'GB',shipType:'frigate',location:'london',route:[],arriveAt:0,hp:100,battleExperience:6};g.fleets={...(g.fleets||{}),[ship.id]:ship};
 // Keep the visible friendly land stack uniform and foreign reports untouched.
 for(const a of Object.values(g.armies).filter(a=>a.nation==='GB'&&a.location==='london'))a.battleExperience=3;
 fs.writeFileSync(save,JSON.stringify(g));await start();
 const name=process.env.LOD_ENGINE||'webkit',engine=name==='webkit'?webkit:chromium,viewport=name==='webkit'?{width:390,height:844}:{width:844,height:390};browser=await engine.launch({headless:true,...(process.env.VETERAN_CHROMIUM_PATH&&name!=='webkit'?{executablePath:process.env.VETERAN_CHROMIUM_PATH,args:['--no-sandbox']}:{} )});const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});await page.waitForTimeout(500);
 assert.equal(await page.locator('[data-veteran-stripes]').count(),0,'strategic overview has no added stripes');
 const point=()=>page.locator('[data-army="'+a.id+'"]').evaluate(g=>({x:+g.dataset.mapX,y:+g.dataset.mapY}));
 const p=await point();await zoomPoint(p.x,p.y,230);if(await page.locator('.mapLegend[open]').count())await page.locator('.mapLegend summary').tap();
 const marker=page.locator('[data-army="'+a.id+'"] [data-veteran-stripes="2"]');await marker.waitFor({state:'visible'});await tapFormation('[data-army="'+a.id+'"]');
 await page.getByText(/Battle experience: 2 stripes · \+6% combat/).first().waitFor({state:'visible'});await screenshot(name+'-land-veteran');
 await page.getByRole('button',{name:'Dismiss',exact:true}).tap();const fleet=page.locator('[data-fleet="'+ship.id+'"]');await fleet.locator('[data-veteran-stripes="3"]').waitFor({state:'visible'});await tapFormation('[data-fleet="'+ship.id+'"]');await page.getByText(/Battle experience: 3 stripes · \+10% combat/).first().waitFor({state:'visible'});await screenshot(name+'-naval-veteran');
 assert.deepEqual(errors,[]);console.log(JSON.stringify({engine:name,army:a.id,ship:ship.id,out}));
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();await stop();});
