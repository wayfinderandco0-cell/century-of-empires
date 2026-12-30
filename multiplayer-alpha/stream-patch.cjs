'use strict';
// Per-connection snapshots: compute only from the already-authorized projected state.
// JSON round-tripping detaches mutable engine objects and preserves wire semantics.
function encodeStateFrame(snapshot,previous,sequence=0){
 const current=JSON.parse(snapshot),full='event: state\ndata: '+snapshot+'\n\n';
 if(!previous||sequence>=59)return {wire:full,current,sequence:0};
 const changed=Object.create(null),removed=[];
 for(const key of Object.keys(current))if(!Object.hasOwn(previous,key)||JSON.stringify(previous[key])!==JSON.stringify(current[key]))changed[key]=current[key];
 for(const key of Object.keys(previous))if(!Object.hasOwn(current,key))removed.push(key);
 const wire='event: state-delta\ndata: '+JSON.stringify({base:sequence,sequence:sequence+1,changed,removed})+'\n\n';
 return Buffer.byteLength(wire)<Buffer.byteLength(full)?{wire,current,sequence:sequence+1}:{wire:full,current,sequence:0};
}
module.exports={encodeStateFrame};
