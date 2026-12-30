'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const w=require('./britain-geography-compat.cjs').preBritain('world',require('../data/world.json')),a=require('./britain-geography-compat.cjs').preBritain('route-atlas-1780',require('../data/route-atlas-1780.json')),pilot=require('../data/coast-pilot-west-scotland.json');
function parse(path){return path.split('M').filter(Boolean).map(s=>Array.from(s.matchAll(/(-?[\d.]+),(-?[\d.]+)/g),m=>[+m[1],+m[2]])).map(p=>({p,minX:Math.min(...p.map(q=>q[0])),maxX:Math.max(...p.map(q=>q[0])),minY:Math.min(...p.map(q=>q[1])),maxY:Math.max(...p.map(q=>q[1]))}));}
function inside(rings,x,y){let n=0;for(const r of rings){if(x<r.minX||x>r.maxX||y<r.minY||y>r.maxY)continue;for(let i=0,j=r.p.length-1;i<r.p.length;j=i++){let a=r.p[j],b=r.p[i],cross=(b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]);if(a[1]<=y&&b[1]>y&&cross>0)n++;if(a[1]>y&&b[1]<=y&&cross<0)n--;}}return n!==0;}
test('West Scotland physical coast is identical in world and gameplay region, with no newly mismatched ownership areas',()=>{
 const g=w.regions.find(r=>r.id===pilot.region);assert.ok(g.path.includes(pilot.rep));assert.ok(w.landPath.includes(pilot.rep));assert.ok(!g.path.includes(pilot.old));assert.ok(pilot.n>200);
 const newLand=parse(w.landPath),oldLand=parse(w.landPath.replace(pilot.rep,pilot.old)),regions=w.regions.map(r=>parse(r.path));
 let changed=0;
 for(let x=150.03;x<230;x+=.2)for(let y=350.07;y<455;y+=.2){const now=inside(newLand,x,y),old=inside(oldLand,x,y);if(now!==old){changed++;assert.equal(regions.filter(r=>inside(r,x,y)).length,+now,'new coast gap or overlap '+x+','+y)}}
 assert.ok(changed>8000);
 const vs=parse(g.path)[0].p,orientation=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 for(let i=0;i<vs.length-1;i++)for(let j=i+2;j<vs.length-1;j++){if(i===0&&j===vs.length-2)continue;assert.ok(!(orientation(vs[i],vs[i+1],vs[j])*orientation(vs[i],vs[i+1],vs[j+1])<0&&orientation(vs[j],vs[j+1],vs[i])*orientation(vs[j],vs[j+1],vs[i+1])<0),'self-intersection');}
 assert.ok(inside(parse(g.path),g.x,g.y),'Glasgow settlement anchor displaced');
});
test('regional physical relief provenance and bytes',()=>{const tile=a.regionalRelief[0];assert.equal(tile.source,'etopo2022');assert.equal(a.sources.etopo2022.license,'CC0-1.0');const b=fs.readFileSync(path.join(__dirname,'../public',tile.path));assert.equal(crypto.createHash('sha256').update(b).digest('hex'),tile.assetSha256);assert.equal(b.subarray(8,12).toString(),'WEBP');});
