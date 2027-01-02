#!/usr/bin/env python3
"""Generate the single original-grove low-detail texture, no remote data."""
import base64, io, json, pathlib, re, hashlib
from PIL import Image
root=pathlib.Path(__file__).resolve().parents[1]
meta=json.loads((root/'docs/atlas-period-baked.json').read_text())
tiles={a['sourcePath']:a for a in meta['assets'] if a['kind']=='grove'}
original=json.loads((root/'docs/atlas-painted-groves.json').read_text())
a=Image.new('RGBA',(6000,3700))
for d in original['assets']:
    src=tiles[d['path']]
    p=root/('public'+src['path'])
    assert hashlib.sha256(p.read_bytes()).hexdigest()==src['sha256']
    a.paste(Image.open(p).convert('RGBA'),(d['x']*4,d['y']*4))
historic=json.loads((root/'docs/atlas-brandenburg-woodland.json').read_text())
p=root/('public'+historic['path'])
assert hashlib.sha256(p.read_bytes()).hexdigest()==historic['sha256']
tile=Image.open(p).convert('RGBA').resize((historic['width']*4,historic['height']*4),Image.Resampling.LANCZOS)
a.alpha_composite(tile,(historic['x']*4,historic['y']*4))
b=a.resize((750,462),Image.Resampling.LANCZOS)
out=io.BytesIO()
b.save(out,format='WEBP',quality=60,alpha_quality=65,method=6)
data=out.getvalue()
assert len(data)<50000
source=(root/'public/index.html').read_text()
actual=base64.b64decode(re.search(r"const woodlandOverviewSource='data:image/webp;base64,([^']+)'",source).group(1))
assert data==actual
print(f'Exact generated overview: {len(data)} bytes, SHA256 {hashlib.sha256(data).hexdigest()}')
