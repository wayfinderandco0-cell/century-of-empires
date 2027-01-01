const test=require('node:test'),assert=require('node:assert/strict');
const {provinceArmyAssignments}=require('../army-consolidation.cjs');
test('London: returning detachments and new units share one army per land commander',()=>{
 const units=[12,9,18,7].map((troops,i)=>({id:'gb'+i,nation:'GB',location:'london',troops,status:'stationed',route:[]}));
 const groups=()=>provinceArmyAssignments(units,true);
 assert.equal(new Set(groups().values()).size,1);assert.equal(groups().size,4);
 units[0].commander='one';assert.equal(new Set(groups().values()).size,1);
 units[1].commander='two';const g=groups();assert.equal(new Set(g.values()).size,2);
 assert.equal(g.get('gb2'),g.get('gb1'));assert.equal(g.get('gb3'),g.get('gb0'));
 units[1].status='marching';units[2].location='york';units[3].nation='FR';
 assert.equal(groups().size,3);assert.equal(new Set(groups().values()).size,3);
});
test('fresh split formations keep independent identities until a move clears detached status',()=>{const unit=(id,extra={})=>({id,nation:'GB',location:'london',troops:5,status:'stationed',route:[],...extra}),a=unit('a'),b=unit('b',{detached:true,groupId:'x'}),c=unit('c',{detached:true,groupId:'x'}),d=unit('d',{detached:true});const all=[a,b,c,d],g=provinceArmyAssignments(all,true);assert.notEqual(g.get('a'),g.get('b'));assert.equal(g.get('b'),g.get('c'));assert.notEqual(g.get('d'),g.get('c'));assert.equal(provinceArmyAssignments(all).size,1);b.detached=false;c.detached=false;const returned=provinceArmyAssignments(all,true);assert.equal(returned.get('a'),returned.get('b'));assert.notEqual(returned.get('a'),returned.get('d'));});
