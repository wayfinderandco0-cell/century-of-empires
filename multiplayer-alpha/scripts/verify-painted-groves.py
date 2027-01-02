#!/usr/bin/env python3
"""Independently validate decoded assets against existing forest/land and lakes."""
from pathlib import Path
import json,re,hashlib
from PIL import Image,ImageDraw
import numpy as np
root=Path(__file__).resolve().parents[1]
load=lambda n:json.loads((root/n).read_text())
world=load('data/world.json');atlas=load('data/route-atlas-1780.json');m=load('docs/atlas-painted-groves.json')
assert hashlib.sha256((root/m['sheetSource']).read_bytes()).hexdigest()==m['sheetSourceSha256']
s=m['samplesPerMapUnit'];size=(1500*s,925*s)
def polygon_mask(paths):
    im=Image.new('1',size);d=ImageDraw.Draw(im)
    for path in paths:
        for c in path.split('M'):
            points=[(float(x)*s,float(y)*s) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',c)]
            if len(points)>=3:d.polygon(points,fill=1)
    return np.asarray(im)
forest=polygon_mask([r['path'] for r in world['regions'] if r['terrain']=='forest'])
land=polygon_mask([world['landPath']])
lakes=polygon_mask(atlas['hydrography']['extraInlandDetail']['lakes'].values())
valid=forest&land&~lakes
count=0;size_sum=0;strong=0
for tile in m['assets']:
    p=root/('public'+tile['path']);b=p.read_bytes()
    assert len(b)==tile['bytes'] and hashlib.sha256(b).hexdigest()==tile['sha256']
    image=np.asarray(Image.open(p).convert('RGBA'));x=tile['x']*s;y=tile['y']*s
    assert image.shape==(tile['height']*s,tile['width']*s,4)
    alpha=image[:,:,3]
    assert not np.any((alpha>0)&~valid[y:y+image.shape[0],x:x+image.shape[1]]),tile['path']
    count+=np.count_nonzero(alpha);strong+=np.count_nonzero(alpha>=128);size_sum+=len(b)
assert 200_000<count<4_000_000 and strong>40_000 and size_sum==m['totalBytes']<1_100_000
print(f'Validated {len(m["assets"])} content-pinned tiles; {count:,} decoded nonzero pixels, {strong:,} stronger pigment pixels, zero outside forest/land/lake masks; {size_sum:,} bytes.')
