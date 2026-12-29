'use strict';
// Restore the exact prior independently proven source for earlier wave-local assertions;
// eastern island test independently checks the only approved source changes on current world.
const {proof:dkProof,preDanishLand,preDanishRegion,preDanishTerrain}=require('./danish-compat.cjs');
const {preWesternSea}=require('./western-compat.cjs');
const proof=require('../data/med-island-eastern-1780.json');
function priorLand(d){d=preDanishLand(d);for(const s of Object.values(proof.islands)){if(!s.oldLand.length)d=d.replace(' '+s.newPath,'');else d=d.replace(s.newPath+(s.oldLand[0].endsWith(' ')?' ':''),s.oldLand.join(''));}return d;}
const priorRegion=r=>proof.oldChangedRegions[r.id]||preDanishRegion(r);
const priorSea=(k,points)=>k===proof.correctedRoute.key?proof.correctedRoute.old:preWesternSea(k,points);
module.exports={proof,priorLand,priorRegion,priorSea};
