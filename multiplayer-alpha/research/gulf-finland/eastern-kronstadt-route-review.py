"""Research-only dry/wet routes to a chart-corroborated Kronstadt roadstead."""
exec(open('regional-chart-audit.py').read().split('# Land masks compare')[0])
import heapq, shapely
from shapely.geometry import mapping
cut=shape(json.load(open('eastern-period-shore-review.json'))['candidate'])
ground=unary_union(list(rings(world['landPath']))).difference(cut)
d=json.load(open('../coe-helsinki-stage/effective-graph.json'))
start=np.array([1052.5,332.5]);goal=np.array(proj(29.8,59.96))
# Position in water south-east of historical island, not exact historical berth.
win=box(1050,321,1077,338)
water=win.difference(ground).buffer(-.06);shapely.prepare(water)
step=.09;xs=np.arange(1050,1077+step,step);ys=np.arange(321,338+step,step)
X,Y=np.meshgrid(xs,ys);pts=shapely.points(X,Y);valid=shapely.covers(water,pts)
def coord(i):return np.array([xs[i[1]],ys[i[0]]])
def legal(a,b):return water.covers(LineString([a,b]))
def nearby(a):
 ix=int(np.argmin(abs(xs-a[0])));iy=int(np.argmin(abs(ys-a[1])))
 return min((float(np.linalg.norm(coord((y,x))-a)),(y,x)) for y in range(iy-3,iy+4) for x in range(ix-3,ix+4) if 0<=y<len(ys) and 0<=x<len(xs) and valid[y,x] and legal(a,coord((y,x))))[1]
s,e=nearby(start),nearby(goal);q=[(0,s)];cost={s:0};parents={};seen=set()
while q:
 _,u=heapq.heappop(q)
 if u in seen:continue
 seen.add(u)
 if u==e:break
 for dy,dx in [(0,1),(0,-1),(1,0),(-1,0),(1,1),(1,-1),(-1,1),(-1,-1)]:
  v=(u[0]+dy,u[1]+dx)
  if not(0<=v[0]<len(ys) and 0<=v[1]<len(xs) and valid[v]) or not legal(coord(u),coord(v)):continue
  c=cost[u]+step*math.hypot(dx,dy)
  if c<cost.get(v,float('inf')):
   cost[v]=c;parents[v]=u;heapq.heappush(q,(c+np.linalg.norm(coord(v)-coord(e)),v))
else:raise ValueError('no path')
path=[coord(e)];u=e
while u!=s:u=parents[u];path.append(coord(u))
path=[start]+path[::-1]+[goal]
short=[path[0]];i=0
while i<len(path)-1:
 for j in range(len(path)-1,i,-1):
  if legal(path[i],path[j]):break
 short.append(path[j]);i=j
ext=LineString(short);print('approach',goal.tolist(),'length',ext.length,'clearance',ground.distance(ext),'points',len(short))
# Preserve point count; replace final 16 vertices with a resampled combined tail.
# Preserve all bend nodes, apportion surplus segments by greatest spacing.
out={}
for k,pts0 in d['sea'].items():
 if 'st_petersburg' not in k:continue
 rev=k.startswith('st_petersburg:')
 pts=list(reversed(pts0)) if rev else pts0
 prefix=pts[:-16];tail=pts[-17:]+[v.tolist() for v in short[1:]]
 # Keep fine route vertices where curvature matters; remove only line-of-sight points.
 compact=[tail[0]];i=0
 while i<len(tail)-1:
  for j in range(len(tail)-1,i,-1):
   if ground.distance(LineString([tail[i],tail[j]]))>.05:break
  compact.append(tail[j]);i=j
 if len(compact)>17:raise ValueError((k,'too many bends'))
 segs=[1]*(len(compact)-1);lengths=[math.dist(a,b) for a,b in zip(compact,compact[1:])]
 while sum(segs)<16:
  i=max(range(len(segs)),key=lambda j:lengths[j]/segs[j]);segs[i]+=1
 repl=[compact[0]]
 for a,b,n in zip(compact,compact[1:],segs):
  for i in range(1,n+1):repl.append([a[j]+(b[j]-a[j])*i/n for j in range(2)])
 new=prefix[:-1]+repl
 assert len(new)==len(pts)
 line=LineString(new);old=LineString(pts)
 print(k,'point count',len(new),'old/new length',round(old.length,4),round(line.length,4),'land overlap',line.intersection(ground).length,'new tail clearance',round(ground.distance(LineString(repl)),5))
 out[k]={'points':new[::-1] if rev else new,'oldLength':old.length,'newLength':line.length,'landOverlap':line.intersection(ground).length,'samePointCount':len(new)==len(pts),'preservedOuterCount':len(prefix)}
print('road revised wet overlap',LineString(json.load(open('eastern-road-prototype.json'))['candidate']).intersection(cut).length)
Path('eastern-kronstadt-route-review.json').write_text(json.dumps({'status':'diagnostic only, unresolved delta reclamation and actual engine save/restart; not ready for runtime','approach':goal.tolist(),'extension':[v.tolist() for v in short],'clearance':ground.distance(ext),'routes':out},separators=(',',':'))+'\n')
