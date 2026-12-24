'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
test('all inline browser scripts compile',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>! /\bsrc\s*=/.test(m[1]));
 assert.ok(scripts.length>0,'expected inline scripts');
 for(const [i,m] of scripts.entries()) assert.doesNotThrow(()=>new vm.Script(m[2],{filename:`browser-script-${i}.js`}));
});
