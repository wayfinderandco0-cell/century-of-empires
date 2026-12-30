"""Replay six conservative natural French strategic-sector divides from pinned BD TOPAGE source.
Only exact shared original topographic-catchment edges, no political or cadastral claims.
"""
import collections,heapq,json,math,re,hashlib,sys,subprocess,unicodedata
from pathlib import Path
from osgeo import ogr,osr
if len(sys.argv)!=4:raise SystemExit('usage: build-french-network-divides.py exact-prior-multiplayer-alpha france-watersheds.zip output-dir')
base,archive,out=map(lambda x:Path(x).resolve(),sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert hashlib.sha256(archive.read_bytes()).hexdigest()=='e2f89b84f22cc0dd9b3d90863c36345f76eb24bdbf42b6715c749aedc2148d33'
w=json.load(open(base/'data/world.json'));atlas=json.load(open(base/'data/route-atlas-1780.json'));p=atlas['projection']
project=lambda q:(p['xScale']*q[0]+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+q[1]*math.pi/360))+p['yOffset'])
inv=lambda q:((q[0]-p['xOffset'])/p['xScale'],(2*math.atan(math.exp((q[1]-p['yOffset'])/p['yScale']))-math.pi/2)*180/math.pi)
ds=ogr.Open('/vsizip/'+str(archive));l=ds.GetLayer(0);assert l.GetFeatureCount()==6190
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
 if ids==['nantes','rouen']:return 47.55<y<48.95
 if ids==['orleans','toulouse']:return x>1.85 and y>46.1
 if ids==['lyon','toulouse']:return (y>44.98 or (y<44.62 and x>3.19)) and math.hypot(x-3.02,y-44.95)>.18 and math.hypot(x-2.84,y-44.83)>.17
 if ids==['bordeaux','toulouse']:return 43.5<y<44.7 and not (43.88<y<44.3 and .4<x<1.1)
 if ids==['dijon','lille']:return 49.03<y<49.40
 if ids==['lyon','orleans']:return y>46.36 and math.hypot(x-2.57,y-46.24)>.15
 return False
# Chosen exact crossings on old same-owner seams, source original vertex count and FIDs.
# No bridge, invented art curves or arbitrary segments: only actual shared natural drainage edges.
spec=[(['bordeaux', 'toulouse'], (335.44, 713.47), (366.43, 648.72), (339.3989712237401, 705.1981901665966), (349.67947675053995, 683.7182697774296), [2078, 2202, 2210, 2976, 3458, 4380, 4457, 4482, 4502, 4523, 4538, 4552, 4579, 4606, 4608, 4611, 4642, 4686, 4688, 4701, 4753, 4755, 4824, 4857, 4885, 4914, 4937, 4946, 5004, 5019, 5048, 5072, 5152], 905, 119), (['dijon', 'lille'], (435.55, 595.98), (456.13, 581.52), (438.5363855248662, 593.8816941355897), (445.5725820478061, 588.9378942462937), [50, 55, 2503, 2549, 2575, 2600, 2609, 2626], 191, 41), (['lyon', 'orleans'], (398.55, 655.6), (414.4, 640.16), (404.3691251897143, 649.9314010770228), (413.1279736237718, 641.3991222239092), [586, 766, 1559, 3472, 3619, 3631, 3660, 3661, 3695, 3723, 3738, 3745, 3747, 3763, 3775, 3797], 734, 65), (['lyon', 'toulouse'], (406.51796851, 671.56232103), (419.69, 697.95), (414.16236584727653, 686.8764282736942), (419.1629603388078, 696.8941755135072), [1038, 1470, 1665, 2110, 4122, 4488, 4547, 4597, 4631, 4633, 4640, 4675, 4693, 4694, 4744, 4759, 4805], 412, 74), (['nantes', 'rouen'], (313.55, 588.0), (347.98, 636.9), (320.76971393045454, 598.253964891061), (339.6430967661035, 625.0593212855783), [115, 126, 142, 149, 159, 169, 195, 197, 199, 206, 228, 229, 262, 312, 318, 325, 340, 343, 391, 407, 413, 831, 1023, 1485, 1492, 1583, 1666, 1697, 1705, 2062, 2273, 2333, 2673, 2689, 2713, 2716, 2751, 2772, 2794, 2827, 2858, 3332], 2703, 239), (['orleans', 'toulouse'], (366.43, 648.72), (398.55, 655.6), (384.2016777024916, 652.5266358217043), (397.0801999377053, 655.2851735856605), [784, 785, 786, 800, 819, 820, 821, 826, 828, 836, 1804, 1948, 3834, 3835], 922, 85)]
notes={
 'bordeaux:toulouse':'Gascony natural inland watershed; excluded Garonne canal corridor and northern lowland uncertainty.',
 'dijon:lille':'Southern Champagne/Argonne drainage upland; northern Ardennes canal corridor excluded.',
 'lyon:orleans':'Cher/Allier northern Massif Central foothills; southern mining and reservoir uncertainty excluded.',
 'lyon:toulouse':'Southern Massif Central/Margeride natural foothill divide; exclude Truyere modern Grandval/Sarrans reservoir area and altered channels.',
 'nantes:rouen':'Inland Normandy–Mayenne/Sarthe watershed ridges; Caen and tidal/lowland modern works excluded.',
 'orleans:toulouse':'Creuse–Cher inland Massif Central foothills; keep east of Eguzon reservoir and omit named pond/canal features.'}
plans=[]
for ids,A,B,S,T,fids,rawCount,verts in spec:
 bbox=[fromLL.TransformPoint(*inv((x,y)))[:2]for x in [min(A[0],B[0])-12,max(A[0],B[0])+12]for y in [min(A[1],B[1])-12,max(A[1],B[1])+12]]
 l.SetSpatialFilterRect(min(q[0]for q in bbox)-4000,min(q[1]for q in bbox)-4000,max(q[0]for q in bbox)+4000,max(q[1]for q in bbox)+4000);l.ResetReading()
 edges=collections.defaultdict(set);info={}
 for f in l:
  n=f['TopoOH']or '';id=f.GetFID()
  if not n or re.search(r'canal|fossé|rigole|retenue|écluse|dérivation|artificiel|barrage|étang|lac de|réservoir',n,re.I):continue
  norm=unicodedata.normalize('NFD',n).encode('ascii','ignore').decode()
  if re.search(r'canal|retenue|ecluse|etang|etand|barrage|reservoir|fosse|derivation|lac\b|mine|bief',norm,re.I):continue
  info[id]={'name':n,'code':f['CdOH'],'basin':f['CdBH']}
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
atlas['sources']['bdTopageNaturalNetworkDivides2026']={'title':'IGN/OFB/SANDRE BD TOPAGE 2026, topographic catchment network', 'attribution':'Source: IGN / OFB / SANDRE, BD TOPAGE 2026 topographic catchments (retrieved 2026-12-30 UTC), adapted by Century of Empires.','license':'Licence Ouverte/Open Licence 2.0','licenseUrl':'https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf','catalogUrl':'https://www.data.gouv.fr/datasets/bassins-versant-topographiques-metropole-2026-bd-topage-r','dataUrl':'https://services.sandre.eaufrance.fr/telechargement/geo/ETH/BDTopage/2026/BassinVersantTopographique/BassinVersantTopographique_FXX-shp.zip','archiveSha256':'e2f89b84f22cc0dd9b3d90863c36345f76eb24bdbf42b6715c749aedc2148d33','naturalContext':['https://www.gesteau.fr/sage/mayenne','https://www.orne.fr/sites/default/files/2024-04/diagnostic_vulnerabilite_orne.pdf#page=31','https://www.eptb-vienne.fr/wp-content/uploads/2024/02/Synthese_EI_SAGE_CREUSE_VF.pdf#page=4','https://www.gesteau.fr/sage/alagnon'],'adaptation':'Six same-owner strategic internal boundary sections follow shared original source topographic drainage edges, excluding named artificial/altered features and known major modern engineering zones. Not surveyed 1780 cadastral/political lines. No existing sovereign exterior, routes, settlements or economic changes.'}
metrics={'plans':plans,'oldAreas':{k:v.Area()for k,v in old.items()},'newAreas':{k:v.Area()for k,v in new.items()},'areaDelta':{k:new[k].Area()-v.Area()for k,v in old.items()},'combinedUnionDifference':delta,'combinedOverlap':overlap,'priorOverlap':priorOverlap,'addedOverlap':growth,'maxUnchangedThirdContactDifference':contact,'maxUnselectedPairContactDifference':unchangedPairContact}
for name,obj in [('french-network-world.json',w),('french-network-atlas.json',atlas),('french-network-proof.json',metrics)]:
 f=out/name;json.dump(obj,open(f,'w'),indent=2,ensure_ascii=False);subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(f)],check=True)
print('area delta',metrics['areaDelta'],'union',delta,'overlap',overlap,'third contact',contact)

