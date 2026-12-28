const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),s=fs.readFileSync(path.join(root,'server.js'),'utf8'),u=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const batch=require('../portrait-transfer/reviewed-saved-character-batch05.json'),index=require('../portrait-transfer/index.json'),profiles=require('../portrait-transfer/character-profiles.json');
const uiDecl=u.split('\n').filter(l=>['const localHistoricalPortraits=','const reviewedHistoricalCourtFigures=','const reviewedHistoricalOfficeFigures=','function reviewedHistoricalCourtFigure(','function reviewedHistoricalOfficeFigure('].some(p=>l.startsWith(p))).join('\n');
const ctx=vm.createContext({});vm.runInContext(uiDecl,ctx);const map=vm.runInContext('localHistoricalPortraits',ctx);
const shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
test('batch 05 uses exactly the four verified unused saved atlas cells and has no authoritative server roles',()=>{
 for(const c of [...batch.court,...batch.offices]){
  const key=c.atlas+'/'+String(c.cell).padStart(2,'0');assert.deepEqual(Array.from(map[c.id]),[c.atlas,c.cell]);assert.ok(index[key]);
  assert.ok(profiles.find(p=>p.id===c.profile)?.portrait_paths.includes(key+'.webp'));assert.equal(Object.values(map).filter(v=>v[0]===c.atlas&&v[1]===c.cell).length,1,key);
  assert.ok(c.sources.every(x=>x.startsWith('https://')));assert.ok(!s.includes(c.id),'reference must stay out of government appointment and marriage state');
 }
 for(const c of batch.court)assert.equal(c.birth,null,'unknown birth dates must not be invented');
});
test('maternal court and office references display only during their exact verified historical windows',()=>{
 for(const [rows,lookup] of [[batch.court,ctx.reviewedHistoricalCourtFigure],[batch.offices,ctx.reviewedHistoricalOfficeFigure]]){
  for(const c of rows){
   assert.equal(lookup(c.nation,c.from)?.id,c.id);
   assert.equal(lookup(c.nation,shift(c.until,-1))?.id,c.id);
   assert.notEqual(lookup(c.nation,shift(c.from,-1))?.id,c.id);
   assert.notEqual(lookup(c.nation,c.until)?.id,c.id);
   assert.equal(lookup(c.nation,'1780-01-01'),null);
  }
 }
 assert.equal(ctx.reviewedHistoricalCourtFigure('OT','1806-01-01'),null);
 assert.equal(ctx.reviewedHistoricalCourtFigure('OT','1808-07-27'),null);
 assert.equal(ctx.reviewedHistoricalOfficeFigure('ES','1801-01-01'),null);
 assert.ok(u.includes('not a campaign marriage candidate, consort or ruler'));
 assert.ok(u.includes('not a current campaign official. Does not appoint anyone, change ratings'));
});
