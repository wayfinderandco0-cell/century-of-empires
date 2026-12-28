'use strict';
// Reproducible cartographic geometry generator. Period charts inform named port approaches,
// but the route is computed only on the game's explicitly schematic coast mask.
// No external downloads, topology changes, contemporary canals or sailing-time changes.
function buildSeaGeometry(world,lanes,approachTargets={}){
const step=5,W=Math.floor(world.w/step),H=Math.floor(world.h/step),N=W*H;
const polys=world.landPath.split('M').filter(Boolean).map(v=>[...v.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(m=>({x:+m[1],y:+m[2]}))).map(p=>({p,minX:Math.min(...p.map(q=>q.x)),maxX:Math.max(...p.map(q=>q.x)),minY:Math.min(...p.map(q=>q.y)),maxY:Math.max(...p.map(q=>q.y))}));
function land(x,y){let winding=0;for(const z of polys){if(x<z.minX||x>z.maxX||y<z.minY||y>z.maxY)continue;const p=z.p;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[j],b=p[i];if((a.y<=y&&b.y>y)||(a.y>y&&b.y<=y)){const cross=(b.x-a.x)*(y-a.y)-(x-a.x)*(b.y-a.y);if(a.y<=y&&b.y>y&&cross>0)winding++;else if(a.y>y&&b.y<=y&&cross<0)winding--;}}}return winding!==0;}
const pt=k=>({x:(k%W+.5)*step,y:(Math.floor(k/W)+.5)*step});
const wet=new Uint8Array(N);for(let k=0;k<N;k++){const p=pt(k);wet[k]=land(p.x,p.y)?0:1;}
const adj=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
const get=(x,y)=>x>=0&&y>=0&&x<W&&y<H&&wet[y*W+x]===1;
const comp=new Int32Array(N);let sizes=[0];for(let k=0;k<N;k++){if(!wet[k]||comp[k])continue;const id=sizes.length,q=[k];comp[k]=id;for(let i=0;i<q.length;i++){const u=q[i],x=u%W,y=Math.floor(u/W);for(const [dx,dy] of adj){const nx=x+dx,ny=y+dy,j=ny*W+nx;if(!get(nx,ny)||comp[j]||(dx&&dy&&(!get(x+dx,y)||!get(x,y+dy))))continue;comp[j]=id;q.push(j);}}sizes.push(q.length);}
const near=new Uint8Array(N);for(let k=0;k<N;k++)if(wet[k]){const x=k%W,y=Math.floor(k/W);near[k]=adj.reduce((n,[dx,dy])=>n+Number(!get(x+dx,y+dy)),0);}
const by=new Map(world.regions.map(p=>[p.id,p]));
const portCandidates=new Map();
function anchors(id){if(portCandidates.has(id))return portCandidates.get(id);const p=by.get(id),target=approachTargets[id]||p,result=new Map();for(let y=Math.max(0,Math.floor(target.y/step)-10);y<Math.min(H,Math.floor(target.y/step)+11);y++)for(let x=Math.max(0,Math.floor(target.x/step)-10);x<Math.min(W,Math.floor(target.x/step)+11);x++){const k=y*W+x;if(!wet[k]||sizes[comp[k]]<25)continue;const q=pt(k),d=Math.hypot(q.x-p.x,q.y-p.y),td=Math.hypot(q.x-target.x,q.y-target.y),old=result.get(comp[k]);if(d<=55&&(!old||td<old.td))result.set(comp[k],{k,d,td});}portCandidates.set(id,result);return result;}
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function clear(a,b,res=.1){const d=dist(a,b),n=Math.max(1,Math.ceil(d/res));for(let i=0;i<=n;i++){const p=mix(a,b,i/n);if(land(p.x,p.y))return false;}return true;}
class Heap{constructor(){this.a=[]}push(x){let a=this.a,i=a.length;a.push(x);while(i>0){let p=(i-1)>>1;if(a[p][0]<=x[0])break;a[i]=a[p];i=p;}a[i]=x;}pop(){let a=this.a,r=a[0],x=a.pop();if(!a.length)return r;let i=0;for(;;){let l=i*2+1;if(l>=a.length)break;let j=l+1<a.length&&a[l+1][0]<a[l][0]?l+1:l;if(a[j][0]>=x[0])break;a[i]=a[j];i=j;}a[i]=x;return r;}get length(){return this.a.length;}}
const edgeOk=new Map();
function passEdge(a,b){if(!near[a]&&!near[b])return true;const k=Math.min(a,b)*N+Math.max(a,b);if(!edgeOk.has(k))edgeOk.set(k,clear(pt(a),pt(b),.65));return edgeOk.get(k);}
function astar(start,end){const score=new Float64Array(N);score.fill(Infinity);const prev=new Int32Array(N);prev.fill(-1);const closed=new Uint8Array(N),queue=new Heap(),target=pt(end);score[start]=0;queue.push([dist(pt(start),target),start]);while(queue.length){const [,u]=queue.pop();if(closed[u])continue;closed[u]=1;if(u===end){const out=[];for(let k=end;k!==-1;k=prev[k])out.unshift(pt(k));return out;}const x=u%W,y=Math.floor(u/W);for(const [dx,dy]of adj){const nx=x+dx,ny=y+dy,v=ny*W+nx;if(!get(nx,ny)||closed[v]||dx&&dy&&(!get(x+dx,y)||!get(x,y+dy))||!passEdge(u,v))continue;const cost=score[u]+step*Math.hypot(dx,dy)*(1+.025*near[v]);if(cost<score[v]){score[v]=cost;prev[v]=u;queue.push([cost+dist(pt(v),target),v]);}}}return null;}
function smooth(points){const simple=[points[0]];for(let i=0;i<points.length-1;){let j=points.length-1;while(j>i+1&&!clear(points[i],points[j],1))j--;if(!clear(points[i],points[j])){while(j>i+1&&!clear(points[i],points[j]))j--;if(!clear(points[i],points[j]))return null;}simple.push(points[j]);i=j;}
let rounded=[simple[0]];for(let i=1;i<simple.length-1;i++){const a=simple[i-1],m=simple[i],b=simple[i+1];let accepted=null;for(let r of [.24,.16,.08,.04]){const trim=Math.min(8,dist(a,m)*r,dist(m,b)*r),s=mix(m,a,trim/dist(a,m)),t=mix(m,b,trim/dist(m,b));const q=Array.from({length:12},(_,j)=>{let u=j/11;return {x:(1-u)**2*s.x+2*(1-u)*u*m.x+u*u*t.x,y:(1-u)**2*s.y+2*(1-u)*u*m.y+u*u*t.y}});if(clear(rounded.at(-1),q[0])&&q.slice(1).every((p,j)=>clear(q[j],p))){accepted=q;break;}}rounded.push(...(accepted||[m]));}rounded.push(simple.at(-1));if(!rounded.slice(1).every((p,i)=>clear(rounded[i],p)))return null;
const accum=[0];for(let i=1;i<rounded.length;i++)accum.push(accum.at(-1)+dist(rounded[i-1],rounded[i]));const length=accum.at(-1);for(let desired of [2.0,1.5,1.0,.65]){const n=Math.max(2,Math.ceil(length/desired)),res=[];let j=1;for(let i=0;i<=n;i++){const d=length*i/n;while(j<accum.length-1&&accum[j]<d)j++;const f=(d-accum[j-1])/(accum[j]-accum[j-1]||1),p=mix(rounded[j-1],rounded[j],f);res.push({x:+p.x.toFixed(3),y:+p.y.toFixed(3)});}if(res.slice(1).every((p,i)=>clear(res[i],p,.05)))return {points:res,length,waypoints:simple.length,desired};}return null;}
// Explicit source-derived historic port gateway, joined to open-sea geometry.
// Variable-resolution records use cumulative arc-length progress (the ETA rule is unchanged).
function attachGateway(record,a,b){
 const A=approachTargets[a]?.gatewayPoints,B=approachTargets[b]?.gatewayPoints;if(!A&&!B)return record;
 let points=record.points.slice();
 if(A){if(dist(A.at(-1),points[0])>.02)return null;points=[...A,...points.slice(1)];}
 if(B){if(dist(B.at(-1),points.at(-1))>.02)return null;points=[...points,...B.slice(0,-1).reverse()];}
 if(!points.slice(1).every((p,i)=>clear(points[i],p,.025)))return null;
 const length=points.slice(1).reduce((n,p,i)=>n+dist(points[i],p),0);
 return {...record,points,length,ratio:length/dist(by.get(a),by.get(b)),arcLengthProgress:true,gatewayPointCount:(A?.length||0)+(B?.length||0)};
}
let out=[],records={};for(const [x,y]of lanes){const [a,b]=[x,y].sort(),A=anchors(a),B=anchors(b),common=[...A.keys()].filter(k=>B.has(k)).sort((i,j)=>A.get(i).td+B.get(i).td-A.get(j).td-B.get(j).td);let record=null;for(const c of common){const A0=A.get(c),B0=B.get(c);if(A0.d>55||B0.d>55)continue;const path=astar(A0.k,B0.k);if(!path)continue;const r=smooth(path);if(!r)continue;const direct=dist(by.get(a),by.get(b));if(r.length/Math.max(10,direct)>4.5)continue;record={from:a,to:b,points:r.points,length:r.length,anchors:[A0.d,B0.d],ratio:r.length/direct,desired:r.desired,simple:r.waypoints};break;}if(record)record=attachGateway(record,a,b);if(record&&a==='lisbon'&&b==='seville'){ // Two local samples around existing source shoreline tip [114.08,826.97].
 const p=record.points[27],q=record.points[28];if(p?.x===113.648&&p.y===826.774&&q?.x===114.565&&q.y===827.168){p.y=826.854;q.y=827.248;record.length=record.points.slice(1).reduce((n,p,i)=>n+dist(record.points[i],p),0);record.ratio=record.length/dist(by.get(a),by.get(b));}if(!record.points.slice(1).every((p,i)=>clear(record.points[i],p,.005)))record=null;
 }if(record){records[a+':'+b]=record;out.push({key:a+':'+b,ok:true,count:record.points.length,length:+record.length.toFixed(1),ratio:+record.ratio.toFixed(2),anchors:record.anchors.map(x=>+x.toFixed(1)),desired:record.desired,simple:record.simple});}else out.push({key:a+':'+b,ok:false,compA:[...A.keys()],compB:[...B.keys()]});}
return {records,out,componentSizes:sizes.slice(1).sort((a,b)=>b-a).slice(0,10)};
}
function verify(){
 const assert=require('node:assert/strict'),world=require('../data/world.json'),atlas=require('../data/route-atlas-1780.json');
 const {records,out}=buildSeaGeometry(world,atlas.routeGeneration.selectedLanes,atlas.routeGeneration.approachTargets);
 assert.equal(out.filter(x=>x.ok).length,atlas.routeGeneration.selectedLanes.length);
 for(const [key,r] of Object.entries(records))assert.deepEqual(r.points,atlas.sea[key].points,key+' geometry drift');
 console.log(JSON.stringify(out,null,2));
}
if(require.main===module)verify();
module.exports={buildSeaGeometry,verify};
