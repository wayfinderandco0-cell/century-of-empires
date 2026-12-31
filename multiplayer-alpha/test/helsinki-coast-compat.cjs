'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/helsinki-coast-1780-source.json');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),blob=o=>{const b=Buffer.from(JSON.stringify(o,null,2)+'\n');return crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');};
function invert(s,p){
 if(hash(s)!==p.afterSha256)return s;
 const r=s.match(/M[^Z]+Z/g).find(v=>v.includes(p.newEdge));assert.ok(r);
 const run=r+' '+p.islandRings;assert.equal(hash(run),p.candidateRingSha256);assert.equal(s.split(run).length,2);
 const old=r.replace(p.newEdge,p.oldEdge);assert.equal(hash(old),p.baseRingSha256);const v=s.replace(run,old);assert.equal(hash(v),p.beforeSha256);return v;
}
function preHelsinkiRegion(r){return r.id==='helsinki'&&hash(r.path)===proof.region.afterSha256?{...r,path:invert(r.path,proof.region)}:r;}
function preHelsinkiWorld(o){if(hash(o.landPath)!==proof.ground.afterSha256)return o;const v={...o,landPath:invert(o.landPath,proof.ground),regions:o.regions.map(preHelsinkiRegion)};assert.equal(blob(v),proof.baseWorldBlob);return v;}
function preHelsinkiAtlas(o){if(blob(o)!==proof.candidateAtlasBlob)return o;const v=structuredClone(o);for(const [k,r] of Object.entries(proof.oldRoutes))v.sea[k]=r;v.portApproaches.helsinki=proof.oldApproach;for(const k of proof.newSourceKeys)delete v.sources[k];assert.equal(blob(v),proof.baseAtlasBlob);return v;}
const runtimePatches={"public/index.html":["function navalStationaryPoint(id){const p=find(id),approach=world?.routeAtlas?.portApproaches?.[id],a=(world?.landAccessAnchors?.[id]||approach?.stationaryAtApproach===true)&&approach;return p&&a?{...p,x:a.x,y:a.y}:p;}","function navalStationaryPoint(id){const p=find(id),a=world?.landAccessAnchors?.[id]&&world?.routeAtlas?.portApproaches?.[id];return p&&a?{...p,x:a.x,y:a.y}:p;}","5833b7da31e89bdbb55654da2b3d1b74587a79c2c033c2dedb12cff1e6682e60","928673e24d8e299dc4c8ac11c35ef2fcd7ee87cf25a7c7722ef4a0292b517df8"],"server.js":["const approach=ROUTE_ATLAS.portApproaches?.[f.location],harbor=(WORLD.landAccessAnchors?.[f.location]||approach?.stationaryAtApproach===true)&&approach;","const harbor=WORLD.landAccessAnchors?.[f.location]&&ROUTE_ATLAS.portApproaches?.[f.location];","6c96c8ba10e90ecd5b39e6c642c0db98277b7e66c7d23305cc9cfa1914d3ec6c","fa0d64bd7739563d3b782731788c098876f469ea091c2a8557ab3e6636b2d111"]};
function preHelsinkiRuntime(input,name){const rec=runtimePatches[name];if(!rec)return input;const [next,old,after,before]=rec,s=input.toString();if(!s.includes(next))return input;assert.equal(hash(s),after,'Exact Helsinki runtime');assert.equal(s.split(next).length,2);const v=s.replace(next,old);assert.equal(hash(v),before,'Exact pre-Helsinki runtime');return Buffer.isBuffer(input)?Buffer.from(v):v;}
module.exports={proof,hash,blob,preHelsinkiWorld,preHelsinkiRegion,preHelsinkiAtlas,preHelsinkiRuntime,runtimePatches};
