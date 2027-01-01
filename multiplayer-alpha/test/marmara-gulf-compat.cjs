'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/marmara-gulf-1780-source.json');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),blob=o=>{const b=Buffer.from(JSON.stringify(o,null,2)+'\n');return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');};
function invert(s,p){
 if(hash(s)!==p.afterSha256)return s;
 const rings=s.match(/M[^Z]+Z/g),r=rings.find(v=>v.includes(p.newEdge));
 assert.ok(r);const run=r+' '+p.islandRings;assert.equal(hash(run),p.candidateRingSha256);assert.equal(s.split(run).length,2);
 const old=r.replace(p.newEdge,p.oldEdge);assert.equal(hash(old),p.baseRingSha256);const v=s.replace(run,old);assert.equal(hash(v),p.beforeSha256);return v;
}
const {preHelsinkiWorld,preHelsinkiRegion}=require('./helsinki-coast-compat.cjs');
function preMarmaraRegion(r){r=preHelsinkiRegion(r);return r.id==='constantinople'&&hash(r.path)===proof.region.afterSha256?{...r,path:invert(r.path,proof.region)}:r;}
function preMarmaraWorld(o){o=preHelsinkiWorld(o);if(hash(o.landPath)!==proof.ground.afterSha256)return o;const v={...o,landPath:invert(o.landPath,proof.ground),regions:o.regions.map(preMarmaraRegion)};assert.equal(blob(v),proof.baseWorldBlob);return v;}
module.exports={proof,hash,blob,preMarmaraWorld,preMarmaraRegion};
