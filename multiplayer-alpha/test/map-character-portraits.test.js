const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ui=fs.readFileSync(require('node:path').join(__dirname,'../public/index.html'),'utf8');
const declarations=ui.split('\n').filter(l=>['const localHistoricalPortraits=','function localHistoricalPortrait(','function appendMapCommanderArtwork('].some(p=>l.startsWith(p))).join('\n');
function element(){return {style:{},children:[],setAttribute(k,v){this[k]=v},append(...v){this.children.push(...v)}}}
function el(tag,attrs,parent){const node={tag,attrs,children:[],addEventListener(){}};parent.children.push(node);return node;}
function context(){const c={document:{createElement:element},el};vm.createContext(c);vm.runInContext(declarations,c);return c;}
test('map commander uses exact local atlas crop or neutral star',()=>{const c=context(),p={children:[]};c.appendMapCommanderArtwork(p,'rodney',0,0);assert.equal(p.children[1].attrs.viewBox,'128 0 128 160');assert.equal(p.children[1].children[0].attrs.href,'/assets/portraits/GB_HISTORICAL_01.webp');const q={children:[]};c.appendMapCommanderArtwork(q,'frederick',0,0);assert.equal(q.children.length,1);assert.equal(q.children[0].textContent,'★');});
test('tactical portrait uses matching atlas with compact crop',()=>{const c=context();const p=c.localHistoricalPortrait('rodney','Rodney',undefined,24);assert.equal(p.children[0].src,'/assets/portraits/GB_HISTORICAL_01.webp');assert.ok(p.children[0].style.cssText.includes('width:72px;height:90px;left:-24px;top:0px'));assert.equal(c.localHistoricalPortrait('frederick','Frederick',undefined,24),null);});
test('map and tactical call the custom portrait helpers',()=>{assert.ok(ui.includes('appendMapCommanderArtwork(g,l.id,x,y)'));assert.ok(ui.includes('localHistoricalPortrait(l.id,l.name,undefined,24)'));});
