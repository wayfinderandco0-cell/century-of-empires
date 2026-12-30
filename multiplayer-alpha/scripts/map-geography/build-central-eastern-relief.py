"""Measured Central/Eastern Europe non-overlapping detail terrain. Optional visual overlays only."""
from pathlib import Path
import json,hashlib,math,sys,numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
P=Path(sys.argv[1]).resolve();OUT=Path(sys.argv[2]).resolve();OUT.mkdir(parents=True,exist_ok=True)
SOURCES=json.loads((Path(__file__).resolve().parents[2]/'data/central-eastern-relief-1780-source.json').read_text())['sourceTiles']
# Shared edges within this batch receive continuous relief; old-art rectangles remain physically disjoint.
rectangles=[
('northwest-russia',1120,0,1310,240),('northeast-russia',1310,0,1500,240),
('upper-volga',1120,240,1310,480),('east-russia',1310,240,1500,480),
('north-germany',550,480,775,540),('north-poland',775,480,1000,540),
('central-germany',550,540,707,590),('southern-poland',774,540,1000,567),
('western-ukraine',1000,480,1250,675),('eastern-ukraine',1250,480,1500,675),
('italy',550,665,704,818),('upper-adriatic',704,620,774,818),
('balkans',774,675,1000,818),('greece',774,818,1000,925),
('southern-adriatic',612,818,774,925),('western-anatolia',1000,675,1250,925),
('eastern-anatolia',1250,675,1500,925),('southwestern-europe',330,719,550,818)]
oldAtlas=json.loads(Path(sys.argv[3]).read_text());old=oldAtlas['regionalRelief']
for name,x0,y0,x1,y1 in rectangles:
 for a in old:assert x0>=a['x']+a['width']or x1<=a['x']or y0>=a['y']+a['height']or y1<=a['y'],(name,a['path'])
for i,(n,x0,y0,x1,y1)in enumerate(rectangles):
 for m,u0,v0,u1,v1 in rectangles[i+1:]:assert x0>=u1 or x1<=u0 or y0>=v1 or y1<=v0,(n,m)
X0,Y0,X1,Y1=330,0,1500,925;S=3
x=X0+(np.arange((X1-X0)*S)+.5)/S;y=Y0+(np.arange((Y1-Y0)*S)+.5)/S
p=oldAtlas['projection'];lon=(x-p['xOffset'])/p['xScale'];lat=np.degrees(2*np.arctan(np.exp((y-p['yOffset'])/p['yScale']))-np.pi/2)
row=(75-lat)*240-.5;col=(lon-0)*240-.5;ii=np.floor(row).astype(int);jj=np.floor(col).astype(int);a=(row-ii).astype(np.float32);c=(col-jj).astype(np.float32)
# Sample all source tiles into a continuous grid, using only needed rectangular output.
z=np.zeros((len(y),len(x)),np.float32);weight=np.zeros_like(z)
for name,h in SOURCES.items():
 f=P/(name+'.tif');assert hashlib.sha256(f.read_bytes()).hexdigest()==h
 north=int(name[1:3]);west=int(name[4:7])*(-1 if name[3]=='W' else 1);e=np.asarray(Image.open(f),dtype=np.float32);assert e.shape==(3600,3600);r=(75-north)*240;k=west*240
 for di,wi in [(0,1-a),(1,a)]:
  for dj,wj in [(0,1-c),(1,c)]:
   ri=ii+di-r;cj=jj+dj-k;I=np.where((ri>=0)&(ri<3600))[0];J=np.where((cj>=0)&(cj<3600))[0];ix=np.ix_(I,J);w=wi[I,None]*wj[None,J];z[ix]+=e[ri[I,None],cj[None,J]]*w;weight[ix]+=w
 del e
mask=np.zeros_like(z,dtype=bool)
for name,x0,y0,x1,y1 in rectangles:mask[(y0-Y0)*S:(y1-Y0)*S,(x0-X0)*S:(x1-X0)*S]=True
# Strict source coverage on all output pixels; margin beyond x/y edges omitted only for gradient.
assert np.allclose(weight[mask],1,atol=1e-5),(weight[mask].min(),weight[mask].max())
del weight
dy,dx=np.gradient(z);sx=dx/145;sy=dy/145;del dx,dy
diff=np.clip((.40*sx+.50*sy+.766)/np.sqrt(1+sx*sx+sy*sy)-.766,-.60,.36);del sx,sy
# Pad outside the grid so external world edges feather smoothly without artificial cliffs.
edge=distance_transform_edt(np.pad(mask,1))[1:-1,1:-1]/S;fade=np.clip(edge/16,0,1).astype(np.float32);del edge
fade=fade*fade*(3-2*fade)
alpha=np.round(np.clip(np.abs(diff)*108*fade,0,46)/3)*3;del fade
rgba=np.zeros((*z.shape,4),np.uint8);rgba[:,:,:3]=np.where(diff[:,:,None]>=0,np.array([255,245,216],dtype=np.uint8),np.array([38,50,46],dtype=np.uint8));rgba[:,:,3]=alpha.astype(np.uint8);rgba[(z<=0)|~mask,3]=0;del z,diff,alpha
tiles=[]
for name,x0,y0,x1,y1 in rectangles:
 w,h=x1-x0,y1-y0;fname=f'central-eastern-relief-{name}-1780.webp';f=OUT/fname;part=rgba[(y0-Y0)*S:(y1-Y0)*S,(x0-X0)*S:(x1-X0)*S];Image.fromarray(part,'RGBA').save(f,'WEBP',lossless=True,method=6,exact=True);assert np.array_equal(np.asarray(Image.open(f))[:,:,3],part[:,:,3]);tiles.append(dict(path='/assets/map/'+fname,x=x0,y=y0,width=w,height=h,pixelWidth=w*S,pixelHeight=h*S,source='etopo2022CentralEasternEurope',assetSha256=hashlib.sha256(f.read_bytes()).hexdigest(),bytes=f.stat().st_size,note='Continuous measured physical terrain; detail-only, existing geographic ownership layers unchanged.',detailOnly=True))
print('tiles',len(tiles),'bytes',sum(t['bytes']for t in tiles),'area',sum(t['width']*t['height']for t in tiles),'nonzero alpha',int((rgba[:,:,3]>0).sum()),'alpha max',rgba[:,:,3].max())
(OUT/'relief-metrics.json').write_text(json.dumps(tiles,indent=2))
