'use strict';
// In-memory, process-local test double. Never durable beyond this test process.
// A single synchronous mutation models the atomic provider transaction; no network.
function createMockProvider({maxOperations=1000,maxTransferBytes=16*1024*1024,maxRecordBytes=2*128*1024+1024}={}){
 const records=new Map(),faults={read:[],cas:[]};let operations=0,transferBytes=0;
 const size=v=>Buffer.byteLength(JSON.stringify(v));
 const clone=v=>structuredClone(v);
 function charge(n){if(operations+1>maxOperations||transferBytes+n>maxTransferBytes)throw Error('mock quota cutoff');operations++;transferBytes+=n;}
 const fail=()=>{throw Error('mock unavailable');};
 async function read(id){
  const value=records.get(id)??null;charge(size(id)+size(value));
  if(faults.read.shift()==='before')fail();return clone(value);
 }
 async function cas(id,expected,value){
  const payload=size(value);if(payload>maxRecordBytes)throw Error('mock size cutoff');
  charge(size(id)+size(expected)+payload+5);
  const fault=faults.cas.shift();if(fault==='before')fail();
  if((records.get(id)?.version??null)!==expected)return false;
  records.set(id,clone(value));
  if(fault==='after')fail();
  return true;
 }
 return {read,cas,accounting:()=>({operations,transferBytes,maxOperations,maxTransferBytes}),fault:(operation,when)=>faults[operation].push(when),
  inspect:id=>clone(records.get(id)??null), // test assertions only, never a public endpoint
  corrupt:(id,change)=>records.set(id,change(clone(records.get(id))))}; // test-only fault injection
}
module.exports={createMockProvider};
