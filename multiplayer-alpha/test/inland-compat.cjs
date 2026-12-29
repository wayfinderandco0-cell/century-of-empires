'use strict';
// Historical phase-local tests may unwind only this separately verified later inland source change.
// The current-map pilot tests prove exact full source reversal, actual geometry and metadata.
const assert=require('node:assert/strict'),proof=require('../data/inland-seam-porto-viseu-1780.json');
function preInlandRegion(r){
 if(!proof.regionIds.includes(r.id))return r;
 assert.equal(r.path.split(proof.newSeams[r.id]).length,2,'missing exact independently verified inland seam');
 const path=r.path.replace(proof.newSeams[r.id],proof.oldSeams[r.id]);
 assert.equal(path,proof.beforeRegions.find(o=>o.id===r.id).path,'unexpected unrelated region path change');
 return {...r,path};
}
function preInlandWorld(w){const snapshot=structuredClone(w);snapshot.regions=snapshot.regions.map(preInlandRegion);return snapshot;}
function preInlandAtlas(atlas){
 const a=require('./russian-hydro-compat.cjs').preRussianHydroAtlas(require('./bohemian-compat.cjs').preBohemianAtlas(atlas)),line=a.hydrography.rivers.Douro[0],start=line.findIndex(p=>p[0]===155.1&&p[1]===749.9);
 assert.ok(start>=0);assert.deepEqual(line.slice(start,start+proof.displayNewSegment.length),proof.displayNewSegment);
 line.splice(start,proof.displayNewSegment.length,...proof.displayOldSegment);
 const suffix=' Porto–Viseu bounded Douro reach uses documented 1:10m Natural Earth physical river samples; no canals or synthetic river geometry.';
 assert.ok(a.hydrography.note.endsWith(suffix));a.hydrography.note=a.hydrography.note.slice(0,-suffix.length);
 for(const [name,key,sha] of [['douro-upland-relief-1780.webp','etopo2022Douro','74cbea85e96069d58bc28e38de5639d2783368360d9a34ff17c51062987e994d'],['alpine-corridor-relief-1780.webp','etopo2022Alpine','bd21133e87249d8d3a604cbcdcf728b2170cd7caa87efc89c73cd17c92bd9d6b']]){
  const ix=a.regionalRelief.findIndex(t=>t.path==='/assets/map/'+name);assert.ok(ix>=0);assert.equal(a.regionalRelief[ix].assetSha256,sha);assert.equal(a.regionalRelief[ix].source,key);a.regionalRelief.splice(ix,1);
  assert.equal(a.sources[key].license,'CC0-1.0');delete a.sources[key];
 }
 assert.equal(a.sources.naturalEarthDouro10m.sha256,proof.zipSha256);delete a.sources.naturalEarthDouro10m;
 return a;
}
module.exports={preInlandRegion,preInlandWorld,preInlandAtlas};
