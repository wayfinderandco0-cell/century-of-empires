'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),{records,preBrandenburg}=require('./brandenburg-woodland-compat.cjs');
const root=path.join(__dirname,'..'),m=require('../docs/atlas-brandenburg-woodland.json'),read=p=>fs.readFileSync(path.join(root,p)),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
test('source-pinned historical Brandenburg artwork is separate, bounded and exactly reversible',()=>{
 for(const [name,r] of Object.entries(records)){assert.equal(sha(name==='public/index.html'?require('./woodland-zoom-compat.cjs').preWoodlandZoom(read(name)):require('./march-redirect-compat.cjs').preMarchRedirect(require('./western-landscape-compat.cjs').preWesternLandscape(read(name),name),name)),r.after);assert.equal(sha(preBrandenburg(read(name),name)),r.before);}
 assert.equal(sha(read('docs/sources/brandenburg/historic-forests.png')),m.sourceSha256);assert.equal(sha(read('docs/sources/brandenburg/legend.png')),m.legendSha256);
 const bytes=read('public'+m.path);assert.equal(sha(bytes),m.sha256);assert.equal(bytes.length,m.bytes);assert.ok(bytes.length<35000);assert.ok(m.centers>100&&m.alphaPixels>5000);
 const html=read('public/index.html').toString();assert.match(html,/id:'atlasHistoricalWoodland','pointer-events':'none','aria-hidden':'true'/);assert.ok(html.includes(m.path+'?v='+m.sha256.slice(0,16)));assert.match(html,/if\(!g.isConnected\|\|!atlasWoodlandVisible\(\)\|\|mapGestureActive\|\|!state\?\.player\|\|tile.hasAttribute\('href'\)\)return;/);
 const world=JSON.parse(read('data/world.json'));for(const id of ['berlin','potsdam','magdeburg','halle','stettin','frankfurt_oder'])assert.equal(world.regions.find(r=>r.id===id).terrain,'plains');
});
