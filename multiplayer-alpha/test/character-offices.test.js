const test=require('node:test');
const assert=require('node:assert/strict');
const {eligibleForOffice,officeModifier}=require('../character-offices.cjs');
test('office effects require eligible adult with approved ratings',()=>{
const p={nation:'GB',birth:'1770-01-01',death:'1820-01-01',officeEntry:'1790-01-01',officeEligible:true,allowedOffices:['treasury','foreign_affairs'],attribute_rating_status:'approved',attributes:{economics:100,diplomacy:100,charisma:100}};
assert.equal(eligibleForOffice(p,'GB','1787-12-31'),false);
assert.equal(eligibleForOffice(p,'GB','1789-12-31'),false);
assert.equal(eligibleForOffice(p,'GB','1790-01-01'),true);
assert.equal(eligibleForOffice(p,'FR','1790-01-01'),false);
assert.equal(eligibleForOffice(p,'GB','1820-01-01'),false);
assert.equal(officeModifier('administration',p,'GB','1790-01-01'),0);
assert.equal(officeModifier('treasury',p,'GB','1790-01-01'),.05);
assert.equal(officeModifier('foreign_affairs',p,'GB','1790-01-01'),.10);
assert.equal(officeModifier('treasury',{...p,attribute_rating_status:'pending'},'GB','1790-01-01'),0);
assert.equal(officeModifier('treasury',{...p,officeEligible:false},'GB','1790-01-01'),0);
});
