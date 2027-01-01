"""Independent 1792 city chart fit, no runtime changes; compare modern shore and 1776."""
import json,math,hashlib
import numpy as np
from PIL import Image,ImageDraw
from pathlib import Path
import rasterio
from rasterio.merge import merge
from rasterio.enums import Resampling
from rasterio.features import shapes
from shapely.geometry import shape,box,Polygon,mapping,MultiPoint,Point
from shapely.ops import unary_union,transform
from shapely import make_valid
source='https://commons.wikimedia.org/wiki/File:План_столичного_города_Санкт-Петербурга_1792_г.jpg'
# Center of named features manually read on 2500px wide local preview (not survey points).
controls=[
 ('Peter and Paul Cathedral (134)',1252,565,59+57/60+1/3600,30+19/60,'Q736587'),
 ('Winter Palace (1)',1216.5,689,59+56/60+25/3600,30+18/60+50/3600,'Q182147'),
 ('Cadet Corps / Menshikov Palace',1096,695,59+56/60+20/3600,30+17/60+45/3600,'Q975426'),
 ('St Nicholas Cathedral (32)',1097,920,59+55/60+20.57/3600,30+18/60+.47/3600,'Q1637128'),
 ('Smolny Cathedral (82)',1771.5,626.5,59+56/60+55.95/3600,30+23/60+44.12/3600,'Q2281502'),
 ('St Andrew Cathedral (116)',1010,671,59+56/60+23/3600,30+16/60+59/3600,'Q152271'),
 ('Annunciation Church (118)',956,590,59+56/60+44.93/3600,30+16/60+27.62/3600,'Q4087752')]
c=111320*math.cos(math.radians(59.95));d=111320
def calibration(ctrl):
 pix=np.array([[x,y,1] for n,x,y,lt,ln,q in ctrl])
 met=np.array([[(ln-30.3)*c,(lt-59.95)*d] for n,x,y,lt,ln,q in ctrl])
 m=np.linalg.lstsq(pix,met,rcond=None)[0]
 fit=np.linalg.norm(pix@m-met,axis=1);loo=np.array([np.linalg.norm(pix[i]@np.linalg.lstsq(np.delete(pix,i,axis=0),np.delete(met,i,axis=0),rcond=None)[0]-met[i]) for i in range(len(ctrl))])
 return m,fit,loo
m,fit,loo=calibration(controls)
def llxy(lon,lat):
 lon=np.asarray(lon);lat=np.asarray(lat);a=np.column_stack(((lon.ravel()-30.3)*c,(lat.ravel()-59.95)*d))
 b=(a-m[2])@np.linalg.inv(m[:2]);return b[:,0].reshape(lon.shape),b[:,1].reshape(lat.shape)
def xyll(x,y,coef=m):
 x=np.asarray(x);y=np.asarray(y);a=np.column_stack((x.ravel(),y.ravel(),np.ones(x.size)))@coef
 return (a[:,0]/c+30.3).reshape(x.shape),(a[:,1]/d+59.95).reshape(y.shape)
def parts(g):
 if g.geom_type=='Polygon':yield g
 elif hasattr(g,'geoms'):
  for z in g.geoms:yield from parts(z)
files=[rasterio.open(x) for x in sorted(Path('.').glob('worldcover-*.tif'))]
arr,tr=merge(files,bounds=(30.13,59.88,30.44,60.02),res=1/1200,resampling=Resampling.mode);arr=arr[0]
water=unary_union([make_valid(shape(g)) for g,v in shapes((arr==80).astype('uint8'),mask=arr==80,transform=tr)])
wet=transform(llxy,water)
im=Image.open('city1792-preview.jpg').convert('RGB')
overlay=Image.new('RGBA',im.size);dr=ImageDraw.Draw(overlay)
clip=box(405,20,2100,1520)
for g in parts(wet.intersection(clip)):
 dr.line(list(g.exterior.coords),fill=(0,115,255,220),width=3)
 for h in g.interiors:dr.line(list(h.coords),fill=(0,115,255,220),width=3)
for row,err in zip(controls,fit):
 n,x,y,lt,ln,q=row;px,py=llxy(ln,lt);px=float(px);py=float(py)
 dr.line((x,y,px,py),fill='purple',width=3)
 dr.ellipse((x-5,y-5,x+5,y+5),fill='red')
 dr.ellipse((px-4,py-4,px+4,py+4),fill='yellow')
 dr.text((x+7,y+7),n,fill='black',stroke_width=2,stroke_fill='white')
# The old 1776 sheet's five-control fit; add manually identified western church (73) without fitting
# the shoreline itself. Compare residuals and 1792 position to independently validate.
orig=json.loads(Path('neva-city-alignment.json').read_text())
oldctrl=[(r['name'],*r['source_pixel'],r['lat'],r['lon'],r['wikidata'].split('/')[-1]) for r in orig['controls']]
oldctrl.append(('Annunciation Church (73)',790,657,controls[-1][3],controls[-1][4],'Q4087752'))
oldm,oldfit,oldloo=calibration(oldctrl)
# Western old shoreline points read separately from each historical map. These are rough shoreline samples.
# Restrict the comparison to the southern and southwest arc (both charts cover it).
oldpts=np.array([(337,706),(354,827),(405,860),(477,909),(545,1012),(615,1054),(642,1051)])
newpts=np.array([(558,603),(565,671),(590,738),(645,788),(706,817),(770,897),(820,929)])
lon,lat=xyll(oldpts[:,0],oldpts[:,1],oldm)
nx,ny=llxy(lon,lat)
dr.line(list(zip(nx,ny)),fill=(170,0,200,230),width=4)
for xx,yy in zip(nx,ny):dr.ellipse((xx-4,yy-4,xx+4,yy+4),fill='magenta')
dr.line([tuple(v) for v in newpts],fill=(0,145,55,245),width=4)
im=Image.alpha_composite(im.convert('RGBA'),overlay).convert('RGB')
d0=ImageDraw.Draw(im);d0.rectangle((405,20,1650,58),fill='white');d0.text((418,26),'Blue: 2021 water boundary. Magenta: 1776 sampled west shore. Green: 1792 sampled west shore. Research only.',fill='black')
im.save('neva-city-1792-modern-overlay.jpg',quality=95)
hull=MultiPoint([(x,y) for n,x,y,lt,ln,q in controls]).convex_hull
out={'status':'read-only independent historical source comparison; no gameplay geometry edit','source':source,'original_sha256':hashlib.sha256(Path('city1792.jpg').read_bytes()).hexdigest(),'preview_dimensions':im.size,'controls':[{'name':n,'source_pixel':[x,y],'lat':lt,'lon':ln,'wikidata':'https://www.wikidata.org/wiki/'+q,'fit_error_m':float(fit[i]),'leave_one_out_error_m':float(loo[i])} for i,(n,x,y,lt,ln,q) in enumerate(controls)],'fit_rms_m':float(np.sqrt(np.mean(fit**2))),'loo_rms_m':float(np.sqrt(np.mean(loo**2))),'max_heldout_m':float(max(loo)),'affine_pixel_to_local_metres':m.tolist(),'west_shore_outside_control_hull_pixels':float(hull.distance(Point(558,603))),'old_1776_additional_control':{'name':'Annunciation Church (73)','pixel':[790,657],'wikidata':'https://www.wikidata.org/wiki/Q4087752','fit_rms_m':float(np.sqrt(np.mean(oldfit**2))),'loo_rms_m':float(np.sqrt(np.mean(oldloo**2))),'heldout_max_m':float(max(oldloo)),'affine_pixel_to_local_metres':oldm.tolist()},'west_shore_1776_to_1792_pixels':list(map(list,zip(nx,ny))),'west_shore_1792_sample_pixels':newpts.tolist(),'modern_source':'ESA WorldCover 2021 v200 CC BY4, dominant 1/1200 degree; see source notes','research_warning':'12 years after campaign opening; approximate control coordinates. Major source corroboration only. Annotation line is not polygon; no route or terrain code changed.'}
Path('neva-city-1792-alignment.json').write_text(json.dumps(out,separators=(',',':'))+'\n');print(json.dumps(out,indent=2))
for f in files:f.close()
