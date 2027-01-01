'use strict';
const crypto=require('node:crypto'),assert=require('node:assert/strict'),proof=require('../data/prussian-baltic-coast-1780-source.json'),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),bytes=o=>Buffer.from(JSON.stringify(o,null,2)+'\n'),blob=o=>{const b=Buffer.isBuffer(o)?o:bytes(o);return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');};
function prePrussianRegion(r){r=require("./vaga-luga-gameplay-seams-compat.cjs").preVagaLugaRegion(r);return proof.oldPaths[r.id]&&proof.newRegionHash[r.id]===hash(r.path)?{...r,path:proof.oldPaths[r.id]}:r;}
function prePrussianWorld(o){o=require("./vaga-luga-gameplay-seams-compat.cjs").priorData("world",o);
 if(blob(o)!==proof.blob.world.new)return o;
 const rings=o.landPath.match(/M[^M]+/g);let r=rings[proof.ringIndex];assert.equal(hash(r),proof.newRingHash);
 for(const a of proof.arcs){assert.ok(r.includes(a.renderArc));r=r.replace(a.renderArc,a.oldArc);}
 assert.equal(hash(r),proof.oldRingHash);rings[proof.ringIndex]=r;
 const v={...o,landPath:rings.join(''),regions:o.regions.map(prePrussianRegion)};
 assert.equal(blob(v),proof.blob.world.old,'exact #227 world');return v;
}
function prePrussianTerrain(o){if(blob(o)!==proof.blob.terrain.new)return o;
 assert.equal(hash(JSON.stringify(o.records[proof.roadKey])),proof.newRoadHash);
 const v={...o,records:{...o.records,[proof.roadKey]:proof.oldRoad}};assert.equal(blob(v),proof.blob.terrain.old,'exact #227 terrain');return v;}
function prePrussianFile(name,b){return name==='data/terrain-land-routes-1780.json'?bytes(prePrussianTerrain(JSON.parse(b))):b;}
module.exports={proof,hash,blob,bytes,prePrussianWorld,prePrussianRegion,prePrussianTerrain,prePrussianFile};
