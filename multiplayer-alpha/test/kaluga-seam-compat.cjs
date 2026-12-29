'use strict';
// Inverse only to reconstruct exact previously tested baseline. Never used by live serving or routing.
const {preNaraRegion}=require('./nara-seam-compat.cjs');
const proof=require('../data/kaluga-tula-seam-1780-source.json');
function preKalugaRegion(raw){const r=preNaraRegion(require('./don-sector-compat.cjs').preDonRegion(require('./horyn-lim-sector-compat.cjs').preInlandRegion(raw)));if(!proof.regions.includes(r.id))return r;if(r.path!==proof.newPaths[r.id])throw Error('Missing exact Kaluga–Tula source seam '+r.id);return {...r,path:proof.oldPaths[r.id]};}
const preKalugaWorld=w=>({...w,regions:w.regions.map(preKalugaRegion)});
module.exports={preKalugaRegion,preKalugaWorld};
