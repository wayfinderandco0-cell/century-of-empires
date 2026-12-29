'use strict';
// Restore only exact source-verified Iberian and two detached-fragment edits for older local proofs.
const iberia=require('../data/iberian-coast-pilot-1780-source.json'),detached=require('../data/detached-historic-ownership-1780-source.json');
const paths=new Map([...iberia.changes.map(r=>[r.id,r.oldPath]),...detached.changes.flatMap(r=>[[r.from,r.oldFromPath],[r.to,r.oldToPath]])]);
const {preInlandRegion}=require('./inland-compat.cjs');
const preIberianRegion=r=>paths.has(r.id)?{...r,path:paths.get(r.id)}:preInlandRegion(r);
function preIberianLand(d){for(const r of iberia.changes){if(!d.includes(r.newGroundArc))throw Error('Missing exact Iberian source arc');d=d.replace(r.newGroundArc,r.oldGroundArc);}return d;}
module.exports={preIberianRegion,preIberianLand};
