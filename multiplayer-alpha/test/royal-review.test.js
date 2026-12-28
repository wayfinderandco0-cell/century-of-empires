const test=require('node:test');
const assert=require('node:assert/strict');
const {candidates}=require('../portrait-transfer/royal-review.json');
const index=require('../portrait-transfer/index.json');
const profiles=require('../portrait-transfer/character-profiles.json');
test('royal review has unique identities and matching archived artwork',()=>{
assert.equal(candidates.length,8);
assert.equal(new Set(candidates.map(c=>c.id)).size,8);
for(const c of candidates){
assert.ok(index[c.portrait.replace('.webp','')],c.id);
assert.equal(profiles.filter(p=>p.portrait_paths.includes(c.portrait)).length,1,c.id);
assert.ok(c.birth<c.death,c.id);
if(c.marriage)assert.ok(c.birth<c.marriage&&c.marriage<c.death,c.id);
}
});
test('seven staged candidates have an adult eligibility window; Maria Isabel does not',()=>{
const eligible=candidates.filter(c=>{
const adult=String(Number(c.birth.slice(0,4))+16)+c.birth.slice(4);
return adult<c.death&&(!c.marriage||adult<c.marriage);
});
assert.equal(eligible.length,7);
assert.ok(!eligible.some(c=>c.id==='es_maria_isabel'));
});
