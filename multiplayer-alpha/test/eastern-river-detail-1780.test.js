'use strict';
const fs=require('node:fs'),test=require('node:test'),assert=require('node:assert/strict'),zlib=require('node:zlib'),{preEasternRiverAtlas,proof,blob}=require('./eastern-river-detail-compat.cjs'),a=require('./vaga-luga-gameplay-seams-compat.cjs').priorData('route-atlas-1780',require('../data/route-atlas-1780.json')),w=require('../data/world.json'),{makeWaterMask,strictCrossMask}=require('../scripts/generate-atlantic-access-1780.cjs');
test('exact source-backed Eastern waterway overlay changes only three reviewed river keys, preserving the entire prior atlas',()=>{
 const old=preEasternRiverAtlas(a),clone=structuredClone(a);
 assert.equal(blob(a),proof.afterBlob);assert.equal(blob(old),proof.beforeBlob);
 for(const n of Object.keys(proof.features))delete clone.hydrography.extraInlandDetail.rivers[n];
 assert.deepEqual(clone,old);
 assert.equal(Object.keys(a.hydrography.extraInlandDetail.rivers).length,11);
 assert.equal(Object.keys(a.hydrography.extraInlandDetail.lakes).length,10);
 for(const k of ['land','sea','portApproaches','landmarks','regionalRelief'])assert.deepEqual(a[k],old[k]);
 assert.equal(w.regions.length,122);
 assert.equal(Object.keys(a.sea).length,124);assert.equal(Object.keys(a.portApproaches).length,56);
 assert.equal(Buffer.byteLength(JSON.stringify(a))-Buffer.byteLength(JSON.stringify(old)),8148);
 assert.ok(zlib.gzipSync(JSON.stringify(a)).length-zlib.gzipSync(JSON.stringify(old)).length<3100);
});
test('all 391 original Eastern river vertices and 7571 dense samples are on the correct land coverage with zero shore intersections',()=>{
 const wet=makeWaterMask(w.landPath),cross=strictCrossMask(w.landPath),polys=w.regions.map(r=>[r.id,makeWaterMask(r.path)]);
 let samples=0,vertices=0;
 for(const [name,f]of Object.entries(proof.features)){
  const parts=a.hydrography.extraInlandDetail.rivers[name],regions=new Set;
  assert.equal(parts.length,1);assert.equal(parts[0].length,f.vertices);vertices+=f.vertices;
  for(const pts of parts)for(let i=1;i<pts.length;i++){
   const p=pts[i-1],q=pts[i],n=Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/.04);
   assert.equal(cross({x:p[0],y:p[1]},{x:q[0],y:q[1]}).length,0);
   for(let j=0;j<=n;j++){
    const x=p[0]+(q[0]-p[0])*j/n,y=p[1]+(q[1]-p[1])*j/n;
    assert.ok(!wet(x,y),name+' leaves dry land');
    const owners=polys.filter(([id,mask])=>!mask(x,y)).map(([id])=>id);
    assert.equal(owners.length,1,name+' must be inside exactly one province');
    regions.add(owners[0]);samples++;
   }
  }
  assert.deepEqual([...regions].sort(),f.regions.slice().sort());
 }
 assert.equal(vertices,391);assert.equal(samples,7571);
});
