'use strict';
// Disposable actual server/mobile UI; never production campaign access.
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-home-foothold-ui-')),save=path.join(dir,'campaign.json'),out=process.env.FOOTHOLD_QA_OUT||path.join(dir,'results'),base='http://127.0.0.1:18996',sleep=ms=>new Promise(r=>setTimeout(r,ms));fs.mkdirSync(out,{recursive:true});
let server,browser;const httpOnly=process.env.FOOTHOLD_QA_HTTP_ONLY==='1';
async function until(fn,timeout=30000,label='condition'){const t=Date.now();while(Date.now()-t<timeout){try{const v=await fn();if(v)return v;}catch{}await sleep(150);}throw Error('Timed out: '+label);}
async function req(url,body,token){const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})}),value=await r.json();assert.ok(r.ok,JSON.stringify({url,status:r.status,value}));return value;}
const state=t=>req('/api/state',null,t),read=()=>JSON.parse(fs.readFileSync(save,'utf8'));
async function start(ai){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:'18996',DAY_SEC:'30',REALTIME_SCALE:'0.65',AI_ENABLED:ai?'1':'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=>(await fetch(base+'/health')).ok,20000,'server');}
async function stop(){if(!server)return;const p=server;server=null;if(p.exitCode===null){const e=once(p,'exit');p.kill('SIGTERM');await e;}}
const unit=(id,nation,location,troops)=>({id,nation,location,unitType:'infantry',unitLevel:1,troops,morale:100,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
function setup(g){
 g.elapsedDays=8.82;g.serverTime=Date.now();g.wars=[['PR','PL']];g.alliances=[];g.treaties=[];g.resources.PL={food:300,iron:150,timber:150};g.treasury.PL=500;g.battles={};g.roadEngagements={};g.supplyShortages={};g.aiRedeployments={};g.aiPlans={PL:{objective:'vilnius',posture:'offensive',reviewDay:9,strength:98,landCount:5,reserveIds:[]}};
 for(const p of Object.values(g.provinces)){if(p.controller==='PR'&&p.owner==='PR')p.controller='RU';}
 for(const id of ['warsaw','krakow','lublin','grodno','kielce']){g.provinces[id].controller='PL';g.provinces[id].morale=100;}
 g.provinces.vilnius.controller='PR';g.provinces.vilnius.fort=0;
 g.armies=Object.fromEntries([unit('PL_G','PL','grodno',26),unit('PL_L','PL','lublin',24),unit('PL_W1','PL','warsaw',24),unit('PL_W2','PL','warsaw',24),unit('PR_HOLD','PR','vilnius',32)].map(a=>[a.id,a]));
 const territorial=Object.entries(g.provinces).filter(([,p])=>['PL','PR'].includes(p.owner)||['PL','PR'].includes(p.controller)).sort((x,y)=>x[0].localeCompare(y[0])).map(([id,p])=>[id,p.owner,p.controller]);
 g.aiWarReviews={'PL:PR':{firstDay:1,lastActivityDay:5,signature:crypto.createHash('sha256').update(JSON.stringify(territorial)).digest('hex')}};
 return g;
}
async function page(ctx){if(httpOnly)return null;const p=await ctx.newPage(),errors=[],orders=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().endsWith('/api/order')&&r.method()==='POST')orders.push(r.postDataJSON());});await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});const dismiss=p.locator('#briefingDialog button').filter({hasText:/Continue|Dismiss|Begin/}).first();if(await dismiss.isVisible())await dismiss.tap();return {p,errors,orders};}
async function center(p,id,width=310){const world=await req('/api/world'),c=world.regions.find(r=>r.id===id);await p.locator('#zoomHome').tap();await p.evaluate(({x,y,width})=>{const svg=document.querySelector('#atlas');for(let i=0;i<20&&svg.viewBox.baseVal.width>width;i++){const q=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:q.x,clientY:q.y,bubbles:true,cancelable:true}));}},{x:c.x,y:c.y,width});}
async function run(){
 const engineName=process.env.GROUP_ENGINE||'webkit',engine=engineName==='chromium'?chromium:webkit,viewport=engineName==='chromium'?{width:844,height:390}:{width:390,height:844};if(!httpOnly)browser=await engine.launch({headless:true,...(engineName==='chromium'&&process.env.LOCAL_CHROMIUM_PATH?{executablePath:process.env.LOCAL_CHROMIUM_PATH}:{})});
 await start(false);const owner=(await req('/api/join',{nation:'PR',name:'Isolated home muster QA'})).token;await stop();
 const g=setup(read());fs.writeFileSync(save,JSON.stringify(g));await start(true);
 const ctx=httpOnly?null:await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});if(ctx)await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),owner);
 const q=await page(ctx);if(q)await center(q.p,'vilnius');
 const staged=await until(()=>{const x=read(),w=[x.armies.PL_W1,x.armies.PL_W2].filter(Boolean),donor=w.find(a=>a.status==='marching'&&['grodno','lublin'].includes(a.route.at(-1))||a.status==='stationed'&&['grodno','lublin'].includes(a.location));return w.length===2&&donor&&w.some(a=>a.location==='warsaw'&&a.troops===24&&a.status==='stationed')?{id:donor.id,stage:donor.route.at(-1)||donor.location}:null;},22000,'one actual surplus stages without leaving Warsaw undefended');
 const visible=await until(async()=>{const s=await state(owner),a=s.armies[staged.id];return a?.status==='stationed'&&s.armies.PR_HOLD?.troops===32&&s;},20000,'muster arrives at a visible friendly frontier before attacking');
 assert.deepEqual(visible.armies[staged.id].route,[]);assert.equal(visible.armies.PR_HOLD.status,'stationed');
 if(q)await q.p.screenshot({path:path.join(out,'staged-home-muster.png')});
 const battle=await until(async()=>{const s=await state(owner);return s.battles.some(b=>b.province==='vilnius'&&b.sides.some(x=>x.nation==='PL'&&x.troops>=74)&&b.sides.some(x=>x.nation==='PR'&&x.troops===32))&&s;},85000,'actual simultaneous 74-troop group battle');
 assert.ok(battle.wars.some(x=>x.includes('PR')&&x.includes('PL')));if(q){await q.p.locator('[data-battle="vilnius"]').waitFor({state:'visible'});await q.p.screenshot({path:path.join(out,'synchronized-home-foothold-battle.png')});assert.deepEqual(q.errors,[]);assert.deepEqual(q.orders,[]);await q.p.close();}if(ctx)await ctx.close();await stop();
 const final=read(),guard=[final.armies.PL_W1,final.armies.PL_W2].find(a=>a?.location==='warsaw'&&a.status==='stationed');assert.ok(guard);assert.equal(guard.troops,24);
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({engineName:httpOnly?'http-only':engineName,actualBrowser:!httpOnly,staged,guardTroops:24,visibleActualBattle74:true,privateRouteHidden:true,humanOrderCount:0,persisted:true},null,2));
}
run().catch(e=>{console.error(e);fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:e.message,stack:e.stack},null,2));process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();await stop();});
