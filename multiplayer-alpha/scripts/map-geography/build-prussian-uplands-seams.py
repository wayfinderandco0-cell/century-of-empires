"""Replay source-grounded central German catchment game sectors. Requires GDAL/NumPy.
Usage: build-prussian-uplands-seams.py prior-alpha catchments.zip output-dir
Use after prior #241 map generation. No live deployment.
"""
from osgeo import ogr
import collections,math,hashlib,json,re,heapq,numpy as np
from pathlib import Path
import sys,subprocess
base,z,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True);archiveHash=hashlib.sha256(z.read_bytes()).hexdigest();assert hashlib.sha256(z.read_bytes()).hexdigest()=='3c956af93531eec8041857c9afdd9c824b9bd963d2ec81955ffc9843d0e4d0d3'
ds=ogr.Open('/vsizip/'+str(z.resolve())+'/Einzugsgebiete/DRAINAGE_BASIN_DE.shp');l=ds.GetLayer(0);edges=collections.defaultdict(set);info={}
for f in l:
 if f['RESTRICTED'] or not f['GEBKZ_500']:continue
 g=f.GetGeometryRef();id=f.GetFID();info[id]=[f['GEBKZ_500'],f['NAME_500']]
 for pg in ([g.GetGeometryRef(i)for i in range(g.GetGeometryCount())]if g.GetGeometryName()=='MULTIPOLYGON' else [g]):
  for j in range(pg.GetGeometryCount()):
   v=[tuple(q[:2])for q in pg.GetGeometryRef(j).GetPoints()]
   for a,b in zip(v,v[1:]):
    if a!=b:edges[tuple(sorted([a,b]))].add(id)
proj=lambda q:(334.7152226720648+24.79352226720648*q[0],1376.8951281067657-793.4130605061828*math.log(math.tan(math.pi/4+q[1]*math.pi/360)))
src=[(proj(a),proj(b),sorted(ids))for (a,b),ids in edges.items()if len(ids)==2 and len({info[i][0] for i in ids})==2];assert len(src)==129007
p=np.asarray([a for a,b,m in src]);q=np.asarray([b for a,b,m in src]);w=json.load(open(base/'data/world.json'));oldW=(base/'data/world.json').read_bytes();oldPaths={r['id']:r['path']for r in w['regions']}
def cross(a,b):return a[...,0]*b[...,1]-a[...,1]*b[...,0]
spec=[
(['potsdam','halle'],(641.18,527.29),(663.03,555.87),(650.0521297119209,538.8948268726178),(660.0197894994938,551.9326171119236),[183,300,306,311]),
(['magdeburg','halle'],(574.85,565.69),(616.94542832,541.31996461),(609.2330726933911,545.7848290159865),(616.9454283192288,541.3199646104466),[221,227,297,308])]
meta=[]
for ids,A,B,S,T,fids in spec:
 a,b=np.asarray(A),np.asarray(B);d=b-a;norm=math.dist(A,B);dv=q-p
 def distance(v):
  x=v-a;tt=np.clip((x@d)/(d@d),0,1);return np.linalg.norm(x-tt[:,None]*d,axis=1)
 distp,distq=distance(p),distance(q);sel=(distp<10)&(distq<10)
 den=cross(dv,d);r=a-p;valid=np.abs(den)>1e-12
 t=np.divide(cross(r,d),den,out=np.full_like(den,np.nan),where=valid);u=np.divide(cross(r,dv),den,out=np.full_like(den,np.nan),where=valid)
 hits=np.where(sel&(t>0)&(t<1)&(u>0)&(u<1))[0];g=collections.defaultdict(list);hit={}
 def add(x,y,m,pen):
  c=math.dist(x,y)*(1+.04*pen);g[x].append((y,c,m));g[y].append((x,c,m))
 for ix in np.where(sel)[0]:
  x,y,m=src[ix]
  if not set(m).issubset(fids):continue
  if ix in hits:
   z=tuple(p[ix]+t[ix]*dv[ix]);hit[z]=u[ix];add(x,z,m,distp[ix]);add(z,y,m,distq[ix])
  else:add(x,y,m,distp[ix]+distq[ix])
 start=min(hit,key=lambda x:math.dist(x,S));end=min(hit,key=lambda x:math.dist(x,T));assert math.dist(start,S)<1e-7 and math.dist(end,T)<1e-7
 dd={start:0};prev={};pq=[(0,start)]
 while pq:
  c,x=heapq.heappop(pq)
  if c!=dd[x]:continue
  if x==end:break
  for y,k,m in g[x]:
   nd=c+k
   if nd<dd.get(y,1e99):dd[y]=nd;prev[y]=(x,m);heapq.heappush(pq,(nd,y))
 route=[end];used=set();k=end
 while k!=start:k,m=prev[k];route.append(k);used.update(m)
 route.reverse();assert sorted(used)==fids
 line=ogr.Geometry(ogr.wkbLineString)
 for x,y in route:line.AddPoint_2D(x,y)
 simp=line.Simplify(.04);arc=[tuple(q[:2])for q in simp.GetPoints()]
 assert simp.IsSimple()
 print(ids,'raw',len(route),'simplified',len(arc),'length',line.Length(),'simplified length',simp.Length(),'joins',arc[0],arc[-1],flush=True)
 # Quantify source-line simplification deviation: all source vertices to simplified path, all simplified chords to original sampled path.
 maxDev=max(ogr.CreateGeometryFromWkt('POINT(%s %s)'%p).Distance(simp) for p in route)
 maxBack=0
 for pp,qq in zip(arc,arc[1:]):
  n=max(1,math.ceil(math.dist(pp,qq)/.01))
  for k in range(n+1):
   t=k/n;x=pp[0]+(qq[0]-pp[0])*t;y=pp[1]+(qq[1]-pp[1])*t
   maxBack=max(maxBack,ogr.CreateGeometryFromWkt('POINT(%s %s)'%(x,y)).Distance(line))
 print('deviation',maxDev,maxBack,flush=True)
 fmt=lambda q:f'{q[0]:.8f},{q[1]:.8f}'
 if math.dist(arc[-1],B)<1e-7:arc[-1]=B
 pts=[fmt(q)for q in arc]
 def replace(path,dir):
  ms=list(re.finditer(r'(-?[\d.]+),(-?[\d.]+)',path))
  for m,n in zip(ms,ms[1:]):
   if path[m.end():n.start()]!=' L':continue
   x,y=tuple(map(float,m.groups())),tuple(map(float,n.groups()))
   if (x,y)==(A,B):
    inserts=pts[:-1] if arc[-1]==B else pts
    return path[:m.end()]+' L'+' L'.join(inserts)+path[m.end():],1
   if (x,y)==(B,A):
    inserts=pts[-2::-1] if arc[-1]==B else pts[::-1]
    return path[:m.end()]+' L'+' L'.join(inserts)+path[m.end():],-1
  raise ValueError('edge missing')
 dirs=[]
 for r in w['regions']:
  if r['id'] in ids:r['path'],di=replace(r['path'],0);dirs.append(di)
 assert sorted(dirs)==[-1,1]
 meta.append(dict(ids=ids,oldEdge=[A,B],fids=fids,sourceCatchments=[{'fid':i,'code':info[i][0],'name':info[i][1]}for i in fids],rawVertices=len(route),arc=pts,box=[min(x[0]for x in arc),min(x[1]for x in arc),max(x[0]for x in arc),max(x[1]for x in arc)],maxVertexDeviation=maxDev,maxBackSampleDeviation=maxBack,sourceLength=line.Length(),simplifiedLength=simp.Length(),span=math.dist(start,end)))
def canonical(v):
 return subprocess.check_output(['node','-e',"process.stdout.write(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')),null,2)+'\\n')"],input=json.dumps(v).encode())
def blob(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
newW=canonical(w)
ids=list(dict.fromkeys(i for m in meta for i in m['ids']));newPaths={r['id']:r['path']for r in w['regions']}
proof={'source':{'title':'Hydrologischer Atlas von Deutschland / BfG (2003), Einzugsgebietsgrenzen-DE','license':'CC BY 4.0','licenseUrl':'https://creativecommons.org/licenses/by/4.0/','attribution':'Hydrologischer Atlas von Deutschland/BfG, 2003 (retrieved 2026-12-30 UTC); modified by Century of Empires for internal strategic gameplay sectors.','catalogUrl':'https://data.gov.de/suche/daten/einzugsgebietsgrenzen-de02baa','archiveUrl':'https://geoportal.bafg.de/download/opendata/einzugsgebietsgrenzen/einzugsgebiete/Einzugsgebiete.zip','archiveSha256':archiveHash,'scope':'Same-owner natural strategic gameplay dividers in central German Elbe-Mulde and Harz uplands. Contemporary terrain-catchment proxy, not surveyed 1780 administrative or cadastral boundaries; named source catchments only, no canal-named catchments. Held longer Magdeburg-Halle candidate because it moved existing Halle-Strasbourg road into third sector. Narrowed at exact source crossing with old seam after excluding third-road conflict. OGR simplification tolerance .04 map units; raw→simplified vertex distance and sampled reverse distance measured in each feature. No external ownership, road/sea lane, town, yield or gameplay changes.'},'features':meta,'blob':{'world':{'old':blob(oldW),'new':blob(newW)}},'oldPaths':{i:oldPaths[i]for i in ids},'newRegionHash':{i:hashlib.sha256(newPaths[i].encode()).hexdigest()for i in ids}}
(out/'world.json').write_bytes(newW);(out/'prussian-uplands-seams-1780-source.json').write_bytes(canonical(proof))
print(proof['blob'])
