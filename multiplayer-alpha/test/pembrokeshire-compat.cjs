'use strict';
const assert=require('node:assert/strict'),p=require('../data/pembrokeshire-coast-1780-source.json');
function prePembrokeshireRegion(raw){raw=require('./britain-geography-compat.cjs').preBritainRegion(raw);const r=require('./don-sector-compat.cjs').preDonRegion(require('./horyn-lim-sector-compat.cjs').preInlandRegion(raw));if(r.id!==p.region||r.path===p.oldPath)return r;assert.equal(r.path,p.newPath,'missing exact independent Pembrokeshire coast');return {...r,path:p.oldPath};}
function prePembrokeshireLand(d){d=require('./britain-geography-compat.cjs').preBritainLand(d);if(d.includes(p.oldGroundArc))return d;assert.equal(d.split(p.newGroundArc).length,2,'missing exact independent Pembrokeshire ground arc');return d.replace(p.newGroundArc,p.oldGroundArc);}
function prePembrokeshireWorld(w){return {...w,landPath:prePembrokeshireLand(w.landPath),regions:w.regions.map(prePembrokeshireRegion)};}
module.exports={prePembrokeshireRegion,prePembrokeshireLand,prePembrokeshireWorld};
