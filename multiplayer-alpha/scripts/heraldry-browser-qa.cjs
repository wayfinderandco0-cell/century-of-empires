const {chromium,webkit}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawn,execFileSync}=require('node:child_process');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'sourced-heraldry-qa-')),out=process.env.HERALDRY_QA_OUT||path.join(dir,'screenshots');fs.mkdirSync(out,{recursive:true});
const base='http://127.0.0.1:18795',server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:'18795',DAY_SEC:'86400',SAVE_FILE:path.join(dir,'campaign.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});
const changed=['PR','PL','RU','AT','IT','ES','PT','OT','DK'],accepted=['GB','FR','SW','NL'],ids=[...changed,...accepted],minors=['MA','MT','SA','CH','RG'],allIds=[...ids,...minors],results=[];
const legacy=JSON.parse(execFileSync('git',['show','d571685c68d45b88ab5b5602fe72045cef393934:multiplayer-alpha/public/index.html'],{cwd:root,encoding:'utf8',maxBuffer:4e6}).split('\n').find(l=>l.startsWith('const campaignFlags=')).slice('const campaignFlags='.length,-1));
const current=JSON.parse(fs.readFileSync(path.join(root,'public/index.html'),'utf8').split('\n').find(l=>l.startsWith('const campaignFlags=')).slice('const campaignFlags='.length,-1));
assert.deepEqual(Object.keys(current).sort(),accepted.sort());for(const id of accepted)assert.equal(current[id],legacy[id],id+' accepted/period simple art changed');
assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'public/assets/flags/DK.webp'))).digest('hex'),'8cc6c171533917b75501bf58efcd2c3ec3d680fd83fdc7c1b936b9a4a953240e');
const expected=Object.fromEntries(allIds.map(id=>[id,[...changed,...minors].includes(id)?'/assets/flags/'+id+'.webp':'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 28">'+current[id]+'</svg>')]));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ottomanSha='d1b8d574fdec0f888e8ca6b14a038c98409e041db1a0e0adc9ed74e6bde93e35';
const exactPrevious='c965ce25222fa05bdaf366e133037e1fa8206630';
for(const tag of changed.filter(t=>t!=='OT'&&t!=='DK'))assert.deepEqual(fs.readFileSync(path.join(root,'public',expected[tag].slice(1))),execFileSync('git',['show',exactPrevious+':multiplayer-alpha/public'+expected[tag]],{cwd:root,maxBuffer:2e6}),tag+' source image changed unexpectedly');
assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'public/assets/flags/OT.webp'))).digest('hex'),ottomanSha);
async function checkOttomanFullBleed(page){
 const metrics=await page.evaluate(async()=>{
  const im=new Image;im.src='/assets/flags/OT.webp';await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);const {data}=ctx.getImageData(0,0,c.width,c.height);
  const sides={top:[],bottom:[],left:[],right:[]};for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const off=4*(y*c.width+x),r=data[off],g=data[off+1],b=data[off+2],sample=[g>=r+1&&g>=b-3,r>180&&g>160&&b>120&&r-g>8];if(y<4)sides.top.push(sample);if(y>=c.height-4)sides.bottom.push(sample);if(x<4)sides.left.push(sample);if(x>=c.width-4)sides.right.push(sample);}
  return {width:c.width,height:c.height,sides:Object.fromEntries(Object.entries(sides).map(([name,samples])=>[name,{green:samples.filter(x=>x[0]).length/samples.length,paper:samples.filter(x=>x[1]).length/samples.length}]))};
 });
 assert.equal(metrics.width,256);assert.equal(metrics.height,172);for(const [side,v] of Object.entries(metrics.sides)){assert.ok(v.green>.88,side+' still has off-field border '+JSON.stringify(v));assert.ok(v.paper<.025,side+' still has paper '+JSON.stringify(v));}return metrics;
}
async function checkImages(page,selector,expectedIds){
 return await page.evaluate(async ({expected,selector,expectedIds})=>{
  const elements=Array.from(document.querySelectorAll(selector)),out={};for(const id of expectedIds){const url=expected[id];const e=elements.find(x=>(x.getAttribute('src')||x.getAttribute('href'))===url);if(!e)throw Error('Missing actual flag '+id+' in '+selector);const im=new Image;im.src=url;await im.decode();if(im.naturalWidth===0)throw Error('Bad decode '+id);const c=document.createElement('canvas');c.width=14;c.height=10;let ctx=c.getContext('2d');ctx.drawImage(im,0,0,14,10);out[id]=Array.from(ctx.getImageData(0,0,14,10).data);}return out;
 },{expected,selector,expectedIds});
}
async function main(){for(let i=0;i<60;i++){try{if((await fetch(base+'/health')).ok)break;}catch{}if(i===59)throw Error('server unavailable');await wait(200)}
for(const tag of [...changed,...minors]){const url=base+expected[tag],r=await fetch(url),head=await fetch(url,{method:'HEAD'});assert.ok(r.ok&&head.ok,tag+' flag not served');assert.equal(r.headers.get('content-type'),'image/webp');const bytes=Buffer.from(await r.arrayBuffer());assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');assert.deepEqual(bytes,fs.readFileSync(path.join(root,'public',expected[tag].slice(1))));}
const credits=await fetch(base+'/assets/flags/credits.html');assert.equal(credits.status,200);const attribution=await credits.text();assert.match(attribution,/CC BY-SA 4.0/);assert.ok(attribution.includes('Full-bleed adaptation')&&attribution.includes(ottomanSha)&&attribution.includes('186f37474f6d4ddf94872db3aa993a73b6e363ef4fa52920b65e39bd711b452b'));
const tokens={};
for(const [engine,kind] of [[chromium,'chromium'],[webkit,'webkit']]){const browser=await engine.launch({headless:true});try{for(const [orientation,viewport] of [['portrait',{width:390,height:844}],['landscape',{width:844,height:390}]]){
const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});const page=await ctx.newPage();await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('#nations img').first().waitFor();
const ottomanEdges=await checkOttomanFullBleed(page);
const gallery=await checkImages(page,'#nations img',ids);assert.equal(Object.keys(gallery).length,13);
const distances={};for(const a of ['PR','PL','RU','AT','IT'])for(const b of ['PR','PL','RU','AT','IT'])if(a<b){let d=0;for(let i=0;i<gallery[a].length;i++)if(i%4!==3)d+=Math.abs(gallery[a][i]-gallery[b][i]);const v=d/(14*10*3);assert.ok(v>25,a+' and '+b+' too similar '+v);distances[a+'-'+b]=v.toFixed(1);}
assert.ok(await page.locator('a[href="/assets/flags/credits.html"]').isVisible());await page.screenshot({path:path.join(out,kind+'-'+orientation+'-lobby.png')});
await page.goto(base+'/assets/flags/credits.html');await page.locator('article img').first().waitFor();await page.evaluate(async()=>Promise.all(Array.from(document.images).map(x=>x.decode())));await page.screenshot({path:path.join(out,kind+'-'+orientation+'-credits.png'),fullPage:true});await ctx.close();
if(!Object.keys(tokens).length)for(const id of ids){const r=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation:id,name:'Source flag QA '+id})});assert.ok(r.ok);tokens[id]=(await r.json()).token;}
for(const id of ids){const context=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});await context.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),tokens[id]);const p=await context.newPage();await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});await p.locator('#zoomHome').tap();for(let i=0;i<4&&await p.locator('#atlas.mapOnlyOverview').count();i++)await p.locator('#zoomIn').tap();assert.equal(await p.locator('#atlas.mapOnlyOverview').count(),0);
const marker=p.locator('[data-army="'+id+'_1"]');await marker.waitFor({state:'visible'});const flag=marker.locator('[data-formation-flag]');await flag.waitFor({state:'attached'});assert.equal(await flag.getAttribute('href'),expected[id]);assert.equal(await flag.getAttribute('preserveAspectRatio'),'xMidYMid meet');const header=marker.locator('[data-formation-header]');assert.equal(await header.getAttribute('data-open-formation-label'),'true');assert.equal(await header.locator('[data-combined-formation-badge],[data-count-cartouche],ellipse').count(),0);if(id==='PL'){assert.equal(await header.locator('[data-formation-flag-field]').getAttribute('fill'),'#a02135');assert.ok(Math.abs(Number(await flag.getAttribute('width'))/Number(await flag.getAttribute('height'))-256/180)<.0001);}await checkImages(p,'[data-army="'+id+'_1"] [data-formation-flag]',[id]);
if(changed.includes(id)){await p.screenshot({path:path.join(out,kind+'-'+orientation+'-'+id+'-map.png')});for(let zi=0;zi<3;zi++)await p.locator('#zoomIn').tap();await flag.waitFor({state:'attached'});await p.screenshot({path:path.join(out,kind+'-'+orientation+'-'+id+'-close.png')});}
if(id==='PR'){await p.locator('#navDiplomacy').tap();await p.locator('.dipNation[data-nation] img').first().waitFor({state:'attached'});await checkImages(p,'.dipNation[data-nation] img',allIds.filter(x=>x!=='PR'));await p.screenshot({path:path.join(out,kind+'-'+orientation+'-diplomacy.png')});
 // Closing via actual button, then opening standings from the normal command menu.
 const close=p.locator('#closeDiplomacy');if(await close.isVisible())await close.tap();await p.locator('#navMore').tap();await p.getByRole('button',{name:'World rankings'}).tap();await p.locator('#rankingsDialog [data-standings-flag]').first().waitFor();await checkImages(p,'#rankingsDialog [data-standings-flag]',allIds);await p.screenshot({path:path.join(out,kind+'-'+orientation+'-standings.png')});}
await context.close();}
results.push({kind,orientation,all13Lobby:true,all13ActualArmyFlags:true,standings18:true,diplomacy17:true,sourceAssets:14,contrast:distances,ottomanEdges});}
}finally{await browser.close()}}
}
main().then(()=>{fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));console.log(results)}).catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.kill('SIGTERM'));
