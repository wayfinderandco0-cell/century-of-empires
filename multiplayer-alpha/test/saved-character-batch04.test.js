const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),s=fs.readFileSync(path.join(root,'server.js'),'utf8'),u=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const batch=require('../portrait-transfer/reviewed-saved-character-batch04.json'),index=require('../portrait-transfer/index.json'),profiles=require('../portrait-transfer/character-profiles.json');
const uiDecl=u.split('\n').filter(l=>['const localHistoricalPortraits=','const reviewedHistoricalConsorts=','function reviewedHistoricalConsort('].some(p=>l.startsWith(p))).join('\n');
const ctx=vm.createContext({});vm.runInContext(uiDecl,ctx);const map=vm.runInContext('localHistoricalPortraits',ctx);
const shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
test('batch 04 references four exact original atlas cells without duplicate portraits or server character mutation',()=>{
 for(const c of batch.consorts){
  const key=c.atlas+'/'+String(c.cell).padStart(2,'0');assert.deepEqual(Array.from(map[c.id]),[c.atlas,c.cell]);assert.ok(index[key]);
  assert.ok(profiles.find(p=>p.id===c.profile)?.portrait_paths.includes(key+'.webp'));assert.equal(Object.values(map).filter(v=>v[0]===c.atlas&&v[1]===c.cell).length,1,key);
  assert.ok(c.sources.every(x=>x.startsWith('https://')));assert.ok(!s.includes(c.id),'reference must stay out of authoritative royal roster and campaign state');
 }
});
test('each consort is shown only during its correct historical office window and never as opening eligible marriage candidate',()=>{
 for(const c of batch.consorts){
  assert.equal(ctx.reviewedHistoricalConsort(c.nation,c.from)?.id,c.id);
  assert.equal(ctx.reviewedHistoricalConsort(c.nation,shift(c.until,-1))?.id,c.id);
  assert.notEqual(ctx.reviewedHistoricalConsort(c.nation,shift(c.from,-1))?.id,c.id);
  assert.notEqual(ctx.reviewedHistoricalConsort(c.nation,c.until)?.id,c.id);
  assert.equal(ctx.reviewedHistoricalConsort(c.nation,'1780-01-01'),null);
 }
 assert.ok(u.includes('not a marriage candidate, does not establish a campaign spouse'));
});
