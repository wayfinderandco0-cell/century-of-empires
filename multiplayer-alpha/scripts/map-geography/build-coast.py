import json, re, math, copy
from osgeo import ogr
from scipy.ndimage import distance_transform_edt
import os
R=os.environ['MAP_SCRATCH'];B=os.environ['MAP_BASE']
w=json.load(open(B+'/data/world.json')); a=json.load(open(B+'/data/route-atlas-1780.json')); old=copy.deepcopy(w)
p=a['projection']; proj=lambda lon,lat:(p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+p['yOffset'])
rings=lambda s:[[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)] for z in s.split('M') if z.strip()]
def path(rr):return 'M'+' L'.join(f'{x:.6f},{y:.6f}' for x,y in rr)+'Z'
def poly(rr):
 r=ogr.Geometry(ogr.wkbLinearRing)
 for x,y in rr:r.AddPoint_2D(x,y)
 r.CloseRings();g=ogr.Geometry(ogr.wkbPolygon);g.AddGeometry(r);return g
def line(rr):
 g=ogr.Geometry(ogr.wkbLineString)
 for x,y in rr:g.AddPoint_2D(x,y)
 return g
def point(xy):
 g=ogr.Geometry(ogr.wkbPoint);g.AddPoint_2D(*xy);return g
def substrings(s):return re.findall(r'M[^M]+',s)
def near(a,b): return math.dist(a,b)<1e-5
raw=json.load(open(R+'/sweden-source-coast.json'))
start=next(h for h in raw['hits'] if h['oldIndex']==1743 and abs(h['oldFrac']-.35360897696)<1e-7)
end=next(h for h in raw['hits'] if h['oldIndex']==1749 and abs(h['oldFrac']-.02033633653657117)<1e-7)
arc=[tuple(start['point'])]+[proj(*raw['coords'][i][:2]) for i in range(start['newIndex'],end['newIndex'],-1)]+[tuple(end['point'])]
arc=[tuple(x[:2]) for x in line(arc).Simplify(.035).GetPoints()]
seam=line([(630,421.55),(714.27,397.08)])
hits=[]
for j,(u,v) in enumerate(zip(arc,arc[1:])):
 z=line([u,v]).Intersection(seam)
 if z and not z.IsEmpty() and z.GetGeometryName()=='POINT':hits.append((j,(z.GetX(),z.GetY())))
print('seam hits',hits)
assert len(hits)==1
j,join=hits[0];arc=arc[:j+1]+[join]+arc[j+1:];k=j+1
regions={r['id']:r for r in w['regions']}
main=substrings(w['landPath'])[0]; mainr=rings(main)[0];assert all(near(x,tuple(y)) for x,y in zip(mainr[1743:1750],raw['old'][1743:1750]))
# replace existing contiguous path with actual shoreline points
m=re.findall(r'[ML]\s*-?[\d.]+,-?[\d.]+',main)
assert len(m)==len(mainr)
mainnew=main[:main.index(m[1744])]+''.join('L%.6f,%.6f '%q for q in arc)+main[main.index(m[1749]):]
w['landPath']=w['landPath'].replace(main,mainnew,1)
g=regions['gothenburg']; gr=rings(g['path'])[0]; print('gothenburg',gr)
g['path']=path(gr[:6]+arc[:k+1]+[gr[-1]])
m=regions['malmo']; mr=rings(m['path'])[0];print('malmo',mr)
m['path']=path(mr[:2]+arc[k:]+mr[-1:])
# Zealand and adjacent historically Danish islands that are missing, no new region.
ds=ogr.Open('/vsizip/'+R+'/land.zip');ids=[(6,26),(4,124),(5,83),(4,122),(7,2282)]
newrings=[]
for fid,i in ids:
 f=ds.GetLayer(0).GetFeature(fid); g=f.GetGeometryRef().GetGeometryRef(i)
 rr=[proj(*v[:2]) for v in g.GetGeometryRef(0).GetPoints()];q=poly(rr).SimplifyPreserveTopology(.035)
 arr=[tuple(v[:2]) for v in q.GetGeometryRef(0).GetPoints()]
 newrings.append(arr)
 print('island',fid,i,len(arr),q.IsValid())
r=regions['copenhagen'];rr=rings(r['path']);oldring=rr[0] if poly(rr[0]).GetEnvelope()[2]<470 else rr[1]
other=rr[1] if oldring is rr[0] else rr[0]
allold=[poly(z) for x in old['regions'] if x['id']!='copenhagen' for z in rings(x['path'])]
for new in newrings:
 pnew=poly(new)
 for i,x in enumerate(allold):
  if x.IsValid() and x.Intersects(pnew) and x.Intersection(pnew).Area()>.01:
   print('OVERLAP other region',i,x.Intersection(pnew).Area())
island=find=[s for s in substrings(w['landPath']) if abs(poly(rings(s)[0]).GetEnvelope()[0]-605.06)<1e-5 and abs(poly(rings(s)[0]).GetEnvelope()[1]-649.34)<1e-5]
assert len(island)==1
r['path']=' '.join(path(x) for x in newrings+[other])
w['landPath']=w['landPath'].replace(island[0], ' '.join(path(x) for x in newrings)+' ',1)
for n in ['copenhagen','gothenburg','malmo']:
 g=regions[n];gg=[poly(z) for z in rings(g['path'])];print(n,'valid',[(x.IsValid(),x.Area()) for x in gg],'anchor',any(x.Intersects(point((g['x'],g['y']))) for x in gg))
json.dump(w,open(R+'/world-candidate.json','w'),indent=2)
