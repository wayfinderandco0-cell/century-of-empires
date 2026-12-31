import runpy, math, json, sys
from pathlib import Path
# Same options as marmara-1776-coast-audit.py, plus --worldcover <pinned local COG>.
i=sys.argv.index("--worldcover");wc_path=sys.argv[i+1];del sys.argv[i:i+2]
import numpy as np, rasterio
from rasterio.windows import from_bounds
from rasterio.enums import Resampling
from rasterio.features import shapes
from shapely.geometry import shape,Point,box
from shapely.ops import transform,unary_union
e=runpy.run_path(str(Path(__file__).with_name('marmara-1776-coast-audit.py')));q=e['component'][0];old=e['old'];project=e['project'];unproject=e['unproject']
# A small window fully containing the modern Gulf false-dry component, at ~100m resolution;
# source classification (permanent water=80), no historical inference from modern land cover.
x0,y0,x1,y1=q.bounds
lon0,lat0=unproject(x0,y1);lon1,lat1=unproject(x1,y0)
with rasterio.open(wc_path) as ds:
 extent=(lon0-.03,lat0-.03,min(29.999,lon1+.03),lat1+.03)
 win=from_bounds(*extent,transform=ds.transform).round_offsets().round_lengths()
 # Use dominant native category in 100m windows, with explicit source resolution recorded.
 scale=10
 h=math.ceil(win.height/scale);w=math.ceil(win.width/scale)
 a=ds.read(1,window=win,out_shape=(h,w),resampling=Resampling.mode)
 tr=ds.window_transform(win)*rasterio.Affine.scale(win.width/w,win.height/h)
 print('worldcover window',extent,'native window',win,'mode pixels',a.shape,'step deg',tr.a,tr.e)
 water=a==80
 polygons=[]
 for g,val in shapes(water.astype('uint8'),mask=water,transform=tr):
  pol=shape(g)
  if not pol.is_valid:pol=pol.buffer(0)
  if pol.is_empty:continue
  polygons.append(transform(lambda x,y,z=None:project(x,y),pol))
 wc=unary_union(polygons)
 both=q.intersection(wc);bad=q.difference(wc)
 print('candidate area',q.area,'confirmed modern water',both.area,'WorldCover nonwater would be removed',bad.area,'fraction',bad.area/q.area)
 print('intersection components',len(getattr(both,'geoms',[both])),'largest',sorted([p.area for p in getattr(both,'geoms',[both]) if p.geom_type=='Polygon'],reverse=True)[:8])
 for name,lon,lat in [('IBB Buyukada',29.1180,40.8521),('AFAD Buyukada',29.1232,40.8401)]:
  pt=Point(*project(lon,lat));print(name,'land under conservative intersection?',old.difference(both).covers(pt),'WorldCover water?',wc.covers(pt))
 print('water contact existing coast',both.boundary.intersection(old.boundary).length,'distance',both.distance(old.boundary))
 print('largest direct-connected water cut',[(v.area,v.boundary.intersection(old.boundary).length) for v in getattr(both,'geoms',[both]) if v.geom_type=='Polygon' and v.boundary.intersection(old.boundary).length>1e-6][:12])
 print('near old coast length at 1e-7 numerical tolerance',both.boundary.intersection(old.boundary.buffer(1e-7)).length)
 high=old.intersection(wc)
 candidates=[v for v in getattr(high,'geoms',[high]) if v.geom_type=='Polygon' and v.intersection(q).area>0.01]
 for v in sorted(candidates,key=lambda p:p.area,reverse=True)[:6]:
  bounds=[project(extent[0],extent[3]),project(extent[2],extent[1])];winpoly=box(*bounds[0],*bounds[1])
  print('WC source component',v.area,'NE intersect',v.intersection(q).area,'coast contact tol',v.boundary.intersection(old.boundary.buffer(1e-7)).length,'window edge dist',v.distance(winpoly.boundary),'bounds',v.bounds)
 main=max(candidates,key=lambda p:p.area)
 print('WC source owner overlaps',[(k,round(v.intersection(main).area,8)) for k,v in e['regs'].items() if v.intersection(main).area>1e-6])
 for name,lon,lat in [('IBB Buyukada',29.1180,40.8521),('AFAD Buyukada',29.1232,40.8401)]:
  pt=Point(*project(lon,lat));print(name,'land after WC cut?',old.difference(main).covers(pt),'distance to cut',main.distance(pt))
 print('nearest raw anchors',sorted([(r['id'],main.distance(Point(r['x'],r['y']))) for r in e['d']['regions']],key=lambda t:t[1])[:2])
 print('nearest ports',sorted([(k,main.distance(Point(v['x'],v['y']))) for k,v in e['d']['portApproaches'].items() if 'x'in v],key=lambda t:t[1])[:2])
 from shapely.geometry import LineString
 for k,v in e['d']['terrain']['records'].items():
  a1=next((r for r in e['d']['regions'] if r['id']==v.get('from')),None);b1=next((r for r in e['d']['regions'] if r['id']==v.get('to')),None)
  if a1 and b1:
   line=LineString([(a1['x'],a1['y']),*[(u['x'],u['y']) for u in v.get('waypoints',[])],(b1['x'],b1['y'])])
   if line.intersects(main):print('land record intersects WC component',k,line.intersection(main).length)
 for k,v in e['d']['sea'].items():
  if v and len(v)>1:
   line=LineString([(u['x'],u['y']) for u in v])
   if line.intersects(main):print('sea route intersects WC component',k,line.intersection(main).length)
 print('highres WC polygon count and vertices',len(getattr(main,'geoms',[main])),len(main.exterior.coords),len(main.interiors),'after .035 simplify',len(main.simplify(.035,preserve_topology=True).exterior.coords),'simplified symmetric difference',main.symmetric_difference(main.simplify(.035,preserve_topology=True)).area)
