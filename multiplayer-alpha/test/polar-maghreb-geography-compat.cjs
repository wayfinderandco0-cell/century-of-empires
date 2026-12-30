'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/polar-maghreb-geography-1780-source.json'),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),blob=o=>{const b=Buffer.from(JSON.stringify(o,null,2)+'\n');return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');};
function prePolarLand(d){if(hash(d)!==proof.landPathSha256.new)return d;const p=d.match(/M[^M]+/g);for(const [i,old] of Object.entries(proof.oldGround))p[+i]=old;const v=p.join('');assert.equal(hash(v),proof.landPathSha256.old);return v;}
function prePolarRegion(r){return proof.newPathSha256[r.id]&&hash(r.path)===proof.newPathSha256[r.id]?{...r,path:proof.oldPaths[r.id]}:r;}
function prePolar(name,o){if(name!=='world'||blob(o)!==proof.blob.world.new)return o;const v={...o,landPath:prePolarLand(o.landPath),regions:o.regions.map(prePolarRegion)};assert.equal(blob(v),proof.blob.world.old,'exact staged middle Vistula source');return v;}
module.exports={prePolar,prePolarRegion,prePolarLand,proof,blob};
