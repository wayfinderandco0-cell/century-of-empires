/* Run browser QA against an isolated temporary campaign, never production. */
const {chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-map-qa-'));
const out=process.env.MAP_QA_OUT||path.join(dir,'screenshots');fs.mkdirSync(out,{recursive:true});
const port=18790,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let activeBrowser,activePage;const results=[];
async function sample(page,armyId,fleetId){
 return page.evaluate(({armyId,fleetId})=>{
  const army=document.querySelector('[data-army="'+armyId+'"] > image[width="36"]');
  const fleet=fleetId?document.querySelector('[data-fleet="'+fleetId+'"] image[href^="/assets/naval/"]'):null;
  const paris=[...document.querySelectorAll('.provinceLabel')].find(t=>t.textContent==='Paris');
  const marker=[...document.querySelectorAll('[data-settlement-marker="capital"]')].find(g=>g.dataset.mapX===paris?.dataset.cityX&&g.dataset.mapY===paris?.dataset.cityY);
  const capital=marker?.querySelector('circle');
  const atlas=document.querySelector('#atlas');const vb=atlas.viewBox.baseVal;
  const bounds=atlas.getBoundingClientRect(),arm=army?.getBoundingClientRect(),cap=capital?.getBoundingClientRect();
  const onScreen=r=>!!r&&r.left+r.width/2>=bounds.left&&r.left+r.width/2<=bounds.right&&r.top+r.height/2>=bounds.top&&r.top+r.height/2<=bounds.bottom;
  return {viewWidth:vb.width,armyWidth:arm?.width,fleetWidth:fleet?.getBoundingClientRect().width,capitalWidth:cap?.width,armyOnScreen:onScreen(arm),capitalOnScreen:onScreen(cap),viewCenter:[vb.x+vb.width/2,vb.y+vb.height/2]};
 },{armyId,fleetId});
}
async function run(){
 let healthy=false;for(let i=0;i<50;i++){try{if((await fetch(base+'/health')).ok){healthy=true;break}}catch{}await sleep(200);}assert.ok(healthy,'local server did not start');
 const join=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation:'FR',name:'Isolated map QA'})});assert.ok(join.ok);const {token}=await join.json();assert.ok(token);
 for(const [engine,kind] of [[chromium,'chromium'],[webkit,'webkit']]){
  const browser=await engine.launch({headless:true});activeBrowser=browser;
  for(const [orientation,viewport] of [['portrait',{width:390,height:844}],['landscape',{width:844,height:390}]]){
   const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
   const p=await ctx.newPage();activePage=p;p.setDefaultTimeout(15000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);
   await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});
   await p.locator('#units [data-army] image[width="36"]').first().waitFor({state:'attached'});
   await p.locator('#zoomHome').click();
   const ids=await p.evaluate(()=>{
    const paris=[...document.querySelectorAll('.provinceLabel')].find(t=>t.textContent==='Paris');
    const x=+(paris?.dataset.cityX||0),y=+(paris?.dataset.cityY||0);
    const armies=[...document.querySelectorAll('#units [data-army]')].filter(g=>g.querySelector('title')?.textContent.startsWith('France ·')&&g.querySelector('image[width="36"]')).sort((a,b)=>Math.hypot(+a.dataset.mapX-x,+a.dataset.mapY-y)-Math.hypot(+b.dataset.mapX-x,+b.dataset.mapY-y));
    const fleet=[...document.querySelectorAll('#units [data-fleet]')].find(g=>g.querySelector('image[href^="/assets/naval/"]'));
    return {armyId:armies[0]?.dataset.army,fleetId:fleet?.dataset.fleet};
   });
   assert.ok(ids.armyId,'no French land sprite was rendered');
   const measurements=[await sample(p,ids.armyId,ids.fleetId)];
   await p.screenshot({path:path.join(out,kind+'-'+orientation+'-home.png')});
   for(let i=0;i<12;i++){
    await p.locator('#zoomIn').click();
    measurements.push(await sample(p,ids.armyId,ids.fleetId));
   }
   const first=measurements[0],last=measurements.at(-1);
   assert.ok(Math.abs(last.viewWidth-35)<.01,'closer zoom did not reach 35');
   for(let i=0;i<measurements.length;i++){
    const m=measurements[i],prev=measurements[i-1];
    assert.ok(m.armyWidth>0&&m.armyWidth<=57,'army size '+JSON.stringify(m));
    assert.ok(m.capitalWidth>0&&m.capitalWidth<=9.5,'oversized capital '+JSON.stringify(m));
    if(prev&&m.viewWidth<prev.viewWidth)assert.ok(m.armyWidth>=prev.armyWidth-.5,'shrinking land sprite '+JSON.stringify({prev,m}));
    if(ids.fleetId){assert.ok(m.fleetWidth>0&&m.fleetWidth<=69.5,'fleet size '+JSON.stringify(m));if(prev&&m.viewWidth<prev.viewWidth)assert.ok(m.fleetWidth>=prev.fleetWidth-.5,'shrinking fleet '+JSON.stringify({prev,m}));}
   }
   assert.ok(last.armyWidth>=first.armyWidth*1.2,'expected visible growth with zoom');
   assert.ok(last.armyOnScreen&&last.capitalOnScreen,'maximum zoom lost the nation focus: '+JSON.stringify(last));
   assert.equal(await p.locator('#atlas image[href*="/assets/portraits/"]').count(),0);
   assert.ok(await p.locator('#atlas [data-commander-hit]').count(),'commander hit targets disappeared');
   await p.screenshot({path:path.join(out,kind+'-'+orientation+'-close.png')});
   for(let i=0;i<12;i++)await p.locator('#zoomOut').click();
   assert.ok((await sample(p,ids.armyId,ids.fleetId)).viewWidth>last.viewWidth);
   assert.equal(errors.length,0,errors.join('\n'));
   const result={kind,orientation,measurements,fleetMeasured:!!ids.fleetId,armyId:ids.armyId};results.push(result);console.log(JSON.stringify(result));
   await ctx.close();activePage=null;
  }await browser.close();activeBrowser=null;
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);process.exitCode=1;try{if(activePage)await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000});}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));}).finally(async()=>{if(activeBrowser)await activeBrowser.close();server.kill('SIGTERM');});
