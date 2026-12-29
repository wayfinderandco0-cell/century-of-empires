'use strict';
// Exact independent inverse for earlier source proofs; current pilot tests verify actual new geometry.
const assert=require('node:assert/strict'),proof=require('../data/prague-brno-historical-seam-1780-source.json');
function preBohemianRegion(raw){const r=require('./abo-helsinki-compat.cjs').preFinnishRegion(raw);if(!proof.regions.includes(r.id))return r;if(r.path===proof.oldPaths[r.id])return r;assert.equal(r.path,proof.newPaths[r.id],'Missing exact Bohemian source seam '+r.id);return {...r,path:proof.oldPaths[r.id]};}
function preBohemianWorld(w){return {...w,landPath:require('./pembrokeshire-compat.cjs').prePembrokeshireLand(w.landPath),regions:w.regions.map(preBohemianRegion)};}
function preBohemianAtlas(atlas){const a=require('./nordic-hydro-compat.cjs').preNordicHydroAtlas(require('./carpathian-relief-compat.cjs').preCarpathianAtlas(atlas)),ix=a.regionalRelief.findIndex(t=>t.path===proof.tile.path);if(ix<0){assert.ok(!a.sources[proof.tile.source]);return a;}assert.deepEqual(a.regionalRelief[ix],proof.tile);assert.deepEqual(a.sources[proof.tile.source],proof.reliefSource);a.regionalRelief.splice(ix,1);delete a.sources[proof.tile.source];return a;}
module.exports={preBohemianRegion,preBohemianWorld,preBohemianAtlas};
