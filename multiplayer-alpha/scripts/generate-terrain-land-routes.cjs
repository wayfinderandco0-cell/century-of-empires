'use strict';
// Terrain-guided inferred strategic connections, not historical road surveys.
// No topology, speed, permission, ownership or economic changes.
function buildTerrainLandRoutes(world,atlas,dem,blockedLand=[]){
 const pair=(a,b)=>[a,b].sort().join(':'),blocked=new Set(blockedLand.map(p=>Array.isArray(p)?pair(...p):p)),by=new Map(world.regions.map(x=>[x.id,x])),legacy=new Set([...Object.keys(world.splitRouteWaypoints||{}),'helsinki:stockholm',...Object.keys(atlas.land||{})]);
 const rings=d=>d.split('M').filter(Boolean).map(s=>Array.from(s.matchAll(/(-?[\d.]+),(-?[\d.]+)/g),m=>({x:+m[1],y:+m[2]}))).map(p=>{let bins=new Map();for(let i=0,j=p.length-1;i<p.length;j=i++){const A=p[j],B=p[i];if(A.y===B.y)continue;for(let k=Math.floor(Math.min(A.y,B.y)/5);k<=Math.floor(Math.max(A.y,B.y)/5);k++){if(!bins.has(k))bins.set(k,[]);bins.get(k).push([A,B]);}}return {p,bins,minX:Math.min(...p.map(v=>v.x)),maxX:Math.max(...p.map(v=>v.x)),minY:Math.min(...p.map(v=>v.y)),maxY:Math.max(...p.map(v=>v.y))};});
 function inside(rs,p){let w=0;for(const r of rs){if(p.x<r.minX||p.x>r.maxX||p.y<r.minY||p.y>r.maxY)continue;for(const [a,b] of r.bins.get(Math.floor(p.y/5))||[]){if((a.y<=p.y&&b.y>p.y)||(a.y>p.y&&b.y<=p.y)){const c=(b.x-a.x)*(p.y-a.y)-(p.x-a.x)*(b.y-a.y);if(a.y<=p.y&&b.y>p.y&&c>0)w++;else if(a.y>p.y&&b.y<=p.y&&c<0)w--;}}}return w!==0}
 const coast=rings(world.landPath),boundaries=new Map(world.regions.map(r=>[r.id,rings(r.path)])),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
 const elevation=p=>{const lon=(p.x-atlas.projection.xOffset)/atlas.projection.xScale,lat=(2*Math.atan(Math.exp((p.y-atlas.projection.yOffset)/atlas.projection.yScale))-Math.PI/2)*180/Math.PI;const x=(lon-dem.lon0)/dem.step,y=(lat-dem.lat0)/dem.step,i=Math.floor(x),j=Math.floor(y);if(i<0||i>=dem.gridW-1||j<0||j>=dem.gridH-1)return null;const v=k=>dem.values[k]*dem.unitM;return v(j*dem.gridW+i)*(1-x+i)*(1-y+j)+v(j*dem.gridW+i+1)*(x-i)*(1-y+j)+v((j+1)*dem.gridW+i)*(1-x+i)*(y-j)+v((j+1)*dem.gridW+i+1)*(x-i)*(y-j)};
 class Heap{constructor(){this.a=[]}push(x){let a=this.a,i=a.length;a.push(x);while(i>0){let p=(i-1)>>1;if(a[p][0]<=x[0])break;a[i]=a[p];i=p;}a[i]=x;}pop(){let a=this.a,r=a[0],x=a.pop();if(!a.length)return r;let i=0;for(;;){let l=i*2+1;if(l>=a.length)break;let j=l+1<a.length&&a[l+1][0]<a[l][0]?l+1:l;if(a[j][0]>=x[0])break;a[i]=a[j];i=j;}a[i]=x;return r;}get length(){return this.a.length;}}
 const out={},deferred={};let legal=0;
 for(const A of world.regions)for(const id of A.neighbors){if(A.id>=id)continue;const B=by.get(id),k=pair(A.id,id);if(!B||blocked.has(k))continue;legal++;if(legacy.has(k))continue;
  const start={x:A.x,y:A.y},end={x:B.x,y:B.y},ar=boundaries.get(A.id),br=boundaries.get(B.id),pass=p=>inside(coast,p)&&(inside(ar,p)||inside(br,p))&&elevation(p)!==null;
  const clear=(a,b,res=.25)=>{let n=Math.max(1,Math.ceil(distance(a,b)/res));for(let i=0;i<=n;i++)if(!pass(mix(a,b,i/n)))return false;return true;};
  if(!pass(start)||!pass(end)){deferred[k]='At least one settlement anchor is outside geographic land or its pair boundaries';continue;}
  const step=2.5,ringsBoth=[...ar,...br],x0=Math.max(0,Math.floor(Math.min(...ringsBoth.map(r=>r.minX))/step)*step),y0=Math.max(0,Math.floor(Math.min(...ringsBoth.map(r=>r.minY))/step)*step),x1=Math.min(world.w,Math.ceil(Math.max(...ringsBoth.map(r=>r.maxX))/step)*step),y1=Math.min(world.h,Math.ceil(Math.max(...ringsBoth.map(r=>r.maxY))/step)*step),W=Math.floor((x1-x0)/step)+1,H=Math.floor((y1-y0)/step)+1,N=W*H;
  const pt=k=>({x:x0+(k%W)*step,y:y0+Math.floor(k/W)*step}),valid=new Int8Array(N),zs=new Float32Array(N);
  function wet(k){if(!valid[k]){let p=pt(k);valid[k]=pass(p)?1:-1;if(valid[k]>0)zs[k]=elevation(p)}return valid[k]===1}
  function anchor(p){let best=-1,d=Infinity;const gx=Math.round((p.x-x0)/step),gy=Math.round((p.y-y0)/step);for(let y=Math.max(0,gy-4);y<=Math.min(H-1,gy+4);y++)for(let x=Math.max(0,gx-4);x<=Math.min(W-1,gx+4);x++){const i=y*W+x,n=distance(pt(i),p);if(n<d&&wet(i)&&clear(p,pt(i))){d=n;best=i}}return best}
  let st=anchor(start),en=anchor(end);if(st<0||en<0){deferred[k]='No nearby terrain-aware grid access from settlement';continue}
  const score=new Float64Array(N);score.fill(Infinity);const prev=new Int32Array(N);prev.fill(-1);const closed=new Uint8Array(N),q=new Heap();score[st]=0;q.push([distance(pt(st),end),st]);
  const adj=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  while(q.length){const [,u]=q.pop();if(closed[u])continue;closed[u]=1;if(u===en)break;let x=u%W,y=Math.floor(u/W);
   for(const [dx,dy] of adj){let xx=x+dx,yy=y+dy,v=yy*W+xx;if(xx<0||yy<0||xx>=W||yy>=H||closed[v]||!wet(v)||!clear(pt(u),pt(v),.5))continue;let d=step*Math.hypot(dx,dy),cost=d*(1+Math.min(3,Math.abs(zs[u]-zs[v])/(100*d))+.18*Math.max(0,(zs[u]+zs[v])/2)/1000);if(score[u]+cost<score[v]){score[v]=score[u]+cost;prev[v]=u;q.push([score[v]+distance(pt(v),end),v]);}}
  }
  if(!closed[en]){deferred[k]='No path on geographic land contained in the existing pair';continue;}
  let raw=[end];for(let i=en;i!==-1;i=prev[i])raw.push(pt(i));raw.push(start);raw.reverse();raw=raw.filter((p,i)=>i===0||distance(p,raw[i-1])>.001);
  // Remove only collinear runs; do not greedily shortcut the terrain-guided route.
  const dseg=(p,a,b)=>{let dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t)};
  function simplify(seq){if(seq.length<=2)return seq;let i=1,max=0;for(let j=1;j<seq.length-1;j++){let n=dseg(seq[j],seq[0],seq.at(-1));if(n>max){max=n;i=j}}
   // Keep within 1.1 map units of the terrain-guided centerline, and never enter sea/third territory.
   if(max<=1.1&&clear(seq[0],seq.at(-1),.05))return [seq[0],seq.at(-1)];
   return [...simplify(seq.slice(0,i+1)).slice(0,-1),...simplify(seq.slice(i))];
  }
  let vertices=simplify(raw);
  const rounded=[vertices[0]];
  for(let i=1;i<vertices.length-1;i++){const a=vertices[i-1],m=vertices[i],b=vertices[i+1];let accepted=null;
   for(const r of [.35,.20,.10]){let trim=Math.min(3,distance(a,m)*r,distance(b,m)*r);if(trim<.01)continue;const s=mix(m,a,trim/distance(a,m)),t=mix(m,b,trim/distance(b,m)),curve=Array.from({length:5},(_,j)=>{let u=j/4;return {x:(1-u)**2*s.x+2*(1-u)*u*m.x+u*u*t.x,y:(1-u)**2*s.y+2*(1-u)*u*m.y+u*u*t.y}});
    if(clear(rounded.at(-1),curve[0])&&curve.slice(1).every((p,j)=>clear(curve[j],p))){accepted=curve;break;}
   }rounded.push(...(accepted||[m]));
  }rounded.push(end);
  const points=rounded.map(p=>({x:+p.x.toFixed(3),y:+p.y.toFixed(3)}));
  if(!points.slice(1).every((p,i)=>clear(points[i],p,.05))){deferred[k]='Final dense geographic validation failed';continue}
  const length=points.slice(1).reduce((n,p,i)=>n+distance(points[i],p),0),direct=distance(start,end);if(length/Math.max(1,direct)>2.5){deferred[k]='Detour exceeds reasonable strategic path factor';continue}
  out[k]={from:A.id,to:B.id,validFromYear:1780,source:'etopo2022-regional-grid',confidence:'Terrain-guided strategic path within existing adjacent territories; inferred, not surveyed historical road',waypoints:points.slice(1,-1),length:+length.toFixed(2),direct:+direct.toFixed(2)};
 }
 return {records:out,deferred,legal,authored:legacy.size};
}
module.exports={buildTerrainLandRoutes};

if(require.main===module){
 const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
 const root=path.join(__dirname,'..'),world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json'),dem=require('../data/elevation-grid-1780-source.json');
 const b=fs.readFileSync(path.join(root,'data/elevation-grid-1780.i16le'));assert.equal(crypto.createHash('sha256').update(b).digest('hex'),dem.binSha);dem.values=Array.from({length:b.length/2},(_,i)=>b.readInt16LE(i*2));
 const server=fs.readFileSync(path.join(root,'server.js'),'utf8'),blocked=JSON.parse(server.match(/const seaOnly=(\[\[.*?\]\]);/)[1].replaceAll("'",'"'));
 const result=buildTerrainLandRoutes(world,atlas,dem,blocked),output={version:1,referenceYear:1780,source:dem.dataset,model:"Inferred terrain-guided strategic connections, not surveyed period roads",legal:result.legal,authored:result.authored,records:result.records,deferred:result.deferred};
 if(process.argv.includes('--write'))fs.writeFileSync(path.join(root,'data/terrain-land-routes-1780.json'),JSON.stringify(output,null,2)+'\n');else assert.deepEqual(output,require('../data/terrain-land-routes-1780.json'));
 console.log(JSON.stringify({legal:result.legal,authored:result.authored,inferred:Object.keys(result.records).length,deferred:Object.keys(result.deferred).length}));
}
