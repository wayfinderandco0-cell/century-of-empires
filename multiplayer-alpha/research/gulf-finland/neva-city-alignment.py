"""Independent historical city chart controls and modern shore comparison; research only."""
import json,math,hashlib
import numpy as np
from PIL import Image,ImageDraw
from pathlib import Path
import rasterio
from rasterio.merge import merge
from rasterio.enums import Resampling
from rasterio.features import shapes
from shapely.geometry import shape,box,Polygon,mapping
from shapely.ops import unary_union,transform
from shapely import make_valid
# Manually read the centers of the named landmarks on the 2193 x 1541 LOC facsimile.
# Approximate positions, not survey points. Coordinate reference facts are CC0 Wikidata.
controls=[
 ('Peter and Paul Cathedral (2)',1125,627,59+57/60+1/3600,30+19/60,'Q736587'),
 ('Winter Palace (5)',1093,760,59+56/60+25/3600,30+18/60+50/3600,'Q182147'),
 ('Cadet Corps / Menshikov Palace (80)',943,769,59+56/60+20/3600,30+17/60+45/3600,'Q975426'),
 ('St Nicholas Cathedral (28)',952,1025,59+55/60+20.57/3600,30+18/60+.47/3600,'Q1637128'),
 ('Smolny Cathedral (62)',1709,692,59+56/60+55.95/3600,30+23/60+44.12/3600,'Q2281502')]
c=111320*math.cos(math.radians(59.95));d=111320
pix=np.array([[x,y,1] for n,x,y,lt,ln,q in controls])
met=np.array([[(ln-30.3)*c,(lt-59.95)*d] for n,x,y,lt,ln,q in controls])
m=np.linalg.lstsq(pix,met,rcond=None)[0]
fit=np.linalg.norm(pix@m-met,axis=1);loo=np.array([np.linalg.norm(pix[i]@np.linalg.lstsq(np.delete(pix,i,axis=0),np.delete(met,i,axis=0),rcond=None)[0]-met[i]) for i in range(len(controls))])
def llxy(lon,lat):
 lon=np.asarray(lon);lat=np.asarray(lat);a=np.column_stack(((lon.ravel()-30.3)*c,(lat.ravel()-59.95)*d))
 b=(a-m[2])@np.linalg.inv(m[:2]);return b[:,0].reshape(lon.shape),b[:,1].reshape(lat.shape)
def xyll(x,y):
 x=np.asarray(x);y=np.asarray(y);a=np.column_stack((x.ravel(),y.ravel(),np.ones(x.size)))@m
 return (a[:,0]/c+30.3).reshape(x.shape),(a[:,1]/d+59.95).reshape(y.shape)
def parts(g):
 if g.geom_type=='Polygon':yield g
 elif hasattr(g,'geoms'):
  for z in g.geoms:yield from parts(z)
files=[rasterio.open(x) for x in sorted(Path('.').glob('worldcover-*.tif'))]
arr,tr=merge(files,bounds=(30.13,59.88,30.44,60.02),res=1/1200,resampling=Resampling.mode);arr=arr[0]
water=unary_union([make_valid(shape(g)) for g,v in shapes((arr==80).astype('uint8'),mask=arr==80,transform=tr)])
wet=transform(llxy,water)
# Overlay current shore on 1776 source while preserving source artwork, visual review only.
im=Image.open('city1776-25.jpg').convert('RGB')
overlay=Image.new('RGBA',im.size);dr=ImageDraw.Draw(overlay)
clip=box(332,100,1830,1410)
for g in parts(wet.intersection(clip)):
 dr.line(list(g.exterior.coords),fill=(0,115,255,220),width=3)
 for h in g.interiors:dr.line(list(h.coords),fill=(0,115,255,220),width=3)
for row,err in zip(controls,fit):
 n,x,y,lt,ln,q=row;px,py=llxy(ln,lt)
 px=float(px);py=float(py)
 dr.line((x,y,px,py),fill='purple',width=3)
 dr.ellipse((x-5,y-5,x+5,y+5),fill='red')
 dr.ellipse((px-4,py-4,px+4,py+4),fill='yellow')
 dr.text((x+7,y+7),n,fill='black',stroke_width=2,stroke_fill='white')
im=Image.alpha_composite(im.convert('RGBA'),overlay).convert('RGB')
d0=ImageDraw.Draw(im);d0.rectangle((332,95,1375,140),fill='white');d0.text((345,100),'Blue: 2021 water boundary; red: manual historical label; yellow: fitted modern coordinate. Research only.',fill='black')
im.save('neva-city-modern-overlay.jpg',quality=95)
# West shoreline extent is near map margin and outside fit control envelope;
# do not assume the whole modern reclaimed area is covered by historical map.
from shapely.geometry import MultiPoint
hull=MultiPoint([(x,y) for n,x,y,lt,ln,q in controls]).convex_hull
out={'status':'research only; no runtime geometry edit','original':'https://www.loc.gov/item/77695833/','source_sha256':hashlib.sha256(Path('city1776-25.jpg').read_bytes()).hexdigest(),'coordinate_facts':'Wikidata CC0; individual Q identifiers listed','controls':[{'name':n,'source_pixel':[x,y],'lat':lt,'lon':ln,'wikidata':'https://www.wikidata.org/wiki/'+q,'fit_error_m':float(fit[i]),'leave_one_out_error_m':float(loo[i])} for i,(n,x,y,lt,ln,q) in enumerate(controls)],'fit_rms_m':float(np.sqrt(np.mean(fit**2))),'loo_rms_m':float(np.sqrt(np.mean(loo**2))),'max_heldout_m':float(max(loo)),'affine_pixel_to_local_metres':m.tolist(),'west_shore_outside_control_hull_pixels':float(hull.distance(shape({'type':'Point','coordinates':[345,765]}))),'source_bounds':'map frame clips portions of western shore; extrapolation not a surveyed historical boundary','modern_source':'ESA WorldCover 2021 v200 CC BY4, dominant 1/1200 degree; see research source notes', 'warning':'Modern shore is for visual comparison only. No water cut is authorized by this alignment.'}
Path('neva-city-alignment.json').write_text(json.dumps(out,separators=(',',':'))+'\n')
print(json.dumps(out,indent=2))
for f in files:f.close()
