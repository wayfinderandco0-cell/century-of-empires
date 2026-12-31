"""Read-only 1785 chart alignment, not a gameplay patch. Digitized ticks are approximate.
Natural Earth is modern low-res corroboration, not a historical boundary dataset.
"""
import math,re,json,hashlib
import numpy as np
from PIL import Image,ImageDraw
import shapefile
from shapely.geometry import shape,Polygon,Point,box,LineString
from shapely.ops import unary_union,transform
from shapely import make_valid
from pathlib import Path
W=Path('../coe-helsinki-stage/data/world.json')
A=Path('../coe-helsinki-stage/data/route-atlas-1780.json')
world=json.loads(W.read_text()); atlas=json.loads(A.read_text());p=atlas['projection']
def unproj(x,y):return (x-p['xOffset'])/p['xScale'],np.degrees(2*np.arctan(np.exp((np.asarray(y)-p['yOffset'])/p['yScale']))-np.pi/2)
def proj(lon,lat):return p['xScale']*np.asarray(lon)+p['xOffset'],p['yScale']*np.log(np.tan(np.pi/4+np.radians(lat)/2))+p['yOffset']
def merc(lat):return np.log(np.tan(np.pi/4+np.radians(lat)/2))
def invmerc(v):return np.degrees(2*np.arctan(np.exp(v))-np.pi/2)
def rings(s):
 for r in re.findall(r'M[^Z]+Z',s):
  pts=[tuple(map(float,z)) for z in re.findall(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',r)]
  if len(pts)>2:yield make_valid(Polygon(pts))
def geoms(g):
 if g.geom_type=='Polygon':yield g
 elif hasattr(g,'geoms'):
  for v in g.geoms:yield from geoms(v)

# Approximate manual picks from ruler transitions on 2200px crops. Top Paris longitude;
# lower Ferro scale is exactly 20 degrees higher in print. Paris meridian 2°20'14.025"E.
PARIS=2+20/60+14.025/3600
records={
 'west':{'fn':'gulf1785','top':[441,880,1324,1766], 'bottom':[441,880,1319,1764], 'lon':[20,21,22,23],
         'topY':[73,73,73,73],'botY':[1122,1122,1123,1124],
         'latY':[171,369,565,761,958,1151,1345,1544,1739,1936],'latX':60,'slope':.0008},
 'east':{'fn':'gulf1785-east','top':[116,581,1045,1510,1975], 'bottom':[118,585,1051,1518,1985], 'lon':[24,25,26,27,28],
         'topY':[67,65,63,61,59],'botY':[1122,1121,1120,1118,1117],
         'latY':[144,340,535,731,928,1124,1319,1515,1712,1908],'latX':1453,'slope':-.005},
}
modern_bbox=box(21.0,59.0,31.0,61.1)
reader=shapefile.Reader('../coe-marmara-1776/naturalearth/ne_10m_land.shp')
modern_parts=[]
for shp in reader.iterShapes():
 if not box(*shp.bbox).intersects(modern_bbox):continue
 g=make_valid(shape(shp.__geo_interface__))
 cut=g.intersection(modern_bbox)
 if not cut.is_empty:modern_parts.append(cut)
modern=unary_union(modern_parts)
game_lonlat=transform(unproj,unary_union(list(rings(world['landPath'])))).intersection(modern_bbox)
# Land masks compare within geographic rectangle encompassing the historical Gulf.
window=box(22.0,59.35,30.35,60.60)
m=transform(proj,modern.intersection(window));g=transform(proj,game_lonlat.intersection(window))
print('BASELINE DIAGNOSTIC extent',window.bounds)
print('source modern land',round(m.area,3),'game land',round(g.area,3),'game land on modern water',round(g.difference(m).area,3),'modern land absent from game',round(m.difference(g).area,3),'map units squared (not 1780 proof)')

# Ruler fit x,y to lon and Mercator y; report held-out residual of graticule only.
def least(X,y):return np.linalg.lstsq(np.asarray(X),np.asarray(y),rcond=None)[0]
def rms(a):return float(np.sqrt(np.mean(np.square(a))))
out={}
for k,r in records.items():
 im=Image.open(r['fn']+'-preview.jpg').convert('RGB');iw,ih=im.size
 X=[];lon=[]
 for ts,ys in [(r['top'],r['topY']),(r['bottom'],r['botY'])]:
  for x,y,l in zip(ts,ys,r['lon']):
   X.append([x*iw/2200,y,1]);lon.append(l+PARIS)
 X=np.asarray(X);lon=np.asarray(lon);lo=least(X,lon)
 lat=np.array([60+50/60-i/6 for i in range(10)])
 yy=np.array(r['latY'])*ih/2200
 Y=np.array([yy,np.ones(len(yy))]).T
 lin=least(Y,lat); me=least(Y,merc(lat))
 # Choose whichever empirical ruler model fits best; chart apparent latitude
 # intervals nearly equal. Retain both diagnostic residuals.
 linerr=rms(Y@lin-lat); meerr=rms(invmerc(Y@me)-lat)
 use_merc=meerr<linerr
 print('\nSHEET',k, 'lon RMS deg',rms(X@lo-lon),'lat linear RMS deg',linerr,'lat Mercator RMS deg',meerr,'selected','Mercator' if use_merc else 'linear')
 print('lon leave-one-out RMS',rms([X[i]@least(np.delete(X,i,axis=0),np.delete(lon,i))-lon[i] for i in range(len(lon))]))
 pred=[]
 for i in range(len(lat)):
  b=least(np.delete(Y,i,axis=0),np.delete(merc(lat) if use_merc else lat,i))
  v=Y[i]@b;pred.append((invmerc(v) if use_merc else v)-lat[i])
 print('lat leave-one-out RMS',rms(pred))
 coeff=me if use_merc else lin
 def xy_to_ll(x,y):
  ll=lo@[x,y,1]
  y0=y-r['slope']*(x-r['latX'])
  val=coeff@[y0,1]
  return float(ll),float(invmerc(val) if use_merc else val)
 def ll_to_xy(lon,lat):
  z=float(merc(lat) if use_merc else lat)
  y0=(z-coeff[1])/coeff[0]
  x=(lon-lo[2]-lo[1]*(y0-r['slope']*r['latX']))/(lo[0]+lo[1]*r['slope'])
  y=y0+r['slope']*(x-r['latX'])
  return float(x),float(y)
 # Stable visual controls independently picked from chart, rough positions
 # not used to fit. Reference approximate modern city or island centroid coordinates.
 controls=(
 [('Hanko peninsula tip', (555,468), (22.94,59.81)),('Tallinn old city', (1106,851),(24.75,59.44)),('Helsinki town', (1241,332),(24.95,60.17)),('Porvoo town',(1482,236),(25.66,60.39))]
 if k=='west' else
 [('Hogland island centre',(332,506),(27.0,60.05)),('Kronstadt island eastern tip',(1229,615),(29.78,59.99)),('Narva river mouth',(657,919),(28.04,59.46)),('Hamina fort',(438,191),(27.20,60.57)),('Vyborg town',(928,123),(28.73,60.71)),('Petersburg delta',(1378,650),(30.24,59.94))])
 d=ImageDraw.Draw(im)
 # modern detailed coast plotted green; current game land outline red. Clip lines to chart frame.
 for shape_set,color in [(game_lonlat,(206,60,46)),(modern,(14,110,95))]:
  for pol in geoms(shape_set):
   for ring in [pol.exterior,*pol.interiors]:
    pts=[ll_to_xy(*q[:2]) for q in ring.coords]
    # split at huge jumps and draw only within frame, PIL clips outside
    d.line(pts,fill=color,width=2)
 for name,xy,ll in controls:
  estimate=xy_to_ll(*xy); dist=111.2*math.hypot((estimate[0]-ll[0])*math.cos(math.radians(ll[1])),estimate[1]-ll[1])
  print(name,'chart ruler estimate', tuple(round(x,4) for x in estimate),'reference',ll,'approx residual km',round(dist,2))
  tx,ty=ll_to_xy(*ll)
  d.line([xy,(tx,ty)],fill=(40,40,200),width=2);d.ellipse((xy[0]-4,xy[1]-4,xy[0]+4,xy[1]+4),fill=(40,40,200));d.ellipse((tx-4,ty-4,tx+4,ty+4),outline=(40,40,200),width=2)
  d.text((xy[0]+5,xy[1]+5),name,fill=(40,40,200),stroke_width=1,stroke_fill=(255,255,255))
 d.rectangle((0,0,415,35),fill='white');d.text((5,3),'RED current game  /  GREEN modern Natural Earth\nBLUE approximate chart vs independent reference',fill='black')
 im.save('regional-'+k+'-overlay.jpg',quality=94)
 out[k]={'longitudeFit':lo.tolist(),'latitudeFit':coeff.tolist(),'model':'mercator' if use_merc else 'linear','rulerLonRmsDegrees':rms(X@lo-lon),'rulerLatRmsDegrees':min(linerr,meerr),'controlPoints':controls}
# Current route conflicts within observed modern baseline; no changes made.
for key,r in atlas['sea'].items():
 path=LineString([(v['x'],v['y']) for v in r['points']]);local=path.intersection(transform(proj,window))
 if local.is_empty:continue
 cross=local.intersection(m).length
 if cross>.02:print('modern dry overlap',key,round(cross,3),'of',round(local.length,3))
print('NOT FOR PLAYABLE GEOMETRY: ruler fit only, independent controls approximate; chart residuals and historic shoreline must be assessed.')
Path('regional-fit.json').write_text(json.dumps(out,indent=2)+'\n')
