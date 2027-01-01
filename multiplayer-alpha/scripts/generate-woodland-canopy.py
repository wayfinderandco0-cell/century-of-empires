#!/usr/bin/env python3
"""Original procedural painted canopy; existing public-domain relief and forest terrain.
No map geometry, elevation dataset, forest survey or gameplay changes.
Requires Pillow, NumPy, SciPy; deterministic 3 samples/map unit, 250×185 tiles.
"""
import hashlib,json,re
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter
root=Path(__file__).resolve().parents[1]
read=lambda p:json.loads((root/p).read_text())
world=read('data/world.json');atlas=read('data/route-atlas-1780.json');travel=read('data/land-travel-geography-1780.json')
S=3;W,H=1500*S,925*S
rng=np.random.default_rng(17800101)
source=root/'public/assets/map/atlas-relief-1780.webp'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(source)==atlas['terrain']['assetSha256']
def rings(path):
    return [[(float(a)*S,float(b)*S) for a,b in re.findall(r'(-?[\d.]+),(-?[\d.]+)',p)] for p in path.split('M') if p]
def draw_paths(draw,paths,fill=255):
    for p in paths:
        for poly in rings(p):
            if len(poly)>2:draw.polygon(poly,fill=fill)
def mask(paths):
    im=Image.new('L',(W,H));draw_paths(ImageDraw.Draw(im),paths);return im
forest=mask([r['path'] for r in world['regions'] if r['terrain']=='forest'])
land=mask([world['landPath']]);base=np.minimum(np.asarray(forest),np.asarray(land))
lakes=mask(atlas['hydrography']['extraInlandDetail']['lakes'].values())
base[np.asarray(lakes)>0]=0
# Soft interior fade, not a hard political-border outline. Never paint outside forest terrain.
distance=distance_transform_edt(base>0).astype('float32')/S
edge=np.clip((distance-1.0)/6.0,0,1)
# Coast and river/lake remain legible even where the underlying relief is green.
# Ground/polygon clipping is repeated by runtime layer.
relief=np.asarray(Image.open(source).convert('RGB').resize((W,H),Image.Resampling.BICUBIC)).astype('float32')
g=relief[:,:,1];red=relief[:,:,0];blue=relief[:,:,2]
green=np.clip((g-red-4)/14,0,1)*np.clip((g-blue-11)/21,0,1)
# Multi-octave irregular canopy mass: large clearings + small ragged edges.
def noise(scale):
    a=rng.random((int(925/scale)+2,int(1500/scale)+2),dtype=np.float32)
    return np.asarray(Image.fromarray(a).resize((W,H),Image.Resampling.BICUBIC))
broad=noise(13);medium=noise(4.5);fine=noise(1.3)
mass=.52*broad+.31*medium+.17*fine
density=np.clip((mass-.43)/.25,0,1)**1.25
opacity=(.90*density)*edge*np.sqrt(green)
# Fine irregular canopy crowns cast light and shade across each wooded mass.
# This is a top-down painted terrain texture, not a collection of symbolic trees:
# overlapping asymmetric crowns, no trunks or outlines. Jitter both position and
# dimensions; use three/five lobes at variable angles and uneven leaf pigment.
ys,xs=np.nonzero(opacity>.055)
px=(xs+.5)/S;py=(ys+.5)/S
spacing=1.75;gx=np.floor(px/spacing).astype(np.int32);gy=np.floor(py/spacing).astype(np.int32)
best=np.zeros(len(px),np.float32);chosen=np.zeros(len(px),np.float32)
tone=np.zeros(len(px),np.float32);lx=np.zeros(len(px),np.float32);ly=np.zeros(len(px),np.float32)
def random_cell(gx,gy,salt):
    v=(gx.astype(np.int64)*73856093)^(gy.astype(np.int64)*19349663)^salt
    v=(v^(v>>13))*1274126177
    return ((v^(v>>16))&0xffff).astype(np.float32)/65535
for oy in (-1,0,1):
    for ox in (-1,0,1):
        ix=gx+ox;iy=gy+oy
        u=random_cell(ix,iy,417217);v=random_cell(ix,iy,924637);w=random_cell(ix,iy,309781)
        ph=random_cell(ix,iy,536882)*6.283
        dx=(px-(ix+.5+(u-.5)*.79)*spacing)/(1.27+.47*w)
        dy=(py-(iy+.5+(v-.5)*.79)*spacing)/(1.11+.42*u)
        theta=np.arctan2(dy,dx)
        r=np.hypot(dx,dy)*(1+.17*np.cos(3*theta+ph)+.09*np.cos(5*theta-2*ph))
        height=np.maximum(0,1-r*r)**.53*(.85+.30*v)
        win=height>best
        best[win]=height[win];chosen[win]=w[win];lx[win]=dx[win];ly[win]=dy[win]
# Sculpt crowns with cool southeast shadows, warm northwest light and a fine brush
# grain. Closely overlapping mounds vary organically, preserving the mass shape.
grain=noise(.36)[ys,xs];leaf=noise(.62)[ys,xs]
shade=np.clip(.36+.32*best-.23*lx-.30*ly+.15*(leaf-.5)+.13*(grain-.5)+.13*(chosen-.5),0,1)
shade*=np.clip(.53+1.0*best,0,1)
palette=np.array([[32,52,28],[79,104,48],[174,176,99]],dtype=np.float32)
rgb=np.zeros((H,W,3),dtype=np.uint8)
for i in range(3):
    v=np.where(shade<.5,palette[0,i]+2*shade*(palette[1,i]-palette[0,i]),palette[1,i]+2*(shade-.5)*(palette[2,i]-palette[1,i]))
    rgb[ys,xs,i]=np.clip(v+6*(medium[ys,xs]-.5),0,255).astype(np.uint8)
alpha=np.rint(np.clip(opacity,0,.9)*255).astype(np.uint8)
alpha=((alpha.astype('uint16')+8)//16*16).clip(0,240).astype('uint8');alpha[alpha<16]=0
# Avoid strong paint immediately below region seat, ports and named landmarks.
points=[travel['landAccessAnchors'].get(r['id'],r) for r in world['regions']]+atlas['landmarks']+list(atlas['portApproaches'].values())
for q in points:
    x,y=(q['x'],q['y']) if isinstance(q,dict) else q
    cx,cy=round(x*S),round(y*S);radius=7*S
    x0,y0=max(0,cx-radius),max(0,cy-radius);x1,y1=min(W,cx+radius+1),min(H,cy+radius+1)
    if x1<=x0 or y1<=y0:continue
    yy,xx=np.ogrid[y0:y1,x0:x1];fade=np.clip((np.hypot(xx-cx,yy-cy)/S-1.2)/5.8,0,1)
    alpha[y0:y1,x0:x1]=(alpha[y0:y1,x0:x1]*fade).astype(np.uint8)
rgba=np.concatenate((rgb,alpha[:,:,None]),axis=2)
for p in (root/'public/assets/map').glob('woodland-canopy-*.webp'):p.unlink()
assets=[]
for y in range(0,925,185):
  for x in range(0,1500,250):
    a=rgba[y*S:(y+185)*S,x*S:(x+250)*S]
    if not np.any(a[:,:,3]):continue
    # Transparent regions are zeroed to improve compression.
    a=a.copy();a[a[:,:,3]==0,:3]=0
    file=root/f'public/assets/map/woodland-canopy-{x//250}-{y//185}-1780.webp'
    Image.fromarray(a,'RGBA').save(file,format='WEBP',quality=57,alpha_quality=20,method=6)
    assets.append({'path':'/assets/map/'+file.name,'x':x,'y':y,'width':250,'height':185,'sha256':sha(file),'bytes':file.stat().st_size,'alphaPixels':int(np.count_nonzero(a[:,:,3]))})
manifest={'classification':'Schematic original painterly canopy, source-informed existing forest terrain only; not a surveyed 1780 forest extent or species.','sourceAssetSha256':sha(source),'sourceArchiveSha256':atlas['terrain']['sourceSha256'],'samplesPerMapUnit':S,'assets':assets,'totalBytes':sum(t['bytes'] for t in assets)}
(root/'docs/atlas-woodland-canopy.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('tiles',len(assets),'bytes',manifest['totalBytes'])
