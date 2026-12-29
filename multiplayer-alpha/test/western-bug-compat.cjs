'use strict';
// Reverse only the independently verified Western Bug addition for earlier exact proofs.
const assert=require('node:assert/strict'),proof=require('../data/western-bug-physical-river-1780-source.json');
function preWesternBugAtlas(atlas){
 const a=structuredClone(atlas),h=a.hydrography,n='Western Bug';
 if(!Object.hasOwn(h.rivers,n)){assert.ok(!h.riverSourceOverrides?.[n]);assert.ok(!a.sources.naturalEarthWesternBug10m);return a;}
 assert.deepEqual(h.rivers[n],proof.displayedParts);assert.deepEqual(h.riverSourceOverrides[n],proof.override);assert.deepEqual(a.sources.naturalEarthWesternBug10m,proof.sourceRecord);
 assert.ok(h.note.endsWith(proof.noteSuffix));h.note=h.note.slice(0,-proof.noteSuffix.length);
 delete h.rivers[n];delete h.riverSourceOverrides[n];delete a.sources.naturalEarthWesternBug10m;return a;
}
module.exports={preWesternBugAtlas};
