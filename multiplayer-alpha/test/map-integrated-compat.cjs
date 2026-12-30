'use strict';
// The combined atlas contains two independent, previously tested change sets.
// Recover each exact source view only for archival proofs and isolated QA baselines.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/map-integrated-1780-source.json'),bothnia=require('../data/bothnia-geography-1780-source.json');
const blob=o=>{const b=Buffer.from(JSON.stringify(o,null,2)+'\n');return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex')};
function combined(o){return blob(o)===proof.atlas.combined;}
function stripRelief(o,names,count){const v={...o,regionalRelief:o.regionalRelief.slice(0,-count),sources:{...o.sources}};for(const n of names)delete v.sources[n];return v;}
function geographyOnly(o){o=require('./britain-geography-compat.cjs').preBritain('route-atlas-1780',o);if(!combined(o))return o;const v=stripRelief(o,['etopo2022NordicBaltic','etopo2022WesternEurope'],12);assert.equal(blob(v),proof.atlas.geographyOnly);return v;}
function reliefOnly(o){o=require('./britain-geography-compat.cjs').preBritain('route-atlas-1780',o);if(!combined(o))return o;const v={...o,sea:{...o.sea,...bothnia.sea},portApproaches:{...o.portApproaches,stockholm:bothnia.portApproachOld},sources:{...o.sources}};delete v.sources.stockholmDalaro1636;assert.equal(blob(v),proof.atlas.reliefOnly);return v;}
function withoutWestern(o){assert.ok(combined(o),'exact combined source');const v=stripRelief(o,['etopo2022WesternEurope'],6);assert.equal(blob(v),proof.atlas.withoutWestern);return v;}
module.exports={blob,combined,geographyOnly,reliefOnly,withoutWestern,proof};
