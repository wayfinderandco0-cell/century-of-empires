"""Conservative two-chart screen of clearly offshore modern fill. Research only.
Not a traced period coastline, not a proposed runtime polygon."""
import json,math,re
from pathlib import Path
import numpy as np
from shapely.geometry import Polygon,LineString,Point,shape,mapping
from shapely.ops import unary_union,transform
from shapely import make_valid
from PIL import Image,ImageDraw
j=json.loads(Path('neva-city-1792-alignment.json').read_text())
m=np.array(j['affine_pixel_to_local_metres']);c=111320*math.cos(math.radians(59.95));d=111320
def xyll(x,y):
 x=np.asarray(x);y=np.asarray(y);a=np.column_stack([x.ravel(),y.ravel(),np.ones(x.size)])@m;return (a[:,0]/c+30.3).reshape(x.shape),(a[:,1]/d+59.95).reshape(y.shape)
def llxy(lon,lat):
 lon=np.asarray(lon);lat=np.asarray(lat);a=np.column_stack([(lon.ravel()-30.3)*c,(lat.ravel()-59.95)*d]);b=(a-m[2])@np.linalg.inv(m[:2]);return b[:,0].reshape(lon.shape),b[:,1].reshape(lat.shape)
w=json.loads(Path('../coe-helsinki-stage/data/world.json').read_text());a=json.loads(Path('../coe-helsinki-stage/data/route-atlas-1780.json').read_text());p=a['projection']
def proj(lon,lat):return p['xScale']*lon+p['xOffset'],p['yScale']*np.log(np.tan(np.pi/4+np.radians(lat)/2))+p['yOffset']
def unproj(x,y):return (x-p['xOffset'])/p['xScale'],np.degrees(2*np.arctan(np.exp((np.asarray(y)-p['yOffset'])/p['yScale']))-np.pi/2)
def to_game(x,y):return proj(*xyll(x,y))
def to_px(x,y):return llxy(*unproj(x,y))
def parts(g):
 if g.geom_type=='Polygon':yield g
 elif hasattr(g,'geoms'):
  for v in g.geoms:yield from parts(v)
def polys(s):return unary_union([make_valid(Polygon([tuple(map(float,v)) for v in re.findall(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',r)])) for r in re.findall(r'M[^Z]+Z',s)])
ground=polys(w['landPath']);region=polys(next(o for o in w['regions'] if o['id']=='st_petersburg')['path'])
base=shape(json.load(open('eastern-extent-period-review.json'))['candidate'])
# Interior of visibly open water, south of cartouche and west of land on 1792.
# Excludes compass and uncertain island/channel mouth margin. A deliberately
# conservative envelope to quantify discrepancy, NOT an exact coastal boundary.
rough=Polygon([(414,525),(485,525),(508,550),(508,660),(519,708),(533,737),(510,752),(414,736)])
traces=[LineString(j[k]) for k in ('west_shore_1776_to_1792_pixels','west_shore_1792_sample_pixels')]
# 350m nominal safety margin, not a guaranteed bound for extrapolation.
px_margin=350/min(np.linalg.svd(m[:2],compute_uv=False))
safe=rough.difference(unary_union([s.buffer(px_margin) for s in traces]))
screen=transform(to_game,safe).intersection(ground).intersection(region)
extra=screen.difference(base)
union=base.union(screen)
# Quantify only additional cut connected to the present screened gulf water.
conn=unary_union([g for g in parts(union) if g.intersection(base).area>1e-8])
connected=conn.difference(base)
dgraph=json.load(open('../coe-helsinki-stage/effective-graph.json'))
route_conflicts={k:[(n,LineString(v).intersection(connected).length) for n,v in dgraph[k].items() if LineString(v).intersection(connected).length>1e-8] for k in ['roads','sea']}
# use a local linear metre projection to estimate physical area of extra dry on modern data.
def meters(x,y):
 lon,lat=unproj(x,y);return (lon-30.3)*c,(lat-59.95)*d
out={'status':'quantitative conservative source discrepancy envelope only; no geometry approved or edited','rough_1792_pixels':mapping(rough),'minimum_nominal_trace_margin_m':350,'pixel_margin':px_margin,'safe_1792_pixels':mapping(safe),'base_area':base.area,'screen_extra_area_map2':extra.area,'connected_extra_area_map2':connected.area,'connected_extra_km2':transform(meters,connected).area/1e6,'outside_existing_dry_and_region_map2':connected.difference(ground.intersection(region)).area,'route_conflicts_extra_only':route_conflicts,'connected_extra_geometry':mapping(connected),'warning':'Extent is a manually selected confidence window and must not be used as a coastline. 1776 chart is clipped north of sampled west shore; 1792 control extrapolation local errors unknown. Do not interpret this screen as exact reclamation acreage or guaranteed 1780 water.'}
Path('neva-west-reclamation-screen.json').write_text(json.dumps(out,separators=(',',':'))+'\n')
print(json.dumps({k:v for k,v in out.items() if k not in ['rough_1792_pixels','safe_1792_pixels','connected_extra_geometry']},indent=2))
im=Image.open('neva-city-1792-modern-overlay.jpg').convert('RGBA');ol=Image.new('RGBA',im.size);dr=ImageDraw.Draw(ol)
for q in parts(safe):dr.line(list(q.exterior.coords),fill=(255,130,0,230),width=3)
for q in parts(transform(to_px,connected)):dr.polygon(list(q.exterior.coords),fill=(255,110,0,140),outline=(255,90,0,255))
im=Image.alpha_composite(im,ol).convert('RGB');im.crop((400,450,1050,970)).save('neva-west-reclamation-screen.jpg',quality=96)
