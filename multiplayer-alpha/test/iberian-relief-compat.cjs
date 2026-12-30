'use strict';
// Exact, test-only inverse; runtime never calls.
const assert=require('node:assert/strict'),proof=require('../data/iberian-central-uplands-1780-source.json'),entry="'/assets/map/iberian-central-uplands-1780.webp',";
function preIberianAtlas(atlas){const a=structuredClone(atlas),i=a.regionalRelief.findIndex(t=>t.path===proof.tile.path);if(i<0)return a;assert.deepEqual(a.regionalRelief[i],proof.tile);assert.deepEqual(a.sources[proof.tile.source],proof.source);a.regionalRelief.splice(i,1);return a;}
function preIberianServer(source){source=require('./attached-commander-compat.cjs').preAttachedCommanderServer(source);if(!source.includes(entry))return source;assert.equal(source.split(entry).length,2);return source.replace(entry,'');}
module.exports={preIberianAtlas,preIberianServer};
