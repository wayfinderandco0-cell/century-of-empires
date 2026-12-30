'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/french-don-gameplay-seams-1780-source.json'),hash=s=>crypto.createHash('sha256').update(s).digest('hex'),blob=o=>{const b=Buffer.from(JSON.stringify(o,null,2)+'\n');return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex')};
function preFrenchDon(name,o){o=require("./iberia-geography-compat.cjs").preIberia(name,o);if(name!=='world'||blob(o)!==proof.blob.world.new)return o;const v={...o,regions:o.regions.map(r=>proof.oldPaths[r.id]?{...r,path:proof.oldPaths[r.id]}:r)};assert.equal(blob(v),proof.blob.world.old,'exact tested Britain prior source');return v;}
function preFrenchDonRegion(r){r=require("./iberia-geography-compat.cjs").preIberiaRegion(r);if(proof.newPathSha256[r.id]&&hash(r.path)===proof.newPathSha256[r.id])return {...r,path:proof.oldPaths[r.id]};return r;}
module.exports={preFrenchDon,preFrenchDonRegion,proof,blob};
