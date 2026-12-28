/* Real browser QA using an isolated temporary campaign, never a production seat. */
const {chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-browser-'));
const out=process.env.PORTRAIT_QA_OUT||path.join(dir,'screenshots');fs.mkdirSync(out,{recursive:true});
const port=18789,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const nationNames={GB:'Great Britain',FR:'France',PR:'Prussia',AT:'Austria',RU:'Russia',ES:'Spain',OT:'Ottomans',SW:'Sweden',PL:'Poland',NL:'Netherlands',PT:'Portugal',IT:'Italian States'};
const manifest=require('../portrait-transfer/index.json');
const atlasNames=[...new Set(Object.values(manifest).map(p=>p.atlas))];
const results=[];let activeBrowser=null,activePage=null;
async function inspect(p,scope,nation,category){
 const frames=p.locator(scope+' .characterPortrait');
 const pending=p.locator(scope+' .characterPortraitPending');
 const rows=await frames.evaluateAll(async es=>Promise.all(es.filter(e=>e.getClientRects().length).map(async e=>{
  const i=e.querySelector('img');await i.decode();const r=e.getBoundingClientRect(),pic=i.getBoundingClientRect(),style=getComputedStyle(e);
  return {id:e.dataset.characterId,atlas:e.dataset.portraitAtlas,cell:+e.dataset.portraitCell,natural:[i.naturalWidth,i.naturalHeight],frame:[r.width,r.height],offset:[pic.left-r.left,pic.top-r.top],pic:[pic.width,pic.height],overflow:style.overflow};
 })));
 for(const r of rows){assert.deepEqual(r.natural,[384,480],r.id);assert.ok(r.frame[0]>0&&r.frame[1]>0,r.id);assert.equal(r.overflow,'hidden');assert.ok(Math.abs(r.offset[0]+r.frame[0]*((r.cell-1)%3))<1,r.id);assert.ok(Math.abs(r.offset[1]+r.frame[1]*Math.floor((r.cell-1)/3))<1,r.id);assert.ok(manifest[r.atlas+'/'+String(r.cell).padStart(2,'0')],r.id);}
 const missing=await pending.evaluateAll(es=>es.filter(e=>e.getClientRects().length).map(e=>e.dataset.characterId));
 results.push({nation,category,rendered:rows.map(r=>r.id),missing});
 return rows;
}
async function run(){
 for(let i=0;i<50;i++){try{if((await fetch(base+'/health')).ok)break}catch{}await sleep(200);}
 for(const name of atlasNames){const u=base+'/assets/portraits/'+name;const res=await fetch(u);assert.equal(res.status,200);assert.equal(res.headers.get('content-type'),'image/webp');const head=await fetch(u,{method:'HEAD'});assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),res.headers.get('content-length'));assert.equal((await fetch(u,{headers:{'if-none-match':res.headers.get('etag')}})).status,304);assert.equal(Buffer.from(await res.arrayBuffer()).subarray(8,12).toString(),'WEBP');}
 assert.equal((await fetch(base+'/assets/portraits/not-allowlisted.webp')).status,404);
 for(const [engine,kind] of [[chromium,'chromium'],[webkit,'webkit']]){
  const browser=await engine.launch({headless:true});activeBrowser=browser;
  // Supplemental read-only rendering check using the production page and assets.
  // The isolated window receives an in-memory test hook only. No production seat or orders.
  const audit=fs.readFileSync(path.join(__dirname,'portrait-coverage-report.cjs'),'utf8').split('const lines=')[0];
  const roster=Function('require','__dirname',audit+'\nreturn report;')(require,__dirname);
  const live=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const gallery=await live.newPage();activePage=gallery;
  const baseURL='https://century-of-empires-alpha.onrender.com/';
  const errors=[];
  gallery.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
  gallery.on('pageerror',e=>errors.push(e.message));
  await gallery.route(baseURL,async route=>{
   const res=await route.fetch(),html=await res.text();
   assert.ok(html===fs.readFileSync(path.join(root,'public/index.html'),'utf8'),'Production HTML differs from tested version');
   await route.fulfill({response:res,body:html.replace('requestAnimationFrame(animateUnits);start();})();','window.qaPortrait=localHistoricalPortrait;})();')});
  });
  await gallery.goto(baseURL,{waitUntil:'domcontentloaded'});
  await gallery.evaluate(()=>{document.body.replaceChildren();document.body.style.cssText='display:block;overflow:auto;height:auto';});
  const records=[];
  for(const [tag,rows] of Object.entries(roster)){
   await gallery.evaluate(rows=>{
    const container=document.createElement('main');container.id='gallery';container.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:8px;color:white;background:#183141';
    document.body.replaceChildren(container);
    for(const r of rows){
     const card=document.createElement('div');card.style.cssText='text-align:center;font-size:13px;overflow-wrap:anywhere';
     const frame=window.qaPortrait(r.id,r.name,r.role.includes('government research')?r.cell+'.webp':undefined);
     if(!frame)throw Error(r.id);card.append(frame,document.createTextNode(r.name));container.append(card);
    }
   },rows);
   const rendered=await inspect(gallery,'#gallery',tag,kind+' production artwork fixture');
   assert.equal(rendered.length,rows.length);
   for(const [i,r] of rendered.entries()){
    assert.equal(r.id,rows[i].id);assert.equal(r.atlas+'/'+String(r.cell).padStart(2,'0'),rows[i].cell);
    assert.deepEqual(r.pic,[336,420]);records.push({...rows[i],nation:tag});
   }
   await gallery.screenshot({fullPage:true,path:path.join(out,kind+'-'+tag+'-all.png')});
  }
  console.log('Full roster',kind,records.length,'records',new Set(records.map(r=>r.id)).size,'unique IDs',errors);
  assert.equal(records.length,148);assert.deepEqual(errors,[]);
  await live.close();activePage=null;
  for(const [tag,name] of Object.entries(nationNames)){
   // Use a freshly isolated browser context for every nation, with a real local server join.
   const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
   const p=await ctx.newPage();activePage=p;p.setDefaultTimeout(10000);console.log('TEST',kind,tag);const errors=[];p.on('pageerror',e=>errors.push(e.message));
   const join=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation:tag,name:'Portrait QA '+tag})});
   // Second engine uses the same isolated seat token; never log it.
   let token;
   if(join.ok){token=(await join.json()).token;tokens[tag]=token;}else token=tokens[tag];
   assert.ok(token,tag);
   await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);
   // Use the application as delivered. Only the tactical fixture gets an extra test hook.
   if(tag==='FR')await p.route(base+'/',async route=>{
    const response=await route.fetch(),html=await response.text();
    assert.ok(html.includes('requestAnimationFrame(animateUnits);start();})();'));
    await route.fulfill({response,body:html.replace('requestAnimationFrame(animateUnits);start();})();',
     "window.__portraitTacticalFixture=(id)=>{const l=state.commanders.find(x=>x.id===id);state.battles=[{province:l.location,attacker:'FR',defender:'GB',sides:[{nation:'FR',troops:50,morale:90},{nation:'GB',troops:50,morale:80}],daysRemaining:3,rounds:0}];openTacticalBattle(l.location);};requestAnimationFrame(animateUnits);start();})();")});
   });
   const readState=async()=>{const r=await fetch(base+'/api/state',{headers:{authorization:'Bearer '+token}});assert.ok(r.ok);return r.json();};
   await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});
   await p.locator('#navLeaders').click();
   await p.locator('#commanderManager').waitFor({state:'visible'});
   const commanders=await inspect(p,'#commanderManager',tag,kind+' commanders');
   assert.ok(commanders.length>=1,tag+' starting portrait missing');
   await p.locator('#commanderManager section').first().screenshot({path:path.join(out,kind+'-'+tag+'-commander.png')});
   await p.getByRole('button',{name:'Government appointments'}).click();
   await p.locator('#governmentManager').waitFor({state:'visible'});
   await p.locator('#governmentManager .governmentResearch > summary').click();
   const officials=await inspect(p,'#governmentManager',tag,kind+' government research');assert.ok(officials.length>=1,tag+' government research portrait missing');
   await p.locator('#governmentManager .governmentResearch section').first().screenshot({path:path.join(out,kind+'-'+tag+'-government.png')});
   await p.getByRole('button',{name:'Back to commanders'}).click();
   await p.locator('#commanderManager').getByRole('button',{name:'Close',exact:true}).click();
   // No character portrait may be an image in the strategic SVG.
   assert.equal(await p.locator('#atlas image[href*="/assets/portraits/"]').count(),0);
   if(tag==='GB')await p.screenshot({path:path.join(out,kind+'-star-map.png')});
   const snapshot=await readState();const leader=snapshot.commanders.find(c=>c.nation===tag&&c.status==='assigned');
   assert.ok(leader,tag+' missing starting assigned leader');
   await p.locator('#zoomHome').click();
   const star=p.locator('[data-commander-hit][data-commander-ids*="'+leader.id+'"]').first();
   assert.ok(await star.count(),tag+' missing assigned map star');
   await star.click({force:true});
   await p.locator('#commanderIntel').waitFor({state:'visible'});
   const intel=await inspect(p,'#commanderIntel',tag,kind+' assigned intel');assert.ok(intel.some(r=>r.id===leader.id),tag+' assigned portrait missing');
   await p.locator('#commanderIntel .panel').screenshot({path:path.join(out,kind+'-'+tag+'-intel.png')});
   await p.locator('#commanderIntel').getByRole('button',{name:'Close',exact:true}).click();
   if(tag==='FR'){
    const order=async body=>{const r=await fetch(base+'/api/order',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)});if(!r.ok)throw Error(await r.text());};
    await order({action:'commander_detach',commander:leader.id});
    await p.locator('[data-independent-commander="'+leader.id+'"]').waitFor({state:'visible'});
    const independent=p.locator('[data-independent-commander="'+leader.id+'"]');
    await independent.click({force:true});
    await p.locator('#commanderIntel').waitFor({state:'visible'});
    const freeIntel=await inspect(p,'#commanderIntel',tag,kind+' independent intel');assert.ok(freeIntel.some(r=>r.id===leader.id),tag+' independent portrait missing');
    await p.locator('#commanderIntel .panel').screenshot({path:path.join(out,kind+'-independent.png')});
    await p.locator('#commanderIntel').getByRole('button',{name:'Close',exact:true}).click();
    await order({action:'commander_assign',commander:leader.id,army:leader.army});
    await star.waitFor({state:'visible'});
   }
   if(tag==='FR'){
    await p.evaluate(id=>window.__portraitTacticalFixture(id),leader.id);
    const tactical=await inspect(p,'#tacticalBattleView',tag,kind+' tactical fixture');assert.ok(tactical.some(c=>c.id===leader.id));
    await p.locator('#tacticalBattleView section').screenshot({path:path.join(out,kind+'-tactical.png')});
    await p.locator('#tacticalBattleView').getByRole('button',{name:'Close · Return to map'}).click();
   }
   // The diplomacy controls are built by the live renderer; open a foreign nation and its leadership details.
   await p.locator('#navDiplomacy').click();
   const tags=Object.keys(nationNames),other=tags[(tags.indexOf(tag)+1)%tags.length];
   const row=p.locator('#diplomacyList details[data-nation="'+other+'"]');
   await row.locator(':scope > summary').click();
   const leadership=row.locator('details').filter({has:p.locator('summary',{hasText:'Historical leadership · 1780'})}).first();
   await leadership.locator('summary').first().click();
   // Italian opening leadership consists of six individual regional rulers.
   if(other==='IT')for(const sub of await leadership.locator('details > summary').all())await sub.click();
   const rulers=await inspect(p,'#diplomacyDialog',other,kind+' diplomacy');
   assert.ok(rulers.length>=1,other+' opening ruler portrait missing');
   await leadership.screenshot({path:path.join(out,kind+'-'+other+'-ruler.png')});
   const marriage=row.locator('details').filter({has:p.locator('summary',{hasText:'Negotiate royal marriage'})}).first();
   if(await marriage.count()){
    await marriage.locator('summary').first().click();
    const own=marriage.getByRole('combobox',{name:'Your royal candidate'}),foreign=marriage.getByRole('combobox',{name:'Foreign royal candidate'});
    for(const id of await own.locator('option').evaluateAll(es=>es.map(e=>e.value))){
     await own.selectOption(id);
     const cards=await inspect(p,'#diplomacyDialog',tag,kind+' marriage own '+id);assert.ok(cards.some(c=>c.id===id),id+' marriage portrait missing');
     for(const target of await foreign.locator('option').evaluateAll(es=>es.map(e=>e.value))){
      await foreign.selectOption(target);
      const cards=await inspect(p,'#diplomacyDialog',other,kind+' marriage foreign '+target);assert.ok(cards.some(c=>c.id===target),target+' marriage portrait missing');
     }
    }
    if(await marriage.locator('.characterPortrait').count())await marriage.locator('section').first().screenshot({path:path.join(out,kind+'-'+tag+'-marriage.png')});
   }
   assert.equal(errors.length,0,errors.join('\n'));
   await ctx.close();activePage=null;
  }
  await browser.close();activeBrowser=null;
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
 console.log(JSON.stringify(results));
}
const tokens={};
run().catch(async e=>{console.error(e);process.exitCode=1;try{if(activePage)await activePage.screenshot({path:path.join(out,'failure.png'),timeout:5000});}catch{}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));}).finally(async()=>{if(activeBrowser)await activeBrowser.close();server.kill('SIGTERM');});
