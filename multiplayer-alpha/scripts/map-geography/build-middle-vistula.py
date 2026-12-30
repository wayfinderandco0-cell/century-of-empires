"""Pinned public-domain natural Vistula reach strategic-sector partition, not historical cadastral boundary.
Usage: build-middle-vistula.py exact-prior-multiplayer-alpha rivers.zip output-directory
"""
from osgeo import ogr
import json,math,re,sys,hashlib,pathlib,subprocess
B,archive,R=map(lambda p:pathlib.Path(p).resolve(),sys.argv[1:]);assert hashlib.sha256(archive.read_bytes()).hexdigest()=='ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38';R.mkdir(exist_ok=True,parents=True);w=json.load(open(B/'data/world.json'));atlas=json.load(open(B/'data/route-atlas-1780.json'));pr=atlas['projection'];proj=lambda lon,lat:(pr['xScale']*lon+pr['xOffset'],pr['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+pr['yOffset'])
def poly(s):
 p=ogr.Geometry(ogr.wkbPolygon);r=ogr.Geometry(ogr.wkbLinearRing)
 for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',s):r.AddPoint_2D(float(x),float(y))
 r.CloseRings();p.AddGeometry(r);assert p.IsValid();return p

def point(v):return ogr.CreateGeometryFromWkt(f'POINT({v[0]} {v[1]})')
def line(ps):
 g=ogr.Geometry(ogr.wkbLineString)
 for x,y in ps:g.AddPoint_2D(x,y)
 return g

def geom(g,kind='POLYGON'):
 if g.GetGeometryName()==kind:return [g.Clone()]
 if g.GetGeometryName()in('MULTIPOLYGON','MULTILINESTRING','GEOMETRYCOLLECTION'):return [v for i in range(g.GetGeometryCount())for v in geom(g.GetGeometryRef(i),kind)]
 return []

def cross(a,b,c,d):
 x,y=a;u,v=b;m,n=c;s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den;l=((m-x)*dy-(n-y)*dx)/den
 if 0<=k<=1 and 0<=l<=1:return k,l,(x+k*dx,y+k*dy)

def extend(p,q):
 dx,dy=p[0]-q[0],p[1]-q[1];d=math.hypot(dx,dy);return p[0]+.01*dx/d,p[1]+.01*dy/d
reg=[next(r for r in w['regions']if r['id']==x)for x in ['kielce','lublin']];old=[poly(r['path'])for r in reg];union=old[0].Union(old[1]);assert union.GetGeometryName()=='POLYGON';ext=union.Boundary();d=ogr.Open('/vsizip/'+str(archive));f=d.GetLayer(0).GetFeature(958);assert f.GetField('ne_id')==1159112951;source=[proj(x,y)for x,y,*_ in f.GetGeometryRef().GetGeometryRef(1).GetPoints()]
river=next(q for q in geom(line(source).Intersection(union),'LINESTRING')if abs(q.Length()-64.03202281189327)<1e-6);seam=line([(861.6,560.36),(879.72,606.2)]);hit=river.Intersection(seam);assert hit.GetGeometryName()=='POINT';xy=tuple(hit.GetPoint()[:2]);ps=[tuple(v[:2])for v in river.GetPoints()];idx=min(range(len(ps)-1),key=lambda i:line(ps[i:i+2]).Distance(point(xy)));assert idx>=0
# Source part runs south-to-north. Leave old southern sector edge intact, avoid the heavily regulated upper reach.
riverArc=[xy]+ps[idx+1:];assert len(riverArc)==83;raw=[(879.72,606.2)]+riverArc;extended=line([extend(raw[0],raw[1])]+raw+[extend(raw[-1],raw[-2])]);pieces=geom(ext.Union(extended).Polygonize());assert len(pieces)==2
new=[next(q for q in pieces if q.Contains(point((r['x'],r['y']))))for r in reg];assert new[0].Intersection(new[1]).Area()<1e-5;assert new[0].Union(new[1]).SymDifference(union).Area()<1e-6
for r,g in zip(reg,new):r['path']=' '.join('M'+' L'.join(f'{x:.8f},{y:.8f}' for x,y,*_ in g.GetGeometryRef(i).GetPoints())+'Z'for i in range(g.GetGeometryCount()))
# Natural river overlay preserves all prior lines outside exact source intersections.
oldLine=atlas['hydrography']['rivers']['Vistula'][1];i,j,k,l=139,11,254,25;u=cross(source[i],source[i+1],oldLine[j],oldLine[j+1]);v=cross(source[k],source[k+1],oldLine[l],oldLine[l+1]);assert u and v;src=[u[2]]+source[i+1:k+1]+[v[2]];assert len(src)==117
atlas['hydrography']['rivers']['Vistula'][1]=oldLine[:j+1]+[[round(x,8),round(y,8)]for x,y in src]+oldLine[l+1:]
atlas['sources']['naturalEarthVistula10m']={'title':'Natural Earth 1:10m Rivers Lake Centerlines v5.0.0, selected middle Vistula natural river reach','url':'https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/','download':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_rivers_lake_centerlines.zip','sha256':'ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38','license':'Public domain per Natural Earth Terms of Use','history':'https://www.geographiapolonica.pl/article/item/5366.html','periodMapReference':'https://igrek.amzp.pl/details.php?id=11767747'}
atlas['hydrography']['riverSourceOverrides']['Vistula']={'source':'naturalEarthVistula10m','sourceSha256':'ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38','feature':'1159112951','sourceParts':[1],'selectedVertexRange':[140,254],'oldOverlayPart':1,'oldJoinSegments':[11,25],'note':'Exact physical river source-aligned middle reach with original overlay outside exact source intersections preserved; generalized modern natural river alignment, not surveyed 1780 meanders, historical administrative border or crossing barrier. Existing gameplay sector divider is natural geographic approximation.'}
for n,o in [('vistula-world-candidate.json',w),('vistula-atlas-candidate.json',atlas)]:
 q=R/n;q.write_text(json.dumps(o,indent=2));subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(q)],check=True)
print('Vistula source river vertices',len(riverArc),'overlay source vertices',len(src),'areas old/new',[q.Area()for q in old],[q.Area()for q in new],'overlap',new[0].Intersection(new[1]).Area(),'union difference',new[0].Union(new[1]).SymDifference(union).Area())
