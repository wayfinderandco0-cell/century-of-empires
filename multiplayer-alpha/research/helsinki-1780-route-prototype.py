"""Diagnostic ONLY. No runtime outputs. Old + modern land as conservative obstacles;
period chart is visual corroboration, not a navigable survey. Existing topology
and city-based ETA remain unchanged; test actual engine before any adoption."""
import json,math,heapq
import rasterio,numpy as np
from rasterio.windows import from_bounds
from rasterio.enums import Resampling
from rasterio.features import shapes
from shapely import make_valid
from shapely.geometry import Point,box,LineString,Polygon,shape
from shapely.ops import transform,unary_union
from shapely.prepared import prep
import re
a=json.load(open('../data/route-atlas-1780.json'));w=json.load(open('../data/world.json'));p=a['projection']
chart=(24.764732945863038,60.008010779565915,25.289558715996222,60.322459882254456)
extent=(24.55,60.0002,25.65,60.38)
def project(lon,lat):return p['xScale']*lon+p['xOffset'],p['yScale']*np.log(np.tan(np.pi/4+np.radians(lat)/2))+p['yOffset']
def toll(x,y):return (x-p['xOffset'])/p['xScale'],float(np.degrees(2*np.arctan(np.exp((y-p['yOffset'])/p['yScale']))-np.pi/2))
bounds=box(*project(extent[0],extent[3]),*project(extent[2],extent[1]))
chartbox=box(*project(chart[0],chart[3]),*project(chart[2],chart[1]))
clip=bounds.buffer(8)
def oldpoly():
 for r in re.findall(r'M[^Z]+Z',w['landPath']):
  pts=[tuple(map(float,x)) for x in re.findall(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',r)]
  if len(pts)>2:
   poly=make_valid(Polygon(pts))
   if poly.intersects(clip):yield poly.intersection(clip)
old=unary_union(list(oldpoly()))
with rasterio.open('worldcover-N60E024.tif') as ds:
 win=from_bounds(*extent,transform=ds.transform).round_offsets().round_lengths();h=math.ceil(win.height/10);wid=math.ceil(win.width/10)
 cat=ds.read(1,window=win,out_shape=(h,wid),resampling=Resampling.mode);tr=ds.window_transform(win)*rasterio.Affine.scale(win.width/wid,win.height/h)
 land=(cat!=80)&(cat!=0)
 modern=unary_union([transform(project,make_valid(shape(g))) for g,v in shapes(land.astype('uint8'),mask=land,transform=tr)]).intersection(bounds)
blocked=unary_union([old,modern]).buffer(.035); prepared=prep(blocked)
def free(coords):
 return not prepared.intersects(LineString(coords)) if len(coords)>1 else not prepared.intersects(Point(coords[0]))
for lon,lat in [(24.997,60.116),(25.02,60.117),(24.985,60.13),(25.07,60.105)]:
 pt=project(lon,lat);print('approach',lon,lat,'clearance',Point(pt).distance(unary_union([old,modern])),'wet',free([pt]))
# Trial approach well offshore, outside the documented islands on historical chart.
# Not a claim to exact berth. Use the existing five graph edges and rejoin original
# nodes only where the remaining geometry is clear against both masks in source bounds.
start=tuple(map(float,project(24.997,60.116)))
assert free([start])
step=.07
minx,miny,maxx,maxy=clip.bounds
def xy(k):return (minx+k[0]*step,miny+k[1]*step)
def key(q):return (round((q[0]-minx)/step),round((q[1]-miny)/step))
def inbounds(k):
 x,y=xy(k);return minx<=x<=maxx and miny<=y<=maxy
def near(q):
 k=key(q)
 pts=[(k[0]+i,k[1]+j) for i in range(-3,4) for j in range(-3,4)]
 return min([v for v in pts if inbounds(v) and free([q,xy(v)])],key=lambda v:math.dist(q,xy(v)))
def find(start,end):
 aa,bb=near(start),near(end);g={aa:0};prev={aa:None};q=[(math.dist(xy(aa),xy(bb)),0,aa)]
 while q:
  _,v,k=heapq.heappop(q)
  if v!=g[k]:continue
  if k==bb:break
  for dx,dy in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
   n=(k[0]+dx,k[1]+dy)
   if not inbounds(n) or not free([xy(k),xy(n)]):continue
   d=v+step*math.hypot(dx,dy)
   if d>=g.get(n,math.inf):continue
   g[n]=d;prev[n]=k;heapq.heappush(q,(d+math.dist(xy(n),xy(bb)),d,n))
 assert bb in prev
 nodes=[];k=bb
 while k!=None:nodes.append(xy(k));k=prev[k]
 raw=[start]+nodes[::-1]+[end]
 # line-of-sight simplify against the SAME buffered obstacles
 pts=[start];i=0
 while i<len(raw)-1:
  j=len(raw)-1
  while j>i+1 and not free([raw[i],raw[j]]):j-=1
  pts.append(raw[j]);i=j
 assert free(pts)
 return pts
d={}
for k,r in a['sea'].items():
 if 'helsinki' not in k:continue
 raw=[(v['x'],v['y']) for v in r['points']]
 if r['from']!='helsinki':raw=raw[::-1]
 # first node beyond original chart with clear tail against modern inside extended survey
 i=next(i for i in range(1,len(raw)-1) if not chartbox.buffer(.08).covers(Point(raw[i])) and not prepared.intersects(LineString(raw[i:]).intersection(clip)))
 join=raw[i]
 assert clip.covers(Point(join))
 n=find(start,join); full=n+raw[i+1:]
 print(k,'join',join,'original local',round(LineString(raw[:i+1]).length,4),'candidate local',round(LineString(n).length,4),'clearance',round(LineString(n).distance(unary_union([old,modern])),5),'waypoints',len(n),'tail preserved',len(raw)-i)
 d[k]={'joinIndex':i,'join':join,'newLocal':[[round(x,6),round(y,6)] for x,y in n],'oldLocalLength':LineString(raw[:i+1]).length,'newLocalLength':LineString(n).length,'directionFromHelsinki':True}
 # entire direction against old world within window plus modern subset.
 assert not prepared.intersects(LineString(full).intersection(clip))
out={'diagnosticOnly':True,'approach':list(start),'approachLonLat':toll(*start),'sourceWindow':extent,'obstacleClearanceMapUnits':.035,'gridStep':step,'routes':d}
open('route-prototype.json','w').write(json.dumps(out,indent=2)+'\n')
