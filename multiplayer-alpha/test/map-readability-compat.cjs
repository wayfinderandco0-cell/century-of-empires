'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const old="if(detail||important)for(const r of [18,27,39,53,68,87,108])slots.push",next="const offsets=detail||important?[18,27,39,53,68,87,108]:!overview&&(capital||cam.w<=360)?[18,27,39,53]:[];for(const r of offsets)slots.push";
const current='26d7eea69285f2d07482fd79529cef285323bb65cfe00848f00495f64c3eb9f9',prior='2bcf326eb39d276d7925b466bca7c14c03091bfdf9aea557a3637d49ed4a0fb9',hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function preMapReadability(input,name){if(name!=='public/index.html')return input;const b=Buffer.isBuffer(input),s=input.toString();if(!s.includes(next))return input;assert.equal(s.split(next).length,2);assert.equal(hash(s),current);const result=s.replace(next,old);assert.equal(hash(result),prior);return b?Buffer.from(result):result;}
module.exports={preMapReadability,prior,current,hash};
