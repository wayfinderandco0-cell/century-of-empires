'use strict';
// Exact source inverse for prior geography and runtime proofs. The live atlas always contains all current detail.
const assert=require('node:assert/strict'),proof=require('../data/carpathian-danube-relief-1780-source.json');
const entry="'/assets/map/carpathian-danube-relief-1780.webp',";
function preCarpathianAtlas(atlas){const a=require('./maghreb-relief-compat.cjs').preMaghrebAtlas(atlas),ix=a.regionalRelief.findIndex(t=>t.path===proof.tile.path);if(ix<0)return a;assert.deepEqual(a.regionalRelief[ix],proof.tile);assert.deepEqual(a.sources[proof.tile.source],proof.source);a.regionalRelief.splice(ix,1);return a;}
function preCarpathianServer(source){source=require('./maghreb-relief-compat.cjs').preMaghrebServer(source);if(!source.includes(entry))return source;assert.equal(source.split(entry).length,2);return source.replace(entry,'');}
module.exports={preCarpathianAtlas,preCarpathianServer};
