'use strict';
// Strict exact historical phase-local inverse. Never called by live gameplay.
const assert=require('node:assert/strict'),proof=require('../data/paris-rouen-epte-seam-1780-source.json');
function preEpteRegion(r){if(!proof.regions.includes(r.id))return r;if(r.path===proof.oldPaths[r.id])return r;assert.equal(r.path,proof.newPaths[r.id],'Missing exact Western Epte source seam '+r.id);return {...r,path:proof.oldPaths[r.id]};}
const preEpteWorld=w=>({...w,regions:w.regions.map(preEpteRegion)});
module.exports={preEpteRegion,preEpteWorld};
