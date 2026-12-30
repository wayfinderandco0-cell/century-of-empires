'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const previous={"server.js":"ccba03e4f20110188a537ff8507aef23e9700682e864552219cbf21b761a3e70","public/index.html":"97ed532173200613c9ba198ba783c4c8f1896f82b6e1e707748e2c912065efa1"};
function preCumulativeSwedish(name,input,{strict=true}={}){input=require('./portuguese-roster-compat.cjs').prePortugueseRoster(input,name);const active=input.toString().includes(name==='server.js'?"'/assets/history/ehrensvard.webp'":"const sourcedCatalog={ruler_sw:");if(!active)return input;const out=require('./swedish-roster-compat.cjs').preSwedishRoster(input,name);if(strict)assert.equal(crypto.createHash('sha256').update(out).digest('hex'),previous[name],'Exact locally verified Dutch cumulative source');return out;}
module.exports={preCumulativeSwedish,previous};
