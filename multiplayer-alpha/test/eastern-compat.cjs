'use strict';
// Restore the exact prior independently proven source for earlier wave-local assertions;
// eastern island test independently checks the only approved source changes on current world.
const proof=require('../data/med-island-eastern-1780.json');
function priorLand(d){for(const s of Object.values(proof.islands)){if(!s.oldLand.length)d=d.replace(' '+s.newPath,'');else d=d.replace(s.newPath+(s.oldLand[0].endsWith(' ')?' ':''),s.oldLand.join(''));}return d;}
const priorRegion=r=>proof.oldChangedRegions[r.id]||r;
const priorSea=(k,points)=>k===proof.correctedRoute.key?proof.correctedRoute.old:points;
module.exports={proof,priorLand,priorRegion,priorSea};
