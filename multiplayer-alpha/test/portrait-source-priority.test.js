const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ui=fs.readFileSync(require('node:path').join(__dirname,'../public/index.html'),'utf8');
function element(){return {style:{},dataset:{},children:[],setAttribute(k,v){this[k]=v},append(...v){this.children.push(...v)}}}
const declarations=ui.split('\n').filter(l=>['const commanderPortraits=','const royalPortraits=','const reviewedRoyalSources=','const localHistoricalPortraits=','function localHistoricalPortrait(','function appendCharacterArtwork(','function appendCommanderPortrait(','function appendRoyalCard('].some(p=>l.startsWith(p))).join('\n');
function context(){const c={document:{createElement:element},state:{date:'1780-01-01',nations:{GB:'Great Britain'}}};vm.createContext(c);vm.runInContext(declarations,c);return c;}
function flatten(e){return [e,...e.children.flatMap(flatten)]}
test('mapped commander uses custom local atlas even with an existing historical reference',()=>{const c=context(),p=element();c.appendCommanderPortrait(p,'rodney','George Rodney');const nodes=flatten(p);assert.ok(nodes.some(n=>n.src==='/assets/portraits/GB_HISTORICAL_01.webp'));assert.ok(nodes.some(n=>n.href?.includes('commons.wikimedia.org/wiki/File:')));assert.ok(nodes.every(n=>!n.src||n.src.startsWith('/assets/portraits/')));});
test('mapped royal uses local atlas rather than remote painting',()=>{const c=context(),p=element();c.appendRoyalCard(p,['gb_george','GB','George','1762-08-12','1830-06-26',null,'M','Biography']);const nodes=flatten(p);assert.ok(nodes.some(n=>n.src==='/assets/portraits/GB_HISTORICAL_01.webp'));assert.ok(nodes.some(n=>n.href?.includes('commons.wikimedia.org/wiki/File:')));assert.ok(nodes.every(n=>!n.src||n.src.startsWith('/assets/portraits/')));});
test('unmapped characters show a labeled placeholder and no unrelated painting',()=>{const c=context(),p=element();c.appendCommanderPortrait(p,'unmapped_commander','Unmapped Commander');c.appendRoyalCard(p,['unmapped_royal','IT','Unmapped royal','1762-12-13','1799-09-01',null,'M','Biography']);const nodes=flatten(p);assert.equal(nodes.filter(n=>n.textContent==='Portrait pending').length,2);assert.ok(nodes.every(n=>!n.src));});
