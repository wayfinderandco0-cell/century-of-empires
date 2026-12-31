import argparse,json,re,math,shapefile
from pathlib import Path
from shapely.geometry import Polygon,Point,LineString,box
from shapely.ops import unary_union,transform
from shapely import make_valid
parser=argparse.ArgumentParser(description='Read-only Marmara shoreline comparison, no gameplay files changed')
parser.add_argument('--game-dir',required=True,type=Path,help='Exact multiplayer-alpha checkout')
parser.add_argument('--land-shp',required=True,type=Path,help='Extracted pinned Natural Earth 10m land shapefile')
args=parser.parse_args()
w=json.loads((args.game_dir/'data/world.json').read_text()); a=json.loads((args.game_dir/'data/route-atlas-1780.json').read_text());t=json.loads((args.game_dir/'data/terrain-land-routes-1780.json').read_text())
d={'landPath':w['landPath'],'regions':w['regions'],'projection':a['projection'],'sea':{k:v['points'] for k,v in a['sea'].items()},'portApproaches':a['portApproaches'],'terrain':t}
p=d['projection']
def project(lon,lat):
 return (p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+p['yOffset'])
def unproject(x,y):
 return ((x-p['xOffset'])/p['xScale'],math.degrees(2*math.atan(math.exp((y-p['yOffset'])/p['yScale']))-math.pi/2))
def svg(s):
 # Each source ring is an independently filled path; XOR is SVG evenodd. Restrict to regional bbox for efficiency.
 polys=[]
 for item in re.findall(r'M([^Z]+)Z',s):
  coords=[tuple(map(float,m)) for m in re.findall(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',item)]
  if len(coords)<3:continue
  b=[min(x[0] for x in coords),min(x[1] for x in coords),max(x[0] for x in coords),max(x[1] for x in coords)]
  if b[2]<950 or b[0]>1110 or b[3]<720 or b[1]>790:continue
  q=Polygon(coords)
  polys.append(q if q.is_valid else q.buffer(0))
 if not polys:return Polygon()
 out=polys[0]
 for q in polys[1:]:out=out.symmetric_difference(q)
 return out
window=box(*project(26,41.6),*project(30.4,39.9))
# Load source geometry from original Natural Earth archive; clip in lon/lat first.
bbox=box(25.5,39.5,31,42)
parts=[]
for shape in shapefile.Reader(str(args.land_shp)).shapes():
 if not box(*shape.bbox).intersects(bbox):continue
 for poly in __import__('shapely').geometry.shape(shape.__geo_interface__).geoms if shape.__geo_interface__['type']=='MultiPolygon' else [__import__('shapely').geometry.shape(shape.__geo_interface__)]:
  if not poly.intersects(bbox):continue
  clip=poly.intersection(bbox)
  parts.append(transform(lambda x,y,z=None:project(x,y),clip))
modern=unary_union(parts).intersection(window)
old=svg(d['landPath']).intersection(window)
regs={r['id']:svg(r['path']).intersection(window) for r in d['regions']}
added=modern.difference(old)
cut=old.difference(modern)
print('window',window.bounds,'old land',old.area,'source land',modern.area,'add/cut',added.area,cut.area)
# Focus on real Gulf of Izmit only (chart confirms water passage/shape). Probe a regional rectangle; NOT a proposed crop or geometry splice.
gulf=box(*project(29.15,40.90),*project(30.05,40.53))
water=gulf.difference(modern)
delta=old.intersection(water)
print('gulf false dry area',delta.area,'cut components',[round(x.area,4) for x in getattr(delta,'geoms',[delta])], 'bounds',delta.bounds)
print('ownership',[(k,round(delta.intersection(v).area,5)) for k,v in regs.items() if v.intersects(delta) and delta.intersection(v).area>1e-6])
print('anchors',[(r['id'],float(delta.distance(Point(r['x'],r['y'])))) for r in d['regions'] if delta.distance(Point(r['x'],r['y'])) < 10])
for k,v in d['terrain']['records'].items():
 pts=[(u['x'],u['y']) for u in v.get('waypoints',[])]
 a=next((r for r in d['regions'] if r['id']==v.get('from')),None);b=next((r for r in d['regions'] if r['id']==v.get('to')),None)
 if a and b:
  line=LineString([(a['x'],a['y']),*pts,(b['x'],b['y'])])
  if line.intersects(delta):print('land intersection',k,line.intersection(delta).length)
for k,points in d['sea'].items():
 if not points or len(points)<2:continue
 line=LineString([(u['x'],u['y']) for u in points])
 if line.intersects(added):print('full-window sea intersects source-restored land',k,round(line.intersection(added).length,4))
 if line.intersects(delta):print('gulf cut sea intersects',k,line.intersection(delta).length)
print('port approaches near gulf',[(k,round(delta.distance(Point(v['x'],v['y'])),3)) for k,v in d['portApproaches'].items() if 'x' in v and delta.distance(Point(v['x'],v['y']))<20])
print('sea land intersections/port list are diagnostic only, NOT route validation.')
print('gulf cut old coast contact',delta.boundary.intersection(old.boundary).length,'window artificial contact',delta.boundary.intersection(gulf.boundary).length,'distance old water',delta.distance(window.difference(old)))
for k,v in regs.items():
 if delta.intersects(v) and delta.intersection(v).area>1e-6:
  print('province original/new component count',k,v.geom_type,len(getattr(v,'geoms',[v])),v.difference(delta).geom_type,len(getattr(v.difference(delta),'geoms',[v.difference(delta)])))
# Province path cut is not ready if it touches an artificial crop, disconnected sea or protected road.
print('full-window mismatches owner (dry cut)',[(k,round(cut.intersection(v).area,3)) for k,v in regs.items() if cut.intersects(v) and cut.intersection(v).area>1e-4])
component=[q for q in getattr(cut,'geoms',[cut]) if q.intersection(delta).area>1e-6]
for i,q in enumerate(component):
 print('natural connected cut component',i,q.area,'bounds',q.bounds,'old coast contact',q.boundary.intersection(old.boundary).length,'artificial window contact',q.boundary.intersection(window.boundary).length)
 print('owner cuts',[(k,round(v.intersection(q).area,5)) for k,v in regs.items() if v.intersection(q).area>1e-6])
 print('anchor distances<5',[(r['id'],round(q.distance(Point(r['x'],r['y'])),4)) for r in d['regions'] if q.distance(Point(r['x'],r['y']))<5])
 for k,v in d['terrain']['records'].items():
  a=next((r for r in d['regions'] if r['id']==v.get('from')),None);b=next((r for r in d['regions'] if r['id']==v.get('to')),None)
  if a and b:
   line=LineString([(a['x'],a['y']),*[(u['x'],u['y']) for u in v.get('waypoints',[])],(b['x'],b['y'])])
   if line.intersects(q):print('road intersects on source cut',k,round(line.intersection(q).length,4))
 for k,v in d['portApproaches'].items():
  if 'x' in v and q.distance(Point(v['x'],v['y']))<5:print('port distance',k,q.distance(Point(v['x'],v['y'])))
# Include all actual declared land pairs via authored terrain routes (if absent, raw direct segment is diagnostic).
print('terrain records',len(d['terrain']['records']),'legal',d['terrain']['legal'],'authored',d['terrain']['authored'])
print('nearest province anchors for full connected cut',sorted([(r['id'],round(component[0].distance(Point(r['x'],r['y'])),3)) for r in d['regions']], key=lambda a:a[1])[:6])
for k,v in d['sea'].items():
 if not v or len(v)<2:continue
 line=LineString([(u['x'],u['y']) for u in v])
 if line.intersects(component[0]):print('existing sea segment near true cut',k,line.intersection(component[0]).length)
print('nearest existing sea line',sorted([(k,round(LineString([(u['x'],u['y']) for u in v]).distance(component[0]),4)) for k,v in d['sea'].items() if v and len(v)>1],key=lambda a:a[1])[:6])
