import os
from osgeo import ogr
import json,copy,math,re
R=os.environ['MAP_SCRATCH'];P=os.environ['MAP_BASE']+'/data';w=json.load(open(P+'/world.json'));old=copy.deepcopy(w);a=json.load(open(R+'/britain-source.json'));src=a['source'];oldring=a['old']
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
def hit(idx,frac):return next(h for h in a['hits']if h['oldIndex']==idx and abs(h['oldFrac']-frac)<1e-6)
def arc(u,v):
 assert u['newIndex']>v['newIndex']
 pts=[u['point']]+[src[i]for i in range(u['newIndex'],v['newIndex'],-1)]+[v['point']]
 return [tuple(q[:2])for q in line(pts).Simplify(.035).GetPoints()]
S=hit(506,.538634119);T=hit(18,.39698984);U=hit(338,.132075999);V=hit(354,.153105124)
a1=arc(S,T);a2=arc(U,V)
# preserve Scotland and Bristol source-backed portions exactly at intersection joins; no source-splicing bridge.
n=a1+oldring[19:339]+a2+oldring[355:507]
o=poly(oldring);new=poly(n)
print('valid',new.IsValid(),'arc vertices',len(a1),len(a2),'area',new.Area(),o.Area());assert new.IsValid()
gained=new.Difference(o);lost=o.Difference(new)
regs={r['id']:union(rings(r['path']))for r in w['regions']};owners={r['id']:r['owner']for r in w['regions']}
lostcells=[(i,owners[i],g.Area())for i,g in [(id,lost.Intersection(g))for id,g in regs.items()]if g.Area()>1e-7]
print('gained',gained.Area(),'lost',lost.Area(),'lost cells',lostcells)
classified=[];shared=[];unmodeled=[]
for idx,c in enumerate(geom(gained)):
 touch=[]
 for id,p in regs.items():
  b,cbox=p.GetEnvelope(),c.GetEnvelope()
  if b[0]>cbox[1]+.01 or b[1]<cbox[0]-.01 or b[2]>cbox[3]+.01 or b[3]<cbox[2]-.01:continue
  v=c.Intersection(p.Buffer(.006)).Area()
  if v>1e-7:touch.append((id,owners[id],v))
 r=(idx,c.Area(),touch,c.GetEnvelope())
 if len(touch)==1:classified.append(r)
 elif len(touch)>1:shared.append(r)
 else:unmodeled.append(r)
print('unique',len(classified),sum(v[1]for v in classified),'shared',len(shared),sum(v[1]for v in shared),'unmodeled',len(unmodeled),sum(v[1]for v in unmodeled))
for x in shared+unmodeled:
 if x[1]>.1:print(x)
for r in w['regions']:
 if r['owner']=='GB':
  p=ogr.Geometry(ogr.wkbPoint);p.AddPoint_2D(r['x'],r['y'])
  if o.Contains(p)!=new.Contains(p):print('anchor changed dry state',r['id'],r['x'],r['y'],o.Contains(p),new.Contains(p))
# keep exact original path ring strips rather than regenerate old coordinate text.
parts=re.findall(r'M[^M]+',w['landPath']);b=parts[161];tokens=re.findall(r'[ML]\s*-?[\d.]+,-?[\d.]+',b)
assert len(tokens)==511
orig=lambda i,j: ' '.join('L'+re.sub('^[ML]\\s*','',x) for x in tokens[i:j])
p='M%.6f,%.6f'%a1[0]+' '+ ' '.join('L%.6f,%.6f'%q for q in a1[1:])+' '+orig(19,339)+' '+' '.join('L%.6f,%.6f'%q for q in a2)+' '+orig(355,507)+'Z '
w['landPath']=w['landPath'].replace(b,p,1)
assert poly(rings(w['landPath'])[161]).IsValid()
json.dump(w,open(R+'/britain-coast-diagnostic.json','w'),indent=2);json.dump({'arcs':[S,T,U,V],'vertices':[len(a1),len(a2)],'gained':gained.Area(),'lost':lost.Area(),'lostCells':lostcells,'unique':classified,'shared':shared,'unmodeled':unmodeled},open(R+'/britain-coast-metrics.json','w'),indent=2)
