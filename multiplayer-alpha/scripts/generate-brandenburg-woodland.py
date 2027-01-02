#!/usr/bin/env python3
"""Derive an illustration from the 1767–1787 Brandenburg forestry survey.
No province class, game data, or existing imagery is modified."""
import hashlib,json,re,math
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter, distance_transform_edt
root=Path(__file__).resolve().parents[1]
src=root/'docs/sources/brandenburg/historic-forests.png'
legend=root/'docs/sources/brandenburg/legend.png'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(src)=='a5783caa0cb052c995a39e4f78ba897719fe8552f7839681c157833e271f87bb'
assert sha(legend)=='204762e5853e1c85ddf6744cbf6a575b000e2d62c29855cb247ae3fb7c0ce4f9'
world=json.loads((root/'data/world.json').read_text()); atlas=json.loads((root/'data/route-atlas-1780.json').read_text())
travel=json.loads((root/'data/land-travel-geography-1780.json').read_text())
X,Y,W,H,S=610,487,96,69,6
size=(W*S,H*S)
def draw_mask(paths):
 im=Image.new('L',size);d=ImageDraw.Draw(im)
 for p in paths:
  for ring in p.split('M'):
   pts=[((float(x)-X)*S,(float(y)-Y)*S) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',ring)]
   if len(pts)>2:d.polygon(pts,fill=255)
 return np.asarray(im)>0
valid=draw_mask([world['landPath']])&~draw_mask(atlas['hydrography']['extraInlandDetail']['lakes'].values())
# Existing forest polygons are deliberately excluded: they already have the original painted groves.
valid &= ~draw_mask([p['path'] for p in world['regions'] if p['terrain']=='forest'])
source=np.asarray(Image.open(src).convert('RGBA'))
# Closed forest, wet closed forest, three light woodland classes, and scrub.
# Sandy heath is NOT represented as woodland, nor is the black boundary or unclassified/no data.
colors=[((179,217,140),1.),((140,179,102),.94),((191,191,64),.50),((217,217,89),.50),((230,230,128),.36),((204,230,128),.30)]
m=np.zeros(source.shape[:2],np.float32)
for c,v in colors:
 m[(source[:,:,3]==255)&(np.max(np.abs(source[:,:,:3].astype(np.int16)-np.array(c)),axis=2)<=4)]=v
lon=(X+(np.arange(size[0])+.5)/S-334.7152226720648)/24.79352226720648
lat=(2*np.arctan(np.exp((Y+(np.arange(size[1])+.5)/S-1376.8951281067657)/-793.4130605061828))-np.pi/2)*180/np.pi
u=np.floor((lon-11.227334)/(14.753283-11.227334)*1000).astype(int)
v=np.floor((53.566658-lat)/(53.566658-51.310826)*1000).astype(int)
m=m[np.clip(v,0,999)[:,None],np.clip(u,0,999)[None,:]]
m[(v<0)|(v>=1000),:]=0;m[:,(u<0)|(u>=1000)]=0;m*=valid
# Small gaps caused by source polygon outlines are not filled. Paint shadow only within verified coverage.
source_support=m>0
# Atlas illustration generalizes the source to the game scale: do not preserve ink outlines as jagged cutouts.
# Allow at most one map unit of feathering around documented forest, never into water or existing forest class.
dist=distance_transform_edt(~source_support)/S
field=gaussian_filter(m,2.5)
coverage=(dist<=1.0)&(field>.07)&valid
soft=np.clip((field-.05)*2.35,0,1)*coverage
rng=np.random.default_rng(17800102)
sheet=Image.open(root/'docs/art/painted-groves-source.webp').convert('RGBA')
stamps=[]
for r in range(3):
 for c in range(4):
  cell=sheet.crop((round(c*sheet.width/4),round(r*sheet.height/3),round((c+1)*sheet.width/4),round((r+1)*sheet.height/3)))
  stamps.append(cell.crop(cell.getchannel('A').getbbox()))
points=[travel['landAccessAnchors'].get(r['id'],r) for r in world['regions']]+atlas['landmarks']+list(atlas['portApproaches'].values())
pts=[(p['x'],p['y']) if isinstance(p,dict) else p for p in points]
centers=[]
for yy in np.arange(1,H,1.25):
 for xx in np.arange(1,W,1.25):
  x=float(xx+rng.uniform(-.48,.48));y=float(yy+rng.uniform(-.48,.48))
  px=int(x*S);py=int(y*S)
  if not (0<=px<size[0] and 0<=py<size[1]):continue
  d=float(soft[py,px])
  if d<.20 or rng.random()>min(1,d*1.34):continue
  if min(math.hypot(x+X-ax,y+Y-ay) for ax,ay in pts)<3.4:continue
  centers.append((x,y,float(rng.uniform(3.0,4.8)),int(rng.integers(0,12))))
wash=np.zeros((*soft.shape,4),np.uint8);wash[:,:,:3]=[80,112,65];wash[:,:,3]=np.rint(soft*39).astype(np.uint8)
art=Image.fromarray(wash,'RGBA')
for x,y,w,i in sorted(centers,key=lambda p:p[1]):
 st=stamps[i];nw=round(w*S);nh=round(nw*st.height/st.width)
 art.alpha_composite(st.resize((nw,nh),Image.Resampling.LANCZOS),(round(x*S-nw/2),round(y*S-nh/2)))
a=np.array(art);matrix=np.array([[1,-.10,0,-.025],[0,1.08,0,-.025],[0,0,.90,-.025]],np.float32)
a[:,:,:3]=np.rint(np.clip(a[:,:,:3].astype(np.float32)@matrix[:,:3].T+matrix[:,3]*255,0,255)).astype(np.uint8)
alpha=a[:,:,3].astype(np.float32)*np.clip(soft*1.2,0,1)
# preserve readable labels and unit anchors with a smooth clearance.
for x,y in pts:
 cx=(x-X)*S;cy=(y-Y)*S
 if -30<cx<size[0]+30 and -30<cy<size[1]+30:
  xx,yy=np.meshgrid(np.arange(size[0]),np.arange(size[1]))
  alpha*=np.clip((np.hypot(xx-cx,yy-cy)/S-1.5)/2.5,0,1)
a[:,:,3]=np.rint(alpha).astype(np.uint8);a[a[:,:,3]<12,:]=0
assert np.all(a[:,:,3][~coverage]==0)
assert np.max(dist[a[:,:,3]>0])<=1.0
dest=root/'public/assets/map/period-baked-brandenburg-woodland-1780.webp'
Image.fromarray(a,'RGBA').save(dest,format='WEBP',quality=64,alpha_quality=100,method=6)
decode=np.asarray(Image.open(dest).convert('RGBA'));assert np.all(decode[:,:,3][~coverage]==0)
manifest=dict(source='Landesbetrieb Forst Brandenburg, Schmettausche Karte (1767–1787)',license='DL-DE BY 2.0',sourceSha256=sha(src),legendSha256=sha(legend),bbox=[11.227334,51.310826,14.753283,53.566658],x=X,y=Y,width=W,height=H,samples=S,centers=len(centers),alphaPixels=int((decode[:,:,3]>0).sum()),path='/assets/map/'+dest.name,sha256=sha(dest),bytes=dest.stat().st_size)
(root/'docs/atlas-brandenburg-woodland.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(manifest)
