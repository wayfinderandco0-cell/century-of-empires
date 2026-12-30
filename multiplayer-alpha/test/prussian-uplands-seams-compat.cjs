'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/prussian-uplands-seams-1780-source.json'),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),blob=o=>{const b=Buffer.from(JSON.stringify(o,null,2)+'\n');return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');};
function prePrussianUplandRegion(r){return proof.oldPaths[r.id]&&hash(r.path)===proof.newRegionHash[r.id]?{...r,path:proof.oldPaths[r.id]}:r;}
function priorData(name,o){if(name!=='world'||!o.regions.some(r=>proof.oldPaths[r.id]&&hash(r.path)===proof.newRegionHash[r.id]))return o;assert.equal(blob(o),proof.blob.world.new);const v={...o,regions:o.regions.map(prePrussianUplandRegion)};assert.equal(blob(v),proof.blob.world.old);return v;}
module.exports={priorData,prePrussianUplandRegion,proof,blob,hash};
