const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const server=fs.readFileSync(path.join(root,'server.js'),'utf8');
const ui=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const candidates=require('../portrait-transfer/commander-review.json').candidates;
test('all 21 staged commanders are integrated exactly once with matching dates and ratings',()=>{
assert.equal(candidates.length,21);
const context={HISTORICAL_COMMANDERS:{GB:[],FR:[],PR:[],AT:[],RU:[],ES:[]},COMMANDER_EXIT:{}};
vm.runInNewContext(server.split('\n').filter(l=>/^HISTORICAL_COMMANDERS\.\w+\.push|^Object.assign\(COMMANDER_EXIT,/.test(l)).join('\n'),context);
for(const c of candidates){
const rows=context.HISTORICAL_COMMANDERS[c.nation].filter(r=>r[0]===c.id);
assert.equal(rows.length,1,c.id);
assert.equal(rows[0][2],c.proposedEntryYear,c.id);
assert.equal(rows[0][3],c.specialty,c.id);
assert.equal(rows[0][4],c.proposedCombatBonus,c.id);
assert.equal(context.COMMANDER_EXIT[c.id].date,c.deathDate,c.id);
assert.ok(ui.includes(c.id+':')||ui.includes(JSON.stringify(c.id)+':'),c.id+' UI record');
}
});
