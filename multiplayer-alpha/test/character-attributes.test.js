const test=require('node:test');
const assert=require('node:assert/strict');
const {ATTRIBUTES,normalizeAttributes,combinedModifier,attributeModifier}=require('../character-attributes.cjs');
test('ten attributes preserve unknown values and reject invalid ratings',()=>{
assert.equal(ATTRIBUTES.length,10);
assert.equal(normalizeAttributes({military:80}).military,80);
assert.equal(normalizeAttributes({military:80}).naval,null);
for(const v of [-1,101,NaN,'80'])assert.throws(()=>normalizeAttributes({military:v}));
});
test('attribute modifiers are neutral at midpoint and when unrated',()=>{
assert.equal(attributeModifier(null),0);
assert.equal(attributeModifier(50),0);
assert.equal(attributeModifier(100),.10);
assert.equal(attributeModifier(0),-.10);
});
test('combined modifiers cannot exceed 25 percentage points',()=>{
assert.equal(combinedModifier([.2,.2]),.25);
assert.equal(combinedModifier([-.2,-.2]),-.25);
assert.equal(combinedModifier([.1,-.1]),0);
assert.throws(()=>combinedModifier([NaN]));
});
