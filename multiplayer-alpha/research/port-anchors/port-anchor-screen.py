"""Read-only source diagnostic; 2021 land cover does not prove 1780 shoreline."""
from osgeo import gdal
import numpy as np,math,json,hashlib,sys
from pathlib import Path
base=Path(sys.argv[1])
world=json.loads((base/'data/world.json').read_text());atlas=json.loads((base/'data/route-atlas-1780.json').read_text());p=atlas['projection']
def ll(x,y):return ((x-p['xOffset'])/p['xScale'],math.degrees(2*math.atan(math.exp((y-p['yOffset'])/p['yScale']))-math.pi/2))
records=[]
for id,tile in [('ragusa','N42E018'),('larnaca','N33E033')]:
 r=next(r for r in world['regions'] if r['id']==id); a=atlas['portApproaches'][id];f=Path(f'WorldCover-{tile}.tif');d=gdal.Open(str(f));assert d
 tr=d.GetGeoTransform();assert tr[2]==tr[4]==0
 def point(label,lon,lat):
  pixel=int(math.floor((lon-tr[0])/tr[1]));row=int(math.floor((lat-tr[3])/tr[5]));n=200
  assert pixel>=n and row>=n and pixel+n<d.RasterXSize and row+n<d.RasterYSize
  a=d.ReadAsArray(pixel-n,row-n,2*n+1,2*n+1);assert a.shape==(2*n+1,2*n+1)
  xx=tr[0]+(np.arange(pixel-n,pixel+n+1)+.5)*tr[1];yy=tr[3]+(np.arange(row-n,row+n+1)+.5)*tr[5]
  dist=np.hypot((xx[None,:]-lon)*111320*math.cos(math.radians(lat)),(yy[:,None]-lat)*111132)
  dry=~np.isin(a,[0,80]);wet=a==80
  dmin=lambda mask:float(np.min(dist[mask])) if np.any(mask) else None
  return {'label':label,'lon':lon,'lat':lat,'sampleClass':int(a[n,n]),'nearestDryCellCenterM':dmin(dry),'nearestPermanentWaterCellCenterM':dmin(wet),'classes':{int(k):int(v) for k,v in zip(*np.unique(a,return_counts=True))}}
 records.append({'region':id,'tile':tile,'tileSha256':hashlib.sha256(f.read_bytes()).hexdigest(),'pixelWidthDegrees':tr[1],'pixelHeightDegrees':tr[5],'points':[point('town geographic coordinate',r['lon'],r['lat']),point('rendered town anchor',*ll(r['x'],r['y'])),point('existing offshore approach',*ll(a['x'],a['y']))]})
print(json.dumps(records,indent=2))
Path('port-anchor-screen.json').write_text(json.dumps({'source':'ESA WorldCover 2021 v200, CC BY 4.0, 10m native modern land-cover grid; class80 permanent water; not historical position or survey accuracy. Window 401x401 pixels; distances approximate local meters to cell center.','records':records},indent=2)+'\n')
