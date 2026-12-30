'use strict';
const {preWesternRegion,preWesternLand}=require('./western-compat.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const world=require('./britain-geography-compat.cjs').preBritain('world',require('../data/world.json')),{migrateTerritoryState,weightedTerritoryCount,baseProvinceYield}=require('../territory-expansion');
const byId=new Map(world.regions.map(r=>[r.id,preWesternRegion(r)])),original={"london":{"id":"london","name":"London","owner":"GB","lat":51.51,"lon":-0.12,"x":331.74,"y":541.95,"path":"M301.50,560.12 L315.19,558.18 L348.36,558.38 L364.26,550.16 L325.48,496.05 L300.74,525.08 L301.50,560.12Z","terrain":"plains","resource":"food","neighbors":["bristol","manchester","norwich"]},"paris":{"id":"paris","name":"Paris","owner":"FR","lat":48.86,"lon":2.35,"x":392.98,"y":599.28,"path":"M398.55,655.60 L414.40,640.16 L435.55,595.98 L385.54,572.78 L358.33,641.49 L366.43,648.72 L398.55,655.60Z","terrain":"plains","resource":"food","neighbors":["lyon","bordeaux","toulouse","lille","dijon","rouen"]}};
const points=p=>p.split('Z').filter(Boolean).map(line=>[...line.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(q=>[+q[1],+q[2]]));
const area=poly=>Math.abs(poly.reduce((sum,p,i)=>{const q=poly[(i+1)%poly.length];return sum+p[0]*q[1]-p[1]*q[0]},0)/2);
const key=p=>p.map(x=>x.toFixed(2)).join(',');
const edges=r=>new Set(points(r.path).flatMap(poly=>poly.map((p,i)=>[key(p),key(poly[(i+1)%poly.length])].sort().join('|')).filter(s=>s.split('|')[0]!==s.split('|')[1])));
function contains(polys,x,y){let z=false;for(const poly of polys){for(let i=0,j=poly.length-1;i<poly.length;j=i++)if((poly[i][1]>y)!==(poly[j][1]>y)&&x<(poly[j][0]-poly[i][0])*(y-poly[i][1])/(poly[j][1]-poly[i][1])+poly[i][0])z=!z;}return z;}
test('historically anchored strategic cells precisely partition their original game polygons and keep actual adjacency',()=>{
 assert.equal(world.regions.length,122);assert.equal(new Set(world.regions.map(r=>r.id)).size,122);
 assert.equal(world.regions.reduce((sum,r)=>sum+r.neighbors.length,0)/2,241);
 for(const [id,childId] of [['london','oxford'],['paris','orleans']]){
  const parent=byId.get(id),child=byId.get(childId),old=original[id];
  assert.equal(child.owner,parent.owner);assert.equal(child.splitFrom,id);assert.ok(child.history.year<=1780);assert.match(child.history.source,/^https:/);
  assert.ok(contains(points(parent.path),parent.x,parent.y));assert.ok(contains(points(child.path),child.x,child.y));
  const oldArea=points(old.path).reduce((s,p)=>s+area(p),0),newArea=[parent,child].flatMap(r=>points(r.path)).reduce((s,p)=>s+area(p),0);
  assert.ok(Math.abs(newArea-oldArea)<1,'rounding-only area difference');
  for(let x=Math.floor(Math.min(...points(old.path)[0].map(p=>p[0])));x<=Math.max(...points(old.path)[0].map(p=>p[0]));x+=.8)for(let y=Math.floor(Math.min(...points(old.path)[0].map(p=>p[1])));y<=Math.max(...points(old.path)[0].map(p=>p[1]));y+=.8){
   const before=contains(points(old.path),x,y),a=contains(points(parent.path),x,y),b=contains(points(child.path),x,y);
   assert.ok(!(a&&b),'no overlapping cells');
   // A few hundredths of a map unit of coordinate rounding at the cut edge is expected; area checked separately.
   if(before!==(a||b)){const deltas=[[x+.02,y],[x-.02,y],[x,y+.02],[x,y-.02]];assert.ok(deltas.some(([u,v])=>contains(points(old.path),u,v)!==before),'gap not attributable to rounding');}
  }
  for(const r of [parent,child])for(const n of r.neighbors){assert.ok(byId.get(n).neighbors.includes(r.id));assert.ok([...edges(r)].some(e=>edges(byId.get(n)).has(e)),r.id+' '+n+' shared edge');}
  const combined=[...parent.neighbors,...child.neighbors].filter(n=>n!==id&&n!==childId);assert.deepEqual([...new Set(combined)].sort(),old.neighbors.slice().sort());
 }
});
test('base production and weighted treasury/score do not reward adding strategic cells',()=>{
 for(const [a,b] of [['london','oxford'],['paris','orleans']]){
  assert.equal(baseProvinceYield(a,byId)+baseProvinceYield(b,byId),2+[...a].reduce((n,c)=>n+c.charCodeAt(0),0)%3);
  assert.ok(Math.abs(weightedTerritoryCount([[a,{}],[b,{}]],byId)-1)<1e-10);
  assert.equal(byId.get(a).resource,byId.get(b).resource);
 }
});
test('old saves inherit current occupation, preserve old state/buildings, remap superseded routes and migrate once',()=>{
 const state={version:1,revision:7,provinces:{london:{owner:'GB',controller:'FR',industry:3,fort:2,morale:52,unrest:33},paris:{owner:'PR',controller:'PR',industry:2,fort:1,morale:90},madrid:{owner:'ES',controller:'ES'},porto:{owner:'PT',controller:'PT'},amsterdam:{owner:'NL',controller:'NL'},prague:{owner:'AT',controller:'AT'},rotterdam:{owner:'NL',controller:'NL'},lisbon:{owner:'PT',controller:'PT'},vilnius:{owner:'PL',controller:'PL'},krakow:{owner:'PL',controller:'PL'},stockholm:{owner:'SW',controller:'SW'},constantinople:{owner:'OT',controller:'OT'},ankara:{owner:'OT',controller:'OT'},izmir:{owner:'OT',controller:'OT'},tula:{owner:'RU',controller:'RU'},marseille:{owner:'FR',controller:'ES'},dublin:{owner:'GB',controller:'PR'},oslo:{owner:'SW',controller:'SW'},gothenburg:{owner:'SW',controller:'SW'},copenhagen:{owner:'SW',controller:'SW'},helsinki:{owner:'SW',controller:'SW'}},armies:{army:{id:'army',location:'london',status:'marching',route:['bristol','plymouth'],troops:17},army2:{id:'army2',location:'rouen',status:'marching',route:['paris','lyon'],troops:11}},commanders:{c:{id:'c',location:'lyon',travel:{route:['paris']}}},players:{t:{nation:'FR'}},treasury:{FR:99}};
 const old=structuredClone(state),r=migrateTerritoryState(state,world);assert.deepEqual(r.changed,['oxford','orleans','toledo','coimbra','utrecht','pilsen','leeuwarden','nijmegen','breda','evora','viseu','braganca','grodno','kielce','falun','algiers','tunis','tripoli','varna','sinop','taganrog','rabat','fez','valletta','ajaccio','cagliari','cork','berne','zurich','ragusa','mahon','candia','larnaca','bergen','trondheim','aarhus','aalborg','malmo','uppsala','abo','hafnarfjordur','torshavn']);assert.deepEqual(state.provinces.london,old.provinces.london);assert.deepEqual(state.provinces.paris,old.provinces.paris);
 assert.deepEqual(state.provinces.oxford,{owner:'GB',controller:'FR',industry:0,fort:0,morale:52,unrest:33});assert.equal(state.provinces.orleans.owner,'PR');assert.equal(state.provinces.orleans.controller,'PR');
 assert.deepEqual(state.armies.army.route,['oxford','bristol','plymouth']);assert.deepEqual(state.armies.army2.route,['paris','orleans','lyon']);assert.deepEqual(state.commanders.c.travel.route,['orleans','paris']);assert.deepEqual(state.players,old.players);assert.deepEqual(state.treasury,old.treasury);
 assert.deepEqual(r.restartedArmies,['army']);assert.deepEqual(r.restartedCommanders,['c']);const after=structuredClone(state);assert.equal(migrateTerritoryState(state,world).modified,false);assert.deepEqual(state,after);
});
test('new territorial boundaries recolor according to independent controller, not original owner',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8'),a=html.indexOf('function atlasBoundaryEdges('),b=html.indexOf('function updateAtlasBorders(',a),c={};vm.createContext(c);vm.runInContext(html.slice(a,b),c);
 for(const [parent,child] of [['london','oxford'],['paris','orleans']]){
  const data=[byId.get(parent),byId.get(child)],edges=c.atlasBoundaryEdges(data);assert.ok(edges.length>0);
  const n=data[0].owner,s={[parent]:{controller:n,owner:n},[child]:{controller:n,owner:n}};
  assert.equal(c.atlasNationalBorderPath(edges,s),'');s[child].controller=n==='GB'?'FR':'GB';assert.ok(c.atlasNationalBorderPath(edges,s).length>0);
 }
});

test('every new legal route remains on land and inside only its adjacent strategic cells',()=>{
 const land=points(preWesternLand(world.landPath));
 assert.ok(!byId.get('oxford').neighbors.includes('norwich'));assert.ok(byId.get('oxford').neighbors.includes('london'));assert.ok(byId.get('london').neighbors.includes('norwich'));
 for(const id of ['oxford','orleans'])for(const next of byId.get(id).neighbors){
  const a=byId.get(id),b=byId.get(next),pair=[id,next].sort().join(':'),via=world.splitRouteWaypoints?.[pair]||[],rs=[a,...(id===pair.split(':')[0]?via:[...via].reverse()),b];
  for(let i=1;i<rs.length;i++){const p=rs[i-1],q=rs[i],n=Math.max(100,Math.ceil(Math.hypot(q.x-p.x,q.y-p.y)*20));for(let j=0;j<=n;j++){const t=j/n,x=p.x+(q.x-p.x)*t,y=p.y+(q.y-p.y)*t;assert.ok(contains(land,x,y),'route enters water: '+pair);assert.ok(contains(points(a.path),x,y)||contains(points(b.path),x,y),'route enters unrelated territory: '+pair);}}
 }
 for(const k of ['manchester:oxford','lyon:orleans','dijon:orleans','granada:madrid','berlin:prague','prague:vienna','prague:salzburg'])assert.equal(world.splitRouteWaypoints[k].length,13);assert.equal(Object.keys(world.splitRouteWaypoints).length,29);
});

test('fractional territory weights preserve exact existing tax thresholds at 12 and 16 weighted holdings',()=>{
 const ordinary=world.regions.filter(r=>r.territoryWeight===undefined).map(r=>r.id);
 for(const n of [12,16]){
  const entries=[['paris',{}],...ordinary.slice(0,n-1).map(id=>[id,{}]),['orleans',{}]];
  const weight=weightedTerritoryCount(entries,byId);assert.equal(weight,n);assert.equal(Math.max(1,Math.floor(weight/4)),n/4);
 }
});
