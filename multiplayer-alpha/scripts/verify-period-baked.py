#!/usr/bin/env python3
"""Verify all baked variants against exact V6 source pixels and byte caps."""
from pathlib import Path
import hashlib,json
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[1]
load=lambda p:json.loads((root/p).read_text())
m=load('docs/atlas-period-baked.json');atlas=load('data/route-atlas-1780.json');groves=load('docs/atlas-painted-groves.json')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
sources={a['path']:(a.get('assetSha256') or a.get('sha256')) for a in [atlas['terrain'],atlas['northernContext']['relief'],*atlas['regionalRelief'],*groves['assets']]}
assert len(m['assets'])==len(sources)==59
relief=np.array([[1.23,-.08,0,-.10],[-.06,1.28,0,-.22],[-.03,0,1.20,-.22]],dtype=np.float32)
grove=np.array([[1,-.10,0,-.025],[0,1.08,0,-.025],[0,0,.90,-.025]],dtype=np.float32)
assert np.array_equal(relief,np.asarray(m['reliefMatrix'],dtype=np.float32))
assert np.array_equal(grove,np.asarray(m['groveMatrix'],dtype=np.float32))
old=0;new=0;exact=0
for e in m['assets']:
 p=root/('public'+e['sourcePath']);q=root/('public'+e['path'])
 assert e['sourceSha256']==sources.pop(e['sourcePath'])==sha(p)
 assert e['sha256']==sha(q)
 assert p.stat().st_size==e['sourceBytes'] and q.stat().st_size==e['bytes']<=e['sourceBytes']
 a=np.asarray(Image.open(p).convert('RGBA'));b=np.asarray(Image.open(q).convert('RGBA'))
 assert a.shape==b.shape==(e['pixelHeight'],e['pixelWidth'],4)
 alpha=a[:,:,3];z=b[:,:,3];ae=np.abs(z.astype(np.int16)-alpha.astype(np.int16))
 assert not np.any((alpha==0)&(z>0))
 same=np.array_equal(alpha,z);assert same==e['alphaEqual']
 if e['kind']=='grove':assert same
 if not same:assert ae.mean()<=1.5 and np.percentile(ae,95)<=4 and ae.max()<=12
 exact+=int(same)
 mat=grove if e['kind']=='grove' else relief
 target=np.rint(np.clip(a[:,:,:3].astype(np.float32)@mat[:,:3].T+mat[:,3]*255,0,255)).astype(np.uint8)
 d=np.abs(b[:,:,:3].astype(np.int16)-target.astype(np.int16))*(alpha[:,:,None]/255.0)
 vals=d[alpha>0]
 if not vals.size:vals=np.zeros((1,3))
 assert vals.mean()<5 and np.percentile(vals,95)<=15
 assert abs(vals.mean()-e['meanCompositedRgbError'])<.002
 old+=e['sourceBytes'];new+=e['bytes']
assert not sources and old==m['sourceBytes'] and new==m['totalBytes']<=old
print(f'Exact validated {len(m["assets"])} source-pinned variants: {exact} alpha-exact, 0 new alpha coverage, all 16 groves alpha-exact, every tile at/below original payload, total {new:,} / {old:,} bytes.')
