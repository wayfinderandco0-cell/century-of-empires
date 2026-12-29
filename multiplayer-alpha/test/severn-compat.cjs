'use strict';
// Reverse only independently verified Severn addition for earlier phase-local atlas proofs.
const assert=require('node:assert/strict'),proof=require('../data/severn-physical-river-1780-source.json');
function preSevernAtlas(atlas){
 const a=require('./saone-compat.cjs').preSaoneAtlas(require('./western-bug-compat.cjs').preWesternBugAtlas(atlas)),h=a.hydrography;
 if(!Object.hasOwn(h.rivers,'Severn')){assert.ok(!h.riverSourceOverrides?.Severn);assert.ok(!a.sources.naturalEarthBritishSevern10m);return a;}
 assert.deepEqual(h.rivers.Severn,proof.displayedParts);assert.deepEqual(h.riverSourceOverrides.Severn,proof.override);assert.deepEqual(a.sources.naturalEarthBritishSevern10m,proof.sourceRecord);
 assert.ok(h.note.endsWith(proof.noteSuffix));h.note=h.note.slice(0,-proof.noteSuffix.length);
 delete h.rivers.Severn;delete h.riverSourceOverrides.Severn;delete a.sources.naturalEarthBritishSevern10m;return a;
}
module.exports={preSevernAtlas};
