import json, math,re
from osgeo import ogr
import os
R=os.environ['MAP_SCRATCH'];B=os.environ['MAP_BASE']
w=json.load(open(R+'/world-candidate.json'));a=json.load(open(R+'/atlas-candidate.json'));ow=json.load(open(B+'/data/world.json'));oa=json.load(open(B+'/data/route-atlas-1780.json'))
rings=lambda s:[[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)] for z in s.split('M') if z.strip()]
def poly(rr):
 r=ogr.Geometry(ogr.wkbLinearRing)
 for x,y in rr:r.AddPoint_2D(x,y)
 r.CloseRings();g=ogr.Geometry(ogr.wkbPolygon);g.AddGeometry(r);return g
def line(rr):
 g=ogr.Geometry(ogr.wkbLineString)
 for x,y in rr:g.AddPoint_2D(x,y)
 return g
def point(xy):
 g=ogr.Geometry(ogr.wkbPoint);g.AddPoint_2D(*xy);return g
def union(rs):
 g=ogr.Geometry(ogr.wkbMultiPolygon)
 for rr in rs:
  p=poly(rr)
  if not p.IsValid():p=p.MakeValid()
  if p.GetGeometryName()=='POLYGON':g.AddGeometry(p)
  elif p.GetGeometryName()=='MULTIPOLYGON':
   for i in range(p.GetGeometryCount()):g.AddGeometry(p.GetGeometryRef(i))
  else:print('skipped',p.GetGeometryName())
 return g.UnionCascaded()
bounds=poly([(570,340),(745,340),(745,495),(570,495)])
new=union(rings(w['landPath'])).Intersection(bounds);old=union(rings(ow['landPath'])).Intersection(bounds)
print('mask valid',new.IsValid(),old.IsValid())
reg={r['id']:union(rings(r['path'])) for r in w['regions']}
oldreg={r['id']:union(rings(r['path'])) for r in ow['regions']}
for k,v in a['sea'].items():
 l=line([(q['x'],q['y']) for q in v['points']])
 x=l.Intersection(new)
 if x and not x.IsEmpty() and x.Length()>.0001:
  y=line([(q['x'],q['y']) for q in oa['sea'][k]['points']]).Intersection(old)
  print('sea land',k,new.Intersection(l).Length(),'old',y.Length() if y else 0)
for k in ['gothenburg','malmo','copenhagen']:
 r=next(x for x in w['regions'] if x['id']==k);p=point((r['x'],r['y']))
 print('anchor',k,reg[k].Distance(p),new.Distance(p),'source world region area mismatch',reg[k].Intersection(bounds).Difference(new).Area())
for k in ['gothenburg','malmo','copenhagen']:
 for n,r in reg.items():
  if n==k:continue
  if reg[k].GetEnvelope()[0]>r.GetEnvelope()[1] or reg[k].GetEnvelope()[1]<r.GetEnvelope()[0]:continue
  a1=reg[k].Intersection(r).Area();a0=oldreg[k].Intersection(oldreg[n]).Area()
  if a1-a0>.001:print('OVERLAP INCREASE',k,n,a0,a1)
tr=json.load(open(R+'/terrain-candidate.json'))
for k,r in tr['records'].items():
 ids=k.split(':');rr=[next(z for z in w['regions'] if z['id']==id) for id in ids]
 ps=[(rr[0]['x'],rr[0]['y'])]+[(p['x'],p['y']) for p in r['waypoints']]+[(rr[1]['x'],rr[1]['y'])]
 l=line(ps).Intersection(bounds)
 if l.IsEmpty():continue
 d=l.Difference(new).Length();e=l.Difference(old).Length()
 if d-e>.0001:print('land newly wet',k,d,e)
