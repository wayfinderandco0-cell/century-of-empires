"""Reproducible candidate: independent topographic divide derivation from CC0 NOAA ETOPO 2022.
Native 60-second cells, priority flood, D8, three independent stream link thresholds.
Not a historically surveyed political or subterranean drainage boundary.
"""
import numpy as np,hashlib,re,heapq,math,collections,json,struct
from scipy.ndimage import maximum_filter,minimum_filter
from osgeo import ogr
from pathlib import Path
import sys,subprocess
# Usage: build-iberian-upland-seams.py prior-alpha etopo-subset.dods output-dir
base,archive,outputDir=map(Path,sys.argv[1:]);outputDir.mkdir(parents=True,exist_ok=True)
s=archive.read_bytes();assert hashlib.sha256(s).hexdigest()=='494f5ed497928a8db9b68a3bd7cb6324056c6c4327bfcb4f8836071200ae53ec';raw=s.split(b'Data:\n',1)[1];assert struct.unpack_from('>2I',raw)==(374400,374400)
z=np.frombuffer(raw,dtype='>f4',offset=8,count=374400).astype(float).reshape(480,780)
off=8+374400*4;assert struct.unpack_from('>2I',raw,off)==(480,480)
lat=np.frombuffer(raw,dtype='>f8',offset=off+8,count=480);off+=8+480*8
assert struct.unpack_from('>2I',raw,off)==(780,780)
lon=np.frombuffer(raw,dtype='>f8',offset=off+8,count=780)
assert np.allclose(lat,36+(np.arange(480)+.5)/60,rtol=0,atol=1e-10)
assert np.allclose(lon,-9+(np.arange(780)+.5)/60,rtol=0,atol=1e-10)
H,W=z.shape;N=H*W;flat=z.ravel();filled=flat.copy();seen=np.zeros(N,bool);par=np.full(N,-1,np.int32);pq=[];order=[]
for y in range(H):
 for x in (0,W-1):
  k=y*W+x;seen[k]=True;heapq.heappush(pq,(flat[k],k))
for x in range(1,W-1):
 for y in (0,H-1):
  k=y*W+x;seen[k]=True;heapq.heappush(pq,(flat[k],k))
dyx=[(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]
while pq:
 h,k=heapq.heappop(pq);order.append(k);y,x=divmod(k,W)
 for dy,dx in dyx:
  yy,xx=y+dy,x+dx
  if 0<=yy<H and 0<=xx<W:
   j=yy*W+xx
   if not seen[j]:seen[j]=True;filled[j]=max(h,flat[j]);par[j]=k;heapq.heappush(pq,(filled[j],j))
down=par.copy()
for k in range(N):
 y,x=divmod(k,W)
 if y==0 or x==0 or y==H-1 or x==W-1:continue
 best=0.;jj=par[k];lat=36+(y+.5)/60
 for dy,dx in dyx:
  j=(y+dy)*W+x+dx;slope=(filled[k]-filled[j])/math.hypot(dy,dx*math.cos(math.radians(lat)))
  if slope>best:best=slope;jj=j
 down[k]=jj
acc=np.ones(N,np.int32)
for k in reversed(order):
 j=down[k]
 if j>=0:acc[j]+=acc[k]
sets=[]
for threshold in (300,600,1200):
 upbig=np.zeros(N,np.int8)
 for i,j in enumerate(down):
  if j>=0 and acc[i]>=threshold:upbig[j]+=1
 starts=(acc>=threshold)&(upbig!=1);labels=np.full(N,-1,np.int32)
 for k in order:
  if starts[k]:labels[k]=k
  else:
   j=down[k]
   if j>=0:labels[k]=labels[j]
 labels=labels.reshape(H,W);e=set()
 for y in range(H):
  for x in range(1,W):
   a,b=int(labels[y,x-1]),int(labels[y,x])
   if a>=0 and b>=0 and a!=b:e.add((x,y,x,y+1))
 for y in range(1,H):
  for x in range(W):
   a,b=int(labels[y-1,x]),int(labels[y,x])
   if a>=0 and b>=0 and a!=b:e.add((x,y,x+1,y))
 sets.append(e)
proj=lambda ix,iy:(334.7152226720648+24.79352226720648*(-9+ix/60),1376.8951281067657-793.4130605061828*math.log(math.tan(math.pi/4+(36+iy/60)*math.pi/360)))
cross=lambda a,b:a[...,0]*b[...,1]-a[...,1]*b[...,0]
filled=filled.reshape(H,W);relief=maximum_filter(z,size=3)-minimum_filter(z,size=3);stable=[];srcHeights={};sourceCells=[]
for x,y,X,Y in sorted(sets[0]&sets[1]&sets[2]):
 a,b=((y,x-1),(y,x))if x==X else((y-1,x),(y,x))
 if not all(z[p]>250 and relief[p]>18 and filled[p]-z[p]<2 for p in (a,b)):continue
 line=(proj(x,y),proj(X,Y));stable.append(line);sourceCells.append((x,y,X,Y));srcHeights[tuple(sorted(line))]=(min(z[a],z[b]),max(z[a],z[b]),min(relief[a],relief[b]),max(filled[a]-z[a],filled[b]-z[b]))
p=np.asarray([a for a,b in stable]);q=np.asarray([b for a,b in stable]);dv=q-p
w=json.load(open(base/'data/world.json'));oldW=(base/'data/world.json').read_bytes();oldPaths={r['id']:r['path']for r in w['regions']};ed=collections.defaultdict(list)
for rr in w['regions']:
 if rr['owner']!='ES':continue
 for ring in rr['path'].split('M')[1:]:
  pts=[tuple(map(float,m))for m in re.findall(r'(-?[\d.]+),(-?[\d.]+)',ring)]
  for a,b in zip(pts,pts[1:]+pts[:1]):
   if math.dist(a,b)>20:ed[tuple(sorted((a,b)))].append(rr['id'])
meta=[]
for (A,B),ids in ed.items():
 if set(ids) not in ({'madrid','toledo'},{'seville','toledo'}):continue
 a,b=np.asarray(A),np.asarray(B);d=b-a;norm=math.dist(A,B)
 def distance(v):
  x=v-a;tt=np.clip((x@d)/(d@d),0,1);return np.linalg.norm(x-tt[:,None]*d,axis=1)
 distp,distq=distance(p),distance(q);sel=(distp<14)&(distq<14)
 den=cross(dv,d);r=a-p;valid=np.abs(den)>1e-12;t=np.divide(cross(r,d),den,out=np.full_like(den,np.nan),where=valid);u2=np.divide(cross(r,dv),den,out=np.full_like(den,np.nan),where=valid)
 hits=np.where(sel&(t>0)&(t<1)&(u2>0)&(u2<1))[0];g=collections.defaultdict(list);hit={}
 def add(x,y,pen,ix):
  c=math.dist(x,y)*(1+.04*pen);g[x].append((y,c,ix));g[y].append((x,c,ix))
 for ix in np.where(sel)[0]:
  x,y=stable[ix]
  if ix in hits:
   pt=tuple(p[ix]+t[ix]*dv[ix]);hit[pt]=u2[ix];add(x,pt,distp[ix],ix);add(pt,y,distq[ix],ix)
  else:add(x,y,distp[ix]+distq[ix],ix)
 out=[]
 for start,us in hit.items():
  dd={start:0};prev={};pq=[(0,start)]
  while pq:
   c,x=heapq.heappop(pq)
   if c!=dd[x] or c>norm*2.5:continue
   for y,k,ix in g[x]:
    nd=c+k
    if nd<dd.get(y,1e99):dd[y]=nd;prev[y]=(x,ix);heapq.heappush(pq,(nd,y))
  for end,ue in hit.items():
   span=abs(us-ue)*norm
   if ue<=us or span<9 or end not in dd:continue
   route=[end];k=end;ixs=set()
   while k!=start:k,ix=prev[k];route.append(k);ixs.add(ix)
   route.reverse();arc=np.asarray(route);bow=max(distance(arc));length=sum(math.dist(aa,bb)for aa,bb in zip(route,route[1:]));out.append((span,bow,length,len(route),start,end,route,ixs))
 span,bow,length,n,start,end,route,ixs=max(out,key=lambda a:a[0]);line=ogr.Geometry(ogr.wkbLineString)
 for x,y in route:line.AddPoint_2D(x,y)
 simp=line.Simplify(.22);arc=[tuple(x[:2])for x in simp.GetPoints()];assert simp.IsSimple()
 md=max(ogr.CreateGeometryFromWkt('POINT(%s %s)'%p).Distance(simp)for p in route)
 elev=[srcHeights[tuple(sorted(stable[ix]))]for ix in ixs]
 maxBack=0.0
 for pp,qq in zip(arc,arc[1:]):
  nn=max(1,math.ceil(math.dist(pp,qq)/.01))
  for kk in range(nn+1):
   t0=kk/nn;pt=ogr.Geometry(ogr.wkbPoint);pt.AddPoint_2D(pp[0]+(qq[0]-pp[0])*t0,pp[1]+(qq[1]-pp[1])*t0)
   maxBack=max(maxBack,pt.Distance(line))
 assert md<.22 and maxBack<.22 and max(x[3]for x in elev)==0
 assert min(x[0]for x in elev)>630 and min(x[2]for x in elev)>18
 print(ids,'span',span,'source length',length,'simplified',len(arc),simp.Length(),'max dev',md,'elevation min/max',min(x[0]for x in elev),max(x[1]for x in elev),'max fill',max(x[3]for x in elev),'min relief',min(x[2]for x in elev),flush=True)
 pathpts=[f'{x:.8f},{y:.8f}'for x,y in arc]
 for r in w['regions']:
  if r['id'] not in ids:continue
  ms=list(re.finditer(r'(-?[\d.]+),(-?[\d.]+)',r['path']));d0=None
  for mm,nn in zip(ms,ms[1:]):
   if r['path'][mm.end():nn.start()]!=' L':continue
   x,y=tuple(map(float,mm.groups())),tuple(map(float,nn.groups()))
   if (x,y)==(A,B):d0=pathpts;break
   if (x,y)==(B,A):d0=pathpts[::-1];break
  if not d0:raise ValueError('edge missing '+r['id'])
  r['path']=r['path'][:mm.end()]+' L'+' L'.join(d0)+r['path'][mm.end():]
 meta.append(dict(ids=ids,oldEdge=[A,B],rawRoute=route,arc=pathpts,box=[min(x[0]for x in arc),min(x[1]for x in arc),max(x[0]for x in arc),max(x[1]for x in arc)],maxDeviation=md,maxReverseSampleDeviation=maxBack,elevationRange=[min(x[0]for x in elev),max(x[1]for x in elev)],maxFillDepth=max(x[3]for x in elev),minLocalRelief=min(x[2]for x in elev),sourceCells=[sourceCells[ix]for ix in sorted(ixs)],sourceLength=length,simplifiedLength=simp.Length(),span=span))
assert len(meta)==2
def canonical(v):
 return subprocess.check_output(['node','-e',"process.stdout.write(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')),null,2)+'\\n')"],input=json.dumps(v).encode())
def blob(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
assert blob(oldW)=='03fd686027365548552125823767f279feaf4aea'
newW=canonical(w);assert blob(newW)=='4093446438777a30efe6c0346813b4366fbf7707';ids=sorted(set(i for m in meta for i in m['ids']));newPaths={r['id']:r['path']for r in w['regions']}
proof={'source':{'dataset':'NOAA NCEI ETOPO 2022 60 arcsecond surface elevation model','doi':'https://doi.org/10.25921/fd45-gt74','license':'CC0-1.0','url':'https://www.ngdc.noaa.gov/thredds/dodsC/global/ETOPO2022/60s/60s_surface_elev_netcdf/ETOPO_2022_v1_60s_N90W180_surface.nc.dods?z[7560:1:8039][10260:1:11039]','sha256':hashlib.sha256(s).hexdigest(),'retrieved':'2026-12-30 UTC','grid':{'nativeArcSeconds':60,'latIndices':[7560,8039],'lonIndices':[10260,11039],'cells':374400,'latitudeCellKmApprox':1.85,'longitudeCellKmApprox':[1.33,1.50],'note':'Modern coarse elevation model; approximate surface terrain divide, not surveyed 1780 border or actual named watershed. No inference of karst or subterranean drainage.'},'method':'Independent priority flood with open rectangular domain edges; D8 steepest filled-elevation descent with latitude-adjusted horizontal distances, deterministic flood-parent flat drainage; identify channel-link confluences at three thresholds (300, 600, 1200 contributing cells), intersect exact raster cell boundary edges common to all three; omit cells with elevation <=250m, 3x3 relief <=18m, fill increase >=2m; shortest connected common-edge route within 14 map units of existing same-owner straight edge, restricted to robust Madrid-Toledo and Seville-Toledo reaches. Exact original boundary crossings; OGR simplify at .22 map units (< one native cell). No new territory, exterior, route or water barrier. Both selected paths have zero fill depth; the larger scale 600/1200/2400 scan yielded no substantial stable candidate, excluded. Independent physical references corroborate central Spanish upland topography, not an asserted single named watershed.','periodNaturalReferences':['https://www.ign.es/web/resources/docs/IGNCnig/QSM-CNIG-Becas-Temario-E.pdf#page=7','https://info.igme.es/ielig/LIGInfo.aspx?Codigo=CI081','https://www.comunidad.madrid/sites/default/files/platercam_bocm140519.pdf#page=56','https://www.miteco.gob.es/es/parques-nacionales-oapn/red-parques-nacionales/parques-nacionales/guadarrama.html'],'thresholdEdgeCounts':[len(q)for q in sets],'commonEdgeCount':len(sets[0]&sets[1]&sets[2]),'retainedUplandEdges':len(stable)},'features':meta,'blob':{'world':{'old':blob(oldW),'new':blob(newW)}},'oldPaths':{id:oldPaths[id]for id in ids},'newRegionHash':{id:hashlib.sha256(newPaths[id].encode()).hexdigest()for id in ids}}
(outputDir/'world.json').write_bytes(newW);(outputDir/'iberian-upland-seams-1780-source.json').write_bytes(canonical(proof));print(proof['blob'])

