const test=require('node:test');
const assert=require('node:assert/strict');
const roster=require('../portrait-transfer/commander-review.json');
const profiles=require('../portrait-transfer/character-profiles.json');
const index=require('../portrait-transfer/index.json');
test('staged commanders have unique identities and valid portrait references',()=>{
 assert.equal(roster.status,'pending_review');
 const ids=new Set();
 for(const c of roster.candidates){
  assert.ok(!ids.has(c.id),c.id);ids.add(c.id);
  const profile=profiles.find(p=>p.id===c.profile);
  assert.ok(profile,c.profile);
  assert.ok(profile.portrait_paths.includes(c.portrait),c.id);
  assert.ok(index[c.portrait.replace(/\.webp$/,'')],c.portrait);
  assert.ok(Number.isInteger(c.proposedEntryYear)&&c.proposedEntryYear>=1780);
  assert.ok(Date.parse(c.deathDate)>Date.UTC(c.proposedEntryYear,0,1));
  assert.ok(['infantry','cavalry','artillery','naval','offense','defense'].includes(c.specialty));
 }
});
