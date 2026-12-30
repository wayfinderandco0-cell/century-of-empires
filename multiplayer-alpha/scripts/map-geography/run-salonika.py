"""Replay source-derived existing Ottoman Chalkidiki coastline and historic water-only Salonika arrival under unchanged gameplay graph."""
from osgeo import ogr
import sys,pathlib,hashlib,json,re,math,copy,subprocess
base,archive,out=map(lambda s:pathlib.Path(s).resolve(),sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert hashlib.sha256(archive.read_bytes()).hexdigest()=='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc'
w=json.load(open(base/'data/world.json'));old=copy.deepcopy(w);a=json.load(open(base/'data/route-atlas-1780.json'));pr=a['projection']
project=lambda q:(pr['xScale']*q[0]+pr['xOffset'],pr['yScale']*math.log(math.tan(math.pi/4+q[1]*math.pi/360))+pr['yOffset'])
rings=lambda d:[[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)] for z in d.split('M') if z.strip()]
def poly(rr):
 q=ogr.Geometry(ogr.wkbLinearRing)
 for x,y in rr:q.AddPoint_2D(x,y)
 q.CloseRings();g=ogr.Geometry(ogr.wkbPolygon);g.AddGeometry(q);return g
def line(rr):
 g=ogr.Geometry(ogr.wkbLineString)
 for x,y in rr:g.AddPoint_2D(x,y)
 return g
def polygons(g):
 if g.GetGeometryName()=='POLYGON':return [g.Clone()]
 if g.GetGeometryName() in ('GEOMETRYCOLLECTION','MULTIPOLYGON'):return [x for i in range(g.GetGeometryCount())for x in polygons(g.GetGeometryRef(i))]
 return []
def union(rs):
 g=ogr.Geometry(ogr.wkbMultiPolygon)
 for rr in rs:
  q=poly(rr)
  for z in polygons(q if q.IsValid()else q.MakeValid()):g.AddGeometry(z)
 return g.UnionCascaded()
def cross(a,b,c,d):
 x,y=a;u,v=b;m,n=c;s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den
 l=((m-x)*dy-(n-y)*dx)/den
 assert -1e-7<=k<=1+1e-7 and -1e-7<=l<=1+1e-7
 return (x+k*dx,y+k*dy),k
d=ogr.Open('/vsizip/'+str(archive));f=d.GetLayer(0).GetFeature(0);coords=f.GetGeometryRef().GetGeometryRef(4).GetGeometryRef(0).GetPoints();oldpts=rings(w['landPath'])[0]
# These observed natural crossings retain historically sensitive modern delta/urban shoreline untouched.
pairs=[((3789,16775),(3794,16366)),((3799,16205),(3802,16009))]
main=re.findall(r'M[^M]+',w['landPath'])[0];tokens=list(re.finditer(r'[ML]\s*-?[\d.]+,-?[\d.]+',main));parts=[];cursor=0;counts=[]
for (i,k),(j,l) in pairs:
 u,uf=cross(oldpts[i],oldpts[i+1],project(coords[k]),project(coords[k+1]));v,vf=cross(oldpts[j],oldpts[j+1],project(coords[l]),project(coords[l+1]));pts=[u]+[project(coords[h])for h in range(k,l,-1)]+[v];pts=[tuple(q[:2])for q in line(pts).Simplify(.035).GetPoints()];counts.append(len(pts))
 stop=math.ceil(i+uf-1e-5);parts.extend(t.group()for t in tokens[cursor:stop]);parts.extend('L%.6f,%.6f'%q for q in pts);cursor=math.floor(j+vf+1e-5)+1
parts.extend(t.group()for t in tokens[cursor:]);main2=' '.join(parts)+'Z ';assert poly(rings(main2)[0]).IsValid();w['landPath']=w['landPath'].replace(main,main2,1)
assert counts==[302,162],counts
clip=poly([(875,749),(965,749),(965,835),(875,835)]);oldland=union(rings(old['landPath'])).Intersection(clip);newland=union(rings(w['landPath'])).Intersection(clip);gained=newland.Difference(oldland);lost=oldland.Difference(newland)
regs={r['id']:union(rings(r['path']))for r in old['regions']};assert abs(lost.Intersection(regs['salonika']).Area()-lost.Area())<1e-7
# Every recovered component is exclusively adjacent to existing Salonika region; no new sovereign transfer.
for g in polygons(gained):
 if g.Area()<1e-8:continue
 touch=[id for id,q in regs.items()if g.Intersection(q.Buffer(.006)).Area()>1e-7]
 assert touch==['salonika'],touch
q=regs['salonika'].Difference(lost)
for g in polygons(gained):
 if g.Area()>=1e-8:q=q.Union(g)
persistent=oldland.Intersection(newland);assert q.Intersection(persistent).SymDifference(regs['salonika'].Intersection(persistent)).Area()<1e-6
newpath=' '.join('M'+' L'.join(f'{x:.6f},{y:.6f}'for x,y in (tuple(v[:2])for v in pg.GetGeometryRef(i).GetPoints()))+'Z'for pg in polygons(q.SetPrecision(.000001))for i in range(pg.GetGeometryCount()))
next(r for r in w['regions']if r['id']=='salonika')['path']=newpath
raw=poly([project(q)for q in coords]);newmap=union(rings(w['landPath']))
# Freeze exact validated bends, not machine-dependent A* tie selection. Both raw and rendered geometry validate clearance.
route=[[933.743,772.5],[922.5,773.375],[918.875,773.375],[905.907,772.5]];curve=line(route);assert curve.Distance(raw)>.204 and curve.Distance(newmap)>.204
key='constantinople:salonika';r=a['sea'][key];orig=[(q['x'],q['y'])for q in r['points']];i,j=61,75;assert list(orig[i])==route[0] and list(orig[j])==route[-1]
r['points']=[{'x':round(x,5),'y':round(y,5)}for x,y in orig[:i]+route+orig[j+1:]];r['arcLengthProgress']=True;r['notes']=(r.get('notes')or'')+' Local Aegean Chalkidiki course corrected to source geometry; navigable around natural peninsulas.'
box=poly([(900,766.7),(904.4,766.7),(904.4,773),(900,773)]);assert box.Distance(raw)>1.39 and box.Distance(newmap)>.69
a['portApproaches']['salonika'].update({'historicalGateway':True,'stationaryWaterBox':{'minX':900,'maxX':904.4,'minY':766.7,'maxY':773},'note':'Water-only generalized historic Thermaic Gulf approach outside the old walled city; excludes 1903 artificial harbour and modern quay engineering. Stationary markers remain near this actual water access, not an exact historical berth.'})
a['sources']['naturalEarthChalkidiki2026']={'title':'Natural Earth 1:10m Physical Land v5.1.1','attribution':'Made with Natural Earth. Adapted by Century of Empires.','license':'Public domain','licenseUrl':'https://www.naturalearthdata.com/about/terms-of-use/','dataUrl':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip','archiveSha256':'e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc','adaptation':'Two exact georeferenced Aegean Chalkidiki coastal arcs within existing Ottoman Salonika sector; historic Thermaic delta and modern urban port engineering not overwritten. Existing Constantinople–Salonika sea lane locally corrected, existing historic approach unchanged.'}
a['sources']['salonikaHistoricPort']={'title':'Greek Ministry of Culture, Thessaloniki (Cultural Egnatia)','url':'https://culturalegnatia.culture.gov.gr/en/route-stops/thessaloniki/','notes':'Historic Ottoman port and European consulates, modern artificial harbour constructed 1903; not used to imply exact eighteenth-century shoreline.'}
a['sources']['thermaic1779']={'title':'Joseph Roux, Recueil des Principaux Plans des Ports de la Mer Méditerranée, index of ports on Thermaic Gulf','year':1779,'url':'https://www.eng.travelogues.gr/item.php?view=52385','notes':'Contemporary maritime geography supports natural Thermaic approaches.'}
for file,val in [(out/'atlas.json',a),(out/'world.json',w)]:
 json.dump(val,open(file,'w'),indent=2,ensure_ascii=False)
 subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(file)],check=True)
print('new actual source vertices',counts,'lost/gained',lost.Area(),gained.Area(),'route clearance',curve.Distance(raw),curve.Distance(newmap),'box clearance',box.Distance(raw),box.Distance(newmap))
