'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const old="const seed=aiChooseEmptyMuster(stagingOptions,forces,defense*doctrine.ratio+8);",next="const seed=aiChooseEmptyMuster(stagingOptions,forces,defense*doctrine.ratio+8,(id,group)=>land.canDispatch({action:'march_group',armies:group.map(x=>x.id),destination:id,attack:false}));";
function preAiMuster(input,name){input=require('./ai-redeploy-guard-compat.cjs').preRedeployGuard(input,name);input=require('./ai-military-overhaul-compat.cjs').preMilitaryOverhaul(input,name);input=require('./ai-capital-response-compat.cjs').preCapitalResponse(input,name);const raw=input.toString();if(name!=='server.js'||!raw.includes(next))return input;assert.equal(hash(raw),'80d89c0a95553d0355a17099c8eb8ca045288489a69d2f6e2434950792d35bdb');assert.equal(raw.split(next).length,2);const s=raw.replace(next,old);assert.equal(hash(s),'0fba7882b7d54c333038e7cfa99b5524d3ad5d7c99dabd268efb4c947c55a44d');return Buffer.isBuffer(input)?Buffer.from(s):s;}
module.exports={preAiMuster};
