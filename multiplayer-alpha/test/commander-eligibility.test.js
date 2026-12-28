const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../server.js'),'utf8');
const declarations=source.split('\n').filter(l=>/^(const COMMANDER_ENTRY_DATES=|const COMMANDER_DEATH_YEARS=|const COMMANDER_EXIT=|Object.assign\(COMMANDER_EXIT,|COMMANDER_EXIT.frederick=|function commanderEligible\(|function commanderExit\()/.test(l)).join('\n');
function eligible(id,year,date){return vm.runInNewContext(declarations+'\ncommanderEligible(id,year)',{id,year,dateLabel:()=>date,game:{}});}
test('exact senior appointment boundaries',()=>{
for(const [id,year,before,on] of [['jervis',1787,'1787-09-23','1787-09-24'],['collingwood',1799,'1799-02-13','1799-02-14']]){
assert.equal(eligible(id,year,before),false);assert.equal(eligible(id,year,on),true);
}});
test('historical death boundaries',()=>{
for(const [id,year,before,on] of [['moore',1798,'1809-01-15','1809-01-16'],['howe',1780,'1799-08-04','1799-08-05'],['wellesley',1802,'1852-09-13','1852-09-14']]){
assert.equal(eligible(id,year,before),true);assert.equal(eligible(id,year,on),false);
}});
test('year-based entry fallback',()=>{assert.equal(eligible('wellesley',1802,'1801-12-31'),false);assert.equal(eligible('wellesley',1802,'1802-01-01'),true);});
