"""Pinned public-domain actual upper Desna geographic sector between existing Smolensk/Kaluga."""
from osgeo import ogr
import sys,pathlib,hashlib,json,re,math,copy,subprocess
base,archive,out=map(lambda s:pathlib.Path(s).resolve(),sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert hashlib.sha256(archive.read_bytes()).hexdigest()=='ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38'
w=json.load(open(base/'data/world.json'));old=copy.deepcopy(w);a=json.load(open(base/'data/route-atlas-1780.json'));p=a['projection'];proj=lambda q:(p['xScale']*q[0]+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+q[1]*math.pi/360))+p['yOffset'])
def parts(g,kind):
 if g.GetGeometryName()==kind:return [g.Clone()]
 if g.GetGeometryName()in ('GEOMETRYCOLLECTION','MULTILINESTRING','MULTIPOINT','MULTIPOLYGON'):return [q for i in range(g.GetGeometryCount())for q in parts(g.GetGeometryRef(i),kind)]
 return []
def ppoly(r):
 g=ogr.Geometry(ogr.wkbMultiPolygon)
 for z in r['path'].split('M'):
  if not z.strip():continue
  ring=ogr.Geometry(ogr.wkbLinearRing)
  for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z):ring.AddPoint_2D(float(x),float(y))
  ring.CloseRings();q=ogr.Geometry(ogr.wkbPolygon);q.AddGeometry(ring)
  for gg in parts(q if q.IsValid()else q.MakeValid(),'POLYGON'):g.AddGeometry(gg)
 return g.UnionCascaded()
regs={r['id']:ppoly(r)for r in w['regions']};u,v=regs['smolensk'],regs['kaluga'];seam=u.Boundary().Intersection(v.Boundary())
d=ogr.Open('/vsizip/'+str(archive));l=d.GetLayer(0);f=l.GetFeature(901);assert f.GetField('name_en')=='Desna' and f.GetField('ne_id')==1159120941
part=parts(f.GetGeometryRef(),'LINESTRING')[0];orig=part.GetPoints();xy=[proj(q)for q in orig];hits=[]
for i,(p0,p1)in enumerate(zip(xy,xy[1:])):
 seg=ogr.Geometry(ogr.wkbLineString);seg.AddPoint_2D(*p0);seg.AddPoint_2D(*p1)
 for q in parts(seg.Intersection(seam),'POINT'):hits.append((i,q.GetPoint_2D()))
assert len(hits)==2;i,st=hits[0];j,en=hits[1];assert(i,j)==(9,106)
arc=[st]+xy[i+1:j+1]+[en];assert len(arc)==99
# Natural upper reach lies east of modern artificial lake built at Desnogorsk (33.29°E).
assert min(q[0]for q in orig[i+1:j+1])>34.04
pp='1172.23,617.46';qq='1182.57,450.82';fmt=lambda q:f'{q[0]:.8f},{q[1]:.8f}'
for r in w['regions']:
 if r['id']=='smolensk':
  key=pp+' L'+qq;assert r['path'].count(key)==1;r['path']=r['path'].replace(key,pp+' L'+' L'.join(fmt(q)for q in arc[::-1])+' L'+qq)
 if r['id']=='kaluga':
  key=qq+' L'+pp;assert r['path'].count(key)==1;r['path']=r['path'].replace(key,qq+' L'+' L'.join(fmt(q)for q in arc)+' L'+pp)
n={r['id']:ppoly(r)for r in w['regions']if r['id']in ['smolensk','kaluga']};ex=u.Union(v);nx=n['smolensk'].Union(n['kaluga']);assert ex.SymDifference(nx).Area()<1e-6 and n['smolensk'].Intersection(n['kaluga']).Area()<1e-6
for r in w['regions']:
 if r['id']not in n:continue
 pt=ogr.Geometry(ogr.wkbPoint);pt.AddPoint_2D(r['x'],r['y']);assert n[r['id']].Contains(pt)
 for id,g in regs.items():
  if id in n:continue
  assert n[r['id']].Intersection(g).Area()-regs[r['id']].Intersection(g).Area()<1e-6
  prior=regs[r['id']].Boundary().Intersection(g.Boundary());post=n[r['id']].Boundary().Intersection(g.Boundary());assert prior.SymDifference(post).Length()<1e-6
g=ogr.Geometry(ogr.wkbLineString)
for q in arc:g.AddPoint_2D(*q)
pts=[[round(x,4),round(y,4)]for x,y,*z in g.Simplify(.12).GetPoints()];assert len(pts)==43
h=a['hydrography'];h['detailRivers']['Desna'].append(pts);f=h['detailRiverSource']['features']['Desna'];f['scope']='Middle/lower Desna before Kyiv confluence and upper works, plus actual inland upper reach east of modern Desnogorsk reservoir';f['parts']+=1;f['vertices']+=len(pts);h['detailRiverSource']['periodReferences'].append('https://imperiia.omeka.fas.harvard.edu/document/3744')
for file,val in [(out/'world.json',w),(out/'atlas.json',a)]:
 json.dump(val,open(file,'w'),indent=2,ensure_ascii=False)
 subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(file)],check=True)
print('exact existing same-owner national union',ex.SymDifference(nx).Area(),'overlap',n['smolensk'].Intersection(n['kaluga']).Area(),'area delta',n['smolensk'].Area()-u.Area(),n['kaluga'].Area()-v.Area(),'source arc 99→overlay 43')
