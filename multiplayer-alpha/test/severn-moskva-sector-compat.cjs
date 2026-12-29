'use strict';
// Exact phase-local inverse for earlier archival source proofs, never imported by runtime.
const assert=require('node:assert/strict'),{arcs}=require('../data/severn-moskva-gameplay-sectors-source.json');
function preSevernMoskvaRegion(r){
 const a=arcs.find(a=>a.ids.includes(r.id));if(!a||!r.path.includes(a.newArcs[r.id]))return r;
 assert.equal(r.path.split(a.newArcs[r.id]).length,2,'exact independently verified Severn/Moskva arc '+r.id);
 return {...r,path:r.path.replace(a.newArcs[r.id],a.oldArcs[r.id])};
}
const preSevernMoskvaWorld=w=>({...w,regions:w.regions.map(preSevernMoskvaRegion)});
module.exports={preSevernMoskvaRegion,preSevernMoskvaWorld};
