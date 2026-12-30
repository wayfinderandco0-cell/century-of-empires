'use strict';
// Strict archival inverse of the exact Jutland source batch.
// The current-map tests and real server do not use this compatibility fixture.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/bothnia-geography-1780-source.json');
const blob=b=>crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex'),bytes=o=>Buffer.from(JSON.stringify(o,null,2)+'\n');
function preBothnia(name,o){if(name==="terrain-land-routes-1780")o=require("./prussian-baltic-coast-compat.cjs").prePrussianTerrain(o);
 o=require('./britain-geography-compat.cjs').preBritain(name,o);
 if(name==='route-atlas-1780')o=require('./map-integrated-compat.cjs').geographyOnly(o);
 const h=proof.blob[name];if(!h)return o;
 const actual=blob(bytes(o));if(actual===h.old)return o;
 assert.equal(actual,h.new,'exact current source for archival '+name);
 let v;
 if(name==='world'){const g=proof.ground;v={...o,landPath:o.landPath.slice(0,g.prefix)+g.old+o.landPath.slice(o.landPath.length-g.suffix),regions:o.regions.map(r=>proof.oldPaths[r.id]?{...r,path:proof.oldPaths[r.id]}:r)};}
 else if(name==='route-atlas-1780'){v={...o,sea:{...o.sea,...proof.sea},portApproaches:{...o.portApproaches,stockholm:proof.portApproachOld},sources:{...o.sources}};delete v.sources.stockholmDalaro1636;}
 else if(name==='terrain-land-routes-1780')v={...o,records:{...o.records,...proof.terrain}};
 else if(name==='land-travel-geography-1780'){v={...o,landAccessAnchors:{...o.landAccessAnchors}};delete v.landAccessAnchors.stockholm;}
 else throw Error('Unknown Bothnia geography source '+name);
 assert.equal(blob(bytes(v)),h.old,'recovered exact historical bytes for '+name);return v;
}
function historicalBytes(p,b){const m=String(p).match(/(?:^|\/)data\/(world|route-atlas-1780|terrain-land-routes-1780|land-travel-geography-1780)\.json$/);if(!m)return b;return bytes(preBothnia(m[1],JSON.parse(b)));}
function preBothniaRegion(r){if(!proof.oldPaths[r.id]||r.path===proof.oldPaths[r.id])return r;const actual=crypto.createHash('sha256').update(r.path).digest('hex');if(actual!==proof.newPathSha256[r.id])return r;return {...r,path:proof.oldPaths[r.id]};}
module.exports={preBothnia,preBothniaRegion,historicalBytes,proof};
