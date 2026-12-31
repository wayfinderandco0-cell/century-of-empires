import subprocess,zipfile,io,struct,math,re,json,hashlib
from pathlib import Path
import sys
# usage: generate-vaga-luga-seams.py prior-alpha Europe-rivers.zip output-dir
base,zpath,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert hashlib.sha256(zpath.read_bytes()).hexdigest()=='c730ccb4cbe21c1f03d006de4032a0dc69ade342de941d10aa1facab59019dbf'
z=zipfile.ZipFile(zpath);s=z.read('ne_10m_rivers_europe.shp');pos=100
w=json.load(open(base/'data/world.json'));atlas=json.load(open(base/'data/route-atlas-1780.json'));p=atlas['projection'];oldWorld= (base/'data/world.json').read_bytes();oldAtlas=(base/'data/route-atlas-1780.json').read_bytes()
plans={379:('Vaga',['moscow','ryazan'],['1291.01,461.66','1469.51,116.36'],71,168),575:('Luga',['st_petersburg','novgorod'],['1070.86,370.08','1208.26,285.25'],56,69)}
old={r['id']:r['path']for r in w['regions']};meta=[]
def cross(a,b,c,d):
 x,y=a;u,v=b;m,n=c;s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den;l=((m-x)*dy-(n-y)*dx)/den
 if 0<=k<=1 and 0<=l<=1:return k,l,(x+k*dx,y+k*dy)
def proj(lon,lat):return p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+p['yOffset']
def replace(path,a,b,arc):
 a,b=[tuple(map(float,t.split(',')))for t in [a,b]]
 matches=list(re.finditer(r'(-?[\d.]+),(-?[\d.]+)',path))
 for m,n in zip(matches,matches[1:]):
  if path[m.end():n.start()]!=' L':continue
  x,y=tuple(map(float,m.groups())),tuple(map(float,n.groups()))
  if (x,y)==(a,b):return path[:m.end()]+' L'+' L'.join(arc)+path[m.end():],1
  if (x,y)==(b,a):return path[:m.end()]+' L'+' L'.join(arc[::-1])+path[m.end():],-1
 raise ValueError('edge missing')
for idx in range(1,1326):
 rec,l=struct.unpack_from('>2i',s,pos);raw=s[pos+8:pos+8+l*2];pos+=8+l*2
 if rec not in plans:continue
 name,ids,edge,i,j=plans[rec];a,b=[tuple(map(float,t.split(',')))for t in edge]
 nparts,nv=struct.unpack_from('<2i',raw,36);inds=list(struct.unpack_from('<'+'i'*nparts,raw,44))+[nv];xy=[proj(x,y) for x,y in struct.iter_unpack('<2d',raw[44+4*nparts:44+4*nparts+nv*16])][inds[0]:inds[1]]
 h0=cross(a,b,xy[i],xy[i+1]);h1=cross(a,b,xy[j],xy[j+1]);assert h0 and h1
 arc=[h0[2],*xy[i+1:j+1],h1[2]]
 if h0[0]>h1[0]:arc.reverse()
 fmt=lambda q:f'{q[0]:.8f},{q[1]:.8f}'
 pathpts=[fmt(x)for x in arc];dirs=[]
 for region in w['regions']:
  if region['id'] not in ids:continue
  region['path'],d=replace(region['path'],*edge,pathpts);dirs.append(d)
 assert sorted(dirs)==[-1,1]
 print(name,rec,'intersections',h0,h1,'arc vertices',len(arc),'span',math.dist(arc[0],arc[-1]),'length',sum(math.dist(x,y)for x,y in zip(arc,arc[1:])),flush=True)
 meta.append(dict(name=name,ids=ids,record=rec,edge=edge,arc=pathpts,box=[min(x[0]for x in arc),min(x[1]for x in arc),max(x[0]for x in arc),max(x[1]for x in arc)]))
# Optional display-only river arcs exactly match the new mirrored source seams.
for m in meta:
 assert m['name'] not in atlas['hydrography']['extraInlandDetail']['rivers']
 atlas['hydrography']['extraInlandDetail']['rivers'][m['name']]=[[list(map(float,s.split(',')))for s in m['arc']]]
def canonical(v):
 return subprocess.check_output(['node','-e',"process.stdout.write(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')),null,2)+'\\n')"],input=json.dumps(v).encode())
def blob(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
newWorld=canonical(w);newAtlas=canonical(atlas)
regions={r['id']:r['path']for r in w['regions']}
ids=[i for m in meta for i in m['ids']]
proof={'source':{'url':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_rivers_europe.zip','sha256':hashlib.sha256(zpath.read_bytes()).hexdigest(),'license':'Public domain (Natural Earth Europe supplement, CCM-derived; attribution optional)','licensePage':'https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/','terms':'https://www.naturalearthdata.com/about/terms-of-use/','periodReferences':['https://www.hakluyt.com/downloadable_files/Journal/Pskov%20chronicle.pdf#page=15','https://imperiia.omeka.fas.harvard.edu/document/3944','https://new.reglib.ru/upload/iblock/775/775f7d1669e779229db33bcf09185190.pdf#page=99'],'scope':'Natural strategic same-owner gameplay seams, not actual 1780 administrative borders. Vaga in north-eastern game sectors named Moscow and Ryazan, Luga in St Petersburg and Novgorod game sectors. Generalized natural centerline approximates historical river; excludes ocean mouths and known artificial lake/canal geometry. Optional display-only matching arcs, no new gameplay water barrier.'},'features':meta,'blob':{'world':{'old':blob(oldWorld),'new':blob(newWorld)},'atlas':{'old':blob(oldAtlas),'new':blob(newAtlas)}},'oldPaths':{i:old[i]for i in ids},'newRegionHash':{i:hashlib.sha256(regions[i].encode()).hexdigest()for i in ids}}
# Source Luga feature NE ID verified directly in DBF below rather than guessed.
db=z.read('ne_10m_rivers_europe.dbf')
nn,hh,ss=struct.unpack_from('<IHH',db,4);fields={};offset=1
for n in range(32,hh-1,32):
 f=db[n:n+32];fields[f[:11].split(b'\0')[0].decode()]=(offset,f[16]);offset+=f[16]
for m in proof['features']:
 row=db[hh+(m['record']-1)*ss:hh+m['record']*ss]
 def field(k):o,n=fields[k];return row[o:o+n].strip().rstrip(b'\0').decode()
 assert field('featurecla')=='River' and field('name')==m['name'];m['neId']=int(field('ne_id'));m['part']=0;m['crossingSegments']=list(plans[m['record']][3:])
(out/'world.json').write_bytes(newWorld);(out/'route-atlas-1780.json').write_bytes(newAtlas);(out/'vaga-luga-gameplay-seams-1780-source.json').write_bytes(canonical(proof))
print(proof['blob'])
