"""Read-only route feasibility trial, not a change to the game graph."""
import json,re,math,heapq
from pathlib import Path
import numpy as np,shapely
from shapely.geometry import shape,Polygon,Point,LineString,box
from shapely.ops import unary_union
from shapely import make_valid
d=json.load(open('../coe-helsinki-stage/effective-graph.json'));cut=shape(json.load(open('eastern-extent-period-review.json'))['candidate'])
w=json.load(open('../coe-helsinki-stage/data/world.json'));a=json.load(open('../coe-helsinki-stage/data/route-atlas-1780.json'))
def polys(s):return unary_union([make_valid(Polygon([tuple(map(float,m)) for m in re.findall(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',r)])) for r in re.findall(r'M[^Z]+Z',s)])
g=polys(w['landPath'])
candidate=g.difference(cut)
route=d['roads']['helsinki:st_petersburg']; line=LineString(route)
print('baseline',route,'length',line.length)
print('dry conflicts',[(k,round(LineString(v).intersection(cut).length,6)) for k,v in d['roads'].items() if LineString(v).intersects(cut)])
safe=candidate.intersection(box(995,300,1095,350)).buffer(-.08);shapely.prepare(safe)
# Preserve all earlier points; last two affected segments as localized rerouting.
start=np.array(route[-3]);via=np.array(route[-2]);goal=np.array(route[-1])
step=.12
minx,miny,maxx,maxy=box(start[0]-2,min(start[1],via[1])-5,goal[0]+2,max(goal[1],via[1])+2).bounds
xs=np.arange(minx,maxx+step,step);ys=np.arange(miny,maxy+step,step)
X,Y=np.meshgrid(xs,ys);P=shapely.points(X,Y)
valid=shapely.covers(safe,P)
dist=shapely.distance(line,P)
def local(p,q):
 return safe.covers(LineString([p,q]))
def idx(p):return (int(np.argmin(abs(ys-p[1]))),int(np.argmin(abs(xs-p[0]))))
def coord(i):return np.array([xs[i[1]],ys[i[0]]])
def nearest(p):
 iy,ix=idx(p);options=[]
 for dy in range(-5,6):
  for dx in range(-5,6):
   q=(iy+dy,ix+dx)
   if 0<=q[0]<len(ys) and 0<=q[1]<len(xs) and valid[q] and local(p,coord(q)):options.append((float(np.linalg.norm(coord(q)-p)),q))
 if not options:raise ValueError(('no local safe point',p.tolist()))
 return min(options)[1]
def astar(s,e):
 ss,ee=nearest(s),nearest(e)
 Q=[(0,ss)];scores={ss:0};parents={};visited=set()
 for _ in range(1000000):
  if not Q:raise ValueError('no path')
  _,u=heapq.heappop(Q)
  if u in visited:continue
  visited.add(u)
  if u==ee:break
  for dy,dx in [(0,1),(0,-1),(1,0),(-1,0),(1,1),(1,-1),(-1,1),(-1,-1)]:
   v=(u[0]+dy,u[1]+dx)
   if not (0<=v[0]<len(ys) and 0<=v[1]<len(xs) and valid[v]):continue
   if not local(coord(u),coord(v)):continue
   # Prefer proximity to prior road, not arbitrary shortcuts.
   cost=scores[u]+step*math.hypot(dx,dy)*(1+.04*dist[v])
   if cost<scores.get(v,float('inf')):
    scores[v]=cost;parents[v]=u;heapq.heappush(Q,(cost+np.linalg.norm(coord(v)-coord(ee)),v))
 else:raise ValueError('iteration cap')
 p=[coord(ee)];q=ee
 while q!=ss:q=parents[q];p.append(coord(q))
 p=[np.array(s)]+p[::-1]+[np.array(e)]
 # String-pull only when no water crossing; preserve via in caller.
 out=[p[0]];i=0
 while i<len(p)-1:
  for j in range(len(p)-1,i,-1):
   if local(p[i],p[j]):break
  out.append(p[j]);i=j
 return [q.tolist() for q in out]
try:
 p=astar(start,via)[:-1]+astar(via,goal)
 updated=route[:-3]+p
 l=LineString(updated)
 print('candidate points',updated,'length',l.length,'difference',l.length-line.length,'wet overlap',l.intersection(cut).length)
 print('affected suffix clear',safe.covers(LineString(p)))
 Path('eastern-extent-road-review.json').write_text(json.dumps({'status':'research-only, expanded period-aware screen not approved geometry','old':route,'candidate':updated,'oldLength':line.length,'newLength':l.length,'wetOverlap':l.intersection(cut).length},indent=2)+'\n')
except ValueError as ex:print('route prototype needs more work',ex)
