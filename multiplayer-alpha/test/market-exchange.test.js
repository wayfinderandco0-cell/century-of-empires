const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const logic=html.slice(html.indexOf('function marketOrderLimits('),html.indexOf('function marketControls()'));
const limits=vm.runInNewContext(logic+';marketOrderLimits');
const quote={available:60,buy:4,sell:3};
test('exchange explains limits with identical order eligibility to previous controls',()=>{
 for(const n of [NaN,0,1,10,50,60,61,100000,100001,2.5])for(const held of [0,15,99999,100000])for(const money of [0,20,240,1000000]){
  const valid=Number.isSafeInteger(n)&&n>=1&&n<=100000;
  const r=limits(n,quote,held,money);
  assert.equal(!!r.buy,!valid||n*quote.buy>money||n>quote.available||held+n>100000);
  assert.equal(!!r.sell,!valid||n>held);
 }
 assert.match(limits(61,quote,100,1000).buy,/available/);
 assert.match(limits(5,quote,100,0).buy,/treasury/);
 assert.match(limits(5,quote,99999,1000).buy,/capacity/);
 assert.match(limits(5,quote,1,1000).sell,/stockpile/);
 assert.match(limits(0,quote,100,1000).buy,/whole quantity/);
});
