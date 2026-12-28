const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),s=fs.readFileSync(path.join(root,'server.js'),'utf8'),u=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const batch=require('../portrait-transfer/reviewed-saved-character-batch03.json'),index=require('../portrait-transfer/index.json'),profiles=require('../portrait-transfer/character-profiles.json');
const uiDecl=u.split('\n').filter(l=>['const localHistoricalPortraits=','const reviewedHistoricalLeaders=','const reviewedHistoricalConsorts=','function reviewedHistoricalLeader(','function reviewedHistoricalConsort('].some(p=>l.startsWith(p))).join('\n');
const ctx=vm.createContext({});vm.runInContext(uiDecl,ctx);const map=vm.runInContext('localHistoricalPortraits',ctx);
const shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
test('batch 03 maps seven exact historical identities to distinct saved atlas cells and keeps them out of server state',()=>{
 for(const c of [...batch.leaders,...batch.consorts]){
  const key=c.atlas+'/'+String(c.cell).padStart(2,'0');assert.deepEqual(Array.from(map[c.id]),[c.atlas,c.cell]);assert.ok(index[key]);
  assert.ok(profiles.find(p=>p.id===c.profile)?.portrait_paths.includes(key+'.webp'));assert.equal(Object.values(map).filter(v=>v[0]===c.atlas&&v[1]===c.cell).length,1,key);
  assert.ok(c.sources.every(x=>x.startsWith('https://')));assert.ok(!s.includes(c.id),'reference must not mutate campaign state or royal candidates');
 }
});
test('each date window is inclusive at start, exclusive at end, and correctly excludes the interrupted reign gaps',()=>{
 for(const c of batch.leaders)for(const p of c.periods||[{from:c.from,until:c.until}]){
  assert.equal(ctx.reviewedHistoricalLeader(c.nation,p.from)?.id,c.id);
  assert.equal(ctx.reviewedHistoricalLeader(c.nation,shift(p.until,-1))?.id,c.id);
  assert.notEqual(ctx.reviewedHistoricalLeader(c.nation,shift(p.from,-1))?.id,c.id);
  assert.notEqual(ctx.reviewedHistoricalLeader(c.nation,p.until)?.id,c.id);
 }
 assert.equal(ctx.reviewedHistoricalLeader('ES','1808-05-06'),null);assert.equal(ctx.reviewedHistoricalLeader('ES','1814-03-21'),null);
 assert.equal(ctx.reviewedHistoricalLeader('FR','1815-03-20'),null);assert.equal(ctx.reviewedHistoricalLeader('FR','1815-07-07'),null);
 assert.equal(ctx.reviewedHistoricalLeader('OT','1807-05-29').id,'historical_ot_mustafa_iv');
 assert.equal(ctx.reviewedHistoricalLeader('OT','1808-07-28').id,'historical_ot_mahmud_ii');
 assert.equal(ctx.reviewedHistoricalLeader('OT','1839-06-28'),null);
});
test('married historical consorts appear in their own reference role without entering marriage options or altering spouse state',()=>{
 for(const c of batch.consorts){
  assert.equal(ctx.reviewedHistoricalConsort(c.nation,c.from)?.id,c.id);
  assert.equal(ctx.reviewedHistoricalConsort(c.nation,shift(c.until,-1))?.id,c.id);
  assert.equal(ctx.reviewedHistoricalConsort(c.nation,shift(c.from,-1)),null);assert.equal(ctx.reviewedHistoricalConsort(c.nation,c.until),null);
  assert.equal(ctx.reviewedHistoricalConsort(c.nation,'1780-01-01').id,c.id);assert.notEqual(ctx.reviewedHistoricalLeader(c.nation,'1780-01-01')?.id,c.id);
 }
 assert.ok(u.includes('not a marriage candidate, does not establish a campaign spouse'));assert.ok(u.includes('reviewedHistoricalConsort'));
});
