'use strict';
const {prePeloponneseWorld}=require('./peloponnese-compat.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),world=require('./oresund-geography-compat.cjs').priorData('world',require('../data/world.json')),proof=require('../data/detached-historic-ownership-1780-source.json');
const blob=b=>crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
const rings=s=>s.split('M').filter(x=>x.trim()).map(x=>[...x.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]])).map(r=>r[0].join()===r.at(-1).join()?r.slice(0,-1):r);
const edge=(a,b)=>[a.join(),b.join()].sort().join('|');
function outside(...paths){const edges=new Map();for(const p of paths)for(const a of rings(p))for(let i=0;i<a.length;i++){const k=edge(a[i],a[(i+1)%a.length]);edges.set(k,(edges.get(k)||0)+1)}return [...edges].filter(([,n])=>n%2===1).map(([k])=>k).sort()}
function inside(s,x,y){let n=0;for(const a of rings(s))for(let i=0;i<a.length;i++){const p=a[i],q=a[(i+1)%a.length],d=(q[0]-p[0])*(y-p[1])-(x-p[0])*(q[1]-p[1]);if(p[1]<=y&&q[1]>y&&d>0)n++;if(p[1]>y&&q[1]<=y&&d<0)n--;}return n!==0}
test('only approved Swedish and Italian mainland detached fragments moved, exact paired union and original 122 cells intact',()=>{
 const old=JSON.parse(JSON.stringify(prePeloponneseWorld(world)));for(const c of proof.changes){const a=old.regions.find(r=>r.id===c.from),b=old.regions.find(r=>r.id===c.to);assert.equal(a.path,c.newFromPath);assert.equal(b.path,c.newToPath);assert.deepEqual(outside(c.oldFromPath,c.oldToPath),outside(c.newFromPath,c.newToPath));assert.ok(inside(a.path,a.x,a.y)&&inside(b.path,b.x,b.y));a.path=c.oldFromPath;b.path=c.oldToPath;}
 assert.equal(blob(Buffer.from(JSON.stringify(old,null,2)+'\n')),proof.baseWorld);
 assert.equal(world.regions.length,122);for(const [id,x,y] of [['malmo',721.17,432.66],['naples',762.33,763.17],['naples',785.26,765.22]])assert.deepEqual(world.regions.filter(r=>inside(r.path,x,y)).map(r=>r.id),[id]);
});
