'use strict';
// Exact inverse only for older source proofs; actual current geometry has separate validation.
const proof=require('../data/peloponnese-coast-pilot-1780-source.json'),{preInlandRegion}=require('./inland-compat.cjs');
const prePeloponneseRegion=r=>r.id!==proof.id?preInlandRegion(r):((r.path===proof.newPath)?{...r,path:proof.oldPath}:(()=>{throw Error('Missing exact Peloponnese source region');})());
function prePeloponneseLand(d){for(const c of proof.changes){if(d.split(c.newGroundArc).length!==2)throw Error('Missing exact Peloponnese source arc');d=d.replace(c.newGroundArc,c.oldGroundArc);}return d;}
const prePeloponneseWorld=w=>({...w,landPath:prePeloponneseLand(w.landPath),regions:w.regions.map(prePeloponneseRegion)});
module.exports={prePeloponneseRegion,prePeloponneseLand,prePeloponneseWorld};
