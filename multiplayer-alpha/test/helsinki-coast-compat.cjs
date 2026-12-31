'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/helsinki-coast-1780-source.json');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),blob=o=>{const b=Buffer.from(JSON.stringify(o,null,2)+'\n');return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');};
function invert(s,p){
 if(hash(s)!==p.afterSha256)return s;
 const r=s.match(/M[^Z]+Z/g).find(v=>v.includes(p.newEdge));assert.ok(r);
 const run=r+' '+p.islandRings;assert.equal(hash(run),p.candidateRingSha256);assert.equal(s.split(run).length,2);
 const old=r.replace(p.newEdge,p.oldEdge);assert.equal(hash(old),p.baseRingSha256);const v=s.replace(run,old);assert.equal(hash(v),p.beforeSha256);return v;
}
function preHelsinkiRegion(r){return r.id==='helsinki'&&hash(r.path)===proof.region.afterSha256?{...r,path:invert(r.path,proof.region)}:r;}
function preHelsinkiWorld(o){if(hash(o.landPath)!==proof.ground.afterSha256)return o;const v={...o,landPath:invert(o.landPath,proof.ground),regions:o.regions.map(preHelsinkiRegion)};assert.equal(blob(v),proof.baseWorldBlob);return v;}
function preHelsinkiAtlas(o){if(blob(o)!==proof.candidateAtlasBlob)return o;const v=structuredClone(o);for(const [k,r] of Object.entries(proof.oldRoutes))v.sea[k]=r;v.portApproaches.helsinki=proof.oldApproach;for(const k of proof.newSourceKeys)delete v.sources[k];assert.equal(blob(v),proof.baseAtlasBlob);return v;}
module.exports={proof,hash,blob,preHelsinkiWorld,preHelsinkiRegion,preHelsinkiAtlas};
