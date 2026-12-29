'use strict';
// Source-informed strategic water corridors, not exact surveyed historical voyages.
// Reuse previously verified port approaches; no modern canals or ETA/rule changes.
function makeWaterMask(path){
 const bins=new Map();
 for(const r of path.split('M').filter(Boolean).map(s=>[...s.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>[+m[1],+m[2]])))for(let i=0;i<r.length;i++){
  const a=r[i],b=r[(i+1)%r.length];if(a[1]===b[1])continue;
  for(let j=Math.floor(Math.min(a[1],b[1])/5);j<=Math.floor(Math.max(a[1],b[1])/5);j++){if(!bins.has(j))bins.set(j,[]);bins.get(j).push([a,b]);}
 }
 return (x,y)=>{let n=0;for(const [a,b] of bins.get(Math.floor(y/5))||[]){if((a[1]<=y&&b[1]>y)||(a[1]>y&&b[1]<=y)){const c=(b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]);if(a[1]<=y&&b[1]>y&&c>0)n++;else if(a[1]>y&&b[1]<=y&&c<0)n--;}}return n===0;};
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}),point=p=>({x:p.x,y:p.y}),roundPoint=p=>({x:+p.x.toFixed(4),y:+p.y.toFixed(4)});
function rawPlan(atlas,p){
 const start=point(atlas.portApproaches[p.from]),end=point(atlas.portApproaches[p.to]);let raw=[{...start,round:false}];
 if(p.startPrefix){const r=atlas.sea[p.startPrefix.key];if(r.from!==p.from)throw Error('invalid start prefix '+p.from);raw=r.points.slice(0,p.startPrefix.last+1).map(q=>({...point(q),round:false}));}
 if(p.entryPoint)raw.push({...point(atlas.sea[p.entryPoint.key].points[p.entryPoint.index]),round:true});
 raw.push(...p.controls.map(q=>({...point(q),round:q.round!==false})));
 if(p.endPrefix){const r=atlas.sea[p.endPrefix.key];if(r.from!==p.to)throw Error('invalid end prefix '+p.to);raw.push(...r.points.slice(0,p.endPrefix.last+1).reverse().map(q=>({...point(q),round:false})));}else raw.push({...end,round:false});
 return raw.filter((q,i)=>i===0||dist(q,raw[i-1])>.00001);
}
function buildAtlanticRoutes(world,atlas,plans,secondaryWorld=null){
 const mask=makeWaterMask(world.landPath),other=secondaryWorld?makeWaterMask(secondaryWorld.landPath):()=>true;
 const wet=(x,y)=>mask(x,y)&&other(x,y),clear=(a,b,step=.04)=>{const n=Math.max(1,Math.ceil(dist(a,b)/step));for(let i=0;i<=n;i++){const p=mix(a,b,i/n);if(!wet(p.x,p.y))return false;}return true;};
 const strict1=strictCrossMask(world.landPath),strict2=secondaryWorld?strictCrossMask(secondaryWorld.landPath):()=>[];
 const result={};
 for(const [key,plan] of Object.entries(plans)){
  const raw=rawPlan(atlas,plan);
  for(let i=1;i<raw.length;i++)if(!clear(raw[i-1],raw[i]))throw Error(key+' invalid raw segment '+i);
  let rounded=[point(raw[0])],trims={};
  for(let i=1;i<raw.length-1;i++){const a=raw[i-1],m=raw[i],b=raw[i+1];let curve=null;
   if(m.round){const candidates=plan.trims?[(plan.trims[i]||0)]:[.24,.18,.12].map(f=>+Math.min(18,dist(a,m)*f,dist(m,b)*f).toFixed(6));
    for(const trim of candidates){if(trim<.001)continue;const s=mix(m,a,trim/dist(a,m)),t=mix(m,b,trim/dist(m,b));const trial=Array.from({length:13},(_,j)=>{const u=j/12;return {x:(1-u)**2*s.x+2*(1-u)*u*m.x+u*u*t.x,y:(1-u)**2*s.y+2*(1-u)*u*m.y+u*u*t.y};});
     if(clear(rounded.at(-1),trial[0])&&trial.slice(1).every((q,j)=>clear(trial[j],q))&&clear(trial.at(-1),b)){curve=trial;trims[i]=trim;break;}
    }
    if(plan.trims&&plan.trims[i]&&!curve)throw Error(key+' pinned curve blocked '+i);
   }
   rounded.push(...(curve||[point(m)]));
  }
  rounded.push(point(raw.at(-1)));
  let points=[roundPoint(rounded[0])];
  for(let i=1;i<rounded.length;i++){const a=rounded[i-1],b=rounded[i],n=Math.max(1,Math.ceil(dist(a,b)/2.4));for(let j=1;j<=n;j++){let q=roundPoint(mix(a,b,j/n));if(dist(points.at(-1),q)>.00001)points.push(q);}}
  // Actual endpoints must be bit-for-bit existing approach coordinates.
  points[0]=point(atlas.portApproaches[plan.from]);points[points.length-1]=point(atlas.portApproaches[plan.to]);
  for(const detour of plan.localWaterDetours||[]){const i=points.findIndex((q,j)=>j+1<points.length&&q.x===detour.from.x&&q.y===detour.from.y&&points[j+1].x===detour.to.x&&points[j+1].y===detour.to.y);if(i<0)throw Error(key+' pinned local water detour anchor missing');points.splice(i+1,0,point(detour.via));}
  for(let i=1;i<points.length;i++)if(strict1(points[i-1],points[i]).length||strict2(points[i-1],points[i]).length)throw Error(key+' strict shoreline crossing '+i);
  let samples=0;for(let i=1;i<points.length;i++){const n=Math.max(1,Math.ceil(dist(points[i-1],points[i])/.04));for(let j=0;j<=n;j++){const q=mix(points[i-1],points[i],j/n);samples++;if(!wet(q.x,q.y))throw Error(key+' final dense land crossing');}}
  const length=points.slice(1).reduce((s,q,i)=>s+dist(points[i],q),0);
  result[key]={from:plan.from,to:plan.to,points,trims,length:+length.toFixed(3),samples};
 }
 return result;
}
function strictCrossMask(land){let bins=new Map();for(let [ri,r] of land.split("M").filter(Boolean).map(s=>[...s.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m=>({x:+m[1],y:+m[2]}))).entries())for(let j=0;j<r.length;j++){let a=r[j],b=r[(j+1)%r.length];if(a.x===b.x&&a.y===b.y)continue;for(let k=Math.floor(Math.min(a.y,b.y)/5);k<=Math.floor(Math.max(a.y,b.y)/5);k++){if(!bins.has(k))bins.set(k,[]);bins.get(k).push({a,b,ri,j})}}const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);return (a,b)=>{let found=[],seen=new Set();for(let k=Math.floor(Math.min(a.y,b.y)/5);k<=Math.floor(Math.max(a.y,b.y)/5);k++)for(let e of bins.get(k)||[]){let id=e.ri+":"+e.j;if(seen.has(id))continue;seen.add(id);if(Math.max(a.x,b.x)<Math.min(e.a.x,e.b.x)||Math.min(a.x,b.x)>Math.max(e.a.x,e.b.x))continue;let v=cross(a,b,e.a),w=cross(a,b,e.b),x=cross(e.a,e.b,a),y=cross(e.a,e.b,b);if(v*w<0&&x*y<0)found.push(e);}return found;}}
module.exports={makeWaterMask,rawPlan,buildAtlanticRoutes,strictCrossMask};
