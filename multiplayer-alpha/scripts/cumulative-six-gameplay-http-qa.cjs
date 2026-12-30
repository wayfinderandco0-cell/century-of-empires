'use strict';
// Isolated actual server and authenticated HTTP, no production or remote persistence.
const {spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-cumulative-minor-http-')),save=path.join(dir,'campaign.json'),port=18995,base='http://127.0.0.1:'+port;
let proc;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,timeout=20000){const start=Date.now();while(Date.now()-start<timeout){const value=await fn();if(value)return value;await sleep(100);}throw Error('Timeout waiting for actual server state');}
async function request(route,token,body){const r=await fetch(base+route,{method:body?'POST':'GET',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
async function ok(route,token,body){const r=await request(route,token,body);assert.ok(r.status>=200&&r.status<300,JSON.stringify(r));return r.data;}
const state=t=>ok('/api/state',t),order=(t,b)=>ok('/api/order',t,b);
async function start(){proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),DAY_SEC:'86400',REALTIME_SCALE:'1',AI_ENABLED:'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=>{try{return (await fetch(base+'/health')).ok}catch{return false}});}
async function stop(){if(!proc)return;const p=proc;proc=null;if(p.exitCode===null){const ended=once(p,'exit');p.kill('SIGTERM');await ended;}}
async function verifyMapAndAssets(){
 const response=await fetch(base+'/api/world',{headers:{'accept-encoding':'gzip'}});assert.equal(response.status,200);assert.equal(response.headers.get('content-encoding'),'gzip');const data=await response.json();
 const proof=require('../data/eastern-river-detail-1780-source.json'),rivers=data.routeAtlas.hydrography.extraInlandDetail.rivers,crypto=require('node:crypto');assert.equal(data.regions.length,122);assert.equal(Object.keys(data.routeAtlas.sea).length,124);assert.equal(Object.keys(data.routeAtlas.portApproaches).length,56);assert.equal(Object.keys(rivers).length,13);
 const source=require('../data/world.json'),v=require('../test/vaga-luga-gameplay-seams-compat.cjs'),old=v.priorData('world',source),by=new Map(old.regions.map(r=>[r.id,r]));assert.equal(data.regions.reduce((n,r)=>n+r.landNeighbors.length,0)/2,207);assert.deepEqual(data.regions.map(r=>[r.id,r.owner]),source.regions.map(r=>[r.id,r.owner]));for(const r of data.regions){assert.equal(r.path,source.regions.find(a=>a.id===r.id).path);assert.equal(r.owner,by.get(r.id).owner);}for(const r of data.regions){const p=by.get(r.id);assert.deepEqual([r.x,r.y],[p.x,p.y]);}const expectedAtlas={...require('../data/route-atlas-1780.json'),terrainLand:require('../data/terrain-land-routes-1780.json').records};assert.equal(crypto.createHash('sha256').update(JSON.stringify(data.routeAtlas)).digest('hex'),crypto.createHash('sha256').update(JSON.stringify(expectedAtlas)).digest('hex'),'all actual route atlas data including all anchors unchanged');for(const m of v.proof.features)assert.deepEqual(rivers[m.name],[m.arc.map(q=>q.split(',').map(Number))]);
 for(const [name,feature] of Object.entries(proof.features))assert.equal(crypto.createHash('sha256').update(JSON.stringify(rivers[name])).digest('hex'),feature.sha256);
 const exact=await fetch(base+'/api/world?version='+data.worldVersion,{headers:{'accept-encoding':'gzip'}});assert.equal(exact.status,200);assert.match(exact.headers.get('cache-control'),/immutable/);assert.equal((await fetch(base+'/api/world?version='+data.worldVersion,{headers:{'accept-encoding':'gzip','if-none-match':exact.headers.get('etag')}})).status,304);
 const html=await (await fetch(base+'/')).text();assert.ok(!/<img[^>]+src=["']\/assets\/(?:history\/|land\/land-units-(?:DK|SA|CH|MA|MT|RG)\.webp)/i.test(html),'new artwork is not eagerly embedded');
 const urls=['/assets/land/land-units-DK.webp','/assets/land/land-units-SA.webp','/assets/land/land-units-CH.webp','/assets/land/land-units-MA.webp','/assets/land/land-units-MT.webp','/assets/land/land-units-RG.webp',...['ruler_dk','dk_wilhelm_von_huth','ruler_sa','ruler_mt','sa_victor_emmanuel','sa_carlo_felice','ruler_ma','ch_niklaus_friedrich_von_steiger','rg_rudjer_boscovich'].map(id=>'/assets/history/'+id+'.webp')];
 for(const url of urls){const res=await fetch(base+url);assert.equal(res.status,200);assert.equal(res.headers.get('content-type'),'image/webp');const bytes=Buffer.from(await res.arrayBuffer()),expected=fs.readFileSync(path.join(__dirname,'../public',url));assert.deepEqual(bytes,expected);assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal((await fetch(base+url,{headers:{'if-none-match':res.headers.get('etag')}})).status,304);if(url.includes('/history/')){assert.match(res.headers.get('cache-control'),/public,max-age=3600/);const head=await fetch(base+url,{method:'HEAD'});assert.equal(head.status,200);assert.equal(+head.headers.get('content-length'),bytes.length);assert.equal((await head.arrayBuffer()).byteLength,0);}}
 for(const url of ['/assets/history/unknown.webp','/assets/land/land-units-XX.webp'])assert.equal((await fetch(base+url)).status,404);
 console.log(JSON.stringify({worldVersion:data.worldVersion,easternRivers:true,vagaLugaExact:true,ownershipPreserved:true,roads:207,gzip:true,immutableCache:true,exactLazyAssetEndpoints:urls.length,portraitEndpoints:9,nationalSpriteAtlases:6,nationalSpriteCells:54}));
 return data.worldVersion;
}

const army=(id,location,extra={})=>({id,nation:'GB',location,troops:10,morale:100,unitType:'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null,...extra});
const ship=(id,nation,hp,shipType)=>({id,nation,shipType,location:'london',hp,route:[],arriveAt:0});
(async()=>{
 await start();const initialVersion=await verifyMapAndAssets();const gb=(await ok('/api/join',null,{nation:'GB',name:'Private combined QA'})).token,fr=(await ok('/api/join',null,{nation:'FR',name:'Private rival QA'})).token;await stop();
 let g=JSON.parse(fs.readFileSync(save));g.wars=[['GB','FR']];g.alliances=[];g.elapsedDays=1;g.armies.GB_1.battleExperience=3;
 g.armies.routed=army('routed','oxford',{status:'routed',morale:35,paceFatigue:65,battleExperience:3});
 g.armies.center=army('center','plymouth',{battleExperience:6});g.provinces.plymouth.recruitmentCenter=1;g.autoRecruit={GB:{plymouth:{enabled:true,phase:0,nextDay:1}}};
 g.treasury.GB=1000;g.resources??={};g.resources.GB={food:100,iron:100,timber:100};
 g.fleets={qa_veteran:{...ship('qa_veteran','GB',150,'line'),battleExperience:6,commander:'rodney'},qa_enemy:ship('qa_enemy','FR',1,'transport')};
 for(const a of Object.values(g.armies))if(a.commander==='rodney')delete a.commander;
 g.commanders??={};g.commanders.rodney={id:'rodney',name:'George Rodney',nation:'GB',status:'assigned',army:'qa_veteran',location:'london',specialty:'naval',bonus:.1,battleExperience:6,completedBattleCount:6,recordedCommands:1};
 fs.writeFileSync(save,JSON.stringify(g));await start();
 const first=await until(async()=>{const s=await state(gb);return s.armies.center?.troops===11&&s.commanders.find(l=>l.id==='rodney')?.completedBattleCount===7?s:null;});
 assert.ok(Math.abs(first.armies.center.battleExperience*11-60)<1e-8);assert.equal(first.fleets.qa_veteran.battleExperience,6);assert.equal(first.autoRecruit.plymouth.enabled,true);
 await order(gb,{action:'march',army:'GB_1',destination:'oxford'});await order(gb,{action:'pause_movement',army:'GB_1'});await order(gb,{action:'set_movement_pace',army:'GB_1',forced:true});
 await order(gb,{action:'withdraw_routed',army:'routed',destination:'london'});const failed=await request('/api/order',gb,{action:'set_movement_pace',army:'routed',forced:true});assert.equal(failed.status,400);
 const before=await state(gb);assert.ok(before.armies.GB_1.forcedPace);assert.ok(before.armies.GB_1.pausedAt);assert.equal(before.armies.routed.forcedPace,undefined);assert.equal(before.armies.routed.battleExperience,3);assert.equal((await state(fr)).autoRecruit,undefined);
 await stop();await start();const after=await state(gb);assert.equal(after.worldVersion,initialVersion);assert.equal(after.armies.GB_1.arriveAt,before.armies.GB_1.arriveAt);assert.equal(after.armies.GB_1.pausedAt,before.armies.GB_1.pausedAt);assert.equal(after.armies.GB_1.forcedPace,true);assert.equal(after.armies.center.battleExperience,before.armies.center.battleExperience);assert.equal(after.commanders.find(l=>l.id==='rodney').completedBattleCount,7);
 await stop();g=JSON.parse(fs.readFileSync(save));for(let i=0;i<6;i++)g.fleets['hostile'+i]=ship('hostile'+i,'FR',150,'line');fs.writeFileSync(save,JSON.stringify(g));await start();
 const memorial=await until(async()=>{const s=await state(gb);return s.characterMemorials.find(m=>m.id==='rodney');});assert.equal(memorial.completedBattles,7);assert.equal(memorial.commands,1);assert.equal((await state(fr)).characterMemorials.length,0);
 await stop();await start();const restored=(await state(gb)).characterMemorials.filter(m=>m.id==='rodney');assert.equal(restored.length,1);assert.equal(restored[0].completedBattles,7);
 console.log(JSON.stringify({actualHttp:true,saveReload:true,pace:true,routedPaceRejected:true,recruitExperience:true,memorialCompletedBattles:7,rivalPrivacy:true}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true})});
