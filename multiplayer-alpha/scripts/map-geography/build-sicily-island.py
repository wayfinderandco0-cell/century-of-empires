"""Precisely replay Sicily's single existing same-owner physical island ring; separate mainland component untouched."""
import sys,hashlib
from pathlib import Path
base,archive,out=map(lambda x:Path(x).resolve(),sys.argv[1:]);assert hashlib.sha256(archive.read_bytes()).hexdigest()=='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc'
out.mkdir(parents=True,exist_ok=True)
from osgeo import ogr
import json,math,re
p=str(base/'data');w=json.load(open(p+'/world.json'));a=json.load(open(p+'/route-atlas-1780.json'));proj=a['projection']
project=lambda q:(proj['xScale']*q[0]+proj['xOffset'],proj['yScale']*math.log(math.tan(math.pi/4+q[1]*math.pi/360))+proj['yOffset'])
def rings(s):return [[tuple(map(float,q))for q in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
def poly(rr):
 q=ogr.Geometry(ogr.wkbLinearRing)
 for x,y in rr:q.AddPoint_2D(x,y)
 q.CloseRings();g=ogr.Geometry(ogr.wkbPolygon);g.AddGeometry(q);return g
def polygons(g):
 if g.GetGeometryName()=='POLYGON':return [g.Clone()]
 if g.GetGeometryName() in ('GEOMETRYCOLLECTION','MULTIPOLYGON'):return [x for i in range(g.GetGeometryCount())for x in polygons(g.GetGeometryRef(i))]
 return []
ds=ogr.Open('/vsizip/'+str(archive));f=ds.GetLayer(0).GetFeature(6);pol=f.GetGeometryRef().GetGeometryRef(23);src_pts=[project(q)for q in pol.GetGeometryRef(0).GetPoints()];assert len(src_pts)==357
s={'points':src_pts};new=poly(s['points']);new=new.SimplifyPreserveTopology(.035)
assert new.IsValid();old=next(q for q in w['regions']if q['id']=='palermo');oldparts=re.findall(r'M[^M]+',old['path']);oldisland=oldparts[1];op=poly(rings(oldisland)[0]);j=165;rp=re.findall(r'M[^M]+',w['landPath']);assert poly(rings(rp[j])[0]).SymDifference(op).Area()==0
raw=[tuple(v[:2])for v in new.GetGeometryRef(0).GetPoints()];newstr='M'+' L'.join(f'{x:.6f},{y:.6f}' for x,y in raw)+'Z';g=poly(rings(newstr)[0]);assert g.IsValid()
gain=g.Difference(op);lost=op.Difference(g);print('simplified vertices',len(raw),'gain',gain.Area(),'loss',lost.Area(),'boundary identity',g.Intersection(op).SymDifference(op.Intersection(g)).Area())
def pt(q):return ogr.CreateGeometryFromWkt('POINT(%s %s)'%(q['x'],q['y']))
print('Palermo anchor dry?',g.Contains(pt(old)),'source shore distance',g.Boundary().Distance(pt(old)),'approach',a['portApproaches']['palermo'],'wet?',not g.Contains(pt(a['portApproaches']['palermo'])))
for r in w['regions']:
 if r['id']=='palermo':continue
 for ring in rings(r['path']):
  q=poly(ring);e=q.GetEnvelope();b=g.GetEnvelope()
  if e[0]>b[1] or e[1]<b[0] or e[2]>b[3] or e[3]<b[2]:continue
  v=q.Intersection(g)
  print('near region',r['id'],r['owner'],'new overlap',v.Area())
old['path']=old['path'].replace(oldisland,newstr,1);rp[j]=newstr+' ';w['landPath']=''.join(rp)
json.dump(w,open(out/'world.json','w'),indent=2)
