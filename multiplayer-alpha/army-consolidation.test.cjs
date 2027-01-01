'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {provinceArmyAssignments}=require('./army-consolidation.cjs');
const unit=(id,extra={})=>({id,nation:'france',location:'paris',status:'stationed',troops:20,...extra});
test('mixed troops share a province army without changing counts',()=>{
 const units=[unit('a'),unit('b',{unitType:'cavalry'}),unit('c',{unitType:'artillery'})];
 const before=JSON.stringify(units),g=provinceArmyAssignments(units);
 assert.equal(new Set(g.values()).size,1);assert.equal(JSON.stringify(units),before);
});
test('commanders remain separate and receive balanced formations',()=>{
 const g=provinceArmyAssignments([unit('a',{commander:'one'}),unit('b',{commander:'two'}),unit('c'),unit('d')]);
 assert.notEqual(g.get('a'),g.get('b'));assert.notEqual(g.get('c'),g.get('d'));
});
test('detached, marching, routed and naval units are excluded',()=>{
 const g=provinceArmyAssignments([unit('a'),unit('b',{detached:true}),unit('c',{status:'marching'}),unit('d',{status:'routed'}),unit('e',{shipType:'frigate'})]);
 assert.equal(g.size,1);
});
test('different nations and provinces never combine',()=>{
 const g=provinceArmyAssignments([unit('a'),unit('b',{nation:'britain'}),unit('c',{location:'lyon'})]);
 assert.equal(new Set(g.values()).size,3);
});
test('explicit grouped mixed formations appear together, without swallowing unrelated detached troops or other commanders',()=>{
 const a=unit('a',{groupId:'combined',combinedArmy:true,commander:'one'}),b=unit('b',{groupId:'combined',combinedArmy:true,unitType:'artillery',detached:true,commander:'two'}),c=unit('c',{detached:true}),d=unit('d',{commander:'three'});
 const g=provinceArmyAssignments([a,b,c,d],true);
 assert.ok(g.get('a'));assert.equal(g.get('a'),g.get('b'));assert.notEqual(g.get('a'),g.get('c'));assert.notEqual(g.get('a'),g.get('d'));
});
