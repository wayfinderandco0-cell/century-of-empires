/* Actual isolated naval contact visibility, specific pursuit, real combat and no hidden tracking. */
const {chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-amphibious-landing-')),save=path.join(dir,'campaign.json'),out=process.env.LANDING_QA_OUT||path.join(dir,'screenshots'),kind=process.env.LANDING_ENGINE||'webkit',orientation=process.env.LANDING_ORIENTATION||'portrait',viewport=orientation==='portrait'?{width:390,height:844}:{width:844,height:390};fs.mkdirSync(out,{recursive:true});const base='http://127.0.0.1:18781',world=require('../data/world.json'),sleep=ms=>new Promise(r=>setTimeout(r,ms));let server,browser,page,gb,fr,nl,original,daySec='24';const results=[];
async function until(fn,label,timeout=45000){const start=Date.now();while(Date.now()-start<timeout){const v=await fn();if(v)return v;await sleep(75);}throw Error('Timed out: '+label);}
async function http(route,body,auth){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(auth?{authorization:'Bearer '+auth}:{})},...(body?{body:JSON.stringify(body)}:{})});return {ok:r.ok,status:r.status,data:await r.json()};}
const state=async(token=gb)=>(await http('/api/state',null,token)).data;
async function order(m,ok=true,token=gb){const r=await http('/api/order',m,token);assert.equal(r.ok,ok,m.action+': '+r.data.error);return r.data;}
async function boot(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:'18781',DAY_SEC:daySec,REALTIME_SCALE:'.2',AI_ENABLED:'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=>{try{return (await http('/health')).ok}catch{return false}},'server');}
async function stop(){if(server&&server.exitCode===null){const e=once(server,'exit');server.kill('SIGTERM');await e;}}
async function seed(){await boot();let j=await http('/api/join',{nation:'GB',name:'Isolated British naval QA'});assert.ok(j.ok);gb=j.data.token;j=await http('/api/join',{nation:'FR',name:'Isolated French naval QA'});assert.ok(j.ok);fr=j.data.token;j=await http('/api/join',{nation:'NL',name:'Isolated Dutch naval QA'});assert.ok(j.ok);nl=j.data.token;await stop();original=JSON.parse(fs.readFileSync(save,'utf8'));}
const pos=id=>world.regions.find(r=>r.id===id),dist=(a,b)=>Math.hypot(pos(a).x-pos(b).x,pos(a).y-pos(b).y);
function ship(id,nation,location,shipType='frigate'){return {id,nation,location,shipType,hp:{frigate:100,line:150,transport:65}[shipType],route:[],arriveAt:0};}
async function tapTarget(p,sel){const point=await p.waitForFunction(selector=>{const g=document.querySelector(selector),n=g?.querySelector('rect[fill="transparent"]');if(!g||!n)return false;const r=n.getBoundingClientRect();for(let y of [.5,.4,.6,.3,.7])for(let x of [.5,.3,.7,.2,.8]){const px=r.left+r.width*x,py=r.top+r.height*y,hit=document.elementFromPoint(px,py);if(hit?.closest(selector)===g&&!hit.closest('[data-commander-hit]'))return {x:px,y:py};}return false;},sel,{timeout:12000}).then(h=>h.jsonValue());await p.touchscreen.tap(point.x,point.y);}
async function zoomAt(p,id,target=220){const {x,y}=pos(id);await p.evaluate(({x,y,target})=>{const a=document.querySelector('#atlas');for(let i=0;i<18&&a.viewBox.baseVal.width>target;i++){const q=new DOMPoint(x,y).matrixTransform(a.getScreenCTM());a.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:q.x,clientY:q.y,bubbles:true,cancelable:true}));}},{x,y,target});}

const cargoParts=(id,counts=[12,12,18])=>counts.map((troops,j)=>({id:id+'_'+j,nation:'GB',troops,morale:90,unitType:j===2?'cavalry':'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null}));
function loaded(id,location,counts){const f=ship(id,'GB',location,'transport'),units=cargoParts(id,counts);f.cargo=units.length===1?units[0]:{...units[0],units,troops:units.reduce((n,u)=>n+u.troops,0)};return f;}
async function fixture({relation='neutral',grouped=false,location='nantes',defended=false}={}){
 await stop();let g=structuredClone(original);g.wars=relation==='war'?[['GB','FR']]:[];g.alliances=relation==='ally'?[['GB','FR']]:[];g.treaties=['passage','trade','non_aggression'].includes(relation)?[{type:relation,from:'GB',to:'FR'}]:[];g.protectorates=relation==='protectorate'?[{overlord:'FR',subject:'GB'}]:[];g.coalitions=[];g.battles={};g.navalBattles=[];g.roadEngagements={};g.provinces.nantes.owner=relation==='own'?'GB':'FR';g.provinces.nantes.controller=relation==='own'?'GB':'FR';g.provinces.nantes.fort=0;g.provinces.plymouth.controller='GB';g.provinces.plymouth.owner='GB';
 g.armies=defended?{FR_def:{...cargoParts('FR_def',[6])[0],id:'FR_def',nation:'FR',location:'nantes',troops:6,morale:100}}:{};
 const carrier=loaded('GB_carrier',location,grouped?[12]:[12,12,18]);g.fleets={GB_carrier:carrier};if(grouped){const second=loaded('GB_second',location,[12,18]);carrier.fleetGroup=second.fleetGroup='GB_convoy';g.fleets.GB_second=second;}
 fs.writeFileSync(save,JSON.stringify(g));await boot();
}
const intent=(mode='neutral',host='FR',owner=host,port='nantes',confirmed=mode==='neutral')=>({port,host,owner,mode,confirmed});
const cmd=(action='fleet_disembark',landingIntent,fleet='GB_carrier')=>({action,fleet,...(landingIntent?{landingIntent}:{})});
const war=(s,tag='FR')=>s.wars.some(v=>v.includes('GB')&&v.includes(tag));
const aboard=s=>Object.values(s.fleets).filter(f=>f.nation==='GB').reduce((n,f)=>n+(f.cargo?.troops||0),0);
const unloaded=s=>Object.values(s.armies).filter(a=>a.nation==='GB'&&a.location==='nantes').reduce((n,a)=>n+a.troops,0);
const transferCount=s=>Object.values(s.fleets).filter(f=>f.nation==='GB'&&f.transfer).length;
async function finish(){return until(async()=>{const s=await state();return !transferCount(s)&&s;},'landing transfer finishes or safely cancels',18000);}
async function restartWith(edit){await stop();const x=JSON.parse(fs.readFileSync(save,'utf8'));edit(x);fs.writeFileSync(save,JSON.stringify(x));await boot();}
async function pageForPort(){
 if(!browser)browser=await (kind==='webkit'?webkit:chromium).launch({headless:true});
 const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true});await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),gb);page=await ctx.newPage();page.setDefaultTimeout(25000);const requests=[],errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().endsWith('/api/order'))requests.push(r.postDataJSON());});await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#lobby').waitFor({state:'hidden'});await page.locator('#zoomHome').tap();await zoomAt(page,'nantes',240);await tapTarget(page,'[data-fleet="GB_carrier"]');return {ctx,requests,errors};
}
async function neutralMobile(){
 await fixture({location:'plymouth'});
 await order({action:'sail',fleet:'GB_carrier',destination:'nantes'});
 let s=await until(async()=>{const v=await state();return v.fleets.GB_carrier.location==='nantes'&&!v.fleets.GB_carrier.route.length&&v;},'neutral sailing completed');
 assert.equal(aboard(s),42);assert.equal(s.wars.length,0);
 await order(cmd(),false);await order(cmd('disembark'),false);await order(cmd('fleet_disembark',intent('neutral','NL','FR')),false);await order(cmd('fleet_disembark',intent('neutral','FR','FR','nantes',false)),false);assert.equal(transferCount(await state()),0);
 const {ctx,requests,errors}=await pageForPort();const note=page.locator('[data-landing-status="neutral"]');await note.waitFor();assert.match(await note.innerText(),/Nantes.*France/);
 const btn=page.getByRole('button',{name:'Unload 42 troops',exact:true});await btn.tap();const dlg=page.locator('#landingWarConsent');await dlg.waitFor();assert.match(await dlg.innerText(),/France.*Nantes/s);assert.match(await dlg.innerText(),/only when the hostile landing completes/);assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Cancel landing');
 await page.screenshot({path:path.join(out,'neutral-landing-confirmation.png')});await dlg.getByRole('button',{name:'Cancel landing',exact:true}).tap();assert.equal(requests.length,0);assert.equal((await state()).wars.length,0);assert.equal(aboard(await state()),42);
 await btn.tap();await dlg.waitFor();const response=page.waitForResponse(r=>r.url().endsWith('/api/order')&&r.request().method()==='POST');await dlg.getByRole('button',{name:'Confirm invasion',exact:true}).tap();assert.ok((await response).ok());assert.deepEqual(requests[0].landingIntent,intent());s=await state();assert.equal(s.wars.length,0);assert.equal(aboard(s),42);assert.deepEqual(s.fleets.GB_carrier.transfer.landing,intent());
 await ctx.close();page=null;await restartWith(()=>{});s=await state();assert.equal(s.wars.length,0);assert.equal(aboard(s),42);assert.deepEqual(s.fleets.GB_carrier.transfer.landing,intent());
 s=await finish();assert.ok(war(s));assert.equal(s.wars.length,1);assert.equal(aboard(s),0);assert.equal(unloaded(s),42);assert.equal(s.provinces.nantes.controller,'GB');assert.equal(s.provinces.nantes.owner,'FR');assert.deepEqual(errors,[]);results.push({actualNeutralSailNoWar:true,missingAndForgedConsentRejected:true,mobilePromptNamesHostAndPort:true,cancelNoRequest:true,confirmedTransferNoEarlyWar:true,consentPersisted:true,warOnlyOnCompletion:true,all42Landed:true,legalOwnershipUnchanged:true});
}
async function peacefully(){
 for(const relation of ['own','passage','ally']){
  await fixture({relation});const host=relation==='own'?'GB':'FR';
  if(relation==='ally'){const {ctx,requests}=await pageForPort();assert.match(await page.locator('[data-landing-status="friendly"]').innerText(),/Peaceful landing.*France/);const response=page.waitForResponse(r=>r.url().endsWith('/api/order')&&r.request().method()==='POST');await page.getByRole('button',{name:'Unload 42 troops',exact:true}).tap();assert.ok((await response).ok());assert.equal(await page.locator('#landingWarConsent').count(),0);assert.deepEqual(requests[0].landingIntent,intent('friendly',host,host));await ctx.close();page=null;}
  else await order(cmd('disembark',intent('friendly',host,host)));
  const s=await finish();assert.equal(s.wars.length,0);assert.equal(aboard(s),0);assert.equal(unloaded(s),42);assert.equal(s.provinces.nantes.controller,host);assert.equal(s.provinces.nantes.owner,host);assert.ok(Object.values(s.armies).filter(a=>a.nation==='GB').every(a=>a.status==='stationed'&&a.morale===90));results.push({peacefulRelation:relation,all42Landed:true,hostUnchanged:true,noWar:true});
 }
}
async function existingWar(){
 await fixture({relation:'war'});const {ctx,requests}=await pageForPort();assert.match(await page.locator('[data-landing-status="existing"]').innerText(),/already at war with France/);const response=page.waitForResponse(r=>r.url().endsWith('/api/order')&&r.request().method()==='POST');await page.getByRole('button',{name:'Unload 42 troops',exact:true}).tap();assert.ok((await response).ok());assert.equal(await page.locator('#landingWarConsent').count(),0);assert.deepEqual(requests[0].landingIntent,intent('existing'));
 let s=await finish();assert.ok(war(s));assert.equal(s.wars.length,1);assert.equal(unloaded(s),42);assert.equal(aboard(s),0);await ctx.close();page=null;
 await fixture({relation:'war',defended:true});await order(cmd('disembark',intent('existing')));s=await finish();assert.equal(s.wars.length,1);assert.equal(aboard(s),0);assert.ok(unloaded(s)>0&&unloaded(s)<42);assert.ok(Object.values(s.armies).some(a=>a.nation==='GB'&&a.status==='engaged'));results.push({existingWarNoRedundantPrompt:true,actualEnemyFireAndCombat:true,cargoLossOnlyInHostileContext:true});
}
async function safeCancellation(){
 for(const cfg of [{relation:'passage',edit:g=>g.treaties=[]},{relation:'ally',edit:g=>g.alliances=[]},{relation:'war',edit:g=>g.wars=[]},{relation:'neutral',edit:g=>g.provinces.nantes.controller='NL'},{relation:'neutral',edit:g=>g.provinces.nantes.owner='NL'},{relation:'neutral',edit:g=>g.treaties.push({type:'non_aggression',from:'GB',to:'FR'})}]){
  await fixture({relation:cfg.relation});const mode=cfg.relation==='neutral'?'neutral':cfg.relation==='war'?'existing':'friendly';await order(cmd('disembark',intent(mode)));const accepted=await state();assert.equal(aboard(accepted),42);assert.equal(accepted.fleets.GB_carrier.transfer.landing.mode,mode);await restartWith(cfg.edit);
  const s=await finish();assert.equal(aboard(s),42);assert.equal(unloaded(s),0);assert.equal(s.wars.length,0);assert.equal(s.fleets.GB_carrier.cargo.troops,42);assert.equal(s.fleets.GB_carrier.hp,65);assert.ok((s.fleets.GB_carrier.cargo.units||[]).every(u=>u.morale===90));assert.ok(!war(s,'NL'));assert.ok(s.log.some(e=>e.message.includes('landing cancelled')&&e.message.includes('Troops remain aboard')));results.push({cancelledAfterChanged:cfg.relation,allCargoPreserved:true,noThirdPartyWar:true});
 }
 // Legacy save without a bound host or consent must also stop safely rather than guessing.
 await fixture();await order(cmd('disembark',intent()));await restartWith(g=>delete g.fleets.GB_carrier.transfer.landing);const s=await finish();assert.equal(aboard(s),42);assert.equal(unloaded(s),0);assert.equal(s.wars.length,0);results.push({legacyUnboundTransferCancelled:true});
}
async function individualMobile(){
 await fixture({grouped:true});const {ctx,requests}=await pageForPort();const btn=page.getByRole('button',{name:'Unload GB_carrier · 12',exact:true});await btn.tap();const dlg=page.locator('#landingWarConsent');await dlg.waitFor();assert.match(await dlg.innerText(),/France.*Nantes/s);const reply=page.waitForResponse(r=>r.url().endsWith('/api/order')&&r.request().method()==='POST');await dlg.getByRole('button',{name:'Confirm invasion',exact:true}).tap();assert.ok((await reply).ok());assert.equal(requests[0].action,'disembark');assert.deepEqual(requests[0].landingIntent,intent());let s=await state();assert.equal(transferCount(s),1);assert.equal(aboard(s),42);assert.equal(s.wars.length,0);await ctx.close();page=null;
 await restartWith(g=>g.provinces.nantes.controller='NL');s=await finish();assert.equal(aboard(s),42);assert.equal(s.wars.length,0);assert.ok(s.log.some(e=>e.message.includes('landing cancelled')&&e.message.includes('Troops remain aboard')));results.push({actualIndividualShipMobileConsent:true,oneTransferOnly:true,changedHostCancelsNoWar:true});
}
async function groupLanding(){
 await fixture({grouped:true});await order(cmd('fleet_disembark'),false);assert.equal(transferCount(await state()),0);await order(cmd('fleet_disembark',intent()));let s=await state();assert.equal(transferCount(s),2);assert.equal(aboard(s),42);assert.equal(s.wars.length,0);s=await finish();assert.equal(s.wars.length,1);assert.ok(war(s));assert.equal(unloaded(s),42);assert.equal(aboard(s),0);assert.equal(s.provinces.nantes.controller,'GB');results.push({groupedNeutralConsentBoundToBothShips:true,firstLandingOccupies: true,secondCanLandPeacefully:true,all42LandedAndOneWar:true});
}
async function protectedPorts(){
 for(const relation of ['trade','non_aggression','protectorate']){await fixture({relation});await order(cmd('fleet_disembark',intent()),false);await order(cmd('disembark',intent()),false);const s=await state();assert.equal(transferCount(s),0);assert.equal(s.wars.length,0);assert.equal(aboard(s),42);}
 results.push({tradeNonAggressionProtectorateProtected:true,noTransferNoWar:true});
}
(async()=>{await seed();await neutralMobile();await peacefully();await existingWar();await safeCancellation();await individualMobile();await groupLanding();await protectedPorts();console.log(JSON.stringify({kind,orientation,results}));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({kind,orientation,results},null,2));})().catch(async e=>{console.error(e);if(page)try{await page.screenshot({path:path.join(out,'failure.png')})}catch{}process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();await stop();});
