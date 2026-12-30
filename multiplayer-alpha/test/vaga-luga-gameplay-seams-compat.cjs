'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/vaga-luga-gameplay-seams-1780-source.json');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),blob=o=>{const b=Buffer.from(JSON.stringify(o,null,2)+'\n');return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');};
function preVagaLugaRegion(r){r=require("./prussian-uplands-seams-compat.cjs").prePrussianUplandRegion(r);return proof.oldPaths[r.id]&&hash(r.path)===proof.newRegionHash[r.id]?{...r,path:proof.oldPaths[r.id]}:r;}
function priorData(name,o){
 if(name==='world'){o=require("./prussian-uplands-seams-compat.cjs").priorData("world",o);if(!o.regions.some(r=>proof.oldPaths[r.id]&&hash(r.path)===proof.newRegionHash[r.id]))return o;assert.equal(blob(o),proof.blob.world.new);const v={...o,regions:o.regions.map(preVagaLugaRegion)};assert.equal(blob(v),proof.blob.world.old);return v;}
 if(name==='route-atlas-1780'){o=require('./iberian-continuous-relief-compat.cjs').preContinuousReliefAtlas(o);let r=o.hydrography?.extraInlandDetail?.rivers;if(!r||!proof.features.some(m=>m.name in r))return o;assert.equal(blob(o),proof.blob.atlas.new);const v=structuredClone(o);for(const m of proof.features){assert.deepEqual(r[m.name],[m.arc.map(q=>q.split(',').map(Number))]);delete v.hydrography.extraInlandDetail.rivers[m.name];}assert.equal(blob(v),proof.blob.atlas.old);return v;}
 return o;
}
module.exports={priorData,preVagaLugaRegion,proof,blob,hash};
