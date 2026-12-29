'use strict';
const assert=require('node:assert/strict'),proof=require('../data/saone-physical-river-1780-source.json');
function preSaoneAtlas(atlas){const a=structuredClone(atlas),h=a.hydrography;if(!Object.hasOwn(h.rivers,'Saône')){assert.ok(!h.riverSourceOverrides?.['Saône']);assert.ok(!a.sources.naturalEarthFrenchSaone10m);return a;}assert.deepEqual(h.rivers['Saône'],proof.displayedParts);assert.deepEqual(h.riverSourceOverrides['Saône'],proof.override);assert.deepEqual(a.sources.naturalEarthFrenchSaone10m,proof.sourceRecord);assert.ok(h.note.endsWith(proof.noteSuffix));h.note=h.note.slice(0,-proof.noteSuffix.length);delete h.rivers['Saône'];delete h.riverSourceOverrides['Saône'];delete a.sources.naturalEarthFrenchSaone10m;return a;}
module.exports={preSaoneAtlas};
