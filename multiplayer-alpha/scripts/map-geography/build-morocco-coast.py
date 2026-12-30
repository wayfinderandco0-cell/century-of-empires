from osgeo import ogr
import os,json,re,math,copy
R=os.environ['MAP_SCRATCH'];P=os.environ['MAP_BASE']+'/data';w=json.load(open(P+'/world.json'));old=copy.deepcopy(w);a=json.load(open(R+'/morocco-coast-source.json'));p=json.load(open(P+'/route-atlas-1780.json'))['projection'];proj=lambda lon,lat:(p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+p['yOffset'])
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
def get(idx,frac):return next(h for h in a['hits']if h['oldIndex']==idx and abs(h['oldFrac']-frac)<1e-7)
def arc(u,v):
 pts=[u['point']]+[proj(*a['coords'][i][:2])for i in range(u['newIndex'],v['newIndex'],-1)]+[v['point']]
 return [tuple(q[:2])for q in line(pts).Simplify(.035).GetPoints()]
# Each arc selected from exact crossing pairs; preserve source-safe region boundaries only.
def getj(idx,frac):return min((h for h in a['hits']if h['oldIndex']==idx),key=lambda h:abs(h['oldFrac']-frac))
choices=[('tangier-north',221,.00132,223,.18141),('tangier',223,.18141,224,.04597),('atlantic-morocco',224,.04597,230,.15145)]
import sys
if len(sys.argv)>1:choices=[q for q in choices if q[0] in sys.argv[1:]]
ranges=[(getj(i,f),getj(j,g))for _,i,f,j,g in choices]
main=re.findall(r'M[^M]+',w['landPath'])[155];tokens=list(re.finditer(r'[ML]\s*-?[\d.]+,-?[\d.]+',main));plan=[];parts=[];cursor=0
for u,v in ranges:
 pts=arc(u,v);i0=u['oldIndex']+u['oldFrac'];i1=v['oldIndex']+v['oldFrac'];plan.append({'start':u,'end':v,'vertices':len(pts)});print('arc',u['oldIndex'],v['oldIndex'],len(pts))
 stop=math.ceil(i0-1e-5)
 parts.extend(t.group()for t in tokens[cursor:stop]);parts.extend('L%.6f,%.6f'%q for q in pts)
 cursor=math.floor(i1+1e-5)+1
parts.extend(t.group()for t in tokens[cursor:]);main=' '.join(parts)+'Z '
print('candidate valid',poly(rings(main)[0]).IsValid());assert poly(rings(main)[0]).IsValid()
oldmain=re.findall(r'M[^M]+',w['landPath'])[155];w['landPath']=w['landPath'].replace(oldmain,main,1)
clip=poly([(75,830),(240,830),(240,925),(75,925)]);oldland=union(rings(old['landPath'])).Intersection(clip);newland=union(rings(w['landPath'])).Intersection(clip);gained=newland.Difference(oldland);lost=oldland.Difference(newland)
regs={r['id']:union(rings(r['path']))for r in old['regions']};owner={r['id']:r['owner']for r in old['regions']};losscells=[(id,owner[id],lost.Intersection(q).Area())for id,q in regs.items()if lost.Intersection(q).Area()>1e-7]
print('loss',lost.Area(),'gain',gained.Area(),'lost cells',losscells)
unique=[];shared=[];unmodeled=[]
for i,g in enumerate(geom(gained)):
 if g.Area()<1e-8:continue
 touch=[]
 for id,q in regs.items():
  b,c=q.GetEnvelope(),g.GetEnvelope()
  if b[0]>c[1]+.01 or b[1]<c[0]-.01 or b[2]>c[3]+.01 or b[3]<c[2]-.01:continue
  v=g.Intersection(q.Buffer(.006)).Area()
  if v>1e-7:touch.append((id,owner[id],v))
 r=(i,g.Area(),touch,g.GetEnvelope())
 if len(touch)==1:unique.append(r)
 elif len(touch)>1:shared.append(r)
 else:unmodeled.append(r)
print('unique',len(unique),sum(x[1]for x in unique),'shared',len(shared),sum(x[1]for x in shared),'unmodeled',len(unmodeled),sum(x[1]for x in unmodeled))
for r in shared+unmodeled:
 if r[1]>.05:print(r)
json.dump(w,open(R+'/morocco-diagnostic-world.json','w'),indent=2);json.dump({'plan':plan,'gain':gained.Area(),'loss':lost.Area(),'lostCells':losscells,'unique':unique,'shared':shared,'unmodeled':unmodeled},open(R+'/morocco-metrics.json','w'),indent=2)
