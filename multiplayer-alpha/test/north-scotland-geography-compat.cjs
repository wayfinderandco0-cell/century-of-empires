'use strict';
const crypto=require('node:crypto'),assert=require('node:assert/strict'),proof=require('../data/north-scotland-geography-1780-source.json'),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),blob=o=>{const b=Buffer.isBuffer(o)?o:Buffer.from(JSON.stringify(o,null,2)+'\n');return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');};
function preNorthScotlandRegion(r){r=require("./prussian-baltic-coast-compat.cjs").prePrussianRegion(r);return proof.oldPaths[r.id]&&proof.newRegionHash[r.id]===hash(r.path)?{...r,path:proof.oldPaths[r.id]}:r;}
function preNorthScotlandWorld(o){
 o=require("./prussian-baltic-coast-compat.cjs").prePrussianWorld(o);
 if(blob(o)!==proof.blob.world.new)return o;
 const rr=o.landPath.match(/M[^M]+/g);assert.equal(hash(rr[proof.ringIndex]),proof.newRingHash);rr[proof.ringIndex]=proof.oldRing;
 const v={...o,landPath:rr.join(''),regions:o.regions.map(preNorthScotlandRegion)};
 assert.equal(blob(v),proof.blob.world.old,'exact #224 prior world after reversing only Scottish source arc');
 return v;
}
module.exports={proof,blob,preNorthScotlandWorld,preNorthScotlandRegion};
