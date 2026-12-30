# Reconstruct only the independent raw geographic source land polygons in Strait clip; no raster path approximation in this exact vector verification.
from osgeo import ogr
import os,math,json
R=os.environ['MAP_SCRATCH'];p=json.load(open(os.environ['MAP_BASE']+'/data/route-atlas-1780.json'))['projection'];project=lambda q:(p['xScale']*q[0]+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+q[1]*math.pi/360))+p['yOffset']);inv=lambda q:((q[0]-p['xOffset'])/p['xScale'],(2*math.atan(math.exp((q[1]-p['yOffset'])/p['yScale']))-math.pi/2)*180/math.pi)
x0,y0=inv((708,822));x1,y1=inv((735,791));clip=ogr.CreateGeometryFromWkt(f'POLYGON(({x0} {y0},{x1} {y0},{x1} {y1},{x0} {y1},{x0} {y0}))')
def polys(g):
 if g.GetGeometryName()=='POLYGON':return [g]
 if g.GetGeometryName() in ('MULTIPOLYGON','GEOMETRYCOLLECTION'):return [p for i in range(g.GetGeometryCount())for p in polys(g.GetGeometryRef(i))]
 return []
src=ogr.Open('/vsizip/'+os.environ['MAP_LAND_ARCHIVE']);land=ogr.Geometry(ogr.wkbMultiPolygon)
for f in src.GetLayer(0):
 g=f.GetGeometryRef();b=g.GetEnvelope()
 if b[0]>x1 or b[1]<x0 or b[2]>y1 or b[3]<y0:continue
 for pg in polys(g.Intersection(clip)):
  if pg.IsEmpty()or pg.GetGeometryCount()==0:continue
  out=ogr.Geometry(ogr.wkbPolygon)
  for i in range(pg.GetGeometryCount()):
   rr=ogr.Geometry(ogr.wkbLinearRing)
   for q in pg.GetGeometryRef(i).GetPoints():rr.AddPoint_2D(*project(q))
   rr.CloseRings();out.AddGeometry(rr)
  land.AddGeometry(out)
land=land.UnionCascaded();assert land.IsValid()
for c in json.load(open(R+'/changes.json')):
 l=ogr.Geometry(ogr.wkbLineString)
 for x,y in c['newPoints']:l.AddPoint_2D(x,y)
 assert not l.Intersects(land),c['key']
 print(c['key'],'exact source clearance',round(l.Distance(land),6),'length delta',round(c['newLength']-c['oldLength'],6))
