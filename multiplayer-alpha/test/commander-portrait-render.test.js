const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ui=fs.readFileSync(require('node:path').join(__dirname,'../public/index.html'),'utf8');
const candidates=require('../portrait-transfer/commander-review.json').candidates;
const index=require('../portrait-transfer/index.json');
const declarations=ui.split('\n').filter(l=>l.startsWith('const localHistoricalPortraits=')||l.startsWith('function localHistoricalPortrait(')).join('\n');
function element(){return {style:{},dataset:{},children:[],setAttribute(k,v){this[k]=v},append(v){this.children.push(v)}}}
test('each commander renders the intended local atlas cell',()=>{
const ctx={document:{createElement:element}};
vm.createContext(ctx);vm.runInContext(declarations,ctx);
for(const c of candidates){
const frame=ctx.localHistoricalPortrait(c.id,c.name);
assert.ok(frame,c.id);
const [atlas,cell]=c.portrait.replace('.webp','').split('/');
const n=Number(cell)-1;
assert.ok(index[atlas+'/'+cell],c.id);
assert.equal(frame.children[0].src,'/assets/portraits/'+atlas+'.webp');
assert.ok(frame.children[0].style.cssText.includes('left:'+(-112*(n%3))+'px;top:'+(-140*Math.floor(n/3))+'px'));
assert.equal(frame.role,'img');
assert.ok(frame['aria-label'].includes(c.name));
}
});
