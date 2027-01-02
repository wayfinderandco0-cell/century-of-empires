const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const cwd=process.cwd(),port=18977,base='http://127.0.0.1:'+port,engine=process.env.ENGINE||'chromium',out=process.env.OUT||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'coe-brandenburg-proof-')),manifest=require(cwd+'/docs/atlas-brandenburg-woodland.json');
fs.mkdirSync(out,{recursive:true});let server,browser;
(async()=>{server=spawn(process.execPath,['server.js'],{cwd,env:{...process.env,PORT:String(port),DAY_SEC:'86400',AI_ENABLED:'0',SAVE_FILE:path.join(out,'campaign-'+engine+'.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});for(let i=0;i<120;i++){try{if((await fetch(base+'/health')).ok)break}catch{}await sleep(100)}
const h=await fetch(base+manifest.path+'?v='+manifest.sha256.slice(0,16));assert.equal(h.status,200);assert.match(h.headers.get('cache-control'),/immutable/);assert.equal(crypto.createHash('sha256').update(Buffer.from(await h.arrayBuffer())).digest('hex'),manifest.sha256);
const j=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation:'PR',name:'Isolated historical woodland QA'})});assert.ok(j.ok);const {token}=await j.json();browser=await(engine==='chromium'?chromium:webkit).launch(engine==='chromium'&&process.env.CHROMIUM_EXEC?{executablePath:process.env.CHROMIUM_EXEC,args:['--no-sandbox']}:{});
const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);const p=await ctx.newPage(),err=[],requests=[];p.on('pageerror',e=>err.push(e.message));p.on('request',r=>requests.push(r.url()));
await p.goto(base);await p.locator('#lobby').waitFor({state:'hidden',timeout:60000});
await p.locator('#zoomHome').tap();
await p.evaluate(()=>{const a=document.querySelector('#atlas');for(let i=0;i<18&&a.viewBox.baseVal.width>160;i++){const q=new DOMPoint(664,520).matrixTransform(a.getScreenCTM());a.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:q.x,clientY:q.y,bubbles:true,cancelable:true}));}});
await p.waitForFunction(()=>document.querySelector('#atlasHistoricalWoodland image')?.hasAttribute('data-historic-loaded'),null,{timeout:30000});
await sleep(600);
const inspect=()=>p.evaluate(()=>{const g=document.querySelector('#atlasHistoricalWoodland'),v=document.querySelector('#atlas').viewBox.baseVal;return {view:[v.x,v.y,v.width,v.height],events:getComputedStyle(g).pointerEvents,clip:g.parentElement.getAttribute('clip-path'),ground:document.querySelector('#ground').getAttribute('d'),roads:document.querySelector('#staticLandRoads').innerHTML,territories:[...document.querySelectorAll('#territories [data-province]')].map(x=>[x.dataset.province,x.getAttribute('d')])}});
const a=await inspect();assert.equal(a.events,'none');assert.equal(a.clip,'url(#landClip)');await p.screenshot({path:path.join(out,engine+'-candidate.png')});await p.evaluate(()=>document.querySelector('#atlasHistoricalWoodland').style.visibility='hidden');await p.screenshot({path:path.join(out,engine+'-baseline.png')});assert.deepEqual(await inspect(),a);
await p.evaluate(()=>document.querySelector('#atlasHistoricalWoodland').style.visibility='visible');
const b=await p.locator('#atlas').boundingBox(),cx=b.x+b.width*.5,cy=b.y+b.height*.5;
const requested=()=>requests.filter(x=>x.includes('brandenburg-woodland')).length;
const before=requested();await p.mouse.move(cx,cy);await p.mouse.down();await p.mouse.move(cx+38,cy+24,{steps:24});
const moving=await p.evaluate(()=>({gesture:document.querySelector('#atlas').classList.contains('mapGestureActive'),low:+getComputedStyle(document.querySelector('#atlasWoodlandOverview')).opacity,detail:getComputedStyle(document.querySelector('#atlasHistoricalWoodland')).display}));
assert.equal(moving.gesture,true);assert.ok(moving.low>.7);assert.equal(moving.detail,'none');assert.equal(requested(),before);
await p.screenshot({path:path.join(out,engine+'-during-gesture.png')});await p.mouse.up();await sleep(600);
const settled=await p.evaluate(()=>({low:+getComputedStyle(document.querySelector('#atlasWoodlandOverview')).opacity,detail:+getComputedStyle(document.querySelector('#atlasHistoricalWoodland')).opacity}));assert.equal(settled.low,0);assert.equal(settled.detail,1);
for(let i=0;i<3;i++)await p.locator('#zoomOut').tap();await sleep(120);
const zoom=await p.evaluate(()=>({low:+getComputedStyle(document.querySelector('#atlasWoodlandOverview')).opacity,v:document.querySelector('#atlas').viewBox.baseVal.width}));assert.ok(zoom.low>0&&zoom.v>150);
await p.screenshot({path:path.join(out,engine+'-medium.png')});
const after=await inspect();for(const k of ['ground','roads','territories'])assert.deepEqual(after[k],a[k]);assert.deepEqual(err,[]);console.log(JSON.stringify({engine,out,view:a.view,territories:a.territories.length,requests:requests.filter(x=>x.includes('brandenburg-woodland')),errors:err}));await browser.close();server.kill();
})().catch(e=>{console.error(e);browser?.close();server?.kill();process.exitCode=1})
