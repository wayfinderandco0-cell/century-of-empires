import os
from osgeo import ogr
import json,math,re,copy
R=os.environ['MAP_SCRATCH'];P=os.environ['MAP_BASE']+'/data';w=json.load(open(R+'/bothnia-recut-world.json'));old=copy.deepcopy(w);p=json.load(open(P+'/route-atlas-1780.json'))['projection']
proj=lambda lon,lat:(p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+p['yOffset'])
rings=lambda s:[[(float(x),float(y))for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
def poly(rr):
 r=ogr.Geometry(ogr.wkbLinearRing)
 for x,y in rr:r.AddPoint_2D(x,y)
 r.CloseRings();g=ogr.Geometry(ogr.wkbPolygon);g.AddGeometry(r);return g
def geom(g):
 if g.GetGeometryName()=='POLYGON':return [g.Clone()]
 if g.GetGeometryName() in ('MULTIPOLYGON','GEOMETRYCOLLECTION'):return [v for i in range(g.GetGeometryCount())for v in geom(g.GetGeometryRef(i))]
 return []
def union(rs):
 g=ogr.Geometry(ogr.wkbMultiPolygon)
 for rr in rs:
  p=poly(rr)
  for z in geom(p if p.IsValid()else p.MakeValid()):g.AddGeometry(z)
 return g.UnionCascaded()
def to_path(rr):return 'M'+' L'.join(f'{x:.6f},{y:.6f}'for x,y in rr)+'Z'
source=ogr.Open('/vsizip/'+R+'/land.zip')
ground=union(rings(w['landPath']));regs={r['id']:union(rings(r['path']))for r in w['regions']}
# explicit Stockholm archipelago only; no Åland or Gotland; source features entirely within this bounded Swedish coastal island group.
bounds=(17.65,19.65,58.78,59.85);records=[]
for f in source.GetLayer(0):
 g=f.GetGeometryRef()
 if not g:continue
 parts=[g.GetGeometryRef(i)for i in range(g.GetGeometryCount())]if g.GetGeometryName()=='MULTIPOLYGON'else[g]
 for i,j in enumerate(parts):
  if j.GetGeometryName()!='POLYGON':continue
  bb=j.GetEnvelope()
  if not(bounds[0]<=bb[0]<=bb[1]<=bounds[1] and bounds[2]<=bb[2]<=bb[3]<=bounds[3]):continue
  pts=[proj(*q[:2])for q in j.GetGeometryRef(0).GetPoints()]
  g2=poly(pts).SimplifyPreserveTopology(.015).SetPrecision(.000001);area=g2.Area()
  if area<.03:continue
  # previously unrepresented physical land only. Existing modeled area overlaps not reassigned.
  overlap=ground.Intersection(g2).Area();ov=[(k,g2.Intersection(r).Area())for k,r in regs.items()if g2.Intersection(r).Area()>1e-7]
  records.append({'fid':f.GetFID(),'part':i,'bounds':bb,'area':area,'oldLand':overlap,'modeled':ov,'points':[list(q[:2])for q in g2.GetGeometryRef(0).GetPoints()]})
records.sort(key=lambda r:-r['area'])
for z in records:print({k:v for k,v in z.items()if k!='points'})
json.dump(records,open(R+'/stockholm-islands-source.json','w'),indent=2)
