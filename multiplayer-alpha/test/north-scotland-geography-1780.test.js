'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{proof,blob,preNorthScotlandWorld}=require('./north-scotland-geography-compat.cjs'),{makeWaterMask}=require('../scripts/generate-atlantic-access-1780.cjs'),w=require('../data/world.json'),old=preNorthScotlandWorld(w),by=new Map(w.regions.map(r=>[r.id,r])),ob=new Map(old.regions.map(r=>[r.id,r])),pts=d=>[...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]);
test('exact source northern Scotland coast replaces only coarse arc and never changes region identities, resources, or route data',()=>{
 assert.equal(blob(w),proof.blob.world.new);assert.equal(blob(old),proof.blob.world.old);
 assert.equal(w.regions.length,122);assert.deepEqual(w.regions.map(({path,...r})=>r),old.regions.map(({path,...r})=>r));assert.deepEqual(w.regions.filter(r=>!proof.oldPaths[r.id]),old.regions.filter(r=>!proof.oldPaths[r.id]));
 assert.equal(proof.source.license,'Public domain');assert.equal(proof.sourceVertices,508);assert.equal(proof.renderVertices,349);assert.ok(proof.lostFalseDryArea>127&&proof.gainedDryArea>54);
 const nr=w.landPath.match(/M[^M]+/g),or=old.landPath.match(/M[^M]+/g);assert.deepEqual(nr.map((x,i)=>x===or[i]?-1:i).filter(i=>i!==-1),[161]);const prior=pts(or[161]),after=pts(nr[161]);assert.deepEqual(after.slice(0,929),prior.slice(0,929));assert.deepEqual(after.slice(929,929+349),proof.arc);assert.deepEqual(after.slice(929+349),prior.slice(963));
 for(const id of ['glasgow','edinburgh']){assert.equal(by.get(id).owner,'GB');assert.ok(!makeWaterMask(by.get(id).path)(by.get(id).x,by.get(id).y));assert.ok(!makeWaterMask(w.landPath)(by.get(id).x,by.get(id).y));}
 for(const [f,hash]of Object.entries(proof.unchanged))assert.equal(crypto.createHash('sha256').update(f==='public/index.html'?require('./fire-radius-compat.cjs').preFireRadiusHtml(fs.readFileSync(path.join(__dirname,'../'+f))):fs.readFileSync(path.join(__dirname,'../'+f))).digest('hex'),hash,f);
});
test('historical Moray Firth source correction restores a clickable dry strategic patch and removes actual false land without moving either city',()=>{
 const {x,y,region}=proof.probeGained,oldWet=makeWaterMask(old.landPath),wet=makeWaterMask(w.landPath);assert.ok(oldWet(x,y)&&!wet(x,y));assert.ok(makeWaterMask(ob.get(region).path)(x,y)&&!makeWaterMask(by.get(region).path)(x,y));for(const r of w.regions)if(r.id!==region)assert.ok(makeWaterMask(r.path)(x,y));
 const z=proof.probeLost;assert.ok(!oldWet(z.x,z.y)&&wet(z.x,z.y));for(const r of w.regions)assert.ok(makeWaterMask(r.path)(z.x,z.y));
 assert.equal(makeWaterMask(w.landPath)(by.get('glasgow').x,by.get('glasgow').y),false);assert.equal(makeWaterMask(w.landPath)(by.get('edinburgh').x,by.get('edinburgh').y),false);
});
test('all current legal graph paths and local same-Crown ownership remain physically valid across the corrected shoreline',()=>{const p=require('../scripts/validate-north-scotland.cjs');assert.equal(p.land,207);assert.equal(p.sea,124);assert.equal(p.badMask+p.badGap+p.badOwner+p.badOverlap,0);});
