'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process'),{once}=require('node:events'),net=require('node:net');
const {createCodec,acquire,validateCampaign,MAX_ENVELOPE}=require('../durable-checkpoint.cjs'),{createMockProvider}=require('../durable-checkpoint-mock.cjs');
const world=require('../data/world.json'),{PLAYABLE_NATIONS}=require('../minor-polities');
const campaign='isolated-test-world',key=Buffer.alloc(32,42),secretSeat='a'.repeat(40),privateText='private operational message for the intended nation only';
const validate=s=>validateCampaign(s,world,PLAYABLE_NATIONS);
function state(revision=1){return {version:1,mapRevision:world.mapRevision,revision,serverTime:100,elapsedDays:1,players:{[secretSeat]:{nation:'GB',name:'Private player',joinedAt:55,joinProofHash:'b'.repeat(64),chatScope:'private-seat-scope'}},
 provinces:Object.fromEntries(world.regions.map(r=>[r.id,{owner:r.owner,controller:r.owner,industry:0,fort:0}])),armies:{GB_1:{id:'GB_1',nation:'GB',location:'london',troops:24,morale:90,route:['oxford'],status:'marching'}},fleets:{GB_t:{id:'GB_t',nation:'GB',location:'london',shipType:'transport',route:['plymouth'],cargo:{id:'GB_2',troops:8}}},treasury:{GB:123},queues:[],wars:[],log:[],messages:[{from:'GB',text:privateText,recipients:['FR'],recipientSeats:['private-seat-scope']}]};}
function setup(provider=createMockProvider(),overrides={}){let now=1000;const codec=createCodec({key,campaign,mapRevision:world.mapRevision,validate,...overrides});const options={provider,codec,clock:()=>now};return {provider,codec,options,tick:n=>now+=n,boot:more=>acquire({...options,...more}),peek:()=>provider.inspect(campaign)};}
test('AEAD round-trip, fresh nonce, metadata/key tampering and no plaintext in provider payload',()=>{
 const q=setup(),s=state();const one=q.codec.seal(s,{epoch:1,sequence:1}),two=q.codec.seal(s,{epoch:1,sequence:1});
 assert.notEqual(one.nonce,two.nonce);assert.notEqual(one.data,two.data);assert.deepEqual(q.codec.open(one),s);
 const wire=JSON.stringify(one);for(const p of [secretSeat,privateText,'Private player','private-seat-scope','oxford','treasury'])assert.equal(wire.includes(p),false);
 const wrong=setup(createMockProvider(),{key:Buffer.alloc(32,9)});assert.throws(()=>wrong.codec.open(one),/authentication/);
 for(const [k,v]of Object.entries({campaign:'other',mapRevision:999,revision:2,epoch:2,sequence:2,tag:Buffer.alloc(16).toString('base64'),nonce:Buffer.alloc(12).toString('base64'),data:one.data.slice(0,-4)}))assert.throws(()=>q.codec.open({...one,[k]:v}));
});
test('bounds plaintext, encoded bytes, decompression output and incompatible/invalid snapshots',()=>{
 const q=setup(),s=state(),small=setup(createMockProvider(),{maxPlain:100}),tiny=setup(createMockProvider(),{maxEnvelope:300});
 assert.throws(()=>small.codec.seal(s,{epoch:1,sequence:1}),/plaintext limit/);
 assert.throws(()=>tiny.codec.seal(s,{epoch:1,sequence:1}),/envelope limit/);
 const e=q.codec.seal(s,{epoch:1,sequence:1});assert.throws(()=>small.codec.open(e),/decoding/);
 assert.throws(()=>q.codec.open({...e,data:'A'.repeat(MAX_ENVELOPE)}),/envelope/);
 for(const bad of [{...s,mapRevision:999},{...s,players:{x:{nation:'GB'}}},{...s,provinces:{}},{...s,armies:{...s.armies,x:{id:'x',nation:'GB',location:'water',troops:4,route:[],status:'stationed',morale:100}}}])assert.throws(()=>q.codec.seal(bad,{epoch:1,sequence:1}),/invalid/);
});
test('missing vs failed read: only explicit initialization writes; bad key and corrupt checkpoint cannot reset',async()=>{
 const q=setup();await assert.rejects(()=>q.boot(),/missing/);assert.equal(q.peek(),null);
 q.provider.fault('read','before');await assert.rejects(()=>q.boot({allowCreate:true,initialState:state()}),/unavailable/);assert.equal(q.peek(),null);
 const a=await q.boot({allowCreate:true,initialState:state()});assert.deepEqual(a.restored,state());
 const initial=q.peek();await assert.rejects(()=>acquire({...q.options,codec:setup(q.provider,{key:Buffer.alloc(32,3)}).codec,allowCreate:true,initialState:state(0)}),/authentication/);
 assert.deepEqual(q.peek(),initial);
 q.provider.corrupt(campaign,r=>({...r,current:{...r.current,data:'AAAA'}}));const corrupt=q.peek();
 await assert.rejects(()=>q.boot({allowCreate:true,initialState:state(0)}));assert.deepEqual(q.peek(),corrupt);
});
test('dirty cadence and explicit graceful save retain current and previous with monotonic ack',async()=>{
 const q=setup(),{writer:w}=await q.boot({allowCreate:true,initialState:state()});
 assert.equal((await w.save(state())).result,'clean');assert.equal((await w.save(state(2))).result,'rate-limited');
 q.tick(120000);assert.equal((await w.save(state(2))).result,'saved');assert.equal(w.status().acknowledgedRevision,2);
 await assert.rejects(()=>w.save(state(1)),/regression/);
 assert.equal((await w.shutdown(()=>state(3))).result,'saved');assert.equal(w.status().closed,true);assert.equal((await w.save(state(4))).result,'closed');
 assert.equal(q.codec.open(q.peek().current).revision,3);assert.equal(q.codec.open(q.peek().previous).revision,2);
 const b=await q.boot();assert.equal(b.restored.revision,3);assert.equal(q.peek().epoch,2);
});
test('overlapping writer fence: old graceful save rejected; simultaneous acquire does not create double owner',async()=>{
 const q=setup();const a=await q.boot({allowCreate:true,initialState:state()});
 const b=await q.boot();assert.equal(b.restored.revision,1);q.tick(120000);
 assert.equal((await a.writer.shutdown(()=>state(99))).result,'fenced');assert.equal((await b.writer.save(state(2))).result,'saved');
 assert.equal(q.codec.open(q.peek().current).revision,2);
 const claims=await Promise.allSettled([q.boot(),q.boot()]);assert.equal(claims.filter(x=>x.status==='fulfilled').length,1);assert.match(claims.find(x=>x.status==='rejected').reason.message,/conflict/);
});
test('interrupted write before commit retains full previous record, backoff; response lost after commit reconciles once',async()=>{
 const q=setup(),{writer:w}=await q.boot({allowCreate:true,initialState:state()});q.tick(120000);
 const first=q.peek();q.provider.fault('cas','before');assert.equal((await w.save(state(2))).result,'retry');assert.deepEqual(q.peek(),first);assert.equal(w.status().acknowledgedRevision,1);
 assert.equal((await w.save(state(2))).result,'rate-limited');q.tick(120000);
 q.provider.fault('cas','after');assert.equal((await w.save(state(2))).result,'saved');assert.equal(w.status().acknowledgedRevision,2);assert.equal(q.peek().previous.revision,1);
 q.tick(120000);q.provider.fault('cas','after');q.provider.fault('read','before');assert.equal((await w.save(state(3))).result,'uncertain');
 assert.equal(w.status().acknowledgedRevision,2);assert.equal((await w.save(state(4))).result,'uncertain');
 const b=await q.boot();assert.equal(b.restored.revision,3);
});
test('previous restore requires intentional recovery; same namespace keeps valid previous and advances fence',async()=>{
 const q=setup(),{writer:w}=await q.boot({allowCreate:true,initialState:state()});q.tick(120000);await w.save(state(2));
 q.provider.corrupt(campaign,r=>({...r,current:{...r.current,tag:Buffer.alloc(16).toString('base64')}}));const bad=q.peek();
 await assert.rejects(()=>q.boot(),/authentication/);assert.deepEqual(q.peek(),bad);
 const r=await q.boot({allowPreviousRecovery:true});assert.equal(r.recovered,true);assert.deepEqual(r.restored,state());
 assert.equal(q.codec.open(q.peek().current).revision,1);assert.equal(q.codec.open(q.peek().previous).revision,1);assert.equal(q.peek().epoch,2);
 q.tick(120000);assert.equal((await w.save(state(3))).result,'fenced');
});
test('mock quota cutoff has no fee, no destructive overwrite, no tight retry loop',async()=>{
 const q=setup(createMockProvider({maxOperations:2}));const {writer:w}=await q.boot({allowCreate:true,initialState:state()});q.tick(120000);const before=q.peek();
 assert.equal((await w.save(state(2))).result,'uncertain');assert.deepEqual(q.peek(),before);
 for(let i=0;i<100;i++)assert.equal((await w.save(state(2))).result,'uncertain');assert.equal(q.provider.accounting().operations,2);
});
test('runtime and gameplay files unchanged; prototype is deliberately not imported by server',()=>{
 const blob=p=>{const b=fs.readFileSync(path.join(__dirname,'../',p));return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');};
 assert.equal(blob('server.js'),'55f31c7f64563977ab3ba5cfd6c48f7b90098367');assert.equal(blob('public/index.html'),'a111928254bbe8f43adaa93c72ebd61ed621b93e');assert.equal(blob('data/world.json'),'4500edba4135ab3f6ea551281c2f792912bf5646');assert.equal(blob('data/route-atlas-1780.json'),'46286fe7bad7ab26fa1f83d879b041bf5f24e890');
});
test('actual isolated game save survives simulated replacement with original seat, private message, paused route and local-mode health', {timeout:40000},async t=>{
 const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-durable-mock-')),fileA=path.join(dir,'a.json'),fileB=path.join(dir,'b.json'),q=setup();
 const held=net.createServer();held.listen(0,'127.0.0.1');await once(held,'listening');const port=held.address().port;await new Promise(r=>held.close(r));
 const base='http://127.0.0.1:'+port;
 let child;
 async function stop(){const c=child;child=null;if(c&&c.exitCode===null&&c.signalCode===null){const done=once(c,'exit');c.kill('SIGTERM');await done;}}
 t.after(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true});});
 async function start(file){
  child=spawn(process.execPath,['server.js'],{cwd:root,env:{PATH:process.env.PATH,HOME:process.env.HOME,PORT:String(port),DAY_SEC:'86400',AI_ENABLED:'0',REALTIME_SCALE:'1',SAVE_FILE:file},stdio:'ignore'});
  for(let i=0;i<150;i++){if(child.exitCode!=null)throw Error('isolated server exited');try{const r=await fetch(base+'/health');if(r.ok){const h=await r.json();assert.equal(h.persistence.mode,'local');return h;}}catch(e){if(e.code==='ERR_ASSERTION')throw e;}await new Promise(r=>setTimeout(r,80));}throw Error('isolated server not ready');
 }
 async function req(url,body,token){const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});assert.ok(r.ok,'isolated game HTTP '+r.status+' '+url);return r.json();}
 const proof=crypto.randomBytes(32).toString('hex');
 await start(fileA);
 const gb=(await req('/api/join',{nation:'GB',name:'Prototype Britain',joinProof:proof})).token,fr=(await req('/api/join',{nation:'FR',name:'Prototype France'})).token,pr=(await req('/api/join',{nation:'PR',name:'Prototype Prussia'})).token;
 const before=await req('/api/state',null,gb),army=Object.values(before.armies).find(a=>a.nation==='GB'&&a.location==='london');
 assert.ok(army);await req('/api/order',{action:'chat_send',channel:'private',target:'FR',text:privateText},gb);
 await req('/api/order',{action:'march',army:army.id,destination:'oxford'},gb);
 await req('/api/order',{action:'pause_movement',army:army.id},gb);
 await stop();const authoritative=JSON.parse(fs.readFileSync(fileA,'utf8'));assert.ok(authoritative.armies[army.id].pausedAt);assert.ok(authoritative.messages.some(m=>m.text===privateText));assert.ok(authoritative.players[gb]);
 const {writer}=await q.boot({allowCreate:true,initialState:authoritative});
 assert.equal(writer.status().acknowledgedRevision,authoritative.revision);
 const wire=JSON.stringify(q.peek());for(const x of [gb,fr,pr,proof,privateText])assert.equal(wire.includes(x),false);
 fs.rmSync(fileA);assert.equal(fs.existsSync(fileA),false);
 const reopened=await q.boot();assert.deepEqual(reopened.restored,authoritative);
 // Harness explicitly supplies the decrypted verified local file to unmodified local server
 // (not an application boot hook and not a real durable-provider connection).
 fs.writeFileSync(fileB,JSON.stringify(reopened.restored),{mode:0o600});
 const h=await start(fileB);assert.equal(h.players,3);assert.ok(h.revision>=authoritative.revision);
 const own=await req('/api/state',null,gb),recipient=await req('/api/state',null,fr),outsider=await req('/api/state',null,pr),anonymous=await req('/api/state');
 assert.equal(own.player.nation,'GB');assert.deepEqual(own.armies[army.id].route,['oxford']);assert.ok(own.armies[army.id].pausedAt);
 assert.ok(JSON.stringify(recipient).includes(privateText));assert.ok(JSON.stringify(own).includes(privateText));assert.equal(JSON.stringify(outsider).includes(privateText),false);assert.equal(JSON.stringify(anonymous).includes(privateText),false);
 const recovered=await req('/api/join',{nation:'GB',name:'Prototype Britain',joinProof:proof});assert.equal(recovered.recovered,true);assert.equal(recovered.token,gb);
 await req('/api/order',{action:'resume_movement',army:army.id},gb);
 await stop();const updated=JSON.parse(fs.readFileSync(fileB,'utf8'));assert.ok(updated.revision>authoritative.revision);assert.equal(!!updated.armies[army.id].pausedAt,false);
 assert.equal((await reopened.writer.shutdown(()=>updated)).result,'saved');assert.deepEqual(q.codec.open(q.peek().current),updated);assert.deepEqual(q.codec.open(q.peek().previous),authoritative);
});
test('a held old CAS cannot win after newer boot; graceful waits once for in-flight save and captures latest dirty revision',async()=>{
 const q=setup(),{writer:a}=await q.boot({allowCreate:true,initialState:state()});
 let unblock,entered;const gate=new Promise(r=>unblock=r),started=new Promise(r=>entered=r),realCas=q.provider.cas;
 let held=true;q.provider.cas=async(...args)=>{if(held){held=false;entered();await gate;}return realCas(...args);};
 q.tick(120000);const old=a.save(state(2));await started;
 const b=await q.boot();assert.equal(b.restored.revision,1);unblock();assert.equal((await old).result,'fenced');assert.equal(q.peek().current.revision,1);
 q.tick(120000);let unblock2,entered2;const gate2=new Promise(r=>unblock2=r),started2=new Promise(r=>entered2=r);let held2=true;
 q.provider.cas=async(...args)=>{if(held2){held2=false;entered2();await gate2;}return realCas(...args);};
 const writing=b.writer.save(state(3));await started2;
 assert.equal((await b.writer.save(state(4),{graceful:true})).result,'busy');
 const closing=b.writer.shutdown(()=>state(4));assert.equal((await b.writer.save(state(5))).result,'closed');unblock2();
 assert.equal((await writing).result,'saved');assert.equal((await closing).result,'saved');assert.equal(q.peek().current.revision,4);assert.equal(q.peek().previous.revision,3);
});
test('mock transferred-byte budget cutoff preserves checkpoint without additional writes',async()=>{
 const seed=setup(),s=state(),e=seed.codec.seal(s,{epoch:1,sequence:1}),size=Buffer.byteLength(JSON.stringify({version:1,epoch:1,current:e,previous:null}));
 const q=setup(createMockProvider({maxTransferBytes:size+100}));
 const {writer:w}=await q.boot({allowCreate:true,initialState:s});q.tick(120000);const before=q.peek();
 assert.equal((await w.save(state(2))).result,'uncertain');assert.deepEqual(q.peek(),before);assert.ok(q.provider.accounting().transferBytes<q.provider.accounting().maxTransferBytes);
});
