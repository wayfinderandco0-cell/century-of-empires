'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{preCoastalShelf}=require('./coastal-shelf-compat.cjs');
test('decorative coast shading caps visual width without changing runtime geometry or controls',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html')),s=html.toString(),old=preCoastalShelf(html,'public/index.html');
 assert.equal(crypto.createHash('sha256').update(old).digest('hex'),'26d7eea69285f2d07482fd79529cef285323bb65cfe00848f00495f64c3eb9f9');
 const body=s.slice(s.indexOf('function scaleCoastalShelf('),s.indexOf('function updateMapScale(placeLabels=true)'));
 const nodes=new Map(['coastShelfOuter','coastShelfMid','coastShelfInner'].map(id=>[id,{v:null,getAttribute(){return this.v},setAttribute(k,v){assert.equal(k,'stroke-width');this.v=v}}]));
 const context=vm.createContext({$:id=>nodes.get(id)});vm.runInContext(body,context);
 for(const pixels of [.2,.7,1,3,10,25]){context.scaleCoastalShelf(pixels);[...nodes.values()].forEach((n,i)=>assert.equal(Number(n.v),Math.min([16,8,3.5][i],[12,6,2.4][i]/pixels)));}
 const values=[...nodes.values()].map(n=>n.v);context.scaleCoastalShelf(0);context.scaleCoastalShelf(NaN);assert.deepEqual([...nodes.values()].map(n=>n.v),values);
 assert.match(s,/id="coastalShelf" mask="url\(#seaMask\)" pointer-events="none" aria-hidden="true"/);
 assert.match(s,/settlementScale=settlementMarkerScale\(\);scaleCoastalShelf\(pixels\);/);
});
