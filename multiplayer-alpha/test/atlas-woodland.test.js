'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),vm=require('node:vm');
const {preWoodlandArt,before,after}=require('./atlas-woodland-compat.cjs'),{makeWaterMask}=require('../scripts/generate-atlantic-access-1780.cjs'),{applyLandTravelGeography,landAccessPoint}=require('../land-travel-geography.cjs');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f)),sha=b=>crypto.createHash('sha256').update(b).digest('hex'),html=require('./domestic-fastest-compat.cjs').preDomesticFastest(read('public/index.html'),'public/index.html'),proof=require('../docs/atlas-woodland-engraving.json');
const world=require("./sweden-sector-compat.cjs").preSwedenWorld(require("../data/world.json")),atlas=require("./sweden-sector-compat.cjs").preSwedenAtlas(require("../data/route-atlas-1780.json")),terrain=require('../data/terrain-land-routes-1780.json');
const seeds=JSON.parse(html.toString().match(/const atlasWoodlandSeeds=(\[\[.*?\]\]);/)[1]);
test('woodland illustration changes only renderer, preserves exact #283 map, engine, Gazette, route and relief sources',()=>{
 const base=preWoodlandArt(html);assert.equal(sha(base),before);assert.equal(sha(html),after);
 const unchanged={'data/world.json':'875f2abe7ba0d6f06b25fb72c9c8342a59494fd5d25b08a705cefca8bc835e97','data/route-atlas-1780.json':'c7b24d10c1d223c980f6aa556a05bfcb75246cfc55da71123d21198fcd39adfb','data/terrain-land-routes-1780.json':'cf898bce997af2d4e1444111c9eaaf94443c7f5193a5cd662702f0042c44e849','data/land-travel-geography-1780.json':'b58f1a15fd6b4f3d38ddd5c7d628ab30f392966c0bd7611b48c1e52598d54235','server.js':'e9057612a474a1e38e54d8b57f5499851e0b6d5fdadc1ec2878e932640814295','gazette.cjs':'cbd27cc429f1a1602972964a947d2e2f0578ae837ecba677c09cc295145ac294','public/assets/map/atlas-relief-1780.webp':'7ff6fd2311a0d0eab847dbae20aa0fab5523fbe14acb0695d828d7117dca34d2'};
 for(const [file,h] of Object.entries(unchanged))assert.equal(sha(require('./domestic-fastest-compat.cjs').preDomesticFastest(require('./channel-coast-cutonly-compat.cjs').historicalBytes(file,read(file)),file)),h,file);
 assert.ok(html.length-base.length<6500);assert.ok(zlib.gzipSync(html).length-zlib.gzipSync(base).length<3000);
 assert.equal(proof.sourceAssetSha256,atlas.terrain.assetSha256);assert.equal(proof.sourceArchiveSha256,atlas.terrain.sourceSha256);
 assert.deepEqual(seeds,proof.seeds.map(s=>s.seed));assert.equal(seeds.length,194);
 assert.equal(Object.keys(proof.countsByProvince).length,22);
});
const point=q=>Array.isArray(q)?q:[q.x,q.y],pair=(a,b)=>[a,b].sort().join(':'),seg=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l)):0;return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t)},segments=p=>p.slice(1).map((q,i)=>[point(p[i]),point(q)]),rings=d=>d.split('M').filter(Boolean).map(s=>[...s.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]])),closed=d=>rings(d).flatMap(p=>segments([...p,p[0]]));
test('all 194 original symbols have safe clearances to land, each own forest sector, legal roads, rivers, lakes, and towns',()=>{
 const w=structuredClone(world),seaOnly=JSON.parse(read('server.js').toString().match(/const seaOnly=(\[\[.*?\]\]);/)[1].replaceAll("'",'"')),blocked=new Set(seaOnly.map(x=>pair(...x)));
 for(const r of w.regions)r.neighbors=r.neighbors.filter(id=>!blocked.has(pair(r.id,id)));w.landWaypoints={...(w.splitRouteWaypoints||{}),'helsinki:stockholm':[{x:960,y:100},{x:810,y:100}]};applyLandTravelGeography(w);
 const by=new Map(w.regions.map(r=>[r.id,r])),roads=new Map();
 for(const r of w.regions)for(const id of r.landNeighbors){const k=pair(r.id,id);if(roads.has(k))continue;const [from,to]=k.split(':'),record=atlas.land[k]||terrain.records[k],via=record?(record.from===from?record.waypoints:record.waypoints.slice().reverse()):w.landWaypoints[k]||[];roads.set(k,[landAccessPoint(w,by.get(from)),...via,landAccessPoint(w,by.get(to))]);}
 assert.equal(roads.size,207);assert.equal(w.regions.length,122);assert.equal(Object.keys(atlas.sea).length,124);
 const riverSegments=['rivers','detailRivers'].flatMap(k=>Object.values(atlas.hydrography[k]).flatMap(parts=>parts.flatMap(segments))).concat(Object.values(atlas.hydrography.extraInlandDetail.rivers).flatMap(parts=>parts.flatMap(segments)));
 const lakePaths=Object.values(atlas.hydrography.extraInlandDetail.lakes),lakeMasks=lakePaths.map(makeWaterMask),lakeEdges=lakePaths.flatMap(closed),roadEdges=[...roads.values()].flatMap(segments),ground=makeWaterMask(w.landPath),anchors=[...w.regions.map(r=>landAccessPoint(w,r)),...atlas.landmarks,...Object.values(atlas.portApproaches)].map(point);
 const forestMasks=new Map(w.regions.filter(r=>r.terrain==='forest').map(r=>[r.id,makeWaterMask(r.path)])),allEdges=[...riverSegments,...lakeEdges,...roadEdges];
 let min=Infinity,spacing=Infinity,anchorDistance=Infinity;
 for(const [i,rec] of proof.seeds.entries()){
  const p=rec.seed.slice(0,2),mask=forestMasks.get(rec.province);assert.ok(mask);assert.ok(rec.averageGreenDelta>=8&&rec.averageGreenBlueDelta>=18);assert.ok(Number.isInteger(rec.seed[2])&&rec.seed[2]>=0&&rec.seed[2]<=3);
  for(let j=0;j<25;j++){let a=2*Math.PI*j/24, q=j===24?p:[p[0]+4.2*Math.cos(a),p[1]+4.2*Math.sin(a)];assert.ok(!ground(...q)&&!mask(...q),'dry forest '+rec.province);assert.ok(lakeMasks.every(fn=>fn(...q)),'no lake footprint '+rec.province);}
  for(const [a,b] of allEdges){const d=seg(p,a,b);if(d<min)min=d;assert.ok(d>=5.49,rec.province+' route/river clearance '+d);}
  for(const a of anchors){const d=Math.hypot(p[0]-a[0],p[1]-a[1]);anchorDistance=Math.min(anchorDistance,d);assert.ok(d>=11.99);}
  for(const q of seeds.slice(0,i)){const d=Math.hypot(p[0]-q[0],p[1]-q[1]);spacing=Math.min(spacing,d);assert.ok(d>=17.99);}
 }
 assert.ok(min>=5.49&&spacing>=17.99&&anchorDistance>=11.99);
});
test('static engravings use only two non-interactive aggregated paths and remain absent at overview and during gestures',()=>{
 const s=html.toString(),fn=s.slice(s.indexOf('function renderAtlasWoodland('),s.indexOf('// Existing overview-critical island relief'));
 const shapes=vm.runInNewContext(fn.slice(fn.indexOf('const shapes='),fn.indexOf(' for(const [cx,cy,variant]'))+';({shapes,layouts})'),scale=Number(fn.match(/const scale=([\d.]+)/)[1]);
 const maxFootprint=Math.max(...shapes.layouts.flatMap(l=>l.flatMap(([dx,dy,k,kind])=>shapes.shapes[kind].map(([x,y])=>Math.hypot((dx+k*x)*scale,(dy+k*y)*scale)))))+.10;
 assert.ok(maxFootprint<=4.2,'actual scaled tree outlines fit tested dry 4.2-unit circle');
 assert.equal((fn.match(/el\('path'/g)||[]).length,2);assert.doesNotMatch(fn,/fetch\(|new Image\(|el\('image'|href/);assert.match(fn,/pointer-events':'none/);assert.match(fn,/aria-hidden':'true/);
 assert.match(s,/cam\.w<=320&&cam\.h<=520&&!mapOnlyOverview\(\)/);assert.match(s,/#atlas\.mapOnlyOverview #atlasWoodland,#atlas\.mapGestureActive #atlasWoodland\{display:none!important\}/);
 assert.match(s,/function updateMapScaleFrame\(placeLabels=true\)\{syncAtlasWoodland\(\)/);assert.match(s,/Woodland symbols · schematic forest terrain/);
});
