/* Actual authenticated browser: fresh DK and saved campaign after real server elimination pass. */
'use strict';
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'), dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-diplomacy-labels-')), save=path.join(dir,'campaign.json');
const out=process.env.DIP_LABEL_QA_OUT||path.join(dir,'screenshots');fs.mkdirSync(out,{recursive:true});
const before=process.env.DIP_LABEL_EXPECT_UNDEFINED==='1', engine=process.env.DIP_LABEL_ENGINE==='webkit'?webkit:chromium, kind=process.env.DIP_LABEL_ENGINE||'chromium';
const port=18892,base='http://127.0.0.1:'+port;
let server,browser,page;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<120;i++){try{if(await fn())return;}catch{}await sleep(250);}throw Error('Timed out waiting for fixture condition');}
async function start(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=> (await fetch(base+'/health')).ok);}
async function stop(){if(!server)return;const child=server;server=null;if(child.exitCode!==null)return;await new Promise(resolve=>{child.once('exit',resolve);child.kill('SIGTERM');});}
async function join(nation){const r=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation,name:'Isolated labels QA '+nation})});assert.ok(r.ok);return (await r.json()).token;}
async function state(token){const r=await fetch(base+'/api/state',{headers:{authorization:'Bearer '+token}});assert.ok(r.ok);return r.json();}
async function order(token,body){const r=await fetch(base+'/api/order',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});assert.ok(r.ok,await r.text());}
const eliminated=['MT','SA','SW'];
const results=[];
async function scan(token,phase){
 const snapshot=await state(token);
 assert.equal(snapshot.player.nation,'DK');
 if(phase==='saved'){for(const tag of eliminated){assert.ok(snapshot.eliminated.includes(tag),'real server elimination '+tag);assert.ok(!Object.hasOwn(snapshot.nations,tag));assert.ok(snapshot.polityNames[tag]);assert.ok(snapshot.rankings.some(r=>r.nation===tag));}}
 const orientation=kind==='webkit'?'portrait':'landscape',viewport=orientation==='portrait'?{width:390,height:844}:{width:844,height:390};
 const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
 page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000);
 await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden',timeout:35000});await page.locator('#navDiplomacy').tap();
 const list=page.locator('#diplomacyList');const rows=list.locator('details.dipNation[data-nation]');assert.equal(await rows.count(),Object.keys(snapshot.nations).length-1);
 const rowTexts=await rows.allTextContents();assert.ok(rowTexts.every(v=>!(/\bundefined\b|\bNaN\b/.test(v))),rowTexts.filter(v=>/\bundefined\b|\bNaN\b/.test(v)).join('\n'));
 const fr=list.locator('details.dipNation[data-nation="FR"]');assert.match(await fr.textContent(),/Offer received: Buy 2 food/);assert.match(await fr.textContent(),/Non-aggression pact.*Offer received/);
 // Real touch every active major/minor diplomacy row to ensure leadership and marriage controls render.
 for(const row of await rows.all()){const summary=row.locator('summary').first();await summary.tap();assert.ok(await row.getAttribute('open')!==null);await summary.tap();}
 const rank=list.locator('details.dipNation').filter({has:page.getByText('World rankings',{exact:true})});await rank.locator('summary').first().tap();
 const sorts=['production','troops','territorialGain','provinces'];const readings=[];
 for(const key of sorts){await rank.locator('select').selectOption(key);const text=await rank.textContent();const names=await rank.locator('span').allTextContents();assert.equal(names.length,snapshot.rankings.length);const count=names.filter(name=>/undefined/.test(name)).length;
  if(before&&phase==='saved'){assert.equal(count,eliminated.length,'baseline literal undefined for eliminated polities: '+key+' '+JSON.stringify(names));}
  else{assert.equal(count,0,JSON.stringify(names));for(const r of snapshot.rankings){const name=snapshot.nations[r.nation]||snapshot.polityNames[r.nation];assert.ok(text.includes(name),'rankings omitted '+name+' '+key);}if(phase==='saved'){for(const t of eliminated)assert.ok(text.includes(snapshot.polityNames[t]+(snapshot.aiOnlyNations[t]?' · AI-only':'')+' · Eliminated'),'eliminated status: '+t);}}
  assert.ok(!/\bNaN\b/.test(text));readings.push({sort:key,undefined:count});
 }
 await rank.locator('span').last().scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,kind+'-'+phase+'-diplomacy.png')});await page.locator('#closeDiplomacy').tap();await page.locator('#navMore').tap();await page.getByRole('button',{name:'World rankings',exact:true}).tap();const separate=await page.locator('#rankingsList').textContent();assert.ok(!/\bundefined\b/.test(separate));for(const r of snapshot.rankings)assert.ok(separate.includes(snapshot.polityNames[r.nation]));
 assert.equal(errors.length,0,errors.join('\n'));results.push({kind,phase,before,activeRows:rowTexts.length,rankings:snapshot.rankings.length,eliminated:snapshot.eliminated,readings,actualOfferLabels:true});console.log(JSON.stringify(results.at(-1)));await ctx.close();page=null;
}
async function run(){
 await start();const dk=await join('DK'),fr=await join('FR');await order(fr,{action:'treaty_offer',target:'DK',type:'non_aggression'});await order(fr,{action:'trade_offer',target:'DK',resource:'food',amount:2,price:5});
 browser=await engine.launch({headless:true});await scan(dk,'fresh');await stop();
 const seed=JSON.parse(fs.readFileSync(save,'utf8'));for(const p of Object.values(seed.provinces)){if(eliminated.includes(p.controller))p.controller='DK';}fs.writeFileSync(save,JSON.stringify(seed));
 await start();await until(async()=>(await state(dk)).eliminated.filter(t=>eliminated.includes(t)).length===eliminated.length);await scan(dk,'saved');
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
}
run().catch(async e=>{console.error(e);process.exitCode=1;try{if(page)await page.screenshot({path:path.join(out,'failure.png'),timeout:5000});}catch{}}).finally(async()=>{if(browser)await browser.close();await stop();});
