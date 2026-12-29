const test=require('node:test'),assert=require('node:assert/strict');
const {provinceArmyAssignments}=require('../army-consolidation.cjs');
test('London: returning detachments and new units share one army per land commander',()=>{
 const units=[12,9,18,7].map((troops,i)=>({id:'gb'+i,nation:'GB',location:'london',troops,status:'stationed',detached:i===1,route:[]}));
 const groups=()=>provinceArmyAssignments(units,true);
 assert.equal(new Set(groups().values()).size,1);assert.equal(groups().size,4);
 units[0].commander='one';assert.equal(new Set(groups().values()).size,1);
 units[1].commander='two';const g=groups();assert.equal(new Set(g.values()).size,2);
 assert.equal(g.get('gb2'),g.get('gb1'));assert.equal(g.get('gb3'),g.get('gb0'));
 units[1].status='marching';units[2].location='york';units[3].nation='FR';
 assert.equal(groups().size,3);assert.equal(new Set(groups().values()).size,3);
});