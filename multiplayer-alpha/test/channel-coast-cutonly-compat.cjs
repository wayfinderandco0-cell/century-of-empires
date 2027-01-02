'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/channel-coast-cutonly-1780-source.json');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex'),bytes=o=>Buffer.from(JSON.stringify(o,null,2)+'\n');
function preChannelWorld(o){
 o=require("./sweden-sector-compat.cjs").preSwedenWorld(o);
 if(sha(o.landPath)!==proof.candidateGroundSha256)return o;
 assert.equal(sha(bytes(o)),proof.candidateWorldSha256,'exact scoped candidate world before archival inverse');
 assert.equal(o.landPath.split(proof.newEdge).length,2);
 const v={...o,landPath:o.landPath.replace(proof.newEdge,proof.oldEdge),regions:o.regions.map(r=>{const p=proof.regions[r.id];if(!p)return r;assert.equal(r.path,p.newPath);return {...r,path:p.oldPath};})};
 assert.equal(sha(bytes(v)),proof.baseWorldSha256,'exact earlier world after archived coastline inverse');return v;
}
module.exports={preChannelWorld,historicalBytes:(name,b)=>name==='data/world.json'?bytes(preChannelWorld(JSON.parse(b))):name==='data/route-atlas-1780.json'?bytes(require("./sweden-sector-compat.cjs").preSwedenAtlas(JSON.parse(b))):b};
