import os
# Diagnostic, not a release: continuous source coast across eastern Sweden, Bothnia, Finland & Baltic.
from osgeo import ogr
import json,copy,math,re
from pathlib import Path
R=os.environ['MAP_SCRATCH'];W=os.environ['MAP_BASE']+'/data';w=json.load(open(W+'/world.json'));old=copy.deepcopy(w);p=json.load(open(W+'/route-atlas-1780.json'))['projection'];a=json.load(open(R+'/baltic-source-coast.json'))
proj=lambda lon,lat:(p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+p['yOffset'])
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
def path(rr):return 'M'+' L'.join(f'{x:.6f},{y:.6f}'for x,y in rr)+'Z'
def to_path(g):return ' '.join(path([tuple(v[:2])for v in polo.GetGeometryRef(i).GetPoints()])for polo in geom(g)if not polo.IsEmpty()for i in range(polo.GetGeometryCount()))
def get(idx,frac):return next(h for h in a['hits']if h['oldIndex']==idx and abs(h['oldFrac']-frac)<1e-6)
def arc(start,end):
 pts=[tuple(start['point'])]+[proj(*a['coords'][i][:2])for i in range(start['newIndex'],end['newIndex'],-1)]+[tuple(end['point'])]
 return [tuple(q[:2])for q in line(pts).Simplify(.035).GetPoints()]
start=get(7411,.0017080009);end=get(7433,.9949252678);r1=arc(start,end);print('arc vertices',len(r1),'from',start['point'],'to',end['point'])
main=re.findall(r'M[^M]+',w['landPath'])[0];tokens=re.findall(r'[ML]\s*-?[\d.]+,-?[\d.]+',main)
newmain=main[:main.index(tokens[7412])]+' '.join('L%.6f,%.6f'%q for q in r1)+' '+main[main.index(tokens[7434]):]
g=poly(rings(newmain)[0]);print('new main valid',g.IsValid());assert g.IsValid()
w['landPath']=w['landPath'].replace(main,newmain,1)
clip=poly([(645,100),(1100,100),(1100,510),(645,510)])
oldland=union(rings(old['landPath'])).Intersection(clip);newland=union(rings(w['landPath'])).Intersection(clip);gained=newland.Difference(oldland);lost=oldland.Difference(newland)
regs={r['id']:union(rings(r['path']))for r in old['regions']};owners={r['id']:r['owner']for r in old['regions']};clipids=[id for id,g in regs.items()if lost.Intersection(g).Area()>1e-6]
print('affected lost old water cells',[(id,round(lost.Intersection(regs[id]).Area(),2),owners[id]) for id in clipids],'gain',gained.Area(),'loss',lost.Area(),'components',len(geom(gained)))
classified=[];gainNoContext=[];shared=[]
for i,g in enumerate(geom(gained)):
 if g.Area()<1e-8:continue
 touch=[]
 for id,p in regs.items():
  if g.GetEnvelope()[0]>p.GetEnvelope()[1]+.01 or g.GetEnvelope()[1]<p.GetEnvelope()[0]-.01 or g.GetEnvelope()[2]>p.GetEnvelope()[3]+.01 or g.GetEnvelope()[3]<p.GetEnvelope()[2]-.01:continue
  ov=g.Intersection(p.Buffer(.006)).Area()
  if ov>1e-7:touch.append((id,owners[id],ov))
 if len(touch)==1:classified.append((i,g.Area(),touch,g.GetEnvelope()))
 elif not touch:gainNoContext.append((i,g.Area(),g.GetEnvelope()))
 else:shared.append((i,g.Area(),touch,g.GetEnvelope()))
print('unique',len(classified),sum(x[1] for x in classified),'unmodeled',len(gainNoContext),sum(x[1] for x in gainNoContext),'shared',len(shared),sum(x[1]for x in shared))
for q in shared:print('shared',q)
for q in gainNoContext:
 if q[1]>.2:print('unmodeled',q)
json.dump({'sourceArc':{'start':start,'end':end,'vertices':len(r1)},'gained':gained.Area(),'lost':lost.Area(),'lostCells':clipids,'unique':classified,'shared':shared,'unmodeled':gainNoContext},open(R+'/bothnia-metrics.json','w'))
json.dump(w,open(R+'/bothnia-world-diagnostic.json','w'),indent=2)
