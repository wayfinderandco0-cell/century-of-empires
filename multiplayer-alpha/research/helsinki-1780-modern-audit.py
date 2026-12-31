"""Read-only diagnostic, not a gameplay patch. Modern land cover is corroboration only."""
import json,math,re,hashlib
import numpy as np,rasterio
from rasterio.windows import from_bounds
from rasterio.enums import Resampling
from rasterio.features import shapes
from shapely.geometry import shape,Point,box,Polygon,LineString
from shapely.ops import transform,unary_union
from shapely import make_valid
a=json.load(open('../data/route-atlas-1780.json'));w=json.load(open('../data/world.json'));p=a['projection']
extent=(24.764732945863038,60.008010779565915,25.289558715996222,60.322459882254456)
def project(lon,lat):return p['xScale']*lon+p['xOffset'],p['yScale']*np.log(np.tan(np.pi/4+np.radians(lat)/2))+p['yOffset']
def unproject(x,y):return (x-p['xOffset'])/p['xScale'],np.degrees(2*np.arctan(np.exp((y-p['yOffset'])/p['yScale']))-np.pi/2)
def rings(s):
 for r in re.findall(r'M[^Z]+Z',s):
  points=[tuple(map(float,x)) for x in re.findall(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',r)]
  if len(points)>2:yield Polygon(points)
gbox=box(*project(extent[0],extent[3]),*project(extent[2],extent[1]))
old=unary_union([make_valid(p).intersection(gbox) for p in rings(w['landPath']) if p.intersects(gbox)])
region=next(v for v in w['regions'] if v['id']=='helsinki')
reg=unary_union([make_valid(p).intersection(gbox) for p in rings(region['path']) if p.intersects(gbox)])
print('coast extent area',gbox.area,'game land area',old.area,'Helsinki region area',reg.area,'difference',old.symmetric_difference(reg).area)
with rasterio.open('worldcover-N60E024.tif') as ds:
 win=from_bounds(*extent,transform=ds.transform).round_offsets().round_lengths()
 h=math.ceil(win.height/10);wid=math.ceil(win.width/10)
 arr=ds.read(1,window=win,out_shape=(h,wid),resampling=Resampling.mode)
 tr=ds.window_transform(win)*rasterio.Affine.scale(win.width/wid,win.height/h)
 print('native 10m classified via dominant 100m cells:',arr.shape,'source CRS',ds.crs,'step',tr)
 land=(arr!=80)&(arr!=0)
 polys=[transform(project,make_valid(shape(g))) for g,val in shapes(land.astype('uint8'),mask=land,transform=tr)]
 modern=unary_union(polys).intersection(gbox)
 print('modern land area',modern.area,'false land (modern water)',old.difference(modern).area,'missing land (modern land)',modern.difference(old).area)
 # Land class 50 built-up not proof 1780 land; modern data does not define historical shore.
 for k,r in a['sea'].items():
  pts=[(v['x'],v['y']) for v in r['points']]
  cut=LineString(pts).intersection(gbox)
  if cut.is_empty:continue
  conflict=cut.intersection(modern)
  print('sea corridor',k,'local length',round(cut.length,5),'modern land overlap',round(conflict.length,5),'current ground overlap',round(cut.intersection(old).length,5))
  if conflict.length>0:
   for v in getattr(conflict,'geoms',[conflict]):
    if v.geom_type=='LineString' and v.length>.01:
     print('  conflict start/end lonlat',tuple(round(x,5) for x in unproject(*v.coords[0])),tuple(round(x,5) for x in unproject(*v.coords[-1])))
 for name,pt in [('helsinki city',Point(region['x'],region['y'])),('helsinki port approach',Point(a['portApproaches']['helsinki']['x'],a['portApproaches']['helsinki']['y']))]:
  print(name,tuple(unproject(pt.x,pt.y)),'game land',old.covers(pt),'modern land',modern.covers(pt),'distance modern land',modern.distance(pt))
