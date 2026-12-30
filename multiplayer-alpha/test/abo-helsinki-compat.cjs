'use strict';
// Strict independent inverse only for older phase-local tests.
const assert=require('node:assert/strict'),proof=require('../data/abo-helsinki-historical-seam-1780-source.json');
function preFinnishRegion(raw){const r=require('./epte-seam-compat.cjs').preEpteRegion(require('./bothnia-geography-compat.cjs').preBothniaRegion(raw));if(!proof.regions.includes(r.id))return r;if(r.path===proof.oldPaths[r.id])return r;assert.equal(r.path,proof.newPaths[r.id],'Missing exact Finnish source seam '+r.id);return {...r,path:proof.oldPaths[r.id]};}
const preFinnishWorld=w=>({...w,landPath:require('./pembrokeshire-compat.cjs').prePembrokeshireLand(w.landPath),regions:w.regions.map(preFinnishRegion)});
module.exports={preFinnishRegion,preFinnishWorld};
