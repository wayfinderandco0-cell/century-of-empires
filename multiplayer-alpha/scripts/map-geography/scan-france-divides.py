import os
from osgeo import ogr,osr
import math,re,json,collections
P=os.environ['MAP_BASE']+'/data';R=os.environ['MAP_SCRATCH'];w=json.load(open(P+'/world.json'));a=json.load(open(P+'/route-atlas-1780.json'))['projection'];project=lambda lon,lat:(a['xScale']*lon+a['xOffset'],a['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+a['yOffset'])
rings=lambda s:[[(float(x),float(y))for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
regions={r['id']:r for r in w['regions']};edges=collections.defaultdict(set)
for r in w['regions']:
 if r['owner']!='FR':continue
 for rr in rings(r['path']):
  if rr[0]==rr[-1]:rr=rr[:-1]
  for p,q in zip(rr,rr[1:]+rr[:1]):
   if math.dist(p,q)>=12:edges[tuple(sorted((p,q)))].add(r['id'])
shared=[(e,sorted(ids))for e,ids in edges.items()if len(ids)==2];print('FR shared straight edges',len(shared))
ds=ogr.Open('/vsizip/'+R+'/france-basins.zip');l=ds.GetLayer(0);crs=l.GetSpatialRef();crs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER);out=osr.SpatialReference();out.ImportFromEPSG(4326);out.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER);transform=osr.CoordinateTransformation(crs,out)
features=[]
for f in l:
 g=f.GetGeometryRef().Clone();print(f.GetFID(),f.items())
 features.append((f.GetFID(),str(f.items()),g))
def lines(g):
 if g.GetGeometryName()=='LINESTRING':return [g.Clone()]
 if g.GetGeometryName() in ('MULTILINESTRING','GEOMETRYCOLLECTION'):return [q for i in range(g.GetGeometryCount())for q in lines(g.GetGeometryRef(i))]
 return []
def cross(a,b,c,d):
 x,y=a;u,v=b;m,n=c;s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den;l=((m-x)*dy-(n-y)*dx)/den
 if -1e-7<=k<=1+1e-7 and -1e-7<=l<=1+1e-7:return k,l,(x+k*dx,y+k*dy)
def distseg(p,a,b):
 dx=b[0]-a[0];dy=b[1]-a[1];t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));return math.dist(p,(a[0]+dx*t,a[1]+dy*t))
def line(pts):
 g=ogr.Geometry(ogr.wkbLineString)
 for x,y in pts:g.AddPoint_2D(x,y)
 return g
def merged_lines(g):
 # GEOS intersection returns contiguous common edges in small pieces. Join only exact source endpoints.
 links=collections.defaultdict(list);parts=[]
 for part in lines(g):
  pts=[tuple(v[:2])for v in (part.GetPoints() or [])]
  if len(pts)<2:continue
  i=len(parts);parts.append(pts);links[pts[0]].append((i,False));links[pts[-1]].append((i,True))
 seen=set();result=[]
 def walk(start):
  i,rev=start;pts=parts[i][::-1]if rev else parts[i];seen.add(i)
  while len(links[pts[-1]])==2:
   q=next((x for x in links[pts[-1]] if x[0]not in seen),None)
   if q is None:break
   j,rev=q;v=parts[j][::-1]if rev else parts[j];assert v[0]==pts[-1];pts+=v[1:];seen.add(j)
  return line(pts)
 for key,xs in links.items():
  if len(xs)!=2:
   for item in xs:
    if item[0]not in seen:result.append(walk(item))
 for i,v in enumerate(parts):
  if i not in seen:result.append(walk((i,False)))
 return result
candidates=[]
for i,(id1,meta1,g1)in enumerate(features):
 for id2,meta2,g2 in features[i+1:]:
  b=g1.Boundary().Intersection(g2.Boundary())
  for j,part in enumerate(merged_lines(b)):
   if part.Length()<2000:continue # source projected metres; major segment only
   part.Transform(transform);xy=[project(*p[:2])for p in part.GetPoints()]
   xy=[tuple(p[:2])for p in line(xy).Simplify(.045).GetPoints()]
   if len(xy)<3:continue
   box=(min(x for x,y in xy),min(y for x,y in xy),max(x for x,y in xy),max(y for x,y in xy))
   for (p,q),ids in shared:
    if max(p[0],q[0])<box[0]or min(p[0],q[0])>box[2]or max(p[1],q[1])<box[1]or min(p[1],q[1])>box[3]:continue
    hits=[]
    for k,(u,v)in enumerate(zip(xy,xy[1:])):
     h=cross(p,q,u,v)
     if h:hits.append((k,h[0],h[1],h[2]))
    for c,d in zip(hits,hits[1:]):
     span=math.dist(c[3],d[3]);arc=[c[3]]+xy[c[0]+1:d[0]+1]+[d[3]];maxdev=max(distseg(x,p,q)for x in arc);length=sum(math.dist(x,y)for x,y in zip(arc,arc[1:]))
     if span>=5 and .5<=maxdev<=8 and length<=max(3.5*span,15):candidates.append({'sourceBasins':[id1,id2],'sourcePart':j,'sourceMeta':[meta1,meta2],'ids':ids,'edge':[p,q],'span':round(span,2),'length':round(length,2),'maxdev':round(maxdev,2),'arc':arc})
candidates.sort(key=lambda x:-x['span']);print('source ridge candidates',len(candidates))
for c in candidates[:40]:print({k:v for k,v in c.items()if k not in ('arc','sourceMeta')})
json.dump(candidates,open(R+'/france-divide-candidates.json','w'),indent=2)
