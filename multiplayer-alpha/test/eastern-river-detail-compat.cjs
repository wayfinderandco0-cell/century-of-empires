'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/eastern-river-detail-1780-source.json');
const blob=o=>{const b=Buffer.from(JSON.stringify(o,null,2)+'\n');return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');};
function preEasternRiverAtlas(a){a=require("./vaga-luga-gameplay-seams-compat.cjs").priorData("route-atlas-1780",a);
 const r=a.hydrography?.extraInlandDetail?.rivers;
 if(!r||!Object.keys(proof.features).some(k=>k in r))return a;
 assert.equal(blob(a),proof.afterBlob);
 const old=structuredClone(a);
 for(const [name,f] of Object.entries(proof.features)){
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(r[name])).digest('hex'),f.sha256);
  delete old.hydrography.extraInlandDetail.rivers[name];
 }
 assert.equal(blob(old),proof.beforeBlob);
 return old;
}
module.exports={preEasternRiverAtlas,proof,blob};
