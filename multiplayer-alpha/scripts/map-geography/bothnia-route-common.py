import os
exec(open(os.environ['MAP_PIPELINE']+'/bothnia-water-mask.py').read().split("print('changed pixels'")[0])
import heapq,copy
# Conservative .2-grid mask from fine raster, use .12 clearance and check every straight segment at .025.
dist=distance_transform_edt(~new)/s
step=.2; scale=5
def safe(x,y):
 i,j=px(x,y);return dist[j,i]>=.12 if 0<=i<shape[0] and 0<=j<shape[1] else True
def clear(p,q):
 n=max(1,math.ceil(math.dist(p,q)*40))
 return all(safe(p[0]+(q[0]-p[0])*t/n,p[1]+(q[1]-p[1])*t/n) for t in range(n+1))
def solve(p,q):
 i0,j0=round(p[0]*scale),round(p[1]*scale);i1,j1=round(q[0]*scale),round(q[1]*scale)
 def closest(i,j,anchor):
  return min(((u,v) for u in range(i-5,i+6) for v in range(j-5,j+6) if safe(u/scale,v/scale) and clear(anchor,(u/scale,v/scale))),key=lambda z:math.dist(anchor,(z[0]/scale,z[1]/scale)))
 src,dst=closest(i0,j0,p),closest(i1,j1,q)
 costs={src:0.};prev={};heap=[(math.dist(src,dst),0.,src)]
 while heap:
  _,c,u=heapq.heappop(heap)
  if c!=costs.get(u):continue
  if u==dst:break
  for di,dj in [(1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)]:
   v=u[0]+di,u[1]+dj
   if not(bounds[0]*scale<=v[0]<=bounds[2]*scale and bounds[1]*scale<=v[1]<=bounds[3]*scale):continue
   if not safe(v[0]/scale,v[1]/scale) or not clear((u[0]/scale,u[1]/scale),(v[0]/scale,v[1]/scale)):continue
   nc=c+math.hypot(di,dj)
   if nc<costs.get(v,1e99):costs[v]=nc;prev[v]=u;heapq.heappush(heap,(nc+math.dist(v,dst),nc,v))
 else:raise ValueError('no route',p,q)
 out=[q];u=dst
 while u!=src:out.append((u[0]/scale,u[1]/scale));u=prev[u]
 out.extend([(src[0]/scale,src[1]/scale),p]);out=list(reversed(out))
 # greedy line of sight exact fine raster
 res=[out[0]];i=0
 while i<len(out)-1:
  j=len(out)-1
  while j>i+1 and not clear(out[i],out[j]):j-=1
  res.append(out[j]);i=j
 return res
def length(ps):return sum(math.dist(p,q) for p,q in zip(ps,ps[1:]))
