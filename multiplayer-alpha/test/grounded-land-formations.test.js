'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const world=require('../data/world.json'),html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const source=html.slice(html.indexOf('let atlasLandFillSource'),html.indexOf('function syncStationaryPortMarkers'));
const cache=new Map();function nativeFill(path,x,y){let ps=cache.get(path);if(!ps){ps=path.split('M').filter(Boolean).map(v=>[...v.matchAll(/(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/g)].map(m=>[+m[1],+m[2]]));cache.set(path,ps);}let w=0;for(const poly of ps)for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[j],b=poly[i],cross=(b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]);if(a[1]<=y&&b[1]>y&&cross>0)w++;if(a[1]>y&&b[1]<=y&&cross<0)w--;}return w!==0;}
const by=new Map(world.regions.map(r=>[r.id,r])),nodes=new Map(world.regions.map(r=>[r.id,{isPointInFill:q=>nativeFill(r.path,q.x,q.y)}]));
const svg={querySelector:q=>nodes.get(q.match(/data-province="([^"]+)"/)?.[1])},ground={isPointInFill:q=>nativeFill(world.landPath,q.x,q.y)},$=()=>ground;
class DOMPoint{constructor(x,y){this.x=x;this.y=y}}
const ctx={world,find:id=>by.get(id),svg,$,DOMPoint,Map,Set,Math,JSON,Number};vm.createContext(ctx);vm.runInContext(source+'\nthis.audit={groundedRegion,groundedFootprint,groundedPlacement,groundedPoint,connectedLandSite,landTownReference,updateMovingLandVisual,LAND_FEET,LAND_FULL,LAND_BATTLE_FOOT,LAND_TOKEN};',ctx);const a=ctx.audit;
function assertGrounded(info,q,site){assert.ok(q,site+' must retain a selectable grounded formation');if(q.level==='token'){assert.ok(a.groundedFootprint(info,q.x,q.y,q.scale*q.tokenRatio,a.LAND_TOKEN),site+' compact token');}else{assert.ok(a.groundedFootprint(info,q.x,q.y,q.scale,a.LAND_FEET),site+' dry sprite foot');assert.ok(a.connectedLandSite(info,q.x,q.y),site+' physically connected to town');}}
test('all 122 actual territory shapes retain a dry grounded selectable land formation including tiny islands',()=>{
 for(const scale of [.85,1.8])for(const r of world.regions){const info=a.groundedRegion(r.id),q=a.groundedPlacement(info,r,scale);assertGrounded(info,q,r.id+' at scale '+scale);}
});
test('actual Helsinki, Malmö, Copenhagen and other coastal battle stacks remain physically dry and anchored to their own province',()=>{
 for(const id of ['helsinki','malmo','copenhagen','valletta','ragusa','mahon','nantes','constantinople','plymouth','bergen','hafnarfjordur','torshavn']){
  const r=by.get(id),info=a.groundedRegion(id),prior=[],scale=1.25;
  for(let i=0;i<3;i++){const desired={x:r.x+(i-1)*24*scale,y:r.y+18*scale},q=a.groundedPlacement(info,desired,scale,prior);assertGrounded(info,q,id+' battle slot '+i);prior.push(q);assert.ok(a.connectedLandSite(info,q.x,q.y),id+' no placement across water from town');}
  const battle=a.groundedPlacement(info,{x:r.x+20,y:r.y-25},1,[],true);assert.ok(battle,id+' battlefield marker');assert.ok(a.groundedFootprint(info,battle.x,battle.y,battle.scale,a.LAND_BATTLE_FOOT),id+' dry crossed swords');
 }
});
test('inland formation keeps standard scale and tiny island can fall back to a readable compact dry token',()=>{
 const r=by.get('berlin'),q=a.groundedPlacement(a.groundedRegion(r.id),r,1.25);assertGrounded(a.groundedRegion(r.id),q,r.id);assert.equal(q.ratio,1);
 const mt=by.get('valletta'),p=a.groundedPlacement(a.groundedRegion(mt.id),mt,1.8);assertGrounded(a.groundedRegion(mt.id),p,mt.id);assert.equal(p.level,'token');const ct=a.groundedRegion('constantinople'),ref=a.landTownReference(ct);assert.equal(ref.x,1049.47);assert.equal(ref.y,749.7);assert.ok(a.groundedPoint(ct,ref.x,ref.y));
});
test('true moving water geometry is marked explicitly instead of being projected to a fake shore',()=>{
 const r=by.get('helsinki'),art={style:{}},warning={style:{}},g={dataset:{mapX:r.x,mapY:r.y},querySelector:s=>s.includes('moving-art')?art:warning};
 assert.ok(a.groundedPoint(null,r.x,r.y));a.updateMovingLandVisual(g,r.x,r.y);assert.equal(g.dataset.landRenderState,'grounded');assert.equal(warning.style.display,'none');
 let wet=null;for(let y=r.y;y<r.y+130;y++)if(!a.groundedPoint(null,r.x,y)){wet={x:r.x,y};break;}assert.ok(wet);
 g.dataset.mapX=wet.x;g.dataset.mapY=wet.y;a.updateMovingLandVisual(g,wet.x,wet.y);assert.equal(g.dataset.landRenderState,'route-geometry-warning');assert.equal(art.style.display,'none');assert.equal(warning.style.display,'');assert.equal(g.dataset.mapX,wet.x);assert.equal(g.dataset.mapY,wet.y);
});
test('real sea layer remains independent and compact grounded tokens retain nation and commander labels',()=>{
 assert.ok(html.includes("data-land-compact-token"));assert.ok(html.includes("formationHeader(token,army.nation,army.troops,-13,army.hasCommander?army.commanderIds:[])"));
 assert.ok(html.includes("data-land-battle-site"));assert.ok(html.includes("data-land-route-geometry-warning"));
 assert.ok(html.includes("function syncStationaryPortMarkers"));assert.ok(html.includes("data-stationary-port"));assert.ok(html.includes("seaRenderPoint(f.location,f.route[0]"));
 const fire=html.slice(html.indexOf('function fireRangePosition('),html.indexOf('function animateUnits(){'));
 assert.ok(fire.includes('return landAccessPoint(from)'));assert.ok(fire.includes('cx:x,cy:y,r'));assert.doesNotMatch(fire,/mapUnitScale|marker\?\.hasAttribute/);
});
