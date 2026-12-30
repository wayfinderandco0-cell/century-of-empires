"""Replay source-backed natural southern Baltic coastline; campaign ownership and legal route graph retained."""
from osgeo import ogr
from pathlib import Path
import hashlib,json,math,re,sys,subprocess
if len(sys.argv)!=4:raise SystemExit('usage: build-prussian-baltic-coast.py exact-prior-alpha source-land.zip output-dir')
base,source,out=map(lambda v:Path(v).resolve(),sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert hashlib.sha256(source.read_bytes()).hexdigest()=='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc'
w=json.load(open(base/'data/world.json'));atlas=json.load(open(base/'data/route-atlas-1780.json'));proj=atlas['projection']
project=lambda lon,lat:(proj['xScale']*lon+proj['xOffset'],proj['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+proj['yOffset'])
rings=lambda s:[[(float(x),float(y))for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
parts=re.findall(r'M[^M]+',w['landPath']);oldring=parts[0];old=rings(oldring)[0]
if old[-1]==old[0]:old.pop()
ds=ogr.Open('/vsizip/'+str(source));feature=ds.GetLayer(0).GetFeature(0)
src=[project(*p[:2])for p in feature.GetGeometryRef().GetGeometryRef(4).GetGeometryRef(0).GetPoints()]
def cross(a,b,c,d):
 x,y=a;u,v=b;m,n=c;s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den;l=((m-x)*dy-(n-y)*dx)/den
 if -1e-7<=k<=1+1e-7 and -1e-7<=l<=1+1e-7:return k,l,(x+k*dx,y+k*dy)
def join(i,j):
 k,l,p=cross(old[i],old[i+1],src[j],src[j+1]);return {'oldIndex':i,'oldFrac':k,'sourceIndex':j,'sourceFrac':l,'point':p}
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

arcs=[];new=old[:]
for name,i,j,k,l,raw,render in [('Curonian lagoon',15726,26359,15727,26218,143,86),('Pomeranian shore',15731,26109,15733,26049,62,49)]:
 S,T=join(i,j),join(k,l);pts=[S['point']]+src[j:l:-1]+[T['point']]
 arc=[tuple(q[:2])for q in line(pts).Simplify(.075).GetPoints()]
 assert len(pts)==raw and len(arc)==render
 arcs.append({'name':name,'joins':[S,T],'sourceVertices':raw,'renderVertices':render,'arc':[[round(x,6),round(y,6)]for x,y in arc],'unrounded':arc})
for a in arcs[::-1]:
 S,T=a['joins'];new=new[:S['oldIndex']+1]+a['unrounded']+new[T['oldIndex']+1:]
oldgeom,newgeom=poly(old),poly(new);assert oldgeom.IsValid() and newgeom.IsValid()
gained=newgeom.Difference(oldgeom);lost=oldgeom.Difference(newgeom)
regs={r['id']:union(rings(r['path']))for r in w['regions']};owners={r['id']:r['owner']for r in w['regions']}
newregs={id:p.Difference(lost)for id,p in regs.items()if lost.Intersection(p).GetArea()>1e-7}
assert set(newregs)=={'stettin','koenigsberg'} and all(owners[id]=='PR' for id in newregs)
for c in geom(gained):
 if c.GetArea()<1e-8:continue
 touch=[id for id,p in regs.items() if c.Intersection(p.Buffer(.006)).GetArea()>1e-7]
 assert len(touch)==1 and touch[0] in newregs,(touch,c.GetArea())
 newregs[touch[0]]=newregs[touch[0]].Union(c)
for id,g in newregs.items():
 delta=regs[id].Intersection(oldgeom).Intersection(newgeom).SymDifference(g.Intersection(oldgeom).Intersection(newgeom)).GetArea()
 assert delta<1e-6
def path(rr):return 'M'+' L'.join(f'{x:.6f},{y:.6f}'for x,y in rr)+'Z'
def to_path(g):return ' '.join(path([tuple(v[:2])for v in p.GetGeometryRef(i).GetPoints()])for p in geom(g)if not p.IsEmpty()for i in range(p.GetGeometryCount()))
tokens=re.findall(r'[ML]\s*-?[\d.]+,-?[\d.]+',oldring)
for a in arcs[::-1]:
 S,T=a['joins'];a['oldArc']=' '.join(tokens[S['oldIndex']+1:T['oldIndex']+1]);a['renderArc']=' '.join('L%.6f,%.6f'%tuple(p) for p in a['unrounded']);tokens=tokens[:S['oldIndex']+1]+['L%.6f,%.6f'%tuple(p) for p in a.pop('unrounded')]+tokens[T['oldIndex']+1:]
newring=' '.join(tokens)+'Z'+(' 'if oldring.endswith(' ')else '')
oldPaths={r['id']:r['path']for r in w['regions']if r['id']in newregs}
w['landPath']=w['landPath'].replace(oldring,newring,1)
for r in w['regions']:
 if r['id']in newregs:
  p=ogr.Geometry(ogr.wkbPoint);p.AddPoint_2D(r['x'],r['y'])
  assert regs[r['id']].Contains(p) and newregs[r['id']].Contains(p)
  r['path']=to_path(newregs[r['id']].SetPrecision(.000001))
assert poly(rings(w['landPath'])[0]).IsValid()
sha=lambda s:hashlib.sha256(s.encode()).hexdigest()
terrain=json.load(open(base/'data/terrain-land-routes-1780.json'))
from copy import deepcopy
key='koenigsberg:stettin';road=terrain['records'][key];priorRoad=deepcopy(road)
for q in road['waypoints']:
 x=q['x']
 if 732<x<743:q['y']=round(q['y']+2*min(1,(x-732)/3,(743-x)/3),3)
pts=[{'x':843.22,'y':468.09}]+road['waypoints']+[{'x':695.45,'y':498.3}]
road['length']=round(sum(math.hypot(a['x']-b['x'],a['y']-b['y'])for a,b in zip(pts,pts[1:])),2)
assert road['length']==159.36 and priorRoad['length']==159.15
proof={'base':'b124ef2d9411cdf2cf72e9bd61d5c6892ca065f9','source':{'title':'Natural Earth 1:10m land polygons','url':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip','sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'license':'Public domain','feature':0,'part':4,'periodReferences':['https://www.rmg.co.uk/collections/objects/rmgc-object-544001','https://www.rmg.co.uk/collections/objects/rmgc-object-555966','https://whc.unesco.org/en/list/994/'],'scope':'Generalized natural southern Baltic Pomeranian shore (east of Oder and west of Danzig) and historic Curonian lagoon/spit (south of modern Klaipeda harbor); approximate physical detail, not surveyed 1780 shoreline. No modern canal, harbor expansion, new sovereignty, port, region, route or economic change.'},'ringIndex':0,'arcs':arcs,'oldRingHash':sha(oldring),'newRingHash':sha(newring),'oldPaths':oldPaths,'newRegionHash':{r['id']:sha(r['path'])for r in w['regions']if r['id']in newregs},'gainedDryArea':round(gained.GetArea(),6),'lostFalseDryArea':round(lost.GetArea(),6),'roadKey':key,'oldRoad':priorRoad,'newRoadHash':sha(json.dumps(road,separators=(',',':'))),'probeGained':{'x':855.813957,'y':452.806459,'region':'koenigsberg'},'probeLost':{'x':728.546775,'y':478.128916},'unchanged':{f:hashlib.sha256((base/f).read_bytes()).hexdigest()for f in ['data/route-atlas-1780.json','data/land-travel-geography-1780.json','public/index.html','server.js']}}
def dump(name,obj):
 f=out/name;f.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
 subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(f)],check=True)
 return f

f=dump('world.json',w);g=dump('terrain-land-routes-1780.json',terrain)
gitblob=lambda b:hashlib.sha1(('blob %d\0'%len(b)).encode()+b).hexdigest()
proof['blob']={k:{'old':gitblob((base/'data'/n).read_bytes()),'new':gitblob(v.read_bytes())}for k,n,v in [('world','world.json',f),('terrain','terrain-land-routes-1780.json',g)]}
# Match JS canonical in proof for precise archive verification.
proof['newRoadHash']=subprocess.check_output(['node','-e',"const fs=require('fs'),c=require('crypto');let r=JSON.parse(fs.readFileSync(process.argv[1])).records['koenigsberg:stettin'];console.log(c.createHash('sha256').update(JSON.stringify(r)).digest('hex'))",str(g)],text=True).strip()
dump('prussian-baltic-coast-1780-source.json',proof)
print('source/render vertices',sum(a['sourceVertices']for a in arcs),sum(a['renderVertices']for a in arcs),'area',proof['gainedDryArea'],proof['lostFalseDryArea'],'blobs',proof['blob'])
