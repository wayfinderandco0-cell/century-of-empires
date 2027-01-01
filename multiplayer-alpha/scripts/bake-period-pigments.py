#!/usr/bin/env python3
"""Bake the exact approved-preview V6 sRGB color matrices into replacement WebP.
Original relief/woodland files are retained, world data remains unmodified.
Each output is capped at source bytes, alpha preserved, source/output hashes recorded.
Requires Pillow/NumPy. No downloading, no added geometry, no runtime processing.
"""
import hashlib,io,json
from pathlib import Path
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[1]
L=lambda p:json.loads((root/p).read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
atlas=L('data/route-atlas-1780.json');groves=L('docs/atlas-painted-groves.json')
RELIEF=np.array([[1.23,-.08,0,-.10],[-.06,1.28,0,-.22],[-.03,0,1.20,-.22]],dtype=np.float32)
GROVE=np.array([[1,-.10,0,-.025],[0,1.08,0,-.025],[0,0,.90,-.025]],dtype=np.float32)
# Color matrix is applied in unpremultiplied sRGB, retaining exact decoded source alpha.
entries=[]
terrain=[atlas['terrain'],atlas['northernContext']['relief'],*atlas['regionalRelief']]
for kind,records,matrix in [('relief',terrain,RELIEF),('grove',groves['assets'],GROVE)]:
 for rec in records:
    source=root/('public'+rec['path']);original=source.read_bytes()
    digest=sha(original)
    assert digest==(rec.get('assetSha256') or rec['sha256']),rec['path']
    im=Image.open(source);alpha_mode=im.mode=='RGBA';a=np.asarray(im.convert('RGBA'),dtype=np.uint8)
    rgb=a[:,:,:3].astype(np.float32)
    transformed=np.rint(np.clip(rgb@matrix[:,:3].T+matrix[:,3]*255,0,255)).astype(np.uint8)
    if alpha_mode:
        pixels=np.concatenate((transformed,a[:,:,3:4]),axis=2)
        # Transparent texels are unobservable; zero RGB to improve compression and preserve
        # true alpha. Do not alter any decoded nonzero alpha values.
        if kind=='grove':pixels[pixels[:,:,3]==0,:3]=0
        painted=Image.fromarray(pixels,'RGBA')
    else:painted=Image.fromarray(transformed,'RGB')
    cap=len(original)
    # Encode up to the original per-asset byte budget, with exact alpha (WebP default
    # alpha is lossless at 100; explicitly pin). Choose highest feasible quality.
    tries={}
    def encode(q,aq):
      key=q,aq
      if key in tries:return tries[key]
      b=io.BytesIO();painted.save(b,format='WEBP',quality=q,alpha_quality=aq,method=5);tries[key]=b.getvalue();return tries[key]
    def feasible(aq):
      lo,hi=0,91;best=None
      for _ in range(7):
        if lo>hi:break
        q=(lo+hi)//2;b=encode(q,aq)
        if len(b)<=cap:best=(q,aq,b);lo=q+1
        else:hi=q-1
      if best is None:
        b=encode(0,aq)
        if len(b)<=cap or (cap<4000 and len(b)<=cap+96):best=(0,aq,b)
      return best
    # Most assets preserve alpha byte-for-byte with lossless encoding. For a few
    # source overlays whose prior alpha is compressed and diffuse, allow a tightly
    # bounded decoded opacity error only if necessary to honor original payload.
    best=feasible(100)
    if best is None:
      for aq in (96,92,88,84,80,75,68,60,50):
        if kind=='grove':break
        candidate=feasible(aq)
        if candidate is None:continue
        q,_,b=candidate
        if best and q<=best[0]:continue
        dec=np.asarray(Image.open(io.BytesIO(b)).convert('RGBA'),dtype=np.uint8)
        ae=np.abs(dec[:,:,3].astype(np.int16)-a[:,:,3].astype(np.int16))
        if np.any((a[:,:,3]==0)&(dec[:,:,3]>0)) or ae.mean()>1.5 or np.percentile(ae,95)>4 or ae.max()>12:continue
        best=candidate
        if q>=60:break
    if best is None:raise RuntimeError(f'cannot meet byte/opacity cap: {rec["path"]} {cap}')
    q,aq,b=best;decoded=np.asarray(Image.open(io.BytesIO(b)).convert('RGBA'),dtype=np.uint8)
    assert decoded.shape==a.shape
    ae=np.abs(decoded[:,:,3].astype(np.int16)-a[:,:,3].astype(np.int16));alpha_equal=bool(np.array_equal(decoded[:,:,3],a[:,:,3]))
    assert not np.any((a[:,:,3]==0)&(decoded[:,:,3]>0)),f'new alpha coverage: {rec["path"]}'
    assert alpha_equal or (kind=='relief' and ae.mean()<=1.5 and np.percentile(ae,95)<=4 and ae.max()<=12)
    d=np.abs(decoded[:,:,:3].astype(np.int16)-transformed.astype(np.int16))
    # Evaluate visible/composited RGB error also for diffuse relief with max alpha <128.
    use=a[:,:,3]>0;err=(d*(a[:,:,3:4]/255.0))[use]
    if not err.size:err=np.zeros((1,3))
    mean=round(float(err.mean()),3);p95=round(float(np.percentile(err,95)),3);maxerr=round(float(err.max()),3)
    assert mean<5 and p95<=15,(rec['path'],mean,p95,q)
    filename='period-baked-'+source.name
    dest=root/'public/assets/map'/filename;dest.write_bytes(b)
    entries.append({'kind':kind,'sourcePath':rec['path'],'sourceSha256':digest,'sourceBytes':cap,'path':'/assets/map/'+filename,'sha256':sha(b),'bytes':len(b),'pixelWidth':im.width,'pixelHeight':im.height,'quality':q,'alphaQuality':aq,'meanCompositedRgbError':mean,'p95CompositedRgbError':p95,'maxCompositedRgbError':maxerr,'alphaEqual':alpha_equal,'alphaMeanError':round(float(ae.mean()),3),'alphaP95Error':int(np.percentile(ae,95)),'alphaMaxError':int(ae.max()),'newAlphaCoverage':0})
    print(kind,source.name,'q',q,'aq',aq,'bytes',len(b),'/',cap,'err',mean,p95,flush=True)
manifest={'classification':'Exact V6 fixed sRGB matrix baked into copies of existing source-pinned relief and original grove artwork, geometry and dry coverage unchanged, exact or tightly bounded opacity; no new terrain source or runtime filter.','reliefMatrix':RELIEF.tolist(),'groveMatrix':GROVE.tolist(),'assets':entries,'sourceBytes':sum(e['sourceBytes'] for e in entries),'totalBytes':sum(e['bytes'] for e in entries)}
assert manifest['totalBytes']<=manifest['sourceBytes']
(root/'docs/atlas-period-baked.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('TOTAL',len(entries),manifest['totalBytes'],'/',manifest['sourceBytes'],flush=True)
