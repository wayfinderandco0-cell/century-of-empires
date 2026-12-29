'use strict';
// Independent exact test-only reverse; runtime never uses this.
const assert=require('node:assert/strict'),proof=require('../data/maghreb-atlas-relief-1780-source.json'),entry="'/assets/map/maghreb-atlas-relief-1780.webp',";
function preMaghrebAtlas(atlas){const a=require('./iberian-relief-compat.cjs').preIberianAtlas(atlas),i=a.regionalRelief.findIndex(t=>t.path===proof.tile.path);if(i<0){assert.ok(!a.sources[proof.tile.source]);return a;}assert.deepEqual(a.regionalRelief[i],proof.tile);assert.deepEqual(a.sources[proof.tile.source],proof.source);a.regionalRelief.splice(i,1);delete a.sources[proof.tile.source];return a;}
function preMaghrebServer(source){source=require('./iberian-relief-compat.cjs').preIberianServer(source);if(!source.includes(entry))return source;assert.equal(source.split(entry).length,2);return source.replace(entry,'');}
module.exports={preMaghrebAtlas,preMaghrebServer};
