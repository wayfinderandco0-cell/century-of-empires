'use strict';
// Restore only exactly proven historical Western France and Bristol Channel source snapshots
// for older wave-local proofs. New source tests separately validate the current physical world.
const {preIberianRegion,preIberianLand}=require('./iberian-compat.cjs');
const west=require('../data/west-france-historical-coast-source.json'),deferred=require('../data/deferred-naval-mapping-1780-source.json');
const oldRows=new Map([...deferred.bristol.oldHomeRows,...west.oldRows].map(r=>[r.id,r]));
const preWesternRegion=r=>oldRows.get(r.id)||preIberianRegion(r);
function preWesternLand(d){d=preIberianLand(d);for(const [after,before] of [[deferred.bristol.newGroundRing,deferred.bristol.oldGroundRing],[west.newGroundArc,west.oldGroundArc]]){if(!d.includes(after))throw Error('Missing exact revised source coastline');d=d.replace(after,before);}return d;}
const preWesternTerrain=(k,r)=>k==='bordeaux:nantes'?west.routing.oldTerrain:deferred.terrain.oldRecords[k]||r;
const preWesternSea=(k,p)=>west.routing.oldSea[k]?.points||p;
module.exports={west,deferred,preWesternRegion,preWesternLand,preWesternTerrain,preWesternSea};
