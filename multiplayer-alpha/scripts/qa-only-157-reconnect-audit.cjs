/* QA only: exact production source; disposable campaign and HTTP reconnect. */
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events');
const root=path.join(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-157-audit-')),save=path.join(dir,'campaign.json'),url='http://127.0.0.1:18791',proof={},tokens={},results=[];let server;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,timeout=55000){let last;const start=Date.now();while(Date.now()-start<timeout){try{last=await fn();if(last)return last;}catch(e){last=e.message;}await sleep(150);}throw Error('Timed out '+label+': '+JSON.stringify(last));}
async function req(endpoint,body,token){const r=await fetch(url+endpoint,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {ok:r.ok,status:r.status,data:await r.json()};}
async function state(n){const r=await req('/api/state',null,tokens[n]);assert.ok(r.ok);return r.data;}
async function order(n,body,ok=true){const r=await req('/api/order',body,tokens[n]);assert.equal(r.ok,ok,n+' '+body.action+': '+r.data.error);return r.data;}
async function boot(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:'18791',DAY_SEC:'86400',REALTIME_SCALE:'.4',AI_ENABLED:'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});await until(async()=> (await req('/health')).ok,'boot',18000);}
async function stop(){if(server&&server.exitCode===null){const e=once(server,'exit');server.kill('SIGTERM');await e;}}
function hasWar(s,a,b){return s.wars.some(w=>w.includes(a)&&w.includes(b));}
const move=(u,loc)=>Object.assign(u,{location:loc,status:'stationed',route:[],origin:null,arriveAt:0,departAt:0,troops:32,morale:90});
async function reconnect(n){const r=await req('/api/join',{nation:n,name:'QA '+n,joinProof:proof[n]});assert.ok(r.ok);assert.equal(r.data.token,tokens[n]);assert.equal(r.data.recovered,true);return r.data.state;}
async function main(){
 await boot();for(const n of ['SW','RU','PL','GB','IT']){proof[n]=crypto.randomBytes(32).toString('hex');const r=await req('/api/join',{nation:n,name:'QA '+n,joinProof:proof[n]});assert.ok(r.ok);tokens[n]=r.data.token;}await stop();
 const g=JSON.parse(fs.readFileSync(save));g.wars=[];g.treaties=[];g.alliances=[];g.coalitions=[];g.protectorates=[];g.battles={};g.roadEngagements={};
 move(g.armies.SW_1,'helsinki');Object.assign(g.armies.SW_1,{status:'marching',origin:'helsinki',route:['stockholm'],departAt:Date.now(),arriveAt:Date.now()+4000,attackAuthorized:true});
 move(g.armies.GB_1,'london');move(g.armies.RU_1,'moscow');move(g.armies.PL_1,'warsaw');
 for(const [id,a] of Object.entries(g.armies))if(!['SW_1','RU_1','PL_1','GB_1'].includes(id)&&['london','oxford','manchester','edinburgh','helsinki','st_petersburg','pskov','vilnius'].includes(a.location))delete g.armies[id];
 // Old valid first leg, invalid legacy shortcut after it. Retained prefix must survive process restart.
 move(g.armies.IT_1,'florence');Object.assign(g.armies.IT_1,{route:['milan','turin','florence'],status:'marching',origin:'florence',departAt:Date.now(),arriveAt:Date.now()+8000,attackAuthorized:true});
 // Turin is historical Savoy; no explicit consent in old save. Keep maneuver on owned land and halt on border.
 fs.writeFileSync(save,JSON.stringify(g));await boot();
 let sw=await reconnect('SW'),it=await reconnect('IT');assert.equal(sw.armies.SW_1.location,'helsinki');assert.equal(sw.armies.SW_1.status,'stationed');assert.deepEqual(sw.armies.SW_1.route,[]);assert.deepEqual(it.armies.IT_1.route,['milan','turin']);assert.equal(it.armies.IT_1.location,'florence');assert.equal(sw.wars.length,0);
 let wrong=await req('/api/join',{nation:'RU',name:'QA wrong',joinProof:proof.SW});assert.equal(wrong.ok,false);wrong=await req('/api/join',{nation:'SW',name:'QA replay'});assert.equal(wrong.ok,false);
 const anon=(await req('/api/state')).data;assert.equal(Object.keys(anon.armies).length,0);assert.equal(Object.keys(anon.fleets).length,0);assert.deepEqual(anon.resources,{});
 results.push({oldInvalidImmediateHalt:true,oldValidPrefixPreserved:true,exactProofRecovery:true,noWrongNationRecovery:true,noNameOnlyRecovery:true,anonymousFormationPrivacy:true});
 // A legal multi-leg UK march and real passage + coalition diplomacy with independent seats.
 await order('GB',{action:'march',army:'GB_1',destination:'edinburgh'});let gb=await state('GB');const route=[...gb.armies.GB_1.route];assert.equal(route.at(-1),'edinburgh');assert.ok(route.length>=2);
 await order('SW',{action:'offer_alliance',target:'RU'});await order('RU',{action:'accept_alliance',target:'SW'});
 await order('SW',{action:'create_coalition',name:'QA Northern Accord'});let coalition=(await state('SW')).coalitions.find(c=>c.name==='QA Northern Accord');assert.ok(coalition);
 await order('SW',{action:'invite_coalition',target:'RU'});await order('RU',{action:'join_coalition',coalition:coalition.id});
 await order('SW',{action:'treaty_offer',target:'RU',type:'passage'});await order('RU',{action:'treaty_accept',target:'SW',type:'passage'});
 await order('SW',{action:'march',army:'SW_1',destination:'pskov'});sw=await state('SW');assert.deepEqual(sw.armies.SW_1.route,['st_petersburg','pskov']);let ru=await state('RU');assert.deepEqual(ru.armies.SW_1.route,['st_petersburg','pskov']);assert.equal(ru.armies.SW_1.consentedRoute,undefined);
 // Real process restart while legal orders and relationships in flight; exact token/proof recovery.
 await stop();await boot();sw=await reconnect('SW');ru=await reconnect('RU');gb=await reconnect('GB');await reconnect('PL');assert.ok(sw.coalitions.some(c=>c.members.includes('SW')&&c.members.includes('RU')));assert.ok(sw.treaties.some(t=>t.type==='passage'&&[t.from,t.to].includes('RU')&&[t.from,t.to].includes('SW')));assert.equal(sw.armies.SW_1.route.at(-1),'pskov');assert.equal(gb.armies.GB_1.route.at(-1),'edinburgh');assert.deepEqual(ru.armies.SW_1.route,sw.armies.SW_1.route);
 // Leaving coalition then alliance while passage still valid removes precise route from former ally.
 await order('SW',{action:'leave_coalition'});await order('SW',{action:'leave_alliance',target:'RU'});ru=await state('RU');assert.ok(ru.armies.SW_1);assert.deepEqual(ru.armies.SW_1.route,[]);assert.ok(!ru.armies.SW_1.consentedRoute);
 await order('RU',{action:'treaty_end',target:'SW',type:'passage',immediate:true});
 sw=await until(async()=>{const s=await state('SW');return s.armies.SW_1?.status==='stationed'?s:null;},'revoked passage halted');assert.equal(sw.armies.SW_1.location,'helsinki');assert.equal(hasWar(sw,'SW','RU'),false);assert.equal(sw.provinces.st_petersburg.controller,'RU');assert.equal(sw.provinces.pskov.controller,'RU');
 gb=await until(async()=>{const s=await state('GB');return Object.values(s.armies).some(a=>a.nation==='GB'&&a.location==='edinburgh'&&a.status==='stationed')?s:null;},'legal GB arrival');
 it=await until(async()=>{const s=await state('IT');return s.armies.IT_1?.status==='stationed'?s:null;},'legacy prefix halt');assert.equal(it.armies.IT_1.location,'milan');assert.equal(hasWar(it,'IT','SA'),false);assert.equal(it.provinces.turin.controller,'SA');
 results.push({ukMultiLegRoute:route,ukArrivalAfterRestart:true,actualFiveSeatsReconnect:true,coalitionAndTreatyPersist:true,alliedCourseBeforeAndAfterRestart:true,formerAllyCourseRemoved:true,passageRevokedNoWar:true,legacyPrefixArrivedThenHalted:true});
 console.log(JSON.stringify({results}));
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true})});
