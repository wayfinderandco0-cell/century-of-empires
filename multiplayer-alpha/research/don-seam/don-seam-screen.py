import json, re, math, hashlib, sys
from pathlib import Path
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import substring
from shapely import make_valid
base=Path(sys.argv[1]); w=json.loads((base/'data/world.json').read_text()); atlas=json.loads((base/'data/route-atlas-1780.json').read_text()); terrain=json.loads((base/'data/terrain-land-routes-1780.json').read_text()); regs={r['id']:r for r in w['regions']}; p=atlas['projection']
def rings(s):return [[tuple(map(float,m)) for m in re.findall(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',r)] for r in re.findall(r'M([^Z]+)Z',s)]
def poly(s):
 out=Polygon()
 for pts in rings(s):
  if len(pts)>2:out=out.symmetric_difference(make_valid(Polygon(pts)))
 return out
A=(1304.54231703,529.58000386);B=(1333.95,677.18);seg=LineString([A,B]);
source=json.loads(Path('don-river-source.json').read_text()); coords=source['coordinates'][1];project=lambda x,y:(p['xScale']*x+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+math.radians(y)/2))+p['yOffset']);line=LineString([project(*q) for q in coords]);cross=sorted(line.intersection(seg).geoms,key=line.project);start,end=cross[1:3];arc=substring(line,line.project(start),line.project(end));patch=Polygon([*arc.coords,arc.coords[0]]);assert patch.is_valid; assert arc.is_simple
r0,r1=poly(regs['tula']['path']),poly(regs['ryazan']['path']); land=poly(w['landPath']);union=r0.union(r1);out={'source':{'archiveSha256':hashlib.sha256(Path('natural-earth-rivers-10m.zip').read_bytes()).hexdigest(),'featureId':'1159115995','fid':941,'class':'River','part':1},'joinPoints':[list(start.coords)[0],list(end.coords)[0]],'chordLength':start.distance(end),'arcLength':arc.length,'arcVertices':len(arc.coords),'arc':list(arc.coords),'patchArea':patch.area,'patchAreaByRegion':{'tula':patch.intersection(r0).area,'ryazan':patch.intersection(r1).area},'outsidePairArea':patch.difference(union).area,'outsideLandArea':patch.difference(land).area,'otherRegions':{},'roadIntersections':{},'seaIntersections':{},'nearestTown':None}
for r in w['regions']:
 if r['id'] not in ['tula','ryazan']:
  overlap=patch.intersection(poly(r['path'])).area
  if overlap>1e-7:out['otherRegions'][r['id']]=overlap
out['nearestTown']=min([(patch.distance(Point(r['x'],r['y'])),r['id']) for r in w['regions']]);
for k,v in terrain['records'].items():
 a,b=regs.get(v['from']),regs.get(v['to'])
 if a and b:
  road=LineString([(a['x'],a['y']),*[(u['x'],u['y']) for u in v.get('waypoints',[])],(b['x'],b['y'])]);
  if road.intersects(patch):out['roadIntersections'][k]=road.intersection(patch).length
for k,v in atlas['sea'].items():
 if isinstance(v,list) and len(v)>1:
  route=LineString([(u['x'],u['y']) for u in v]);
  if route.intersects(patch):out['seaIntersections'][k]=route.intersection(patch).length
print(json.dumps({k:v for k,v in out.items() if k!='arc'},indent=2)); Path('don-seam-screen.json').write_text(json.dumps(out,indent=2)+'\n')
