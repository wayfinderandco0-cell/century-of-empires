#!/usr/bin/env python3
"""Painted oblique woodland using an original ImageGen grove sheet.
Forest placement is schematic, clipped to existing game terrain and dry land.
Uses Pillow/NumPy/SciPy. No new map geometry, land cover datasets or gameplay.
"""
import hashlib,json,re,math
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageEnhance
from scipy.ndimage import distance_transform_edt, label
root=Path(__file__).resolve().parents[1]
read=lambda p:json.loads((root/p).read_text())
world=read('data/world.json');atlas=read('data/route-atlas-1780.json');travel=read('data/land-travel-geography-1780.json')
S=4;W,H=1500*S,925*S
rng=np.random.default_rng(17800222)
source=root/'public/assets/map/atlas-relief-1780.webp'
stampfile=root/'docs/art/painted-groves-source.webp'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(source)==atlas['terrain']['assetSha256']
# Identical geometry source as prior art; only forest class, clipped to dry land.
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
distance=distance_transform_edt(base>0).astype('float32')/S
edge=np.clip((distance-.75)/3.8,0,1)
# Evaluate existing green terrain at 2x source and interpolate, no invented forest survey.
relief=np.asarray(Image.open(source).convert('RGB'),dtype=np.float32)
g=relief[:,:,1];red=relief[:,:,0];blue=relief[:,:,2]
green_small=np.clip((g-red-3)/12,0,1)*np.clip((g-blue-9)/18,0,1)
green=np.asarray(Image.fromarray(green_small).resize((W,H),Image.Resampling.BILINEAR))
del relief,green_small
# Generate irregular groups and clearings, with no fixed stamps displayed on a grid.
# Region-independent field prevents outlines around political boundaries.
def noise(scale):
    a=rng.random((int(925/scale)+2,int(1500/scale)+2),dtype=np.float32)
    return np.asarray(Image.fromarray(a).resize((W,H),Image.Resampling.BILINEAR))
broad=noise(14);medium=noise(6.0)
mass=.63*broad+.37*medium
density=np.clip((mass-.38)/.25,0,1)**1.15
del broad,medium,mass
# Source sheet is cleaned and cropped into equal padded cells before compression.
sheet=Image.open(stampfile).convert('RGBA');sw,sh=sheet.size
stamps=[]
for row in range(3):
    for col in range(4):
        cell=sheet.crop((round(col*sw/4),round(row*sh/3),round((col+1)*sw/4),round((row+1)*sh/3)))
        bounds=cell.getchannel('A').getbbox()
        if not bounds:continue
        cell=cell.crop(bounds);stamps.append(cell)
assert len(stamps)==12
# Preserve NW light direction (no rotation/mirroring). Random variant, width,
# density and jitter yield organic forest mass with visually separate treetops.
points=[travel['landAccessAnchors'].get(r['id'],r) for r in world['regions']]+atlas['landmarks']+list(atlas['portApproaches'].values())
anchor_points=[(q['x'],q['y']) if isinstance(q,dict) else q for q in points]
centers=[];spacing=6.25
for yy in np.arange(spacing/2,925,spacing):
    for xx in np.arange(spacing/2,1500,spacing):
        x=float(xx+rng.uniform(-spacing*.44,spacing*.44));y=float(yy+rng.uniform(-spacing*.44,spacing*.44))
        px=int(x*S);py=int(y*S)
        if not (0<=px<W and 0<=py<H and distance[py,px]>4.5 and green[py,px]>.40):continue
        near=float(density[py,px]);gate=near*.89
        if near<.25 or rng.random()>gate:continue
        width=float(rng.uniform(7.5,11.8))*(.88+.21*near)
        if min(math.hypot(x-ax,y-ay) for ax,ay in anchor_points)<6.5+width*.47:continue
        centers.append((x,y,width,int(rng.integers(0,12)),float(rng.uniform(.88,1.0))))
# Painter order: overlapping groves closer to the viewer occlude distant ones.
# Original sprite strokes preserved at final sampling resolution.
art=Image.new('RGBA',(W,H))
for x,y,width,variant,opacity in sorted(centers,key=lambda z:z[1]):
    src=stamps[variant]
    target_w=max(1,round(width*S));target_h=max(1,round(target_w*src.height/src.width))
    src=src.resize((target_w,target_h),Image.Resampling.LANCZOS)
    # subtle color/opacity variation from the original painted sheet, never rotate.
    alpha=src.getchannel('A').point(lambda v:round(v*opacity))
    src.putalpha(alpha)
    art.alpha_composite(src,(round(x*S-target_w/2),round(y*S-target_h/2)))
rgba=np.array(art)
# Clip to original forest/land/lake mask and softly feather only boundary/source-green
# edges. Never blanket-fade the individual brush details at grove centers.
alpha=rgba[:,:,3].astype(np.float32)
alpha*=edge*np.clip(green*1.45,0,1)
# Seat/port/landmark clearance retains labels and interactive units.
points=[travel['landAccessAnchors'].get(r['id'],r) for r in world['regions']]+atlas['landmarks']+list(atlas['portApproaches'].values())
for q in points:
    x,y=(q['x'],q['y']) if isinstance(q,dict) else q
    cx,cy=round(x*S),round(y*S);rad=7*S
    x0,y0=max(0,cx-rad),max(0,cy-rad);x1,y1=min(W,cx+rad+1),min(H,cy+rad+1)
    if x1<=x0 or y1<=y0:continue
    yy,xx=np.ogrid[y0:y1,x0:x1];fade=np.clip((np.hypot(xx-cx,yy-cy)/S-1.4)/5.6,0,1)
    alpha[y0:y1,x0:x1]*=fade
alpha=np.rint(alpha).astype('uint8');alpha=((alpha.astype('uint16')+6)//12*12).clip(0,252).astype('uint8')
alpha[alpha<12]=0
rgba[:,:,3]=alpha
# Tiny organic art islands that are completely faded are omitted. Content-versioned
# standalone file names keep V3 assets available for safe comparison and old clients.
for p in (root/'public/assets/map').glob('woodland-groves-*.webp'):p.unlink()
assets=[]
for y in range(0,925,185):
  for x in range(0,1500,250):
    a=rgba[y*S:(y+185)*S,x*S:(x+250)*S]
    if not np.any(a[:,:,3]):continue
    a=a.copy();a[a[:,:,3]==0,:3]=0
    file=root/f'public/assets/map/woodland-groves-{x//250}-{y//185}-1780.webp'
    Image.fromarray(a,'RGBA').save(file,format='WEBP',quality=62,alpha_quality=23,method=6)
    assets.append({'path':'/assets/map/'+file.name,'x':x,'y':y,'width':250,'height':185,'sha256':sha(file),'bytes':file.stat().st_size,'alphaPixels':int(np.count_nonzero(a[:,:,3]))})
manifest={'classification':'Schematic pictorial forest grove artwork, original ImageGen illustration with deterministic placement in existing forest terrain and idealized relief; not surveyed 1780 forest extent or species.','sheetSource':'docs/art/painted-groves-source.webp','sheetSourceSha256':sha(stampfile),'sourceAssetSha256':sha(source),'sourceArchiveSha256':atlas['terrain']['sourceSha256'],'samplesPerMapUnit':S,'groves':len(centers),'assets':assets,'totalBytes':sum(t['bytes'] for t in assets)}
(root/'docs/atlas-painted-groves.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('groves',len(centers),'tiles',len(assets),'bytes',manifest['totalBytes'])
