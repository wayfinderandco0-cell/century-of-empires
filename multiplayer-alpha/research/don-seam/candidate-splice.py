import json,sys,math,re,hashlib
from pathlib import Path
from shapely.geometry import Polygon,LineString,Point
from shapely import make_valid
base=Path(sys.argv[1]); w=json.loads((base/'data/world.json').read_text()); old=json.loads(json.dumps(w));d=json.loads(Path('don-seam-screen.json').read_text());A='1304.54231703,529.58000386';B='1333.95,677.18';pts=[f'{x:.8f},{y:.8f}' for x,y in d['arc']];f=lambda s:' L'.join(s)
for r in w['regions']:
 if r['id']=='ryazan':oldedge=f([A,B]); newedge=f([A,*pts,B])
 elif r['id']=='tula':oldedge=f([B,A]); newedge=f([B,*reversed(pts),A])
 else:continue
 assert r['path'].count(oldedge)==1;r['path']=r['path'].replace(oldedge,newedge)
def geom(s):
 out=Polygon()
 for ring in re.findall(r'M([^Z]+)Z',s):
  q=[tuple(map(float,m)) for m in re.findall(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',ring)];
  if len(q)>2:out=out.symmetric_difference(make_valid(Polygon(q)))
 return out
r0={r['id']:r for r in old['regions']};r1={r['id']:r for r in w['regions']};changed=[]
for id,v in r0.items():
 if v!=r1[id]:
  assert {k:v[k] for k in v if k!='path'}=={k:r1[id][k] for k in v if k!='path'};changed.append(id)
assert sorted(changed)==['ryazan','tula'];assert {k:v for k,v in old.items() if k!='regions'}=={k:v for k,v in w.items() if k!='regions'}
a,b,c,e=[geom(x['path']) for x in [r0['tula'],r0['ryazan'],r1['tula'],r1['ryazan']]];delta=a.union(b).symmetric_difference(c.union(e)).area;overlap=c.intersection(e).area;assert delta<1e-5 and abs(overlap-a.intersection(b).area)<1e-5;assert c.covers(Point(r1['tula']['x'],r1['tula']['y'])) and e.covers(Point(r1['ryazan']['x'],r1['ryazan']['y']));print('union delta',delta,'overlap difference', overlap-a.intersection(b).area,'tula area delta',c.area-a.area,'ryazan area delta',e.area-b.area)
ret={'changed':changed,'unionChangeArea':delta,'overlapChangeArea':overlap-a.intersection(b).area,'tulaDelta':c.area-a.area,'ryazanDelta':e.area-b.area,'candidatePaths':{id:r1[id]['path'] for id in changed}};Path('candidate-splice.json').write_text(json.dumps(ret,indent=2)+'\n');
