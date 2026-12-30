'use strict';
// Archival inverse only: current runtime and direct browser/geometry checks do not reverse new artwork.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),proof=require('../data/nordic-baltic-relief-1780-source.json');
const blob=b=>crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex'),bytes=o=>Buffer.from(JSON.stringify(o,null,2)+'\n');
function inverseText(n,input,patches){let v=input.toString(),h=proof.blob[n];if(!patches.some(([a])=>v.includes(a)))return input;assert.equal(blob(Buffer.from(v)),h.new,'exact candidate '+n);for(const [a,b]of patches){assert.equal(v.split(a).length,2,'exact inverse '+n);v=v.replace(a,b);}assert.equal(blob(Buffer.from(v)),h.old,'exact archived '+n);return Buffer.isBuffer(input)?Buffer.from(v):v;}
const preNordicHtml=v=>inverseText('public/index.html',v,proof.htmlPatches),preNordicServer=v=>inverseText('server.js',v,[proof.serverPatch]);
function preNordicAtlas(o){if(!o.sources?.etopo2022NordicBaltic)return o;const h=proof.blob['data/route-atlas-1780.json'];assert.equal(blob(bytes(o)),h.new);assert.deepEqual(o.regionalRelief.slice(-6),proof.tiles);assert.deepEqual(o.sources.etopo2022NordicBaltic,proof.source);const v={...o,regionalRelief:o.regionalRelief.slice(0,-6),sources:{...o.sources}};delete v.sources.etopo2022NordicBaltic;assert.equal(blob(bytes(v)),h.old);return v;}
module.exports={preNordicHtml,preNordicServer,preNordicAtlas,proof};
