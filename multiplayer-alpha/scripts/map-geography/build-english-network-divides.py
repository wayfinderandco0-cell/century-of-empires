"""Replay two conservative natural English strategic-sector divides from pinned Environment Agency WFD source.
Only exact shared original topographic-catchment edges, no political or cadastral claims.
"""
import collections,heapq,json,math,re,hashlib,sys,subprocess,unicodedata
from pathlib import Path
from osgeo import ogr,osr
if len(sys.argv)!=4:raise SystemExit('usage: build-english-network-divides.py exact-prior-multiplayer-alpha uk-wfd-cycle1.zip output-dir')
base,archive,out=map(lambda x:Path(x).resolve(),sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert hashlib.sha256(archive.read_bytes()).hexdigest()=='b83f2ea01747068f1d1c661e024ede248add6751f0fbe7f50ccfd3b37bbbe05c'
w=json.load(open(base/'data/world.json'));atlas=json.load(open(base/'data/route-atlas-1780.json'));p=atlas['projection']
project=lambda q:(p['xScale']*q[0]+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+q[1]*math.pi/360))+p['yOffset'])
inv=lambda q:((q[0]-p['xOffset'])/p['xScale'],(2*math.atan(math.exp((q[1]-p['yOffset'])/p['yScale']))-math.pi/2)*180/math.pi)
ds=ogr.Open('/vsizip/'+str(archive));l=ds.GetLayer(0);assert l.GetFeatureCount()==5680
crs=l.GetSpatialRef();crs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER);dst=osr.SpatialReference();dst.ImportFromEPSG(4326);dst.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER);toLL=osr.CoordinateTransformation(crs,dst);fromLL=osr.CoordinateTransformation(dst,crs)
def polys(g):
 if g.GetGeometryName()=='POLYGON':return [g]
 if g.GetGeometryName() in ('MULTIPOLYGON','GEOMETRYCOLLECTION'):return [p for i in range(g.GetGeometryCount())for p in polys(g.GetGeometryRef(i))]
 return []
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
def allowed(ids,q):
 x,y=inv(q)
 if ids==['london','norwich']:return 51.84<y<52.2 and math.hypot(x-.88,y-51.81)>.12
 if ids==['manchester','oxford']:return y<52.64 and math.hypot(x+.66,y-52.66)>.18 and x>-1.4
 return False
spec=[(['london', 'norwich'], (336.074956, 510.834073), (354.739033, 536.875619), (347.82746689153834, 527.2320739832523), (352.31172729456614, 533.4888566551963), [829, 2347, 2351, 2352, 2370, 2372, 2376, 2415, 2431, 2448, 2544, 2563, 2564, 2566, 2714, 2747], 771, 60), (['manchester', 'oxford'], (300.74, 525.08), (325.48, 496.05), (302.27299985260254, 523.2811727679447), (307.08919035748994, 517.629838477044), [3648, 3649, 3993, 3997, 3998, 3999, 4090, 4297, 4427, 4429, 4434, 4818, 4870, 5018], 772, 58)]
notes={'london:norwich':'South Suffolk–North Essex clayland rural Stour–Colne divide inland of tidal zones and modern Abberton Reservoir.', 'manchester:oxford':'Rural Warwickshire/Leicestershire Avon–Welland–upper Soar terrain; excludes Rutland Water, Fens and urban industrial modified areas.'}
plans=[]
for ids,A,B,S,T,fids,rawCount,verts in spec:
 bbox=[fromLL.TransformPoint(*inv((x,y)))[:2]for x in [min(A[0],B[0])-12,max(A[0],B[0])+12]for y in [min(A[1],B[1])-12,max(A[1],B[1])+12]]
 l.SetSpatialFilterRect(min(q[0]for q in bbox)-4000,min(q[1]for q in bbox)-4000,max(q[0]for q in bbox)+4000,max(q[1]for q in bbox)+4000);l.ResetReading()
 edges=collections.defaultdict(set);info={}
 for f in l:
  n=f['wb_name']or f['name']or '';id=f.GetFID()
  if not n or f['wb_cat']!='River' or re.search(r'canal|drain|reservoir|navigation|artificial|pumping|cut\b|ditch|dyke|dike|sluice|sewer|water transfer|mill leat|leat\b|estuary',n,re.I):continue
  info[id]={'name':n,'code':f['wb_id'],'basin':f['rbd_name']}
  for pg in polys(f.GetGeometryRef()):
   for j in range(pg.GetGeometryCount()):
    v=[tuple(q[:2])for q in pg.GetGeometryRef(j).GetPoints()]
    for a,b in zip(v,v[1:]):
     if a!=b:edges[tuple(sorted([a,b]))].add(id)
 shared=[(a,b,sorted(s))for (a,b),s in edges.items()if len(s)==2 and len({info[i]['code']for i in s})==2]
 pts={q for a,b,s in shared for q in [a,b]};projected=toLL.TransformPoints(list(pts));m={q:project((v[0],v[1]))for q,v in zip(pts,projected)}
 g=collections.defaultdict(list);hits={}
 for ar,br,meta in shared:
  a,b=m[ar],m[br]
  if not near(A,B,a,b,11)or not allowed(ids,a)or not allowed(ids,b)or max(distseg(a,A,B),distseg(b,A,B))>11:continue
  h=cross(A,B,a,b)
  if h:
   t,u,pt=h;hits[pt]=t;add(g,a,pt,meta,A,B);add(g,pt,b,meta,A,B)
  else:add(g,a,b,meta,A,B)
 s=min(hits,key=lambda q:math.dist(S,q));v=min(hits,key=lambda q:math.dist(T,q));assert math.dist(s,S)<1e-6 and math.dist(v,T)<1e-6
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
 route.reverse();assert len(route)==rawCount and sorted(seen)==fids,(ids,len(route),sorted(seen))
 arc=[tuple(q[:2])for q in line(route).Simplify(.04).GetPoints()];assert len(arc)==verts
 if math.dist(A,arc[0])>math.dist(A,arc[-1]):arc.reverse()
 plans.append({'ids':ids,'oldEdge':[A,B],'sourceFids':fids,'sourceCatchments':[{'fid':i,**info[i]}for i in fids],'rawVertices':rawCount,'arc':[[round(x,8),round(y,8)]for x,y in arc],'sourceLength':line(route).Length(),'oldSpan':math.dist(s,v),'approximation':notes[':'.join(ids)]})
 l.SetSpatialFilter(None)
# Apply exactly reciprocal shared arcs, preserving unrelated ring vertices.
rings=lambda s:[[(float(x),float(y))for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
def path(ps):
 def fmt(q):return ','.join(f'{x:.8f}'.rstrip('0').rstrip('.')for x in q)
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
by={r['id']:r for r in w['regions']};old={id:union(rings(by[id]['path']),True) for id in sorted({q for a in plans for q in a['ids']})}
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
p0=ogr.Geometry(ogr.wkbMultiPolygon);p1=ogr.Geometry(ogr.wkbMultiPolygon)
for id in old:
 for g in polygons(old[id]):p0.AddGeometry(g)
 for g in polygons(new[id]):p1.AddGeometry(g)
prior=p0.UnionCascaded();after=p1.UnionCascaded()
delta=prior.SymDifference(after).Area();assert delta<1e-5
overlap=max(new[i].Intersection(new[j]).Area()for i in new for j in new if i!=j);priorOverlap=max(old[i].Intersection(old[j]).Area()for i in old for j in old if i!=j);growth=max(new[i].Intersection(new[j]).Area()-old[i].Intersection(old[j]).Area()for i in new for j in new if i!=j);assert overlap<1e-5 and growth<1e-8
planned={tuple(sorted(q['ids']))for q in plans};unchangedPairContact=max(length(new[i].Boundary().Intersection(new[j].Boundary()).SymDifference(old[i].Boundary().Intersection(old[j].Boundary())))for i in new for j in new if i!=j and tuple(sorted([i,j]))not in planned);assert unchangedPairContact<1e-5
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
atlas['sources']['environmentAgencyNaturalDividesCycle1']={'title':'Environment Agency WFD River Waterbody Catchments Cycle 1','attribution':'Contains Environment Agency information © Environment Agency and/or database rights 2017; contains Ordnance Survey data © Crown copyright and database rights 2013; based on digital spatial data licensed from Centre for Ecology & Hydrology, © NERC (CEH). Adapted by Century of Empires.','license':'Open Government Licence','licenseUrl':'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/','catalogUrl':'https://www.data.gov.uk/dataset/15edb3ad-1517-412b-97a2-539d62d6ad34/wfd-river-waterbody-catchments-cycle-1','dataUrl':'https://environment.data.gov.uk/api/file/download?fileDataSetId=6068e229-70ec-4492-9919-dbcac27ea1b4&fileName=WFD_River_Waterbody_Catchments_Cycle_1.shp.zip','archiveSha256':'b83f2ea01747068f1d1c661e024ede248add6751f0fbe7f50ccfd3b37bbbe05c','naturalContext':['https://assets.publishing.service.gov.uk/media/643fec6f8b86bb0013f1b549/6.5b_-_LVIA_pt2_Redacted.pdf#page=12','https://environment.data.gov.uk/catchment-planning/OperationalCatchment/3424','https://www.northwarks.gov.uk/downloads/file/2052/6-14-national-character-area-nca-97#page=6','https://www.northwarks.gov.uk/downloads/file/1179/arwickshire-landscape-guidelines-1993-arden-landscape-character-area#page=5'],'adaptation':'Two same-owner strategic internal boundaries follow genuine shared topographic drainage data away from known modern artificial features; not surveyed 1780 political borders. No existing sovereign exterior, roads, towns or economy changes.'}
metrics={'plans':plans,'oldAreas':{k:v.Area()for k,v in old.items()},'newAreas':{k:v.Area()for k,v in new.items()},'areaDelta':{k:new[k].Area()-v.Area()for k,v in old.items()},'combinedUnionDifference':delta,'combinedOverlap':overlap,'priorOverlap':priorOverlap,'addedOverlap':growth,'maxUnchangedThirdContactDifference':contact,'maxUnselectedPairContactDifference':unchangedPairContact}
for name,obj in [('english-network-world.json',w),('english-network-atlas.json',atlas),('english-network-proof.json',metrics)]:
 f=out/name;json.dump(obj,open(f,'w'),indent=2,ensure_ascii=False);subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(f)],check=True)
print('area delta',metrics['areaDelta'],'union',delta,'overlap',overlap,'third contact',contact)

