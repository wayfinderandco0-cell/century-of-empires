'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),Module=require('node:module');
const file=path.resolve(__dirname,'../server.js'),source=fs.readFileSync(file,'utf8');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-historical-commercial-test-')),save=path.join(dir,'fixture.json');
const prior={SAVE_FILE:process.env.SAVE_FILE,AI_ENABLED:process.env.AI_ENABLED};process.env.SAVE_FILE=save;process.env.AI_ENABLED='1';
test.after(()=>{fs.rmSync(dir,{recursive:true,force:true});for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
function load(){const tail=source.indexOf('\nlet timer;');assert.ok(tail>0);const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(source.slice(0,tail)+`
module.exports={fresh,set:v=>{game=v;dirty()},get:()=>game,save,order,stock,marketView,stateView,aiTurn,aiOfferSurplusTrade,aiReviewTradeOffers,aiOfferComplementaryTreaty,commercialPilotHarbors,commercialPilotTarget,pruneCommercialParcels,nations,PORTS,SEA_LANES,ensureStartingCommanders};`,file);return m.exports;}
function fixture(s,from='MA',to='DK'){
 const g=s.fresh();g.players={qa:{nation:'GB',name:'QA'}};
 Object.assign(g,{elapsedDays:5,treaties:[],treatyOffers:[],tradeOffers:[],wars:[],alliances:[],fleets:{},marketStock:{food:600,iron:600,timber:600},relationChanges:{}});
 s.set(g);for(const n of s.nations){Object.assign(s.stock(n),{food:40,iron:60,timber:60});g.treasury[n]=300;if(n!==from&&n!==to)g.relationChanges[from+':'+n]=-80;}
 const r=from==='MA'?'food':'timber';s.stock(from)[r]=100;s.stock(to)[r]=0;return g;
}
const cmd=(s,n,trace=[])=>msg=>{trace.push(msg);try{s.order({nation:n},msg);return true}catch{return false}};
function offer(s,g,from='MA'){assert.equal(s.aiOfferSurplusTrade(from,Math.floor(g.elapsedDays),40,cmd(s,from)),true);return g.tradeOffers[0];}
test('low but friendly NPC relationship creates one normal priced complementary parcel; actual paid independent accept, private marker, cooldown and saved replay',()=>{
 let s=load(),g=fixture(s);g.relationChanges['MA:DK']=3;
 assert.ok(s.commercialPilotTarget('MA','DK',s.commercialPilotHarbors('MA')),'real public sea graph supports this fixture');
 assert.equal(s.aiOfferComplementaryTreaty('MA',5,cmd(s,'MA')),false,'normal treaty threshold unchanged');
 const o=offer(s,g),q=s.marketView().food;
 assert.deepEqual({to:o.to,resource:o.resource,amount:o.amount,price:o.price},{to:'DK',resource:'food',amount:10,price:Math.floor(10*(q.buy+q.sell)/2)});
 assert.ok(g.aiCommercialParcelOffers[o.id]);assert.ok(!Object.hasOwn(s.stateView('qa'),'aiCommercialParcelOffers'));assert.ok(!Object.hasOwn(o,'pilot'));
 assert.equal(g.treaties.length,0);assert.equal(g.wars.length,0);assert.equal(s.stock('MA').food,100);assert.equal(g.treasury.MA,300);
 s.save();s=load();g=s.get();assert.ok(g.aiCommercialParcelOffers[o.id]);assert.equal(g.aiSurplusTradeDay.MA,5);
 s.aiReviewTradeOffers('DK',40,s.stock('DK'),cmd(s,'DK'));
 assert.equal(s.stock('MA').food,90);assert.equal(s.stock('DK').food,10);assert.equal(g.treasury.MA,300+o.price);assert.equal(g.treasury.DK,300-o.price);
 assert.equal(g.aiCommercialParcelOffers,undefined);assert.equal(g.tradeOffers.length,0);assert.equal(g.relationChanges['MA:DK'],3);assert.equal(g.treaties.length,0);
 assert.equal(s.aiOfferSurplusTrade('MA',14,40,cmd(s,'MA')),false);
});
test('foreign stock, infrastructure, treasury and unknown foreign blockade do not change offer, but independent recipient can reject',()=>{
 const s=load();let shape;
 for(const change of [false,true]){
  const g=fixture(s,'DK','MA');if(change){s.stock('MA').timber=1000;g.treasury.MA=0;for(const p of Object.values(g.provinces))if(p.controller==='MA')p.industry=3;g.wars=[['ES','MA']];g.fleets.unknown={nation:'ES',location:'rabat',route:[],hp:100,shipType:'frigate'};}
  const o=offer(s,g,'DK');assert.equal(o.to,'MA');const view={to:o.to,resource:o.resource,amount:o.amount,price:o.price};if(shape)assert.deepEqual(view,shape);shape=view;
  const initial=s.stock('DK').timber;s.aiReviewTradeOffers('MA',40,s.stock('MA'),cmd(s,'MA'));assert.equal(s.stock('DK').timber,initial-(change?0:10));assert.equal(g.aiCommercialParcelOffers,undefined);
 }
});
test('no new fallback if player-controlled, hostile, negative relation, low reliability, no legal controlled port, own blockade, pending, or too early',()=>{
 const s=load();
 for(const mode of ['senderHuman','targetHuman','war','unfriendly','unreliable','noOwnedHarbor','occupiedHarbor','blockedHarbor','targetHarborLost','noLegalRoute','pending','early','noSurplus','nonComplementary']){
  const g=fixture(s);
  if(mode==='senderHuman'){g.players.m={nation:'DK'};assert.equal(s.aiOfferSurplusTrade('DK',5,40,cmd(s,'DK')),false);continue;}
  if(mode==='targetHuman')g.players.d={nation:'DK'};
  if(mode==='war')g.wars=[['MA','DK']];
  if(mode==='unfriendly')g.relationChanges['MA:DK']=-1;
  if(mode==='unreliable')g.reliability={DK:64};
  if(mode==='noOwnedHarbor')g.provinces.rabat.owner='ES';
  if(mode==='occupiedHarbor')g.provinces.rabat.controller='ES';
  if(mode==='blockedHarbor'){g.wars=[['MA','ES']];g.fleets.blockade={nation:'ES',location:'rabat',route:[],hp:100,shipType:'frigate'};}
  if(mode==='targetHarborLost')for(const id of s.PORTS)if(g.provinces[id].controller==='DK')g.provinces[id].controller='SW';
  if(mode==='noLegalRoute')g.wars=[...new Set(s.SEA_LANES.filter(p=>p.includes('rabat')).map(p=>g.provinces[p.find(id=>id!=='rabat')].controller))].map(n=>['MA',n]);
  if(mode==='pending')g.tradeOffers=[{id:'pending',from:'MA',to:'NL',resource:'food',amount:10,price:10,expires:10}];
  if(mode==='noSurplus')s.stock('MA').food=59;
  if(mode==='nonComplementary'){g.relationChanges['MA:DK']=-80;g.relationChanges['MA:SA']=0;}
  assert.equal(s.aiOfferSurplusTrade('MA',mode==='early'?4:5,40,cmd(s,'MA')),false,mode);
  assert.equal(g.aiCommercialParcelOffers,undefined);
 }
});
test('late resource depletion, loss of legal harbor, blockade and hostility revalidate before payment without disclosing private reason',()=>{
 const s=load();
 for(const mode of ['stock','blockade','occupation','war','standing','reliability']){
  const g=fixture(s,'DK','MA'),o=offer(s,g,'DK');
  if(mode==='stock')s.stock('DK').timber=69;
  if(mode==='blockade'){g.wars=[['DK','ES']];for(const id of s.PORTS)if(g.provinces[id].controller==='DK')g.fleets[id]={nation:'ES',location:id,route:[],shipType:'frigate',hp:100};}
  if(mode==='occupation')for(const id of s.PORTS)if(g.provinces[id].controller==='DK')g.provinces[id].controller='SW';
  if(mode==='war')g.wars=[['DK','MA']];
  if(mode==='standing')g.relationChanges['DK:MA']=-1;
  if(mode==='reliability')g.reliability={MA:64};
  const before=[s.stock('DK').timber,s.stock('MA').timber,g.treasury.DK,g.treasury.MA];
  assert.throws(()=>s.order({nation:'MA'},{action:'trade_accept',offer:o.id}),/^Error: Trade cannot be completed\.$/);
  assert.deepEqual([s.stock('DK').timber,s.stock('MA').timber,g.treasury.DK,g.treasury.MA],before);
  assert.equal(g.aiCommercialParcelOffers,undefined);assert.equal(g.tradeOffers.length,0);
 }
});
test('human claim and expiry revoke pilot pending offers, later human receiver may explicitly choose, ordinary offers stay unchanged',()=>{
 const s=load();
 for(const mode of ['senderClaim','expiry','cancel','reject','receiverClaim']){
  const from=mode==='receiverClaim'?'MA':'DK',to=mode==='receiverClaim'?'DK':'MA',g=fixture(s,from,to),o=offer(s,g,from);
  if(mode==='senderClaim'){g.players.d={nation:'DK'};s.pruneCommercialParcels();}
  if(mode==='expiry'){g.elapsedDays=o.expires;s.pruneCommercialParcels();}
  if(mode==='cancel')s.order({nation:from},{action:'trade_cancel',offer:o.id});
  if(mode==='reject')s.order({nation:to},{action:'trade_reject',offer:o.id});
  if(mode==='receiverClaim'){g.players.d={nation:'DK'};s.pruneCommercialParcels();assert.equal(g.tradeOffers.length,1);assert.equal(s.stock('DK').food,0);const view=s.stateView('d');assert.ok(view.tradeOffers.some(x=>x.id===o.id));assert.equal(Object.hasOwn(view,'aiCommercialParcelOffers'),false);assert.notEqual(view.tradeOffers.find(x=>x.id===o.id).pilot,true);s.order(g.players.d,{action:'trade_accept',offer:o.id});assert.equal(s.stock('DK').food,10);}
  assert.equal(g.aiCommercialParcelOffers,undefined);assert.equal(g.tradeOffers.length,0);
 }
 const g=fixture(s);g.treaties=[{type:'trade',from:'MA',to:'AT'}];s.stock('MA').food=100;assert.equal(s.aiOfferSurplusTrade('MA',5,40,cmd(s,'MA')),true);assert.equal(g.tradeOffers[0].to,'AT');assert.equal(g.aiCommercialParcelOffers,undefined,'existing established trade is untouched');
});

test('Exact isolated commercial pilot inverse retains #242 runtime SHA256',()=>{const crypto=require('node:crypto'),old=require('./commercial-pilot-compat.cjs').preCommercialPilotServer(require('./cumulative-dutch-compat.cjs').preCumulativeDutch('server.js',require('./cumulative-swedish-compat.cjs').preCumulativeSwedish('server.js',require('./iberian-continuous-relief-compat.cjs').preContinuousReliefServer(source))));assert.equal(crypto.createHash('sha256').update(old).digest('hex'),'704c3b9c850211ef827d1a62db9d39e5fa20bb2b0b1ca978ad64b69a395b053d','actual isolated AI inverse retains exact #245 plus independently verified sprite allowlist');const history=require('./cumulative-minor-compat.cjs').preCumulativeMinor('server.js',source);assert.equal(crypto.createHash('sha256').update(history).digest('hex'),'59b1fc3a2a40c30be76dd676bbf9f57b9456fd34134feee1668674b993662561');});
test('actual HTTP human claim cancels private NPC pilot parcel immediately, preserved on disk', {timeout:20000}, async()=>{
 const {spawn}=require('node:child_process'),{once}=require('node:events'),net=require('node:net');const s=load(),g=fixture(s,'DK','MA'),o=offer(s,g,'DK');s.save();
 const port=await new Promise((resolve,reject)=>{const socket=net.createServer();socket.once('error',reject);socket.listen(0,'127.0.0.1',()=>{const port=socket.address().port;socket.close(()=>resolve(port));});});
 const child=spawn(process.execPath,[file],{cwd:path.dirname(file),env:{...process.env,PORT:String(port),DAY_SEC:'86400',AI_ENABLED:'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:['ignore','ignore','pipe']});let errors='';child.stderr.on('data',d=>errors+=d);
 const base='http://127.0.0.1:'+port;let claimedToken;
 try{
  let online=false;for(let i=0;i<70&&!online;i++){try{online=(await fetch(base+'/health')).ok}catch{}if(!online)await new Promise(r=>setTimeout(r,100));}assert.ok(online,errors);
  const r=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation:'DK',name:'Claimed DK'})});assert.equal(r.status,200);const joined=await r.json();assert.ok(joined.token);claimedToken=joined.token;
  assert.equal(joined.state.tradeOffers.some(x=>x.id===o.id),false);assert.equal(Object.hasOwn(joined.state,'aiCommercialParcelOffers'),false);
  // /api/join responds before its existing synchronous save/atomic rename.
  // Await the durable claimed token, rather than racing the network response.
  // The immediate response above still must show the offer revoked and hidden.
  let disk;for(let i=0;i<100;i++){disk=JSON.parse(fs.readFileSync(save,'utf8'));if(disk.players?.[joined.token]?.nation==='DK')break;await new Promise(resolve=>setTimeout(resolve,30));}assert.equal(disk.players?.[joined.token]?.nation,'DK','claimed seat durably saved within three seconds');assert.equal(disk.tradeOffers.some(x=>x.id===o.id),false);assert.equal(disk.aiCommercialParcelOffers,undefined);assert.equal(disk.treasury.DK,300);assert.equal(disk.treasury.MA,300);
 }finally{if(child.exitCode===null){const ended=once(child,'exit');child.kill('SIGTERM');await ended;}}
 assert.equal(errors,'');
 const restarted=spawn(process.execPath,[file],{cwd:path.dirname(file),env:{...process.env,PORT:String(port),DAY_SEC:'86400',AI_ENABLED:'0',SAVE_FILE:save,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:['ignore','ignore','pipe']});let restartErrors='';restarted.stderr.on('data',d=>restartErrors+=d);
 try{let online=false;for(let i=0;i<70&&!online;i++){try{online=(await fetch(base+'/health')).ok}catch{}if(!online)await new Promise(r=>setTimeout(r,100));}assert.ok(online,restartErrors);
 const response=await fetch(base+'/api/state',{headers:{authorization:'Bearer '+claimedToken}});assert.equal(response.status,200);const state=await response.json();assert.equal(state.tradeOffers.some(x=>x.id===o.id),false);assert.equal(Object.hasOwn(state,'aiCommercialParcelOffers'),false);const disk=JSON.parse(fs.readFileSync(save,'utf8'));assert.equal(disk.players[claimedToken].nation,'DK');assert.equal(disk.aiCommercialParcelOffers,undefined);assert.equal(disk.treasury.DK,300);assert.equal(disk.treasury.MA,300);
 }finally{if(restarted.exitCode===null){const ended=once(restarted,'exit');restarted.kill('SIGTERM');await ended;}}assert.equal(restartErrors,'');
});
