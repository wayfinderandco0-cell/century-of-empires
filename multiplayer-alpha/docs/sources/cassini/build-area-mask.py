"""Research-only Cassini survey positive forest mask/coverage, generalized to atlas scale."""
import json,math,hashlib
from PIL import Image,ImageDraw
import numpy as np
from scipy.ndimage import distance_transform_edt,gaussian_filter
X,Y,W,H,S=238,462,350,204,16
size=(W*S,H*S)
def pt(x,y):return ((24.79352226720648*x+334.7152226720648-X)*S,(-793.4130605061828*math.log(math.tan(math.pi/4+y*math.pi/360))+1376.8951281067657-Y)*S)
def mask(path):
 im=Image.new('L',size);d=ImageDraw.Draw(im);a=json.load(open(path,encoding='utf-8-sig'));count=0
 for f in a['features']:
  g=f['geometry']
  if not g:continue
  polys=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']] if g['type']=='Polygon' else []
  for p in polys:
   if not p:continue
   coords=[pt(*coord[:2]) for coord in p[0]]
   if not coords or max(x for x,y in coords)<0 or min(x for x,y in coords)>=size[0] or max(y for x,y in coords)<0 or min(y for x,y in coords)>=size[1]:continue
   d.polygon(coords,fill=255);count+=1
   for ring in p[1:]:d.polygon([pt(*coord[:2]) for coord in ring],fill=0)
 return np.asarray(im)>0,count
f,n=mask('cassini-forests-recal-ign.geojson');c,k=mask('cassini-coverage.geojson')
# source edge uncertainty: conservative source coverage away from margins;
# positive forest polygons remain historic evidence independently of unknown margin.
covered=distance_transform_edt(c)/S>2
# Antialias area at 4 art samples per map unit; source-positive support retains
# graduated forest coverage instead of treating tiny polygons as solid pixels.
target=(W*4,H*4)
cover=np.asarray(Image.fromarray(covered.astype(np.uint8)*255).resize(target,Image.Resampling.BOX))
fraction=np.asarray(Image.fromarray(f.astype(np.uint8)*255).resize(target,Image.Resampling.BOX))
support=gaussian_filter(fraction.astype(np.float32)/255,4*.42)
support*=distance_transform_edt(fraction==0)/4<=1.0
m=np.zeros((target[1],target[0],3),np.uint8);m[:,:,0]=cover;m[:,:,1]=fraction;m[:,:,2]=np.rint(support*255)
Image.fromarray(m,'RGB').save('western-cassini-area-mask.png')
print({'forestsInTile':n,'coveragePolygons':k,'areaFractionSum':float(fraction.sum()/255),'coveredAreaPixels':float(cover.sum()/255),'maskSha256':hashlib.sha256(open('western-cassini-area-mask.png','rb').read()).hexdigest()})
