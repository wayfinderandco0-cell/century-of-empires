import os
from osgeo import ogr
import json,math,re,copy,collections
R=os.environ['MAP_SCRATCH'];P=os.environ['MAP_BASE']+'/data';w=json.load(open(P+'/world.json'));old=copy.deepcopy(w)
rows=json.load(open(R+'/france-watershed-verified.json'));major=json.load(open(R+'/france-divide-candidates.json'))
ids=[0,1,3,6,8,9,11,12];print('selected local catchments',ids)
selected=[rows[i]for i in ids]+[major[0]]
groups=collections.defaultdict(list)
for r in selected:groups[tuple(r['ids']),tuple(map(tuple,r['edge']))].append(r)
def poly_path(s):
 m=ogr.Geometry(ogr.wkbMultiPolygon)
 for part in s.split('M'):
  pts=[(float(x),float(y))for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',part)]
  if not pts:continue
  ring=ogr.Geometry(ogr.wkbLinearRing)
  for x,y in pts:ring.AddPoint_2D(x,y)
  ring.CloseRings();p=ogr.Geometry(ogr.wkbPolygon);p.AddGeometry(ring)
  if not p.IsValid():p=p.MakeValid()
  if p.GetGeometryName()=='POLYGON':m.AddGeometry(p)
  elif p.GetGeometryName()=='MULTIPOLYGON':
   for i in range(p.GetGeometryCount()):m.AddGeometry(p.GetGeometryRef(i))
 return m.UnionCascaded()
def rewrite(path,p,q,arc):
 tokens=list(re.finditer(r'([ML])\s*(-?[\d.]+),(-?[\d.]+)',path));xy=[(float(t.group(2)),float(t.group(3)))for t in tokens]
 for i in range(len(xy)-1):
  if (xy[i],xy[i+1]) in [(p,q),(q,p)]:
   assert tokens[i+1].group(1)=='L'
   pts=arc if xy[i]==p else arc[::-1];s=''.join(' L%.8f,%.8f'%tuple(v)for v in pts);return path[:tokens[i].end()]+s+path[tokens[i].end():]
 for rm in re.finditer(r'M[^M]+',path):
  tt=list(re.finditer(r'([ML])\s*(-?[\d.]+),(-?[\d.]+)',rm.group()));xy=[(float(t.group(2)),float(t.group(3)))for t in tt]
  if len(xy)>1 and (xy[-1],xy[0]) in [(p,q),(q,p)]:
   pts=arc if xy[-1]==p else arc[::-1];s=''.join(' L%.8f,%.8f'%tuple(v)for v in pts);idx=rm.start()+tt[-1].end();return path[:idx]+s+path[idx:]
 raise ValueError('edge not found',p,q)
reg={r['id']:r for r in w['regions']};changes=[]
for (ids,(p,q)),arcs in groups.items():
 L=math.dist(p,q);f=lambda v:((v[0]-p[0])*(q[0]-p[0])+(v[1]-p[1])*(q[1]-p[1]))/(L*L)
 arcs.sort(key=lambda r:min(f(r['arc'][0]),f(r['arc'][-1])));ordered=[]
 for r in arcs:
  arc=r['arc'];arc=arc if f(arc[0])<f(arc[-1])else arc[::-1]
  if ordered:assert f(ordered[-1])<f(arc[0])+1e-9
  ordered+=arc
 a,b=map(reg.get,ids);assert a['owner']==b['owner']=='FR';ap,bp=poly_path(a['path']),poly_path(b['path'])
 newa=rewrite(a['path'],p,q,ordered);newb=rewrite(b['path'],p,q,ordered);an,bn=poly_path(newa),poly_path(newb)
 oldUnion=ap.Union(bp);newUnion=an.Union(bn);delta=oldUnion.SymDifference(newUnion).Area();oldOverlap=ap.Intersection(bp).Area();newOverlap=an.Intersection(bn).Area();shift=ap.SymDifference(an).Area()
 print(ids,'arc source span',sum(r['span']for r in arcs),'of',L,'area shifted',shift,'delta',delta,'overlap',oldOverlap,newOverlap)
 if delta>1e-5 or newOverlap>oldOverlap+1e-6 or shift<.01:print('REJECT',ids);continue
 a['path']=newa;b['path']=newb;changes.append({'ids':ids,'edge':[p,q],'arcs':arcs,'newArc':ordered,'areaShift':shift,'oldUnionDelta':delta,'oldOverlap':oldOverlap,'newOverlap':newOverlap})
# Also one actual historic Don river partial source safe, same old geometry and unchanged routes verified previously.
don=json.load(open(R+'/don-first-safe-candidate.json'));donPrev=json.load(open(P+'/world.json'))
for id in ['tula','ryazan']:
 a=reg[id];o=next(r for r in donPrev['regions']if r['id']==id);b=next(r for r in don['regions']if r['id']==id);assert a['path']==o['path'];a['path']=b['path']
json.dump(w,open(R+'/france-don-candidate.json','w'),indent=2);json.dump(changes,open(R+'/france-don-changes.json','w'),indent=2)
