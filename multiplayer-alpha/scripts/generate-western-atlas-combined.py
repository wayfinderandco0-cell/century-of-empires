#!/usr/bin/env python3
"""Reusable atlas ornament: source-informed, deliberately schematic landscape.
No claimed historical parcel boundaries or forest survey; no gameplay changes."""
import hashlib,json,re,math
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter,distance_transform_edt
from scipy.spatial import cKDTree
from PIL import Image,ImageDraw
root=Path(__file__).resolve().parents[1]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
load=lambda p:json.loads((root/p).read_text())
world=load('data/world.json');atlas=load('data/route-atlas-1780.json');travel=load('data/land-travel-geography-1780.json')
src=root/'public/assets/map/atlas-relief-1780.webp'
assert sha(src)==atlas['terrain']['assetSha256']
rng=np.random.default_rng(17800618)
X,Y,W,H,S=238,462,350,204,4
size=W*S,H*S
def mask(paths):
 im=Image.new('L',size);d=ImageDraw.Draw(im)
 for p in paths:
  for ring in p.split('M'):
   pts=[((float(a)-X)*S,(float(b)-Y)*S) for a,b in re.findall(r'(-?[\d.]+),(-?[\d.]+)',ring)]
   if len(pts)>2:d.polygon(pts,fill=255)
 return np.asarray(im)>0
dry=mask([world['landPath']])&~mask(atlas['hydrography']['extraInlandDetail']['lakes'].values())
oldforest=mask([r['path'] for r in world['regions'] if r['terrain']=='forest'])
def noise(units):
 a=rng.random((math.ceil(H/units)+2,math.ceil(W/units)+2),dtype=np.float32)
 return np.array(Image.fromarray(a).resize(size,Image.Resampling.BICUBIC))
a=np.asarray(Image.open(src).convert('RGB').crop((2*X,2*Y,2*(X+W),2*(Y+H))).resize(size,Image.Resampling.BICUBIC),dtype=np.float32)
green=np.clip((a[:,:,1]-a[:,:,0]-5)/12,0,1)*np.clip((a[:,:,1]-a[:,:,2]-18)/22,0,1)
green=gaussian_filter(green,1.5*S)
wide=noise(19);medium=noise(7);fine=noise(2.9)
# Avoid painting artificial forest on water, existing classified forest, settled
# areas, and high-elevation saturated relief. Green signal is idealized cover only.
points=[travel['landAccessAnchors'].get(r['id'],r) for r in world['regions']]+atlas['landmarks']+list(atlas['portApproaches'].values())
points=[(p['x'],p['y']) if isinstance(p,dict) else p for p in points]
yy,xx=np.indices((size[1],size[0]),dtype=np.float32);gx=xx/S+X;gy=yy/S+Y
dist=cKDTree(points).query(np.column_stack((gx.ravel(),gy.ravel())),workers=2)[0].reshape(gx.shape)
clear=np.clip((dist-3.4)/4.4,0,1)
edge=np.clip(distance_transform_edt(dry)/S/1.4,0,1)
# Avoid rectangular crop seams by tapering both surface and vegetation.
taper=np.clip(np.minimum.reduce([xx/S,yy/S,W-xx/S,H-yy/S])/13,0,1)
support=dry&~oldforest
# Vary density with coarse source signal and coherent regional variability.
wood=np.clip((.54*green+.28*wide+.18*medium-.48)/.27,0,1)**1.15
# Over the source-confirmed Cassini interior, use observed positive forest
# rather than a synthetic cover estimate. A small edge taper and positive
# forest outside the conservative mask prevent an artificial hard cutline.
cassini=root/'docs/sources/cassini/western-cassini-area-mask.png'
m=np.array(Image.open(cassini).convert('RGB'),dtype=np.float32)/255
assert m.shape[:2]==wood.shape
covered=m[:,:,0]>=.99
historical=np.clip((m[:,:,2]-.12)*2.0,0,1)
knownWeight=np.clip(distance_transform_edt(covered)/S/8.0,0,1)
wood=np.maximum(wood*(1-knownWeight),historical)
wood*=support*clear*taper*edge
# Small schematic field patches, not surveyed property lines. Establish seed
# orientation and curving boundaries through correlated distortion, no grid.
seeds=[];step=5.6
for y in np.arange(-step,H+step,step):
 for x in np.arange(-step,W+step,step):
  seeds.append((x+rng.uniform(-2.5,2.5),y+rng.uniform(-2.5,2.5)))
warpX=xx/S+(medium-.5)*4.2;warpY=yy/S+(wide-.5)*5
d,idx=cKDTree(seeds).query(np.column_stack((warpX.ravel(),warpY.ravel())),k=2,workers=2)
idx=idx[:,0].reshape(gx.shape);boundary=(d[:,1]-d[:,0]).reshape(gx.shape)
palette=np.array([[166,139,82],[194,162,97],[123,136,85],[206,183,119],[153,137,99],[188,171,127]],np.uint8)
col=palette[rng.integers(0,len(palette),len(seeds))][idx].astype(np.float32)
orient=rng.uniform(-math.pi,math.pi,len(seeds))[idx]
plow=np.sin((warpX*np.cos(orient)+warpY*np.sin(orient))*5.0+medium*4)
grain=(noise(.40)-.5)*25+(fine-.5)*16+plow*7
col+=grain[:,:,None]
# No claimed surveyed fields. Restrained patchwork visible under politics ink.
fields=(1-wood)*np.clip((.72*green+.28*medium-.15)*1.35,.12,1)*clear*edge*taper*support
line=np.exp(-boundary*3.2)*fields
alpha=np.clip(46+fields*63,0,102)*fields
col-=line[:,:,None]*13
rgba=np.zeros((size[1],size[0],4),np.uint8)
rgba[:,:,:3]=np.clip(col,0,255).astype(np.uint8);rgba[:,:,3]=np.rint(alpha).astype(np.uint8)
rgba[rgba[:,:,3]==0,:3]=0
art=Image.fromarray(rgba,'RGBA')
# Mixed original oblique hand-painted grove specimens, on organic margins.
sheet=Image.open(root/'docs/art/painted-groves-source.webp').convert('RGBA');stamps=[]
for row in range(3):
 for c in range(4):
  p=sheet.crop((round(c*sheet.width/4),round(row*sheet.height/3),round((c+1)*sheet.width/4),round((row+1)*sheet.height/3)))
  stamps.append(p.crop(p.getchannel('A').getbbox()))
groveLayer=Image.new('RGBA',size);centers=[]
for y in np.arange(1.5,H,3.3):
 for x in np.arange(1.5,W,3.3):
  cx=x+rng.uniform(-1.4,1.4);cy=y+rng.uniform(-1.4,1.4)
  ix,iy=int(cx*S),int(cy*S)
  if not (0<=ix<size[0] and 0<=iy<size[1]):continue
  val=wood[iy,ix]
  if val<.18 or rng.random()>min(1,val*1.55):continue
  centers.append((cx,cy,rng.uniform(4.7,8.8)*(1+val*.2),int(rng.integers(0,12))))
for x,y,w,i in sorted(centers,key=lambda v:v[1]):
 st=stamps[i];pw=round(w*S);ph=round(pw*st.height/st.width)
 groveLayer.alpha_composite(st.resize((pw,ph),Image.Resampling.LANCZOS),(round(x*S-pw/2),round(y*S-ph/2)))
g=np.array(groveLayer);matrix=np.array([[1,-.10,0,-.025],[0,1.08,0,-.025],[0,0,.90,-.025]],np.float32)
g[:,:,:3]=np.rint(np.clip(g[:,:,:3].astype(np.float32)@matrix[:,:3].T+matrix[:,3]*255,0,255)).astype(np.uint8)
g[:,:,3]=np.rint(g[:,:,3].astype(float)*np.clip(wood*1.8,0,1)).astype(np.uint8);g[g[:,:,3]<9,:]=0
assert not np.any((g[:,:,3]>0)&(knownWeight>=.999)&(m[:,:,2]==0)), 'source-interior grove pigment outside positive support'
sourceGroundedPixels=int(np.count_nonzero((g[:,:,3]>0)&(knownWeight>=.999)))
art.alpha_composite(Image.fromarray(g,'RGBA'))
result=np.array(art);result[~support,:]=0
# Bounded alpha palette keeps the single tile within the unchanged delivery cap.
result[:,:,3]=np.rint(result[:,:,3].astype(float)/24).clip(0,10).astype(np.uint8)*24;result[result[:,:,3]==0,:3]=0
dest=root/'public/assets/map/period-baked-western-cassini-channel-landscape-1780.webp'
Image.fromarray(result,'RGBA').save(dest,format='WEBP',quality=46,alpha_quality=100,method=6)
# Lossy alpha compression cannot add inland-water spill, enforce exact alpha if necessary.
decode=np.asarray(Image.open(dest).convert('RGBA'))
if np.any(decode[:,:,3][~support]>0):
 Image.fromarray(result,'RGBA').save(dest,format='WEBP',quality=48,alpha_quality=100,method=6)
 decode=np.asarray(Image.open(dest).convert('RGBA'))
assert np.all(decode[:,:,3][~support]==0)
assert dest.stat().st_size<=200000, dest.stat().st_size
m=dict(x=X,y=Y,width=W,height=H,scale=S,source=atlas['terrain']['source'],sourceSha256=sha(src),groveSourceSha256=sha(root/'docs/art/painted-groves-source.webp'),cassiniMaskSha256=sha(cassini),cassiniDataSha256='1c994f29a6f285e273f6eeb5ac869bee24d7606a8090734dfe93397553f6c551',coastWorldSha256=sha(root/'data/world.json'),coastSourceSha256=sha(root/'data/channel-coast-cutonly-1780-source.json'),sourceCoveragePixels=int(covered.sum()),sourceGroundedGrovePixels=sourceGroundedPixels,sourcePositiveAreaPixels=round(float(m[:,:,1].sum()),3),nature='Source-informed Cassini survey in covered France; schematic generalized relief interpretation outside, all fields illustrative; not precise forest or property extent',path='/assets/map/'+dest.name,sha256=sha(dest),bytes=dest.stat().st_size,centers=len(centers),alphaPixels=int((decode[:,:,3]>0).sum()),dryPixels=int(dry.sum()),maxOpacity=int(decode[:,:,3].max()))
(root/'docs/atlas-western-atlas-combined.json').write_text(json.dumps(m,indent=2)+'\n')
print(m)
