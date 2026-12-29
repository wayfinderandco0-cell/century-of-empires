'use strict';
const assert=require('node:assert/strict'),{arcs}=require('../data/horyn-lim-gameplay-sectors-source.json');
function preInlandRegion(raw){const r=require('./severn-moskva-sector-compat.cjs').preSevernMoskvaRegion(raw);const a=arcs.find(a=>a.ids.includes(r.id));if(!a||r.path===a.oldPaths[r.id])return r;assert.equal(r.path,a.newPaths[r.id],'exact independent natural sector '+r.id);return {...r,path:a.oldPaths[r.id]};}
const preInlandWorld=w=>({...w,regions:w.regions.map(preInlandRegion)});
module.exports={preInlandRegion,preInlandWorld};
