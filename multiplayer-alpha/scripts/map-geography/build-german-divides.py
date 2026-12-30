"""Reproduce two same-owner 1780 gameplay-sector dividers from official German catchment geometry.

Only shared original drainage edges of distinct source catchments are used. The game-sector
boundary is a deliberate natural approximation, not a historical cadastral or sovereign border.
"""
import collections,heapq,json,math,re,hashlib,sys,subprocess
from osgeo import ogr
from pathlib import Path
if len(sys.argv)!=4:raise SystemExit('usage: build-german-divides.py exact-prior-multiplayer-alpha catchments.zip output-dir')
base,archive,out=map(lambda x:Path(x).resolve(),sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert hashlib.sha256(archive.read_bytes()).hexdigest()=='3c956af93531eec8041857c9afdd9c824b9bd963d2ec81955ffc9843d0e4d0d3'
w=json.load(open(base/'data/world.json'));atlas=json.load(open(base/'data/route-atlas-1780.json'));p=atlas['projection'];project=lambda q:(p['xScale']*q[0]+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+q[1]*math.pi/360))+p['yOffset'])
# ETRS89 coordinates align with WGS84 at this strategic map's precision (sub-meter frame difference).
ds=ogr.Open('/vsizip/'+str(archive)+'/Einzugsgebiete/DRAINAGE_BASIN_DE.shp');l=ds.GetLayer(0);assert l.GetFeatureCount()==313
edges=collections.defaultdict(set);info={}
for f in l:
 if f['RESTRICTED'] or not f['GEBKZ_500']:continue
 g=f.GetGeometryRef();id=f.GetFID();info[id]={'code':f['GEBKZ_500'],'name':f['NAME_500'],'major':f['GEBKZ_2500'],'majorName':f['NAME_2500']}
 for i in range(g.GetGeometryCount() if g.GetGeometryName()=='MULTIPOLYGON' else 1):
  pg=g.GetGeometryRef(i) if g.GetGeometryName()=='MULTIPOLYGON' else g
  for j in range(pg.GetGeometryCount()):
   v=[tuple(q[:2])for q in pg.GetGeometryRef(j).GetPoints()]
   for a,b in zip(v,v[1:]):
    if a!=b:edges[tuple(sorted([a,b]))].add(id)
source=[(project(a),project(b),sorted(ids))for (a,b),ids in edges.items() if len(ids)==2 and len({info[i]['code']for i in ids})==2];assert len(source)==129007
def line(ps):
 g=ogr.Geometry(ogr.wkbLineString)
 for x,y in ps:g.AddPoint_2D(x,y)
 return g
def cross(a,b,c,d):
 x,y=a;u,v=b;m,n=c;s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den;l=((m-x)*dy-(n-y)*dx)/den
 if 1e-8<k<1-1e-8 and -1e-8<l<1+1e-8:return k,l,(x+k*dx,y+k*dy)
def distseg(q,a,b):
 dx=b[0]-a[0];dy=b[1]-a[1];t=max(0,min(1,((q[0]-a[0])*dx+(q[1]-a[1])*dy)/(dx*dx+dy*dy)));return math.dist(q,(a[0]+dx*t,a[1]+dy*t))
def near(a,b,c,d,margin=12):return max(a[0],b[0])+margin>=min(c[0],d[0])and min(a[0],b[0])-margin<=max(c[0],d[0])and max(a[1],b[1])+margin>=min(c[1],d[1])and min(a[1],b[1])-margin<=max(c[1],d[1])
def add(g,a,b,ids,A,B):
 if a==b:return
 length=math.dist(a,b);cost=length*(1+.045*(distseg(a,A,B)+distseg(b,A,B)))
 g[a].append((b,cost,ids));g[b].append((a,cost,ids))
spec=[
 (['halle','magdeburg'],(574.85,565.69),(641.18,527.29),(616.9454283174475,541.3199646104329),(631.4400331356609,532.9286963303275),[183,220,227,240,297,301],509,80,None,'Harz and Saale/Bode eastern foothill drainage; between actual named catchments, modeled internal Prussian sector only.'),
 (['magdeburg','munster'],(571.1,468.56),(574.85,565.69),(573.5265779632967,531.4116046866701),(574.0125053995647,543.9977731892573),[153,157,161,163],383,87,52.25,'Central Weser–Leine–Werra–Fulda uplands. Northern lowerland and Mittelland Canal corridor excluded.')]
plans=[]
for ids,A,B,S,T,fids,rawCount,verts,maxLat,note in spec:
 g=collections.defaultdict(list);hits={}
 for a,b,meta in source:
  if not near(A,B,a,b,11)or max(distseg(a,A,B),distseg(b,A,B))>11:continue
  if maxLat is not None and min(a[1],b[1])<project((9.65,maxLat))[1]:continue
  h=cross(A,B,a,b)
  if h:
   t,u,pt=h;hits[pt]=t;add(g,a,pt,meta,A,B);add(g,pt,b,meta,A,B)
  else:add(g,a,b,meta,A,B)
 s=min(hits,key=lambda q:math.dist(S,q));v=min(hits,key=lambda q:math.dist(T,q));assert math.dist(s,S)<1e-7 and math.dist(v,T)<1e-7
 dist={s:0};back={};pq=[(0,s)]
 while pq:
  cost,q=heapq.heappop(pq)
  if cost!=dist[q]:continue
  if q==v:break
  for t,delta,meta in g[q]:
   if cost+delta<dist.get(t,float('inf')):
    dist[t]=cost+delta;back[t]=(q,meta);heapq.heappush(pq,(cost+delta,t))
 route=[v];seen=set();k=v
 while k!=s:q,meta=back[k];route.append(q);seen.update(meta);k=q
 route.reverse();assert len(route)==rawCount and sorted(seen)==fids
 arc=[tuple(q[:2])for q in line(route).Simplify(.04).GetPoints()];assert len(arc)==verts
 if math.dist(A,arc[0])>math.dist(A,arc[-1]):arc.reverse()
 plans.append({'ids':ids,'oldEdge':[A,B],'sourceFids':fids,'sourceCatchments':[{'fid':i,**info[i]}for i in fids],'rawVertices':rawCount,'arc':[[round(x,8),round(y,8)]for x,y in arc],'sourceLength':line(route).Length(),'oldSpan':math.dist(s,v),'approximation':note})
# Insert exact shared reversed arcs; every untouched ring and point stays the same.
rings=lambda s:[[(float(x),float(y))for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
def path(ps):
 def fmt(q):return ','.join(str(round(x,8)).rstrip('0').rstrip('.') if '.' in str(round(x,8)) else str(round(x,8)) for x in q)
 return 'M'+' L'.join(fmt(q)for q in ps)+'Z'
def poly(ps):
 r=ogr.Geometry(ogr.wkbLinearRing)
 for x,y in ps:r.AddPoint_2D(x,y)
 r.CloseRings();g=ogr.Geometry(ogr.wkbPolygon);g.AddGeometry(r);return g
def polygons(g):
 if g.GetGeometryName()=='POLYGON':return [g.Clone()]
 if g.GetGeometryName() in ('MULTIPOLYGON','GEOMETRYCOLLECTION'):return [p for i in range(g.GetGeometryCount())for p in polygons(g.GetGeometryRef(i))]
 return []
def union(rs,requireValid=False):
 g=ogr.Geometry(ogr.wkbMultiPolygon)
 for rr in rs:
  p=poly(rr)
  if requireValid:assert p.IsValid()
  for q in polygons(p if p.IsValid()else p.MakeValid()):g.AddGeometry(q)
 return g.UnionCascaded()
def lines(g):
 if g.GetGeometryName()=='LINESTRING':return [g.Clone()]
 if g.GetGeometryName() in ('MULTILINESTRING','GEOMETRYCOLLECTION'):return [q for i in range(g.GetGeometryCount())for q in lines(g.GetGeometryRef(i))]
 return []
def length(g):return sum(q.Length()for q in lines(g))
by={r['id']:r for r in w['regions']};old={id:union(rings(by[id]['path']),True) for id in ['halle','magdeburg','munster']}
for r in w['regions']:
 changes=[a for a in plans if r['id']in a['ids']]
 if not changes:continue
 new=[];counts=[0]*len(changes)
 for rr in rings(r['path']):
  if rr[0]==rr[-1]:rr=rr[:-1]
  pts=[]
  for a,b in zip(rr,rr[1:]+rr[:1]):
   pts.append(a)
   for i,c in enumerate(changes):
    A,B=map(tuple,c['oldEdge'])
    if a==A and b==B:pts+=list(map(tuple,c['arc']));counts[i]+=1
    elif a==B and b==A:pts+=list(map(tuple,c['arc'][::-1]));counts[i]+=1
  new.append(pts)
 assert counts==[1]*len(changes)
 r['path']=' '.join(path(rr)for rr in new)
new={id:union(rings(by[id]['path']),True) for id in old}
prior=old['halle'].Union(old['magdeburg']).Union(old['munster']);after=new['halle'].Union(new['magdeburg']).Union(new['munster'])
delta=prior.SymDifference(after).Area();assert delta<1e-5
overlap=max(new[i].Intersection(new[j]).Area()for i in new for j in new if i!=j);assert overlap<1e-5
contact=0
for r in w['regions']:
 if r['id']in old:continue
 g=union(rings(r['path']))
 if max(g.GetEnvelope()[0],prior.GetEnvelope()[0])>min(g.GetEnvelope()[1],prior.GetEnvelope()[1]) or max(g.GetEnvelope()[2],prior.GetEnvelope()[2])>min(g.GetEnvelope()[3],prior.GetEnvelope()[3]):continue
 for id in old:
  assert new[id].Intersection(g).Area()-old[id].Intersection(g).Area()<1e-5
  d=length(old[id].Boundary().Intersection(g.Boundary()).SymDifference(new[id].Boundary().Intersection(g.Boundary())))
  contact=max(contact,d)
assert contact<1e-5
atlas['sources']['bfgDrainageDivides2003']={'title':'Hydrologischer Atlas von Deutschland / BfG (2003), Einzugsgebietsgrenzen-DE', 'attribution':'Hydrologischer Atlas von Deutschland/BfG, 2003 (retrieved 2026-12-30 UTC); game-sector adaptation by Century of Empires.','license':'CC BY 4.0','licenseUrl':'https://creativecommons.org/licenses/by/4.0/','catalogUrl':'https://data.gov.de/suche/daten/einzugsgebietsgrenzen-de02baa','dataUrl':'https://geoportal.bafg.de/download/opendata/einzugsgebietsgrenzen/einzugsgebiete/Einzugsgebiete.zip','archiveSha256':'3c956af93531eec8041857c9afdd9c824b9bd963d2ec81955ffc9843d0e4d0d3','naturalContext':['https://www.fgg-weser.de/die-weser-und-ihr-ezg/topographie-und-geologie','https://lau.sachsen-anhalt.de/fachthemen/naturschutz/schutzgebiete-nach-landesrecht/landschaftsschutzgebiet-lsg/lsg32/harz'],'adaptation':'Two same-owner strategic internal sectors align to shared source topographic catchment edges; approximate physical geography, not surveyed 1780 historical political or cadastral lines. No existing sovereign exterior, route, city or economic changes.'}
metrics={'plans':plans,'oldAreas':{k:v.Area()for k,v in old.items()},'newAreas':{k:v.Area()for k,v in new.items()},'areaDelta':{k:new[k].Area()-v.Area()for k,v in old.items()},'combinedUnionDifference':delta,'combinedOverlap':overlap,'maxUnchangedThirdContactDifference':contact}
for name,obj in [('german-divides-world.json',w),('german-divides-atlas.json',atlas),('german-divides-proof.json',metrics)]:
 f=out/name;json.dump(obj,open(f,'w'),indent=2,ensure_ascii=False)
 subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(f)],check=True)
print('area delta',metrics['areaDelta'],'combined union',delta,'overlap',overlap,'third contacts',contact)
