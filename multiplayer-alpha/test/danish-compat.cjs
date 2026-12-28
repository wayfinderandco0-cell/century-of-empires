'use strict';
// Reverse only source-verified Danish geography deltas for earlier exact source proof checks.
// dk-historical-geography.test.js separately verifies the current source, all partitions and routes.
const proof=require('../data/dk-historical-geography-source.json');
const oldRows=new Map(proof.replay.oldDonorRows.map(r=>[r.id,r]));
const preDanishRegion=r=>oldRows.get(r.id)||r;
const preDanishLand=d=>d.slice(0,proof.replay.oldLandPathLength);
const preDanishTerrain=(k,record)=>k==='gothenburg:oslo'?proof.replay.oldGothenburgOsloTerrain:record;
module.exports={proof,preDanishRegion,preDanishLand,preDanishTerrain};
