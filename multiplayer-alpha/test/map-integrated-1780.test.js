'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),c=require('./map-integrated-compat.cjs'),atlas=require('../data/route-atlas-1780.json'),geoProof=require('../data/bothnia-geography-1780-source.json'),nordic=require('../data/nordic-baltic-relief-1780-source.json'),western=require('../data/western-europe-relief-1780-source.json'),world=require('../data/world.json'),geo=require('../data/land-travel-geography-1780.json'),terrain=require('../data/terrain-land-routes-1780.json');
test('exact combined atlas preserves independent tested geography and all twelve tested terrain overlays without overlap or initial loading',()=>{
 assert.equal(c.blob(atlas),c.proof.atlas.combined);const g=c.geographyOnly(atlas),r=c.reliefOnly(atlas),w=c.withoutWestern(atlas);
 assert.equal(c.blob(g),geoProof.blob['route-atlas-1780'].new);assert.equal(c.blob(r),western.blob['data/route-atlas-1780.json'].new);
 for(const k of ['land','sea','portApproaches','hydrography','projection'])assert.deepEqual(atlas[k],g[k],k+' current geography unchanged');
 assert.deepEqual(atlas.regionalRelief,r.regionalRelief);assert.deepEqual(w.sea,atlas.sea);assert.deepEqual(w.portApproaches,atlas.portApproaches);
 for(const [name,value] of [['world',world],['terrain-land-routes-1780',terrain],['land-travel-geography-1780',geo]])assert.equal(c.blob(value),geoProof.blob[name].new);
 const tiles=[...nordic.tiles,...western.tiles];assert.deepEqual(atlas.regionalRelief.slice(-12),tiles);let bytes=0;for(const t of tiles){assert.equal(t.detailOnly,true);const b=fs.readFileSync(path.join(__dirname,'../public'+t.path));assert.equal(crypto.createHash('sha256').update(b).digest('hex'),t.assetSha256);bytes+=b.length;for(const o of atlas.regionalRelief.filter(o=>o.path!==t.path))assert.ok(t.x>=o.x+o.width||o.x>=t.x+t.width||t.y>=o.y+o.height||o.y>=t.y+t.height,'no overlap '+o.path);}
 assert.equal(bytes,1188810);assert.equal(Object.keys(atlas.sea).length,124);assert.equal(Object.keys(atlas.portApproaches).length,56);assert.equal(world.regions.length,122);
});
