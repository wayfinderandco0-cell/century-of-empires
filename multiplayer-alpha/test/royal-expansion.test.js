const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const s=fs.readFileSync(require('node:path').join(__dirname,'../server.js'),'utf8');
const {candidates}=require('../portrait-transfer/royal-review.json');
test('expanded royal roster respects exact adult, marriage and death boundaries',()=>{
let date='1780-01-01';
const game={marriages:[],eliminated:[]};
const ctx={game,dateLabel:()=>date};
ctx.SAVOY_CANDIDATES=require('../savoy-dynasty').SAVOY_CANDIDATES;vm.createContext(ctx);
vm.runInContext(s.slice(s.indexOf('const ROYAL_CANDIDATES='),s.indexOf('function marriageAcceptanceChance'))+'\n'+s.split('\n').find(l=>l.startsWith('function royalEligible('))+'\nthis.roster=ROYAL_CANDIDATES;',ctx);
for(const c of candidates){
const rows=ctx.roster.filter(x=>x[0]===c.id);
if(c.id==='es_maria_isabel'){assert.equal(rows.length,0);continue;}
assert.equal(rows.length,1,c.id);
const row=rows[0];
assert.equal(row[3],c.birth);assert.equal(row[4],c.death);assert.equal(row[5],c.marriage);
date=c.birth;assert.equal(ctx.royalEligible(row),false);
date=String(Number(c.birth.slice(0,4))+16)+c.birth.slice(4);
assert.equal(ctx.royalEligible(row),true,c.id);
game.marriages=[{spouses:[c.id]}];assert.equal(ctx.royalEligible(row),false);game.marriages=[];
game.eliminated=[c.nation];assert.equal(ctx.royalEligible(row),false);game.eliminated=[];
if(c.marriage){date=c.marriage;assert.equal(ctx.royalEligible(row),false);}
date=c.death;assert.equal(ctx.royalEligible(row),false);
}
});
