'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm'),crypto=require('node:crypto'),{createRequire}=require('node:module'),{spawn}=require('node:child_process'),net=require('node:net');
const file=path.resolve(__dirname,'../server.js'),source=fs.readFileSync(file,'utf8'),prior=require('./server-cpu-compat.cjs').preCpuServer(source);
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-state-cpu-test-'));test.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
const blob=s=>crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+Buffer.byteLength(s)+'\0'),Buffer.from(s)])).digest('hex');
const clock=Date.UTC(1780,0,1),boundary="boot().catch(e=>{console.error('Campaign startup failed:',e.message);process.exit(1)});";
function load(src){
 class FixedDate extends Date{constructor(...a){super(...(a.length?a:[clock]))}static now(){return clock}}
 const ctx={require:createRequire(file),__dirname:path.dirname(file),__filename:file,process:{env:{AI_ENABLED:'0',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(temp,'not-created.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},on:()=>{},exit:()=>{throw Error('unexpected exit')}},Date:FixedDate,console,Buffer,URL,fetch:()=>{throw Error('offline fixture')},setTimeout,clearTimeout,setInterval,clearInterval};
 const bridge=`
const originalState=stateView,originalRank=rankings,originalEconomy=economyReport,originalBlocked=blockadedPorts;let calls={state:0,rank:0,economy:0,blocked:0};
stateView=(...args)=>{calls.state++;return originalState(...args)};
rankings=(...args)=>{calls.rank++;return originalRank(...args)};
economyReport=(...args)=>{calls.economy++;return originalEconomy(...args)};
blockadedPorts=(...args)=>{calls.blocked++;return originalBlocked(...args)};
function oldFrame(){const snapshot=JSON.stringify(stateView(''));for(const c of listeners){try{const payload=c.token?JSON.stringify(stateView(c.token)):snapshot;c.res.write('event: state\\ndata: '+payload+'\\n\\n')}catch(e){listeners.delete(c)}}}
const frame=typeof broadcastStateFrame==='function'?broadcastStateFrame:oldFrame;
let writes=[];
globalThis.qa={fresh:()=>{game=fresh();migrateTerritoryState(game,WORLD);initializeMinorPolities(game);initializeDenmarkNorway(game,WORLD);ensureStartingCommanders();game.players={gb:{nation:'GB',name:'QA Britain',joinedAt:Date.now(),chatScope:'scope-GB'},pr:{nation:'PR',name:'QA Prussia',joinedAt:Date.now(),chatScope:'scope-PR'}};stock('GB').food=177;stock('PR').food=223;game.treasury.GB=333;game.treasury.PR=555;return JSON.stringify(game)},set:s=>{game=JSON.parse(s);navalPositionFrame=null;listeners.clear();},get:()=>game,snapshot:()=>JSON.stringify(game),view:t=>JSON.stringify(stateView(t)),blockaded:()=>JSON.stringify(blockadedPorts()),checkVictory,order,ports:[...PORTS],nations,BYID,resetCalls:()=>{calls={state:0,rank:0,economy:0,blocked:0}},calls:()=>calls,
 frames:tokens=>{writes=[];listeners.clear();for(const token of tokens){const c={token,res:{write:s=>{if(token==='throw')throw Error('closed');writes.push([token,s]);return true}}};listeners.add(c);}frame();return JSON.stringify({writes,listeners:listeners.size});}
};`;
 assert.equal(src.split(boundary).length,2);vm.createContext(ctx);vm.runInContext(src.replace(boundary,bridge),ctx,{filename:file});return ctx.qa;
}
function paired(){const before=load(prior),after=load(source),snapshot=before.fresh();before.set(snapshot);after.set(snapshot);return {before,after,reset:s=>{before.set(s);after.set(s)},snapshot};}
// The exact #206 source inverse predates the explicitly added Gazette and
// memorial schema. Preserve byte equality for every OLD key and SSE delimiter,
// while checking these new fields independently (not blanket normalization).
function projectJournalView(raw){
 const v=JSON.parse(raw);
 assert.deepEqual(v.characterMemorials,[],'this historical CPU fixture has no deceased characters');
 assert.deepEqual(v.gazette,[],'this historical CPU fixture has no major public dispatches');
 delete v.characterMemorials;delete v.gazette;
 for(const a of Object.values(v.armies||{})){
  if(Object.hasOwn(a,'marchComponentSpeed')){assert.equal(a.nation,v.player?.nation);assert.ok(Number.isFinite(a.marchComponentSpeed)&&a.marchComponentSpeed>0);delete a.marchComponentSpeed;}
  if(Object.hasOwn(a,'visibleFormationId')){assert.notEqual(a.nation,v.player?.nation);assert.equal(v.armies[a.visibleFormationId]?.nation,a.nation);delete a.visibleFormationId;}
 }

 return JSON.stringify(v);
}
function compareCPUArchive(before,after){
 if(typeof before!=='string'||typeof after!=='string'){assert.equal(JSON.stringify(before),JSON.stringify(after));return;}
 const old=JSON.parse(before),now=JSON.parse(after);
 if(old&&Object.hasOwn(old,'player')){assert.equal(projectJournalView(after),before);return;}
 if(old&&Array.isArray(old.writes)){
  const prefix='event: state\ndata: ',suffix='\n\n';
  now.writes=now.writes.map(([token,frame])=>{
   assert.ok(frame.startsWith(prefix)&&frame.endsWith(suffix),'SSE event name and delimiters unchanged');
   return [token,prefix+projectJournalView(frame.slice(prefix.length,-suffix.length))+suffix];
  });
  assert.equal(JSON.stringify(now),before);return;
 }
 if(old&&old.version===1&&Object.hasOwn(now,'gazette')){
  // Actual victory/elimination events from this fixture are public journal
  // additions; all old scores, state, and ordinary log bytes must remain exact.
  const expected=old.log.filter(e=>e.message.startsWith('EMPIRE FALLEN:')||
   (old.winner?.type==='solo'&&e.message===old.winner.name+' won the campaign!'))
   .map(e=>({at:e.at,message:e.message,art:'occupation',campaignDay:0}));
  assert.deepEqual(now.gazette,expected);
  delete now.gazette;
  assert.equal(JSON.stringify(now),before);return;
 }
 assert.equal(after,before);
}
const both=(p,fn)=>{let a=fn(p.before),b=fn(p.after);compareCPUArchive(a,b);return b;};
test('Exact optimization inverse retains #206 server blob; all prior historical proof checks remain unchanged',()=>assert.equal(blob(prior),'cc7af69a82454f1d2ab7291121c46aadcc536037'));
test('Per-view state is byte-equivalent for anonymous, invalid token and separate authenticated nations; no private cross-view data',()=>{
 const p=paired();const state=JSON.parse(p.snapshot);state.alliances=[['GB','FR']];state.wars=[['GB','ES'],['PR','AT']];state.treaties=[{from:'GB',to:'PT',type:'trade'}];state.marketStock={food:450,iron:500,timber:550};state.messages=[{id:'private',from:'GB',to:'FR',recipients:['GB','FR'],recipientSeats:['scope-GB'],text:'private QA only',at:clock}];state.tradeOffers=[{id:'trade',from:'GB',to:'PR',resource:'food',amount:10,price:15,expires:5}];state.nationalReports={GB:[{seq:1,message:'private Britain report'}],PR:[{seq:2,message:'private Prussia report'}]};p.reset(JSON.stringify(state));
 for(const token of ['','bad','gb','pr']){const raw=both(p,q=>q.view(token)),v=JSON.parse(raw);if(!['gb','pr'].includes(token)){assert.equal(v.player,null);for(const k of ['armies','fleets','resources','treasury','queues','messages','tradeOffers','treaties','peaceOffers','commanders','visibleProvinces'])assert.equal(Object.keys(v[k]||{}).length,0,k);}else{const nation=token.toUpperCase();assert.equal(v.player.nation,nation);assert.deepEqual(Object.keys(v.treasury),[nation]);assert.deepEqual(Object.keys(v.resources),[nation]);assert.equal(v.nationalReport.events[0].seq,token==='gb'?1:2);assert.equal(v.messages.length,token==='gb'?1:0);}}
 // No revision bump on this deliberately malformed test mutation: a subsequent view
 // must still recompute the current real state, not reuse an earlier viewer or report.
 for(const q of [p.before,p.after]){q.get().treasury.GB+=41;q.get().provinces.london.industry=2;q.get().alliances=[];q.get().marketStock.food=777;}
 const updated=JSON.parse(both(p,q=>q.view('gb')));assert.equal(updated.treasury.GB,374);assert.equal(updated.market.food.available,777);assert.ok(!updated.alliances.length);
});
test('Blockade order and exact old behavior under stale/duplicate war entries, alliances, malformed non-port fleet, zero hull and control changes',()=>{
 const p=paired(),g=JSON.parse(p.snapshot);g.fleets={
  fr:{id:'fr',nation:'FR',shipType:'frigate',location:'london',route:[],hp:100},
  pr:{id:'pr',nation:'PR',shipType:'frigate',location:'london',route:[],hp:0},
  at:{id:'at',nation:'AT',shipType:'frigate',location:'amsterdam',route:['london'],hp:100},
  invalid:{id:'invalid',nation:'FR',location:'not-a-port'}
 };g.wars=[['GB','FR'],['FR','GB'],['GB','FR','PR'],['ZZ','GB']];g.alliances=[['GB','FR']];p.reset(JSON.stringify(g));
 assert.ok(JSON.parse(both(p,q=>q.blockaded())).includes('london'),'zero hull legacy blockade until cleanup preserved');
 for(const q of [p.before,p.after]){q.get().alliances.push(['GB','PR']);}assert.ok(!JSON.parse(both(p,q=>q.blockaded())).includes('london'));
 for(const q of [p.before,p.after]){q.get().provinces.london.controller='PR';q.get().alliances=[];}assert.ok(JSON.parse(both(p,q=>q.blockaded())).includes('london'),'current controller and stale triple war interpreted identically');
});
test('No impossible-victory ranking passes, live solo/coalition and pending surrender preserve exact scoring/selection/state',()=>{
 const p=paired();p.before.resetCalls();p.after.resetCalls();both(p,q=>{q.checkVictory();return q.snapshot();});assert.equal(p.before.calls().rank,2);assert.equal(p.after.calls().rank,0);
 for(const mode of ['solo','coalition','settlement']){
  const g=JSON.parse(p.snapshot);g.players={};const ids=Object.keys(g.provinces);
  for(let i=0;i<ids.length;i++){let n=mode==='solo'?i<78?'FR':'AT':i<55?'FR':i<107?'PR':'AT';g.provinces[ids[i]].owner=n;g.provinces[ids[i]].controller=n;}
  g.coalitions=mode==='solo'?[]:[{id:'low',name:'First alliance',members:['FR','PR']},{id:'high',name:'Higher scoring stale overlapping coalition',members:['FR','PR','AT']}];g.surrenderSettlements=mode==='settlement'?[{id:'pending',winner:'FR',defeated:'AT',provinces:[]}]:[];
  p.reset(JSON.stringify(g));const out=JSON.parse(both(p,q=>{q.checkVictory();return q.snapshot();}));
  if(mode==='solo')assert.equal(out.winner?.nation,'FR');if(mode==='coalition')assert.equal(out.winner?.name,'Higher scoring stale overlapping coalition');if(mode==='settlement')assert.equal(out.winner,undefined);
 }
});
test('SSE idle skips useless serialization; mixed anonymous/authenticated, duplicate anonymous, invalid and disconnected listener frames stay exact',()=>{
 const p=paired(),g=JSON.parse(p.snapshot);delete g.marketStock;p.reset(JSON.stringify(g));p.before.resetCalls();p.after.resetCalls();assert.equal(p.before.frames([]),p.after.frames([]));assert.equal(p.before.calls().state,1);assert.equal(p.after.calls().state,0);assert.equal(p.before.snapshot(),p.after.snapshot(),'lazy default market initialization retained');
 for(const tokens of [[''],['gb'],['','gb','pr','','bad','throw']]){p.before.resetCalls();p.after.resetCalls();const data=JSON.parse(both(p,q=>q.frames(tokens)));assert.equal(data.writes.length,tokens.filter(t=>t!=='throw').length);if(tokens.length===1&&tokens[0]==='gb'){assert.equal(p.before.calls().state,2);assert.equal(p.after.calls().state,1);}const anon=data.writes.filter(([t])=>!t);if(anon.length===2)assert.equal(anon[0][1],anon[1][1]);}
});
test('Actual isolated HTTP: initial and next SSE frames, anonymous versus two seats, disconnect/reconnect and invalid token', {timeout:20000},async()=>{
 const port=await new Promise((resolve,reject)=>{const s=net.createServer();s.on('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const base='http://127.0.0.1:'+port,child=spawn(process.execPath,[file],{cwd:path.dirname(file),env:{...process.env,PORT:String(port),DAY_SEC:'86400',AI_ENABLED:'0',SAVE_FILE:path.join(temp,'actual-save.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:['ignore','ignore','pipe']});let errors='';child.stderr.on('data',d=>errors+=d);const controllers=[];
 async function frames(token,count=2){const controller=new AbortController();controllers.push(controller);const timer=setTimeout(()=>controller.abort(),7000);try{const res=await fetch(base+'/api/events'+(token?'?token='+encodeURIComponent(token):''),{signal:controller.signal});assert.equal(res.status,200);assert.match(res.headers.get('content-type'),/text\/event-stream/);const reader=res.body.getReader(),decoder=new TextDecoder();let buf='',out=[];while(out.length<count){const {done,value}=await reader.read();if(done)break;buf+=decoder.decode(value,{stream:true});let i;while((i=buf.indexOf('\n\n'))>=0){const frame=buf.slice(0,i);buf=buf.slice(i+2);const data=frame.split('\n').find(x=>x.startsWith('data: '));if(data)out.push(JSON.parse(data.slice(6)));}}assert.ok(out.length>=count,token+' frames');return out.slice(0,count);}finally{clearTimeout(timer);controller.abort();}}
 try{
  for(let i=0;i<50;i++){try{if((await fetch(base+'/health')).ok)break;}catch{}if(i===49)throw Error('local server unavailable '+errors);await new Promise(r=>setTimeout(r,100));}
  const join=async(nation)=>{const r=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation,name:'Local QA '+nation})});assert.equal(r.status,200);const x=await r.json();assert.ok(x.token);return x.token;};
  const gb=await join('GB'),pr=await join('PR');const [anon,g,p]=await Promise.all([frames(''),frames(gb),frames(pr)]);
  for(const v of anon){assert.equal(v.player,null);assert.deepEqual(Object.keys(v.treasury),[]);assert.deepEqual(Object.keys(v.resources),[]);}
  for(const [tag,views]of [['GB',g],['PR',p]])for(const v of views){assert.equal(v.player.nation,tag);assert.deepEqual(Object.keys(v.treasury),[tag]);assert.deepEqual(Object.keys(v.resources),[tag]);}
  const reconnect=await frames(gb),bad=await frames('invalid-local-token');assert.equal(reconnect[0].player.nation,'GB');assert.equal(bad[0].player,null);assert.ok(reconnect[1].serverTime>=reconnect[0].serverTime);assert.equal(errors,'');
 }finally{for(const c of controllers)c.abort();child.kill('SIGTERM');await Promise.race([new Promise(r=>child.once('exit',r)),new Promise(r=>setTimeout(r,3000))]);if(child.exitCode===null)child.kill('SIGKILL');}
});
