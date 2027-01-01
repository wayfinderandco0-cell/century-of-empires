/* Real touch test for shared map waypoints in all three group order dispatch paths. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),world=require('../data/world.json'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-map-group-qa-')),save=path.join(dir,'campaign.json'),out=process.env.GROUP_WAYPOINT_QA_OUT||path.join(dir,'results'),base='http://127.0.0.1:18998',sleep=ms=>new Promise(r=>setTimeout(r,ms));fs.mkdirSync(out,{recursive:true});
let server,browser;
async function until(fn,timeout=30000){const t=Date.now();while(Date.now()-t<timeout){try{const v=await fn();if(v)return v;}catch{}await sleep(150);}throw Error('Timed out');}
async function req(url,body,token){const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})}),value=await r.json();assert.ok(r.ok,JSON.stringify({url,status:r.status,value}));return value;}
const state=t=>req('/api/state',null,t),point=id=>world.regions.find(r=>r.id===id);
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:'18998',DAY_SEC:'86400',REALTIME_SCALE:'2',AI_ENABLED:'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=>(await fetch(base+'/health')).ok,20000);}
async function stop(){if(!server)return;const p=server;server=null;if(p.exitCode===null){const e=once(p,'exit');p.kill('SIGTERM');await e;}}
async function open(p){await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});const dismiss=p.locator('#briefingDialog button').filter({hasText:/Continue|Dismiss|Begin/}).first();if(await dismiss.isVisible())await dismiss.tap();}
async function center(p,id,width=145){const c=point(id);await p.locator('#zoomHome').tap();await p.evaluate(({x,y,width})=>{const svg=document.querySelector('#atlas');for(let i=0;i<20&&svg.viewBox.baseVal.width>width;i++){const q=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:q.x,clientY:q.y,bubbles:true,cancelable:true}));}},{x:c.x,y:c.y,width});}
async function tap(p,sel){const pt=await p.waitForFunction(sel=>{const g=document.querySelector(sel),n=g?.querySelector('rect[fill="transparent"]');if(!n)return false;const r=n.getBoundingClientRect();for(const y of [.5,.4,.6,.3,.7])for(const x of [.5,.3,.7,.2,.8]){const px=r.left+r.width*x,py=r.top+r.height*y,h=document.elementFromPoint(px,py);if(h?.closest(sel)===g&&!h.closest('[data-commander-hit]'))return{x:px,y:py};}return false;},sel,{timeout:20000}).then(h=>h.jsonValue());await p.touchscreen.tap(pt.x,pt.y);}
async function tapProvince(page,id){const point=await page.waitForFunction(id=>{const n=document.querySelector('#territories [data-province="'+id+'"]'),svg=document.querySelector('#atlas');if(!n||!svg)return false;const r=svg.getBoundingClientRect(),v=svg.viewBox.baseVal,m=svg.getScreenCTM(),key=[id,r.x,r.y,r.width,r.height,v.x,v.y,v.width,v.height,m?.a,m?.d,m?.e,m?.f].join(':');if(window.__qaStableProvinceTap?.key!==key){window.__qaStableProvinceTap={key,at:performance.now()};return false;}if(performance.now()-window.__qaStableProvinceTap.at<70)return false;const b=n.getBBox();for(let i=1;i<15;i++)for(let j=1;j<15;j++){const p=new DOMPoint(b.x+b.width*i/15,b.y+b.height*j/15);if(!n.isPointInFill(p))continue;const q=p.matrixTransform(m),x=Math.round(q.x),y=Math.round(q.y);if([[0,0],[-2,0],[2,0],[0,-2],[0,2]].every(([dx,dy])=>document.elementFromPoint(x+dx,y+dy)?.closest('[data-province="'+id+'"]')===n))return{x,y};}return false;},id,{timeout:15000}).then(h=>h.jsonValue());await page.touchscreen.tap(point.x,point.y);}

async function run(){
 await start();const owner=(await req('/api/join',{nation:'PR',name:'Isolated group waypoint owner'})).token;await stop();
 const g=JSON.parse(fs.readFileSync(save,'utf8'));g.wars=[];g.alliances=[];g.treaties=[];
 for(const [id,a] of Object.entries(g.armies))if(['PR','AT'].includes(a.nation))delete g.armies[id];
 const u=(id,location,unitType,troops,groupId)=>({id,nation:'PR',location,unitType,unitLevel:1,troops,morale:100,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null,...(groupId?{groupId,combinedArmy:true}:{})});
 for(const a of [u('PR_WP_A','halle','infantry',16,'fixture_group'),u('PR_WP_B','halle','artillery',6,'fixture_group'),u('PR_WP_SINGLE','munster','cavalry',9),u('PR_WP_EAST','breslau','infantry',15),u('PR_WP_WEST','frankfurt_oder','cavalry',10)])g.armies[a.id]=a;
 fs.writeFileSync(save,JSON.stringify(g));await start();
 const engineName=process.env.GROUP_ENGINE||'webkit',engine=engineName==='chromium'?chromium:webkit,viewport=engineName==='chromium'?{width:844,height:390}:{width:390,height:844};browser=await engine.launch({headless:true});
 const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),owner);
 const p=await ctx.newPage(),orders=[],errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.url().endsWith('/api/order')&&r.method()==='POST')orders.push(r.postDataJSON());});
 const btn=name=>p.locator('#commandDeck').getByRole('button',{name,exact:true});
 const choose=async id=>{await center(p,id,155);await tapProvince(p,id);};
 const begin=async (site,marker)=>{await center(p,site,155);await tap(p,marker);await btn('Add Army').tap();await p.getByText(/army selected|armies selected/).waitFor();};
 const extend=async(id)=>{const b=btn('Add Target');await b.waitFor();const bounds=await b.boundingBox();assert.ok(bounds.width>=44&&bounds.height>=44);await b.tap();await p.getByText(/Tap next territory/).waitFor();await choose(id);await p.getByText(/Via:/).waitFor();};
 const confirmRoute=(order,action,ids,via,target)=>{assert.equal(order.action,action);assert.deepEqual(order.waypoints,via);assert.equal(order.destination,target);if(action==='march_group')assert.deepEqual([...order.armies].sort(),[...ids].sort());else assert.equal(order.army,ids[0]);};
 try{
 await open(p);
 // Co-located mixed army: atomic group command; cancel append and remove a stop without sending anything.
 await begin('halle','[data-army-members*="PR_WP_A"][data-army-members*="PR_WP_B"]');
 await choose('potsdam');await btn('Add Target').tap();assert.equal(await btn('Execute march').isEnabled(),false);await btn('Cancel add target').tap();assert.ok(await btn('Execute march').isEnabled());
 await extend('berlin');assert.ok(await p.locator('[data-map-multi-preview]').count());assert.equal(orders.length,0);
 await btn('Remove last target').tap();assert.ok(!(await p.locator('#detail').innerText()).includes('Via:'));await extend('berlin');await p.screenshot({path:path.join(out,'group-shared-waypoint.png')});
 await btn('Execute march').tap();await until(async()=>orders.length===1);confirmRoute(orders[0],'march_group',['PR_WP_A','PR_WP_B'],['potsdam'],'berlin');
 let s=await until(async()=>{const s=await state(owner);return s.armies.PR_WP_A.route?.length&&s;});
 assert.deepEqual(s.armies.PR_WP_A.route,s.armies.PR_WP_B.route);assert.ok(s.armies.PR_WP_A.route.includes('potsdam'));assert.equal(s.armies.PR_WP_A.route.at(-1),'berlin');assert.equal(s.armies.PR_WP_A.arriveAt,s.armies.PR_WP_B.arriveAt);
 // A single selected army through the same map-first group flow must still receive the exact waypoint.
 await begin('munster','[data-army="PR_WP_SINGLE"]');await choose('magdeburg');await extend('halle');await btn('Execute march').tap();await until(async()=>orders.length===2);confirmRoute(orders[1],'march',['PR_WP_SINGLE'],['magdeburg'],'halle');
 s=await until(async()=>{const s=await state(owner);return s.armies.PR_WP_SINGLE.route?.length&&s;});assert.ok(s.armies.PR_WP_SINGLE.route.includes('magdeburg'));assert.equal(s.armies.PR_WP_SINGLE.route.at(-1),'halle');
 // Separate origins, neutral waypoint. Consent must show both orders; cancellation must send none.
 await begin('breslau','[data-army="PR_WP_EAST"]');await center(p,'frankfurt_oder',145);await tap(p,'[data-army="PR_WP_WEST"]');await p.getByText('2 armies selected',{exact:true}).waitFor();
 await choose('prague');await extend('berlin');assert.equal(await btn('Synchronize attack').count(),0);
 await btn('Attack destination').tap();const dialog=p.locator('#marchWarConsent');await dialog.waitFor({state:'visible'});assert.equal(orders.length,2);await dialog.getByRole('button',{name:'Cancel march',exact:true}).tap();await dialog.waitFor({state:'detached'});assert.equal(orders.length,2);
 await btn('Attack destination').tap();await dialog.waitFor({state:'visible'});await p.screenshot({path:path.join(out,'group-neutral-consent.png')});await dialog.getByRole('button',{name:'Authorize listed wars and march',exact:true}).tap();
 await until(async()=>orders.length===4);for(const o of orders.slice(2)){confirmRoute(o,'march',[o.army],['prague'],'berlin');assert.ok(o.warConsent.route.includes('prague'));assert.ok(o.warConsent.legs.some(l=>l.owner==='AT'&&l.province==='prague'));}
 assert.deepEqual(orders.slice(2).map(o=>o.army).sort(),['PR_WP_EAST','PR_WP_WEST']);
 s=await until(async()=>{const s=await state(owner);return s.armies.PR_WP_EAST.route?.length&&s.armies.PR_WP_WEST.route?.length&&s;});
 for(const id of ['PR_WP_EAST','PR_WP_WEST']){assert.ok(s.armies[id].route.includes('prague'));assert.equal(s.armies[id].route.at(-1),'berlin');}
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({engineName,atomicGroupWaypoint:true,singleFromGroupMode:true,separateOriginsWaypoint:true,neutralCancelNoOrders:true,waypointConsentExact:true,removeLastTarget:true,appendCancel:true,button44px:true},null,2));
 }finally{await ctx.close();}
}
run().catch(e=>{console.error(e);fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:e.message,stack:e.stack},null,2));process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();await stop();});
