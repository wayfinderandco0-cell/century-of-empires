"""Research only. Open-polyline simplification preserves source contact endpoints; one shared arc."""
import json,re,hashlib,argparse
from pathlib import Path
from shapely.geometry import shape,LineString,Point,Polygon
from shapely.ops import unary_union
from shapely.geometry.polygon import orient
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--game-dir',required=True,type=Path);parser.add_argument('--raw-cut',required=True,type=Path);parser.add_argument('--output',required=True,type=Path);args=parser.parse_args()
world=json.loads((args.game_dir/'data/world.json').read_text());atlas=json.loads((args.game_dir/'data/route-atlas-1780.json').read_text());D={'landPath':world['landPath'],'regions':world['regions'],'projection':atlas['projection']};q=shape(json.loads(args.raw_cut.read_text())['geometry'])
# Exact shared original coast edge, found in both current world and Constantinople path.
start=(1056.013239,754.226220);end=(1049.26,763.25);edge=LineString([start,end])
raw=list(q.exterior.coords)[:-1]
assert edge.distance(Point(raw[0]))<1e-6 and edge.distance(Point(raw[-1]))<1e-6
arc=list(LineString(raw).simplify(.035,preserve_topology=True).coords)
assert arc[0]==raw[0] and arc[-1]==raw[-1]
if edge.project(Point(arc[0]))>edge.project(Point(arc[-1])):arc=arc[::-1]
arc_text=' '.join(f'L{x:.6f},{y:.6f}' for x,y in arc)
def rings(s):
 return [(m.group(0),[(q.group(0),tuple(map(float,q.groups()))) for q in re.finditer(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',m.group(0))]) for m in re.finditer(r'M[^Z]+Z',s)]
def island_paths(ccw):
 result=[]
 for h in q.interiors:
  p=orient(Polygon(h).simplify(.012,preserve_topology=True),sign=1 if ccw else -1)
  assert p.is_valid and p.area>0
  result.append('M'+' L'.join(f'{x:.6f},{y:.6f}' for x,y in list(p.exterior.coords)[:-1])+'Z')
 return ' '.join(result)
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def patch(s):
 hits=[]
 for ring,coords in rings(s):
  for i in range(len(coords)-1):
   if coords[i][1]==start and coords[i+1][1]==end:
    a,b=coords[i][0],coords[i+1][0];old=a+' L'+b;new=a+' '+arc_text+' L'+b;assert ring.count(old)==1
    p=Polygon([v for _,v in coords]);islands=island_paths(p.exterior.is_ccw)
    main=ring.replace(old,new);out=main+' '+islands
    polys=[Polygon([v for _,v in ps]) for _,ps in rings(out)]
    assert p.is_valid and all(v.is_valid for v in polys)
    merged=unary_union(polys);assert merged.is_valid
    diff=p.difference(merged);added=merged.difference(p)
    assert added.area<.00001
    print('source vertices before/after',len(coords),len(rings(main)[0][1]),'new island rings',len(polys)-1,'removed',diff.area,'outside old land',added.area,'source symmetric difference',diff.symmetric_difference(q).area)
    assert s.count(ring)==1;final=s.replace(ring,out)
    assert final.replace(out,ring)==s
    hits.append({'beforeSha256':sha(s),'afterSha256':sha(final),'baseRingSha256':sha(ring),'candidateRingSha256':sha(out),'oldEdge':old,'newEdge':new,'islandRings':islands,'removeArea':diff.area,'islandAreas':[v.area for v in polys[1:]],'trueGround':merged})
 assert len(hits)==1
 return hits[0]
g=patch(D['landPath']);r=patch(next(v['path'] for v in D['regions'] if v['id']=='constantinople'))
assert abs(g['removeArea']-r['removeArea'])<1e-6
assert g['islandRings']==r['islandRings']
assert g['newEdge'][g['newEdge'].index(' L'):].rsplit(' L',1)[0]==r['newEdge'][r['newEdge'].index(' L'):].rsplit(' L',1)[0]
for ln,lat in [(29.1180,40.8521),(29.1232,40.8401)]:
 pr=D['projection'];pt=Point(pr['xScale']*ln+pr['xOffset'],pr['yScale']*__import__('math').log(__import__('math').tan(__import__('math').pi/4+lat*__import__('math').pi/360))+pr['yOffset'])
 assert g['trueGround'].covers(pt) and r['trueGround'].covers(pt),'source island land must stay dry'
for v in (g,r):v.pop('trueGround')
out={'status':'research-only not integrated/deployed; actual graph and historical small islands must be verified','source':'gulf-worldcover-raw-diagnostic.geojson','openPolylineTolerance':.035,'islandTolerance':.012,'rawSourceContactCount':2,'sharedArcPointCount':len(arc),'ground':g,'region':r}
body=json.dumps(out,separators=(',',':'))+'\n';args.output.write_text(body);print('compact shared arc proof bytes',len(body),'SHA',sha(body))
