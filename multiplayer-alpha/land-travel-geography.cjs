'use strict';
const geography=require('./data/land-travel-geography-1780.json');
const extraLandLinks={...require('./data/jutland-road-1780.json').links,...require('./data/continental-road-additions-1780.json').links};
const pair=(a,b)=>[a,b].sort().join(':');
// Preserve territorial/political adjacency and original town anchors. New graph is movement-only.
function applyLandTravelGeography(world){
 const by=new Map(world.regions.map(r=>[r.id,r])),blocked=geography.blocked;
 for(const key of Object.keys(blocked)){const [a,b]=key.split(':');if(!by.get(a)?.neighbors.includes(b)||!by.get(b)?.neighbors.includes(a))throw Error('Unreviewed land-travel edge '+key);}
 for(const r of world.regions)r.landNeighbors=r.neighbors.filter(id=>!blocked[pair(r.id,id)]);
 // Reviewed, dry movement corridors only; preserve political adjacency and province shapes.
 for(const [key,record] of Object.entries(extraLandLinks)){const [a,b]=key.split(':');if(!by.has(a)||!by.has(b)||blocked[key]||by.get(a).landNeighbors.includes(b)||by.get(b).landNeighbors.includes(a))throw Error('Invalid added land corridor '+key);by.get(a).landNeighbors.push(b);by.get(b).landNeighbors.push(a);}
 world.landAccessAnchors=geography.landAccessAnchors;
 world.landTravel={version:geography.version,blocked};
 world.landWaypoints={...(world.landWaypoints||{}),...geography.waypointOverrides,...Object.fromEntries(Object.entries(extraLandLinks).map(([key,record])=>[key,record.waypoints]))};
 return world;
}
const landTravelNeighbors=(by,id)=>by.get(id)?.landNeighbors||[];
const landTravelEdge=(by,a,b)=>landTravelNeighbors(by,a).includes(b);
function landAccessPoint(world,region){if(!region)return region;const anchor=world.landAccessAnchors?.[region.id];return anchor?{...region,x:anchor.x,y:anchor.y}:region;}
function validTravelPrefix(by,origin,route){const prefix=[];for(const dest of route||[]){if(!landTravelEdge(by,origin,dest))break;prefix.push(dest);origin=dest;}return prefix;}
function blockedTravelReason(world,a,b){const record=world.landTravel?.blocked?.[pair(a,b)];return record?.kind==='sea'?'No continuous overland route. Naval transport is required.':'Land route interrupted: the old direct link crosses water or another province. Choose a lawful alternate route.';}
module.exports={geography,applyLandTravelGeography,landTravelNeighbors,landTravelEdge,landAccessPoint,validTravelPrefix,blockedTravelReason};
