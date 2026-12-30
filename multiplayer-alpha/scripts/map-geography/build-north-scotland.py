"""Rebuild the reviewed northeast/north Scottish mainland coastline from pinned public data.
Scope: the 1780 historical mainland, same existing strategic regions; no new territory,
harbor, route or exact historical cadastral claim. West Scotland source arc retained.
"""
from osgeo import ogr
from pathlib import Path
import hashlib,json,math,re,sys,subprocess
if len(sys.argv)!=4:raise SystemExit('usage: build-north-scotland.py exact-prior-alpha source-land.zip output-dir')
base,source,out=map(lambda v:Path(v).resolve(),sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert hashlib.sha256(source.read_bytes()).hexdigest()=='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc'
w=json.load(open(base/'data/world.json'));atlas=json.load(open(base/'data/route-atlas-1780.json'));proj=atlas['projection']
project=lambda lon,lat:(proj['xScale']*lon+proj['xOffset'],proj['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+proj['yOffset'])
rings=lambda s:[[(float(x),float(y))for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
parts=re.findall(r'M[^M]+',w['landPath']);oldring=parts[161];old=rings(oldring)[0]
if old[-1]==old[0]:old.pop()
ds=ogr.Open('/vsizip/'+str(source));feature=ds.GetLayer(0).GetFeature(0)
src=[project(*p[:2])for p in feature.GetGeometryRef().GetGeometryRef(24).GetGeometryRef(0).GetPoints()]
def cross(a,b,c,d):
 x,y=a;u,v=b;m,n=c;s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den;l=((m-x)*dy-(n-y)*dx)/den
 if -1e-7<=k<=1+1e-7 and -1e-7<=l<=1+1e-7:return k,l,(x+k*dx,y+k*dy)
def join(i,j):
 k,l,p=cross(old[i],old[i+1],src[j],src[j+1]);return {'oldIndex':i,'oldFrac':k,'sourceIndex':j,'sourceFrac':l,'point':p}
S=join(929,27);T=join(962,3227)
assert abs(S['oldFrac'])<1e-7 and 0<T['oldFrac']<.01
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
pts=[S['point']]+src[S['sourceIndex']::-1]+src[-2:T['sourceIndex']:-1]+[T['point']]
arc=[tuple(q[:2])for q in line(pts).Simplify(.065).GetPoints()]
assert len(pts)==508 and len(arc)==349
oldgeom=poly(old);newgeom=poly(old[:929]+arc+old[963:]);assert newgeom.IsValid()
gained=newgeom.Difference(oldgeom);lost=oldgeom.Difference(newgeom)
regs={r['id']:union(rings(r['path']))for r in w['regions']};owners={r['id']:r['owner']for r in w['regions']}
lostcells=[(id,owners[id],g.GetArea())for id,g in [(i,lost.Intersection(g))for i,g in regs.items()]if g.GetArea()>1e-7]
assert {id for id,owner,_ in lostcells}=={'glasgow','edinburgh'} and all(owner=='GB' for _,owner,_ in lostcells)
classified=[];shared=[];unmodeled=[]
for idx,c in enumerate(geom(gained)):
 touch=[]
 for id,p in regs.items():
  b,cbox=p.GetEnvelope(),c.GetEnvelope()
  if b[0]>cbox[1]+.01 or b[1]<cbox[0]-.01 or b[2]>cbox[3]+.01 or b[3]<cbox[2]-.01:continue
  v=c.Intersection(p.Buffer(.006)).GetArea()
  if v>1e-7:touch.append((id,owners[id],v))
 r=(idx,c.GetArea(),touch,c.GetEnvelope())
 if len(touch)==1:classified.append(r)
 elif len(touch)>1:shared.append(r)
 else:unmodeled.append(r)
assert len(classified)==25 and len(shared)==2 and sum(x[1]for x in unmodeled)<1e-6
def point(x,y):q=ogr.Geometry(ogr.wkbPoint);q.AddPoint_2D(x,y);return q
newregs={id:regs[id].Difference(lost)for id,owner,area in lostcells}
for i,area,touch,box in classified:
 id=touch[0][0];assert owners[id]=='GB' and id in ['glasgow','edinburgh'];newregs[id]=newregs.get(id,regs[id]).Union(geom(gained)[i])
# These two gained components touch both existing British sectors. Continue only
# the existing boundary line through these tiny newly represented dry portions.
# The persistent dry seam and region owner are preserved exactly.
seams={17:((238.51,392.27),(238.89,396.68)),23:((236.69,370.81),(238.51,392.27))}
split=[]
for i,area,touch,box in shared:
 ids=[q[0]for q in touch];assert set(ids)=={'glasgow','edinburgh'} and {owners[id]for id in ids}=={'GB'}
 q,r=seams[i];dx=r[0]-q[0];dy=r[1]-q[1];L=math.hypot(dx,dy);ux,uy=dx/L,dy/L;nx,ny=-uy,ux;m=((q[0]+r[0])/2,(q[1]+r[1])/2)
 q0,r0=seams[23];ref=((q0[0]+r0[0])/2,(q0[1]+r0[1])/2)
 left=[id for id in ids if regs[id].Contains(point(ref[0]+nx*.02,ref[1]+ny*.02))];assert len(left)==1
 a=left[0];b=next(id for id in ids if id!=a);g=geom(gained)[i];h=poly([(m[0]-1000*ux,m[1]-1000*uy),(m[0]+1000*ux,m[1]+1000*uy),(m[0]+1000*ux+1000*nx,m[1]+1000*uy+1000*ny),(m[0]-1000*ux+1000*nx,m[1]-1000*uy+1000*ny)])
 g1=g.Intersection(h);g2=g.Difference(h);assert g1.GetArea()>0 and g2.GetArea()>0 and abs(g1.GetArea()+g2.GetArea()-area)<1e-4
 newregs[a]=newregs.get(a,regs[a]).Union(g1);newregs[b]=newregs.get(b,regs[b]).Union(g2)
 split.append({'component':i,'existingSeam':seams[i],'areas':{a:round(g1.GetArea(),6),b:round(g2.GetArea(),6)}})
for id,g in newregs.items():
 p=regs[id].Intersection(oldgeom).Intersection(newgeom);delta=g.Intersection(oldgeom).Intersection(newgeom).SymDifference(p).GetArea();assert delta<1e-6
def path(rr):return 'M'+' L'.join(f'{x:.6f},{y:.6f}'for x,y in rr)+'Z'
def to_path(g):return ' '.join(path([tuple(v[:2])for v in p.GetGeometryRef(i).GetPoints()])for p in geom(g)if not p.IsEmpty()for i in range(p.GetGeometryCount()))
tokens=re.findall(r'[ML]\s*-?[\d.]+,-?[\d.]+',oldring)
orig=lambda i,j:' '.join(('M' if k==0 else 'L')+re.sub(r'^[ML]\s*','',x)for k,x in enumerate(tokens[i:j],start=i))
newring=orig(0,929)+' '+' '.join('L%.6f,%.6f'%q for q in arc)+' '+orig(963,len(tokens))+'Z'+(' 'if oldring.endswith(' ')else '')
oldPaths={r['id']:r['path']for r in w['regions']if r['id']in newregs}
w['landPath']=w['landPath'].replace(oldring,newring,1)
for r in w['regions']:
 if r['id']in newregs:r['path']=to_path(newregs[r['id']].SetPrecision(.000001))
for r in w['regions']:
 if r['id'] in newregs:
  p=point(r['x'],r['y']);assert regs[r['id']].Contains(p) and newregs[r['id']].Contains(p)
assert poly(rings(w['landPath'])[161]).IsValid()
sha=lambda s:hashlib.sha256(s.encode()).hexdigest()
proof={'base':'da499a15e65932f13c0844516e5a23a56d36539c','source':{'title':'Natural Earth 1:10m land polygons','url':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip','sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'license':'Public domain','feature':0,'part':24,'periodReference':'https://www.loc.gov/item/2012593525/','periodMap':'Emanuel Bowen (1752), A new and accurate map of Scotland or North Britain; regional historical geography evidence, not the modern coordinates source.','scope':'Generalized source-backed natural northeast/north mainland coast including the Moray Firth, old west source arc retained. No new harbors or artificial canals, new islands or territory count. Not a surveyed 1780 shoreline.'},'ringIndex':161,'joins':[S,T],'oldArcIndex':[929,962],'sourceVertices':len(pts),'renderVertices':len(arc),'arc':[[round(x,6),round(y,6)]for x,y in arc],'oldRing':oldring,'newRingHash':sha(newring),'oldPaths':oldPaths,'newRegionHash':{r['id']:sha(r['path'])for r in w['regions']if r['id'] in newregs},'gainedDryArea':round(gained.GetArea(),6),'lostFalseDryArea':round(lost.GetArea(),6),'sameCrownGainSplits':split,'probeGained':{'x':250.117666,'y':394.310004,'region':'edinburgh'},'probeLost':{'x':241.468817,'y':386.176322},'unchanged':{f:hashlib.sha256((base/f).read_bytes()).hexdigest()for f in ['data/route-atlas-1780.json','data/terrain-land-routes-1780.json','data/land-travel-geography-1780.json','public/index.html','server.js']}}
def dump(name,obj):
 f=out/name;f.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
 subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(f)],check=True)
 return f
f=dump('world.json',w)
gitblob=lambda b:hashlib.sha1(('blob %d\0'%len(b)).encode()+b).hexdigest()
proof['blob']={'world':{'old':gitblob((base/'data/world.json').read_bytes()),'new':gitblob(f.read_bytes())}}
dump('north-scotland-geography-1780-source.json',proof)
print('exact source arc',len(pts),'rendered',len(arc),'gained',proof['gainedDryArea'],'lost',proof['lostFalseDryArea'],'blobs',proof['blob'])
