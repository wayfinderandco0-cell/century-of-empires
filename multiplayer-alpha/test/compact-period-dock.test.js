'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path'),{preCompactDock,oldSha,newSha,css}=require('./compact-period-dock-compat.cjs');
const root=path.join(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
test('period dock is a single CSS-only exact reversible layer preserving all prior runtime logic',()=>{const b=require('./merged-army-cohesion-compat.cjs').preMergedCohesion(fs.readFileSync(path.join(root,'public/index.html')));assert.equal(sha(b),newSha);assert.equal(sha(preCompactDock(b)),oldSha);assert.ok(css.includes('min-height:44px'));assert.ok(css.includes('repeat(3,minmax(0,1fr))'));assert.ok(!/display\s*:\s*none/.test(css));});
