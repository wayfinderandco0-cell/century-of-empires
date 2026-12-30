import json,math,re,copy
from osgeo import ogr
import os
R=os.environ['MAP_SCRATCH'];W=os.environ['MAP_BASE']+'/data'
w=json.load(open(W+'/world.json'));old=copy.deepcopy(w);p=json.load(open(W+'/route-atlas-1780.json'))['projection'];a=json.load(open(R+'/norway-source-coast.json'))
proj=lambda lon,lat:(p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+p['yOffset'])
start=a['hits'][0];end=next(h for h in a['hits'] if h['oldIndex']==1743 and h['oldFrac']<.99)
arc=[tuple(start['point'])]+[proj(*a['coords'][i][:2])for i in range(start['newIndex'],end['newIndex'],-1)]+[tuple(end['point'])]
rings=lambda s:[[(float(x),float(y))for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
def line(rr):
 g=ogr.Geometry(ogr.wkbLineString)
 for x,y in rr:g.AddPoint_2D(x,y)
 return g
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
def path(rr):
 return 'M'+' L'.join(f'{x:.6f},{y:.6f}'for x,y in rr)+'Z'
def to_path(g):
 return ' '.join(path([tuple(v[:2])for v in poly.GetGeometryRef(i).GetPoints()]) for poly in geom(g) if not poly.IsEmpty() for i in range(poly.GetGeometryCount()))
arc=[tuple(q[:2])for q in line(arc).Simplify(.035).GetPoints()]
main=re.findall(r'M[^M]+',w['landPath'])[0];oldr=rings(main)[0];tokens=re.findall(r'[ML]\s*-?[\d.]+,-?[\d.]+',main);assert len(tokens)==len(oldr)
i,j=start['oldIndex'],end['oldIndex'];mainnew=main[:main.index(tokens[i+1])]+''.join('L%.6f,%.6f '%q for q in arc)+main[main.index(tokens[j+1]):];w['landPath']=w['landPath'].replace(main,mainnew,1)
print('main mask valid',poly(rings(mainnew)[0]).IsValid(),'vertices',len(arc))
clip=poly([(420,45),(750,45),(750,410),(420,410)])
oldland=union(rings(old['landPath'])).Intersection(clip);newland=union(rings(w['landPath'])).Intersection(clip)
gained=newland.Difference(oldland);lost=oldland.Difference(newland)
print('old source mismatch corrected area: revealed',gained.Area(),'removed ocean',lost.Area(),'gain comps',len(geom(gained)))
ids=['trondheim','bergen','oslo'];regs={r['id']:union(rings(r['path']))for r in old['regions']};clipids=[id for id,g in regs.items()if lost.Intersection(g).Area()>1e-6];newregs={id:regs[id].Difference(lost)for id in set(ids+clipids)};print('actual affected physical sectors',clipids)
# Assign newly represented contiguous mainland slivers to the single touching modeled same-owner sector.
# Multi-sector gains remain pending a precise continued shared boundary; no new jurisdiction assigned.
ambiguous=[]
for ix,g in enumerate(geom(gained)):
 if g.Area()<1e-8:continue
 touch=[]
 for id in ids:
  overlap=g.Intersection(regs[id].Buffer(.006)).Area()
  if overlap>1e-7:touch.append((id,overlap))
 if len(touch)==1:
  id=touch[0][0];newregs[id]=newregs[id].Union(g)
 elif {id for id,_ in touch}=={'bergen','oslo'}:
  # Continue the exact old shared seam direction only over newly gained dry land; stable land unchanged.
  ax,ay=565.587911,360.730567;bx,by=567.088991,362.026809;vx,vy=bx-ax,by-ay;nx,ny=-vy,vx
  h=poly([(ax-vx*1000,ay-vy*1000),(ax+vx*1000,ay+vy*1000),(ax+vx*1000+nx*1000,ay+vy*1000+ny*1000),(ax-vx*1000+nx*1000,ay-vy*1000+ny*1000)])
  z=g.Intersection(h);other=g.Difference(h);sign=vx*(321.1-ay)-vy*(466.67-ax)
  if sign>0:newregs['bergen']=newregs['bergen'].Union(z);newregs['oslo']=newregs['oslo'].Union(other)
  else:newregs['bergen']=newregs['bergen'].Union(other);newregs['oslo']=newregs['oslo'].Union(z)
  print('same owner seam continuation',z.Area(),other.Area())
 else:
  ambiguous.append((ix,g.Area(),touch,g.GetEnvelope()))
print('ambiguous',len(ambiguous),'area',sum(q[1]for q in ambiguous))
for q in ambiguous:print(q)
for id in ids:
 print(id,regs[id].Area(),newregs[id].Area(),newregs[id].IsValid())
json.dump({'start':start,'end':end,'arc':arc,'gained':gained.Area(),'lost':lost.Area(),'ambiguous':ambiguous},open(R+'/norway-prototype-metrics.json','w'))
# Visual diagnostic (not deployable): show new coastline and existing political fill clipped on recognized land; ambiguous slivers only on base layer.
for r in w['regions']:
 if r['id']in newregs:r['path']=to_path(newregs[r['id']].SetPrecision(0.000001))
json.dump(w,open(R+'/norway-world-diagnostic.json','w'),indent=2)
