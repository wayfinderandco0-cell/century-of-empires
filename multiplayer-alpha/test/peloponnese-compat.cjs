'use strict';
// Exact inverse only for older source proofs; actual current geometry has separate validation.
const {preKalugaRegion}=require('./kaluga-seam-compat.cjs'),{preInlandRegion}=require('./inland-compat.cjs');
const proof=require('../data/peloponnese-coast-pilot-1780-source.json');
const prePeloponneseRegion=raw=>{const r=preInlandRegion(preKalugaRegion(require('./bohemian-compat.cjs').preBohemianRegion(raw)));return r.id!==proof.id?r:((r.path===proof.newPath)?{...r,path:proof.oldPath}:(()=>{throw Error('Missing exact Peloponnese source region');})());};
function prePeloponneseLand(raw){let d=require('./pembrokeshire-compat.cjs').prePembrokeshireLand(raw);for(const c of proof.changes){if(d.split(c.newGroundArc).length!==2)throw Error('Missing exact Peloponnese source arc');d=d.replace(c.newGroundArc,c.oldGroundArc);}return d;}
const prePeloponneseWorld=w=>({...w,landPath:prePeloponneseLand(w.landPath),regions:w.regions.map(prePeloponneseRegion)});
module.exports={prePeloponneseRegion,prePeloponneseLand,prePeloponneseWorld};
