const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),s=fs.readFileSync(path.join(root,'server.js'),'utf8'),u=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const batch=require('../portrait-transfer/reviewed-saved-character-batch06.json'),index=require('../portrait-transfer/index.json'),profiles=require('../portrait-transfer/character-profiles.json');
const uiDecl=u.split('\n').filter(l=>['const localHistoricalPortraits=','const reviewedHistoricalOfficeFigures=','const reviewedHistoricalMilitaryFigures=','function reviewedHistoricalMilitaryReferences(','function reviewedHistoricalOfficeFigure('].some(p=>l.startsWith(p))).join('\n');
const ctx=vm.createContext({});vm.runInContext(uiDecl,ctx);const map=vm.runInContext('localHistoricalPortraits',ctx);
const shift=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
test('batch 06 uses exactly four unused original exact atlas cells with no authoritative server roles',()=>{
 for(const c of [...batch.military,...batch.offices]){
  const key=c.atlas+'/'+String(c.cell).padStart(2,'0');assert.deepEqual(Array.from(map[c.id]),[c.atlas,c.cell]);assert.ok(index[key]);
  assert.equal(profiles.find(p=>p.id===c.profile)?.name,c.manifestIdentity);
  assert.ok(profiles.find(p=>p.id===c.profile)?.portrait_paths.includes(key+'.webp'));assert.equal(Object.values(map).filter(v=>v[0]===c.atlas&&v[1]===c.cell).length,1,key);
  assert.ok(c.sources.every(x=>x.startsWith('https://')));assert.ok(!s.includes(c.id),'reference must stay out of commander, office and marriage state');
 }
 for(const h of batch.held)assert.ok(!Object.values(map).some(v=>v[0]===h.atlas&&v[1]===h.cell),'held ambiguous or inappropriate cell must stay unassigned');
 assert.equal(batch.offices[0].birth,null);assert.equal(batch.offices[0].death,'1817-08-26');
});
test('career and second vizierate dates are exact, reference-only and adult-era',()=>{
 const dates={
  historical_pr_prince_henry_veteran:['1780-01-01','1802-08-05'],
  historical_pr_bulow_senior_general:['1813-03-14','1816-02-25'],
  historical_pr_clausewitz_war_school:['1818-05-09','1830-08-19'],
  historical_ot_yusuf_ziya_grand_vizier:['1809-01-01','1811-03-26']
 };
 for(const c of [...batch.military,...batch.offices]){
  assert.deepEqual([c.from,c.until],dates[c.id]);
  const lookup=d=>batch.military.some(x=>x.id===c.id)?Array.from(ctx.reviewedHistoricalMilitaryReferences(c.nation,d)).map(x=>x.id):[ctx.reviewedHistoricalOfficeFigure(c.nation,d)?.id];
  assert.ok(lookup(c.from).includes(c.id));assert.ok(lookup(shift(c.until,-1)).includes(c.id));
  assert.ok(!lookup(shift(c.from,-1)).includes(c.id));assert.ok(!lookup(c.until).includes(c.id));
  if(c.birth)assert.ok(Date.parse(c.from)>=Date.parse(c.birth)+18*365.25*86400000);
 }
 assert.equal(ctx.reviewedHistoricalOfficeFigure('OT','1799-01-01'),null,'first tenure exact start not verified');
 assert.equal(ctx.reviewedHistoricalMilitaryReferences('PR','1812-01-01').length,0,'Clausewitz not a continuous Prussian office');
 assert.ok(u.includes('not a recruitable commander, active appointment or campaign office'));
 assert.ok(u.includes('not a current campaign official. Does not appoint anyone, change ratings'));
});
