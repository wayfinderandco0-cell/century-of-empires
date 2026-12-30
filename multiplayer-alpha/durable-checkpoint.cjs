'use strict';
// Offline prototype: no network adapter, environment variables, or server integration.
const crypto=require('node:crypto'),zlib=require('node:zlib');
const VERSION=1, MAX_PLAIN=4*1024*1024, MAX_ENVELOPE=128*1024;
const fail=code=>{const e=new Error(code);e.code=code;throw e;};
const positive=n=>Number.isSafeInteger(n)&&n>=1;
const nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const bytes=v=>Buffer.byteLength(JSON.stringify(v),'utf8');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function next(n){if(!nonnegative(n)||n===Number.MAX_SAFE_INTEGER)fail('counter exhausted');return n+1;}
function b64(s,len){if(typeof s!=='string'||!s.length||s.length%4||!/^[a-zA-Z0-9+/]+={0,2}$/.test(s))fail('invalid checkpoint encoding');const b=Buffer.from(s,'base64');if(b.toString('base64')!==s||(len!=null&&b.length!==len))fail('invalid checkpoint encoding');return b;}
function safeTree(root){
 const work=[root];let count=0;
 while(work.length){const v=work.pop();if(++count>500000)fail('checkpoint structure too large');
  if(typeof v==='number'&&!finite(v))fail('invalid checkpoint structure');
  if(v&&typeof v==='object'){for(const [k,x]of Object.entries(v)){if(k==='__proto__'||k==='constructor'||k==='prototype')fail('invalid checkpoint structure');work.push(x);}}
 }
}
// Exact map revision only. Migration is deliberately not inferred or automated.
function validateCampaign(state,world,playable){
 if(!obj(state)||state.version!==1||state.mapRevision!==world.mapRevision||!nonnegative(state.revision)||!finite(state.elapsedDays)||state.elapsedDays<0||!finite(state.serverTime))fail('invalid campaign snapshot');
 for(const k of ['provinces','players','armies','treasury'])if(!obj(state[k]))fail('invalid campaign snapshot');
 for(const k of ['queues','wars','log'])if(!Array.isArray(state[k]))fail('invalid campaign snapshot');
 safeTree(state);
 const regions=new Set(world.regions.map(r=>r.id)),nations=new Set(world.regions.map(r=>r.owner)),seen=new Set();
 if(Object.keys(state.provinces).length!==regions.size)fail('invalid campaign provinces');
 for(const [id,p]of Object.entries(state.provinces))if(!regions.has(id)||!obj(p)||!nations.has(p.owner)||!nations.has(p.controller))fail('invalid campaign provinces');
 for(const [id,p]of Object.entries(state.players)){
  if(!/^[a-f0-9]{40}$/.test(id)||!obj(p)||!playable.includes(p.nation)||seen.has(p.nation)||typeof p.name!=='string'||!finite(p.joinedAt)||p.joinProofHash!=null&&!/^[a-f0-9]{64}$/.test(p.joinProofHash)||p.chatScope!=null&&typeof p.chatScope!=='string')fail('invalid campaign seat');
  seen.add(p.nation);
 }
 const route=a=>Array.isArray(a)&&a.every(id=>regions.has(id));
 for(const [id,a]of Object.entries(state.armies)){
  if(!obj(a)||a.id!==id||!nations.has(a.nation)||!regions.has(a.location)||!finite(a.troops)||a.troops<0||!route(a.route)||typeof a.status!=='string'||!finite(a.morale))fail('invalid campaign army');
 }
 if(state.fleets!=null&&!obj(state.fleets))fail('invalid campaign fleets');
 for(const [id,a]of Object.entries(state.fleets||{})){
  if(!obj(a)||a.id!==id||!nations.has(a.nation)||!regions.has(a.location)||!route(a.route)||!['transport','frigate','line'].includes(a.shipType)||a.cargo!=null&&!obj(a.cargo))fail('invalid campaign fleet');
 }
 for(const [n,v]of Object.entries(state.treasury))if(!nations.has(n)||!finite(v))fail('invalid campaign treasury');
 if(state.messages!=null&&!Array.isArray(state.messages))fail('invalid campaign messages');
 for(const m of state.messages||[])if(!obj(m)||!nations.has(m.from)||typeof m.text!=='string'||!Array.isArray(m.recipients)||!m.recipients.every(n=>nations.has(n))||m.recipientSeats!=null&&(!Array.isArray(m.recipientSeats)||!m.recipientSeats.every(s=>typeof s==='string')))fail('invalid campaign messages');
 return state;
}
function createCodec({key,campaign,mapRevision,validate,maxPlain=MAX_PLAIN,maxEnvelope=MAX_ENVELOPE}){
 if(!Buffer.isBuffer(key)||key.length!==32||typeof campaign!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(campaign)||!positive(mapRevision)||typeof validate!=='function'||!positive(maxPlain)||maxPlain>MAX_PLAIN||!positive(maxEnvelope)||maxEnvelope>MAX_ENVELOPE)fail('invalid checkpoint configuration');
 const secret=Buffer.from(key);
 const header=(epoch,sequence,revision)=>({format:VERSION,campaign,mapRevision,epoch,sequence,revision,compression:'gzip',cipher:'aes-256-gcm'});
 const aad=h=>Buffer.from(JSON.stringify(h),'utf8');
 function seal(state,{epoch,sequence}){
  validate(state);if(state.mapRevision!==mapRevision||!nonnegative(state.revision)||!positive(epoch)||!positive(sequence))fail('invalid checkpoint metadata');
  const plain=Buffer.from(JSON.stringify(state),'utf8');if(plain.length>maxPlain)fail('checkpoint plaintext limit');
  const h=header(epoch,sequence,state.revision),iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',secret,iv);
  cipher.setAAD(aad(h));const data=Buffer.concat([cipher.update(zlib.gzipSync(plain)),cipher.final()]);
  const envelope={...h,nonce:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:data.toString('base64')};
  if(bytes(envelope)>maxEnvelope)fail('checkpoint envelope limit');return envelope;
 }
 function open(e){
  if(!obj(e)||bytes(e)>maxEnvelope||Object.keys(e).length!==11||!positive(e.epoch)||!positive(e.sequence)||!nonnegative(e.revision))fail('invalid checkpoint envelope');
  const h=header(e.epoch,e.sequence,e.revision);
  for(const [k,v]of Object.entries(h))if(e[k]!==v)fail('incompatible checkpoint');
  const iv=b64(e.nonce,12),tag=b64(e.tag,16),data=b64(e.data);
  let state;
  try{const cipher=crypto.createDecipheriv('aes-256-gcm',secret,iv);cipher.setAAD(aad(h));cipher.setAuthTag(tag);const packed=Buffer.concat([cipher.update(data),cipher.final()]);state=JSON.parse(zlib.gunzipSync(packed,{maxOutputLength:maxPlain}).toString('utf8'));}
  catch{fail('checkpoint authentication or decoding failed');}
  if(state?.mapRevision!==mapRevision||state?.revision!==e.revision)fail('checkpoint metadata mismatch');
  validate(state);return state;
 }
 return Object.freeze({seal,open,campaign,maxEnvelope});
}
function checkRecord(record){
 if(!obj(record)||Object.keys(record).length!==4||!positive(record.version)||!positive(record.epoch)||!obj(record.current)||record.previous!==null&&!obj(record.previous)||record.epoch>record.version)fail('invalid checkpoint record');
 return record;
}
function checkCurrent(record,head){
 if(head.epoch>record.epoch||head.sequence>record.version)fail('invalid checkpoint ordering');
}
function checkPrevious(record){
 const p=record.previous;if(p&&(p.epoch>record.epoch||p.sequence>=record.current.sequence||p.revision>record.current.revision))fail('invalid checkpoint ordering');
}
// Provider contract: a bounded, atomic read + compare-and-set of one record by version,
// null == genuinely absent only. CAS returns true (durably committed) or false (conflict).
// No real provider behavior, atomicity, or quota is assumed by this prototype.
async function acquire({provider,codec,initialState,allowCreate=false,allowPreviousRecovery=false,clock=Date.now,minIntervalMs=120000,retryBaseMs=120000,maxBackoffMs=900000}){
 if(!provider||typeof provider.read!=='function'||typeof provider.cas!=='function'||!positive(minIntervalMs)||minIntervalMs<60000||!positive(retryBaseMs)||retryBaseMs<minIntervalMs||!positive(maxBackoffMs)||maxBackoffMs<retryBaseMs)fail('invalid writer configuration');
 let prior=await provider.read(codec.campaign),record,restored,recovered=false;
 if(prior===null){
  if(!allowCreate||initialState===undefined)fail('checkpoint missing; explicit initialization required');
  const current=codec.seal(initialState,{epoch:1,sequence:1});restored=codec.open(current);
  record={version:1,epoch:1,current,previous:null};
 }else{
  checkRecord(prior);
  // Validate the full existing checkpoint before taking the writer fence.
  try{restored=codec.open(prior.current);checkCurrent(prior,prior.current);if(prior.previous){codec.open(prior.previous);checkPrevious(prior);}}
  catch(err){
   if(!allowPreviousRecovery||!prior.previous)throw err;
   restored=codec.open(prior.previous);checkCurrent(prior,prior.previous);recovered=true;
  }
  const version=next(prior.version),epoch=next(prior.epoch);
  // Explicit recovery retains the validated old backup, never the corrupt current.
  record=recovered?{version,epoch,current:codec.seal(restored,{epoch,sequence:version}),previous:prior.previous}:{...prior,version,epoch};
 }
 if(!await provider.cas(codec.campaign,prior?.version??null,record))fail('checkpoint writer conflict');
 let acknowledged=restored.revision,lastSuccess=clock(),nextAttempt=lastSuccess+minIntervalMs,failures=0,pending=null,closing=false,closed=false,fenced=false,uncertain=false,gracefulUsed=false;
 const status=()=>({acknowledgedRevision:acknowledged,lastSuccessAt:lastSuccess,nextAttemptAt:nextAttempt,fenced,uncertain,closed});
 function backoff(){failures++;nextAttempt=clock()+Math.min(maxBackoffMs,retryBaseMs*2**Math.min(failures-1,20));}
 function ack(candidate){record=candidate;acknowledged=candidate.current.revision;lastSuccess=clock();nextAttempt=lastSuccess+minIntervalMs;failures=0;uncertain=false;return {result:'saved',revision:acknowledged};}
 async function attempt(state){
  const version=next(record.version),current=codec.seal(state,{epoch:record.epoch,sequence:version}),candidate={version,epoch:record.epoch,current,previous:record.current};
  try{
   if(await provider.cas(codec.campaign,record.version,candidate))return ack(candidate);
   fenced=true;return {result:'fenced'};
  }catch{
   // A timed-out write may actually have committed. Reconcile by exact bytes.
   // Never issue a second write based on an unconfirmed revision.
   let observed;
   try{observed=await provider.read(codec.campaign);}catch{uncertain=true;backoff();return {result:'uncertain'};}
   if(equal(observed,candidate))return ack(candidate);
   if(equal(observed,record)){backoff();return {result:'retry'};}
   fenced=true;return {result:'fenced'};
  }
 }
 async function save(state,{graceful=false}={}){
  if(closed||closing&&!graceful)return {result:'closed'};
  if(fenced)return {result:'fenced'};
  if(uncertain)return {result:'uncertain'};
  if(!nonnegative(state?.revision)||state.revision<acknowledged)fail('checkpoint revision regression');
  if(state.revision===acknowledged)return {result:'clean',revision:acknowledged};
  if(pending)return {result:'busy'};
  if(graceful){if(gracefulUsed)return {result:'rate-limited'};gracefulUsed=true;if(failures&&clock()<nextAttempt)return {result:'rate-limited'};}
  else if(clock()<nextAttempt)return {result:'rate-limited'};
  // Reserve interval before any I/O or serialization; even rejected payloads cannot spin.
  nextAttempt=clock()+minIntervalMs;
  pending=attempt(state);try{return await pending;}finally{pending=null;}
 }
 // Graceful close is best effort, waits for in-flight commit once then uses newest
 // snapshot. Provider operations MUST be bounded by a real adapter's deadline.
 async function shutdown(getSnapshot){
  if(closing||closed)return {result:'closed'};
  closing=true;
  try{if(pending)await pending;return await save(getSnapshot(),{graceful:true});}finally{closed=true;}
 }
 return {restored,recovered,writer:Object.freeze({save:state=>save(state),shutdown,status})};
}
module.exports={createCodec,acquire,validateCampaign,MAX_PLAIN,MAX_ENVELOPE};
