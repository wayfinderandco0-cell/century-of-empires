'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),test=require('node:test'),zlib=require('zlib'),{blob,preExtraAtlas,preExtraHtml,atlasBefore,atlasAfter,htmlBefore,htmlAfter}=require('./extra-inland-hydrography-compat.cjs'),atlas=require('../data/route-atlas-1780.json'),proof=require('../data/extra-inland-hydrography-source.json'),extra=atlas.hydrography.extraInlandDetail,html=fs.readFileSync(path.join(__dirname,'../public/index.html'));
test('pinned real inland atlas addition inverts exactly and never changes old visual layer, terrain, routes, or gameplay geometry',()=>{
 const old=preExtraAtlas(atlas);assert.equal(blob(atlas),atlasAfter);assert.equal(blob(old),atlasBefore);assert.equal(blob(html),htmlAfter);assert.equal(blob(preExtraHtml(html)),htmlBefore);
 assert.deepEqual(old.hydrography.rivers,atlas.hydrography.rivers);assert.deepEqual(old.hydrography.detailRivers,atlas.hydrography.detailRivers);assert.deepEqual(old.land,atlas.land);assert.deepEqual(old.sea,atlas.sea);assert.deepEqual(old.portApproaches,atlas.portApproaches);assert.deepEqual(old.regionalRelief,atlas.regionalRelief);assert.deepEqual(old.landmarks,atlas.landmarks);
 assert.equal(blob(fs.readFileSync(path.join(__dirname,'../data/world.json'))),require('./desna-gameplay-sector-compat.cjs').proof.blob.world.new);
 assert.equal(blob(fs.readFileSync(path.join(__dirname,'../server.js'))),'985f39bb6e14419defd293337a24584ec7597889');
});
test('10 source natural lake basins and 8 natural reaches, no artificial features, zero graph intersections, and only 13 KiB compressed extra geography',()=>{
 assert.equal(Object.keys(extra.lakes).length,10);assert.equal(Object.keys(extra.rivers).length,8);assert.equal(Object.values(proof.lakeFeatures).reduce((s,p)=>s+p.vertices,0),1771);assert.equal(Object.values(proof.riverFeatures).reduce((s,p)=>s+p.vertices,0),359);for(const p of Object.values(proof.lakeFeatures)){assert.equal(p.sourceFeature,'Lake');assert.ok(Math.abs(p.area-p.rawArea)<Math.max(2,p.rawArea*.06));}for(const p of Object.values(proof.riverFeatures))assert.equal(p.sourceFeature,'River');
 assert.ok(zlib.gzipSync(JSON.stringify(extra)).length<14*1024);assert.ok(Buffer.byteLength(JSON.stringify(extra))<36*1024);
 const result=require('../scripts/validate-extra-inland-hydrography.cjs');assert.equal(result.roads,207);assert.equal(result.seaLanes,124);assert.equal(result.ports,56);assert.equal(result.regions,122);assert.ok(result.lakeSamples>58000);assert.ok(result.riverSamples>3900);
});
test('inland illustrations appear only in existing close zoom group and cannot intercept selection or request new assets',()=>{
 const s=html.toString(),before=preExtraHtml(html).toString();assert.ok(s.includes("id:'atlasDetailRivers','pointer-events':'none','aria-hidden':'true',style:cam.w<=480?'':'display:none'"));assert.ok(s.includes("'pointer-events':'none','data-inland-lake':name"));assert.ok(s.includes("'pointer-events':'none','data-extra-river':name"));assert.ok(s.includes("'fill-rule':'evenodd'"));assert.equal(s.match(/fetch\(/g).length,before.match(/fetch\(/g).length);assert.equal(s.match(/\.webp/g).length,before.match(/\.webp/g).length);
});
