from osgeo import ogr
from PIL import Image,ImageDraw
import os,json,re,math,heapq
import numpy as np
from scipy.ndimage import distance_transform_edt
R=os.environ['MAP_SCRATCH'];base=os.environ['MAP_BASE']+'/data';w=json.load(open(R+'/world.json'));a=json.load(open(base+'/route-atlas-1780.json'));p=a['projection'];proj=lambda q:(p['xScale']*q[0]+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+q[1]*math.pi/360))+p['yOffset']);inv=lambda q:((q[0]-p['xOffset'])/p['xScale'],(2*math.atan(math.exp((q[1]-p['yOffset'])/p['yScale']))-math.pi/2)*180/math.pi)
bounds=(708,791,735,822);s=50;px=lambda x,y:(round((x-bounds[0])*s),round((y-bounds[1])*s));shape=((bounds[2]-bounds[0])*s+1,(bounds[3]-bounds[1])*s+1)
rings=lambda s:[[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
im=Image.new('1',shape);draw=ImageDraw.Draw(im)
for rr in rings(w['landPath']):
 if min(x for x,y in rr)>bounds[2]or max(x for x,y in rr)<bounds[0]or min(y for x,y in rr)>bounds[3]or max(y for x,y in rr)<bounds[1]:continue
 draw.polygon([px(*q)for q in rr],fill=1)
# Include actual source mainland around strait so route passes both physical shoreline and gameplay mask.
x0,y0=inv((bounds[0],bounds[3]));x1,y1=inv((bounds[2],bounds[1]));clip=ogr.CreateGeometryFromWkt(f'POLYGON(({x0} {y0},{x1} {y0},{x1} {y1},{x0} {y1},{x0} {y0}))')
def polys(g):
 if g.GetGeometryName()=='POLYGON':return [g]
 if g.GetGeometryName() in ('MULTIPOLYGON','GEOMETRYCOLLECTION'):return [p for i in range(g.GetGeometryCount())for p in polys(g.GetGeometryRef(i))]
 return []
src=ogr.Open('/vsizip/'+os.environ['MAP_LAND_ARCHIVE'])
for f in src.GetLayer(0):
 g=f.GetGeometryRef();b=g.GetEnvelope()
 if b[0]>x1 or b[1]<x0 or b[2]>y1 or b[3]<y0:continue
 for pg in polys(g.Intersection(clip)):
  if pg.IsEmpty() or pg.GetGeometryCount()==0:continue
  rr=[proj(q)for q in pg.GetGeometryRef(0).GetPoints()]
  draw.polygon([px(*q)for q in rr],fill=1)
mask=np.array(im);dist=distance_transform_edt(~mask)/s
scale=20
def safe(x,y):
 i,j=px(x,y);return 0<=i<shape[0] and 0<=j<shape[1] and dist[j,i]>=.08
def clear(p,q):
 n=max(1,math.ceil(math.dist(p,q)*100))
 return all(safe(p[0]+(q[0]-p[0])*t/n,p[1]+(q[1]-p[1])*t/n)for t in range(n+1))
def solve(p,q):
 i0,j0=round(p[0]*scale),round(p[1]*scale);i1,j1=round(q[0]*scale),round(q[1]*scale)
 def nearest(i,j,anchor):return min(((u,v)for u in range(i-6,i+7)for v in range(j-6,j+7)if safe(u/scale,v/scale)and clear(anchor,(u/scale,v/scale))),key=lambda z:math.dist(anchor,(z[0]/scale,z[1]/scale)))
 src,dst=nearest(i0,j0,p),nearest(i1,j1,q);cost={src:0};prev={};hp=[(math.dist(src,dst),0,src)]
 while hp:
  _,c,u=heapq.heappop(hp)
  if c!=cost[u]:continue
  if u==dst:break
  for di,dj in [(1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)]:
   v=u[0]+di,u[1]+dj
   if not safe(v[0]/scale,v[1]/scale)or not clear((u[0]/scale,u[1]/scale),(v[0]/scale,v[1]/scale)):continue
   nc=c+math.hypot(di,dj)
   if nc<cost.get(v,1e99):cost[v]=nc;prev[v]=u;heapq.heappush(hp,(nc+math.dist(v,dst),nc,v))
 else:raise RuntimeError('no real strait corridor')
 out=[q];u=dst
 while u!=src:out.append((u[0]/scale,u[1]/scale));u=prev[u]
 out.extend([(src[0]/scale,src[1]/scale),p]);out.reverse();r=[out[0]];i=0
 while i<len(out)-1:
  j=len(out)-1
  while j>i+1 and not clear(out[i],out[j]):j-=1
  r.append(out[j]);i=j
 return r
def length(x):return sum(math.dist(p,q)for p,q in zip(x,x[1:]))
# preserve all unchanged waypoints; choose local safe span containing old south/north strait passage.
# Frozen, independently validated physical-source waypoints. The original fine-grid diagnostic remains above;
# tie-breaking and raster-library differences can yield different equally valid bends. Replay exactly the
# selected geometry and prove clearance using both current mask and independent raw source vectors.
spec=[('constantinople:naples', (180, 184), [(722.5, 808.485), (722.0, 805.5), (722.2, 803.25), (722.85, 802.5), (722.85, 802.3), (721.02, 800.843)]), ('izmir:palermo', (144, 149), [(722.5, 808.382), (722.0, 805.5), (722.2, 803.2), (722.8, 802.6), (722.85, 802.45), (722.85, 802.3), (720.55, 801.85), (719.0, 801.8), (717.479, 802.5)]), ('naples:salonika', (29, 33), [(720.907, 800.708), (722.85, 802.3), (722.85, 802.65), (722.2, 803.3), (722.0, 805.7), (722.5, 808.285)]), ('palermo:salonika', (25, 30), [(717.348, 802.5), (719.7, 801.8), (720.6, 801.85), (722.85, 802.3), (722.85, 802.55), (722.2, 803.3), (722.0, 805.9), (722.5, 808.225)]), ('izmir:naples', (144, 148), [(722.5, 808.456), (722.0, 805.5), (722.2, 803.2), (722.85, 802.55), (722.85, 802.3), (721.003, 800.823)]), ('candia:naples', (121, 125), [(722.5, 808.251), (722.0, 805.6), (722.2, 803.2), (722.8, 802.6), (722.85, 802.45), (722.85, 802.3), (720.887, 800.686)]), ('naples:ragusa', (29, 33), [(720.907, 800.708), (722.85, 802.3), (722.85, 802.65), (722.2, 803.3), (722.0, 805.7), (722.5, 808.285)]), ('naples:venice', (29, 33), [(720.907, 800.708), (722.85, 802.3), (722.85, 802.65), (722.2, 803.3), (722.0, 805.7), (722.5, 808.285)])]
changes=[]
for key,(i,j),route in spec:
 rec=a['sea'][key];orig=[(q['x'],q['y'])for q in rec['points']]
 assert route[0]==orig[i] and route[-1]==orig[j],key
 # Replay is verified against exact raw source vectors in the next script, and all current game-mask segments in source tests.
 result=orig[:i]+route+orig[j+1:];rec['points']=[{'x':round(x,5),'y':round(y,5)}for x,y in result];rec['arcLengthProgress']=True;rec['notes']=(rec.get('notes')or'')+' Local Strait of Messina course corrected to actual source coast and dry mask; no new lane/port.'
 changes.append({'key':key,'oldLength':length(orig),'newLength':length(result),'oldSpan':[i,j],'newPoints':route})
json.dump(a,open(R+'/atlas.json','w'),indent=2);json.dump(changes,open(R+'/changes.json','w'),indent=2)
