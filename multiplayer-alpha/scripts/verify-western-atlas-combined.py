#!/usr/bin/env python3
"""Independently verify decoded combined artwork against old/new dry masks."""
from pathlib import Path
import hashlib,json,re
from PIL import Image,ImageDraw
import numpy as np
root=Path(__file__).resolve().parents[1]
load=lambda p:json.loads((root/p).read_text())
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
w=load('data/world.json');p=load('data/channel-coast-cutonly-1780-source.json');a=load('data/route-atlas-1780.json');new=load('docs/atlas-western-atlas-combined.json')
old=load('docs/atlas-western-cassini-landscape.json');s=load('docs/atlas-western-landscape.json')
x,y,width,height,scale=[new[k] for k in ['x','y','width','height','scale']];size=width*scale,height*scale
def polygon_mask(paths):
 out=Image.new('1',size);draw=ImageDraw.Draw(out)
 for path in paths:
  for ring in path.split('M'):
   pts=[((float(u)-x)*scale,(float(v)-y)*scale) for u,v in re.findall(r'(-?[\d.]+),(-?[\d.]+)',ring)]
   if len(pts)>2:draw.polygon(pts,fill=1)
 return np.array(out,dtype=bool)
def art(m):
 f=root/('public'+m['path']);assert sha(f)==m['sha256'];assert f.stat().st_size==m['bytes'];im=np.array(Image.open(f).convert('RGBA'));assert im.shape==(size[1],size[0],4);return im
current=polygon_mask([w['landPath']]);previous=polygon_mask([w['landPath'].replace(p['newEdge'],p['oldEdge'])]);lakes=polygon_mask(a['hydrography']['extraInlandDetail']['lakes'].values());forest=polygon_mask([r['path'] for r in w['regions'] if r['terrain']=='forest'])
cut=previous&~current
# Exact coastline is cut-only; sampled polygons can differ by subpixel raster edge
# rounding. Any new dry sample is recorded, not used as evidence of vector gain.
before=art(old);after=art(new);art(s)
assert not np.any((after[:,:,3]>0)&(~current|lakes|forest))
assert not np.any((after[:,:,3]>0)&cut)
assert new['coastWorldSha256']==sha(root/'data/world.json')
assert new['coastSourceSha256']==sha(root/'data/channel-coast-cutonly-1780-source.json')
# Every V2 artwork source is still pinned exactly.
baked=load('docs/atlas-period-baked.json')
for rec in baked['assets']:
 assert sha(root/('public'+rec['path']))==rec['sha256']
 assert sha(root/('public'+rec['sourcePath']))==rec['sourceSha256']
br=load('docs/atlas-brandenburg-woodland.json');assert sha(root/('public'+br['path']))==br['sha256']
audit=dict(cutPixels=int(cut.sum()),oldArtPixelsOnCut=int(np.count_nonzero((before[:,:,3]>0)&cut)),newArtPixelsOnCut=int(np.count_nonzero((after[:,:,3]>0)&cut)),sampledDryGain=int((current&~previous).sum()),newAlphaPixels=int((after[:,:,3]>0).sum()),newAssetSha256=new['sha256'],oldAssetSha256=old['sha256'],preservedBaked=len(baked['assets']),preservedBrandenburg=br['sha256'])
(root/'docs/atlas-western-atlas-combined-mask-proof.json').write_text(json.dumps(audit,indent=2)+'\n');print(audit)
