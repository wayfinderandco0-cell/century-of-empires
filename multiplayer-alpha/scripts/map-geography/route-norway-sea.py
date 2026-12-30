import os
exec(open(os.path.join(os.environ['MAP_PIPELINE'],'norway-water-mask.py')).read().split("print('changed pixels'")[0])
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
# use actual port endpoints if still safely offshore, former Copenhagen at northern side of source harbor still OK
for id in ['oslo','bergen','trondheim']:
 v=a['portApproaches'][id];print(id,'water',safe(v['x'],v['y']))
for k,v in a['sea'].items():
 ps=[(q['x'],q['y']) for q in v['points']]
 bad=[]
 for i,(p,q) in enumerate(zip(ps,ps[1:])):
  n=max(1,math.ceil(math.dist(p,q)*40))
  if any(at(new,p[0]+(q[0]-p[0])*t/n,p[1]+(q[1]-p[1])*t/n) and not at(old,p[0]+(q[0]-p[0])*t/n,p[1]+(q[1]-p[1])*t/n) for t in range(n+1)):bad.append(i)
 if not bad:continue
 print('working',k,len(bad),flush=True)
 spans=[]
 for i in bad:
  j=i; k2=i+1
  while j>0 and not safe(*ps[j]):j-=1
  while k2<len(ps)-1 and not safe(*ps[k2]):k2+=1
  if spans and j<=spans[-1][1]+1:spans[-1][1]=max(spans[-1][1],k2)
  else:spans.append([j,k2])
 out=[];i=0
 for j,k2 in spans:
  out.extend(ps[i:j]);out.extend(solve(ps[j],ps[k2]));i=k2+1
 out.extend(ps[i:]);
 # keep unchanged source points byte-equivalent, add only solved local controls; runtime arc-length interpolation handles irregular spacing.
 result=[(round(x,4),round(y,4)) for x,y in out]
 v['points']=[{'x':x,'y':y} for x,y in result];v['arcLengthProgress']=True
 v['notes']=(v.get('notes') or '')+' Local water-only geometry revised against Natural Earth 1:10m source coast; original named route and historical references retained.'
 print('length',round(length(ps),3),round(length(result),3),'spans',spans,flush=True)
json.dump(a,open(R+'/norway-atlas-candidate.json','w'),indent=2)
