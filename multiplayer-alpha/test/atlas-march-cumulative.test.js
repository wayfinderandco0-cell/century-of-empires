'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),{records,preAtlasForMarch,preMarchForAtlas}=require('./atlas-march-cumulative-compat.cjs'),{preWesternLandscape}=require('./western-landscape-compat.cjs'),{preMarchRedirect}=require('./march-redirect-compat.cjs');
const root=path.join(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,n)),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
test('cumulative western + march runtime independently reverses to each exact qualified standalone and common live baseline',()=>{
 for(const [n,r]of Object.entries(records)){const b=require('./compact-period-dock-compat.cjs').preCompactDock(read(n),n);assert.equal(sha(b),r.cumulativeSha256);
  const march=preAtlasForMarch(b,n),atlas=preMarchForAtlas(b,n);assert.equal(sha(march),r.targets.march.sha256);assert.equal(sha(atlas),r.targets.atlas.sha256);
  assert.equal(sha(preMarchRedirect(march,n)),sha(preWesternLandscape(atlas,n)));
 }
 const html=read('public/index.html').toString();assert.match(html,/#atlas #territories path\[data-province="lille"\],#atlas #territories path\[data-province="rouen"\],#atlas #territories path\[data-province="nantes"\]\{pointer-events:visibleFill\}/);
 assert.match(html,/function tryMovingMapDestination\(/);
});
