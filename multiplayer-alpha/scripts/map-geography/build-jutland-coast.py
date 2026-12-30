import os
from osgeo import ogr
import json,copy,math,re
R=os.environ['MAP_SCRATCH'];W=os.environ['MAP_BASE']+'/data';w=json.load(open(W+'/world.json'));old=copy.deepcopy(w);p=json.load(open(W+'/route-atlas-1780.json'))['projection'];a=json.load(open(R+'/jutland-source-coast.json'))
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
start=get(6921,.1985272556); end=get(3,.1021825052)
start2=get(4,.9791400135); end2=get(7,.1439784402)
r1=arc(start,end);r2=arc(start2,end2);print('source arcs',len(r1),len(r2),'historical protected western closure left between',end['point'],start2['point'])
# Rotate original ring start; preserve unaffected token coordinate spellings.
main=re.findall(r'M[^M]+',w['landPath'])[0];tokens=re.findall(r'[ML]\s*-?[\d.]+,-?[\d.]+',main);r=lambda pts:''.join('L%.6f,%.6f '%q for q in pts)
newmain=path(r1)[:-1]+' '+main[tokens and main.index(tokens[4]):main.index(tokens[5])]+r(r2)+main[main.index(tokens[8]):main.index(tokens[6922])]+'Z'
# arc2 starts exactly on old edge 4->5; old vertex4 retained. End arc2 is old edge7->8; old vertex8 retained. Last old vertex6921 closes back to exact start.
assert poly(rings(newmain)[0]).IsValid()
w['landPath']=w['landPath'].replace(main,newmain+' ',1)
clip=poly([(515,385),(640,385),(640,495),(515,495)])
oldland=union(rings(old['landPath'])).Intersection(clip);newland=union(rings(w['landPath'])).Intersection(clip);gained=newland.Difference(oldland);lost=oldland.Difference(newland)
regs={r['id']:union(rings(r['path']))for r in old['regions']};clipids=[id for id,g in regs.items()if lost.Intersection(g).Area()>1e-6];newregs={id:regs[id].Difference(lost)for id in clipids};print('affected old water cells',clipids,'gain',gained.Area(),'loss',lost.Area(),'components',len(geom(gained)))
amb=[]
# identify exact source slivers adjacent to existing current region. Do not decide between nations/ambiguous prior sectors.
for i,g in enumerate(geom(gained)):
 if g.Area()<1e-8:continue
 touch=[]
 for id,p in regs.items():
  ov=g.Intersection(p.Buffer(.006)).Area()
  if ov>1e-7:touch.append((id,ov))
 if len(touch)==1:
  id=touch[0][0];newregs[id]=newregs.get(id,regs[id]).Union(g)
 elif {id for id,_ in touch}=={'aalborg','aarhus'}:
  # Extend final exact existing common horizontal seam over newly revealed mainland only.
  h=poly([(500,370),(650,370),(650,415.411916),(500,415.411916)]);north=g.Intersection(h);south=g.Difference(h)
  newregs['aalborg']=newregs.get('aalborg',regs['aalborg']).Union(north);newregs['aarhus']=newregs.get('aarhus',regs['aarhus']).Union(south)
  print('same-faction shared seam continuation',north.Area(),south.Area())
 else:amb.append((i,g.Area(),touch,g.GetEnvelope()))
print('ambiguous',len(amb),'area',sum(q[1]for q in amb))
for q in amb:print(q)
for r0 in w['regions']:
 if r0['id']in newregs:r0['path']=to_path(newregs[r0['id']].SetPrecision(.000001))
json.dump({'arcs':[{'start':start,'end':end,'vertices':len(r1)},{'start':start2,'end':end2,'vertices':len(r2)}],'gained':gained.Area(),'lost':lost.Area(),'ambiguous':amb,'affected':list(newregs)},open(R+'/jutland-prototype-metrics.json','w'))
json.dump(w,open(R+'/jutland-world-diagnostic.json','w'),indent=2)
