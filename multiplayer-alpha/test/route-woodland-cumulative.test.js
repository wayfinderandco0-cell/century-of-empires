'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{preWoodlandArt}=require('./atlas-woodland-compat.cjs'),{preDomesticFastest}=require('./domestic-fastest-compat.cjs');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
test('exact composed HTML independently projects to both qualified route and woodland candidates and reverses both ways to #283',()=>{
 const raw=require('./atlas-canopy-compat.cjs').preCanopy(fs.readFileSync(path.join(__dirname,'../public/index.html')));
 assert.equal(hash(raw),'b4af6a6fba58f2893e7b58660eb87844d78504d80fbdd5f8964f5442e21f17d4');
 const woodland=preDomesticFastest(raw,'public/index.html'),fastest=preWoodlandArt(raw,'public/index.html');
 assert.equal(hash(woodland),'3c042c2952900c568976049ea014a96f40aea762511f88dbf1c63c2f89b15b16');
 assert.equal(hash(fastest),'b9a78007a048f819c44d6f024b1c9b5bc0a82363be76658a996e77ff0ed69d2b');
 assert.equal(hash(preWoodlandArt(woodland,'public/index.html')),'f4196cd876c509064c6734aef320e503079fc88f9c460f4746986b409a75525e');
 assert.equal(hash(preDomesticFastest(fastest,'public/index.html')),'f4196cd876c509064c6734aef320e503079fc88f9c460f4746986b409a75525e');
});
