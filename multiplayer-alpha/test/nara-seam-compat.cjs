'use strict';
// Strict exact inverse for older phase-local archival tests; no production caller.
const proof=require('../data/moscow-kaluga-nara-seam-1780-source.json');
function preNaraRegion(raw){const r=require('./severn-moskva-sector-compat.cjs').preSevernMoskvaRegion(raw);if(!proof.regions.includes(r.id))return r;if(r.path===proof.oldPaths[r.id])return r;if(r.path!==proof.newPaths[r.id])throw Error('Missing exact Moscow–Kaluga Nara source seam '+r.id);return {...r,path:proof.oldPaths[r.id]};}
function applyNaraArc(r){if(!proof.regions.includes(r.id))return r;const a=proof.oldArcs[r.id],b=proof.newArcs[r.id];if(r.path.split(a).length!==2)throw Error('Missing exact independent Nara arc '+r.id);return {...r,path:r.path.replace(a,b)};}
const preNaraWorld=w=>({...w,regions:w.regions.map(preNaraRegion)});
module.exports={preNaraRegion,preNaraWorld,applyNaraArc};
