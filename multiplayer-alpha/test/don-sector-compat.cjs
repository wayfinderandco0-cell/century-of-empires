'use strict';
const assert=require('node:assert/strict'),p=require('../data/upper-don-gameplay-sector-preview-source.json');
function preDonRegion(r){if(!p.regions.includes(r.id)||r.path===p.oldPaths[r.id])return r;if(r.id==='tula'&&r.path===require('../data/kaluga-tula-seam-1780-source.json').oldPaths.tula)return r;assert.equal(r.path,p.newPaths[r.id],'expected exact approved upper Don gameplay sector');return {...r,path:p.oldPaths[r.id]};}
const preDonWorld=w=>({...w,regions:w.regions.map(preDonRegion)});
module.exports={preDonRegion,preDonWorld};
