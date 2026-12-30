"""Continuous projected Nordic-Baltic relief, source-pinned NOAA ETOPO 2022 CC0.
No runtime downloads, no change to gameplay. Split after shading so internal seams match."""
import json,hashlib,math,sys
from pathlib import Path
import numpy as np
from PIL import Image
P=Path(sys.argv[1]).resolve()
OUT=Path(sys.argv[2]).resolve()
OUT.mkdir(parents=True,exist_ok=True)
SOURCE={
'N75E000':'c1bfb120e78d83f06d68cb6464fac4e23af02a7113d6e9f94dfe2a32db133e22',
'N75E015':'7edeb128b4f56a317d80e6918aa07e0fff3b9b29b0a1b6c8389061a854ae979d',
'N75E030':'ba1f7d1d3cceb44be543c547cb53c014d49704117ad988350bb81b482f59d460',
'N60E000':'d69dbf93dcf2f11fb008a57223da41092921ea2f81ef6eeb1807d50609586557',
'N60E015':'70f4cc2bb28724db6616182f449ac33b649cc137539d6913a78b8128b4c4eb9c',
'N60E030':'9580d9245cd34cedf531ac1176e9b455a891800ebc460919161dd2f56411917a'
}
X=[400,630,880,1120];Y=[0,240,480];S=3
x=(X[0]+(np.arange((X[-1]-X[0])*S)+.5)/S);y=(Y[0]+(np.arange((Y[-1]-Y[0])*S)+.5)/S)
lon=(x-334.7152226720648)/24.79352226720648;lat=np.degrees(2*np.arctan(np.exp((1376.8951281067657-y)/793.4130605061828))-np.pi/2)
row=(75-lat)*240-.5;col=lon*240-.5;ii=np.floor(row).astype(int);jj=np.floor(col).astype(int);a=row-ii;c=col-jj
z=np.zeros((len(y),len(x)),np.float32);weight=np.zeros_like(z)
for name,h in SOURCE.items():
 f=P/(name+'.tif');assert hashlib.sha256(f.read_bytes()).hexdigest()==h
 e=np.asarray(Image.open(f),dtype=np.float32);assert e.shape==(3600,3600)
 north=int(name[1:3]);west=int(name[4:]);r=(75-north)*240;k=west*240
 for di,wi in [(0,1-a),(1,a)]:
  for dj,wj in [(0,1-c),(1,c)]:
   ri=ii+di-r;cj=jj+dj-k;I=np.where((ri>=0)&(ri<3600))[0];J=np.where((cj>=0)&(cj<3600))[0]
   ix=np.ix_(I,J);w=wi[I,None]*wj[None,J]
   z[ix]+=e[ri[I,None],cj[None,J]]*w;weight[ix]+=w
 del e
assert np.allclose(weight,1,atol=1e-5),weight.min()
dy,dx=np.gradient(z);sx=dx/145.0;sy=dy/145.0
diff=np.clip((.40*sx+.50*sy+.766)/np.sqrt(1+sx*sx+sy*sy)-.766,-.60,.36)
xx,yy=np.meshgrid(x,y);edge=np.minimum.reduce([xx-X[0],X[-1]-xx,yy-Y[0],Y[-1]-yy]);fade=np.clip(edge/16,0,1);fade=fade*fade*(3-2*fade)
alpha=np.round(np.clip(np.abs(diff)*108*fade,0,46)/3)*3
rgba=np.zeros((*z.shape,4),np.uint8);rgba[:,:,:3]=np.where(diff[:,:,None]>=0,np.array([255,245,216]),np.array([38,50,46]));rgba[:,:,3]=alpha.astype(np.uint8);rgba[z<=0,3]=0
# Preserve exact identical shared continuous image samples; split only finished overlay; no internal feather/double overlap.
tiles=[]
for i in range(len(Y)-1):
 for j in range(len(X)-1):
  w=X[j+1]-X[j];h=Y[i+1]-Y[i];name=f'nordic-baltic-relief-{i+1}{j+1}-1780.webp';f=OUT/name
  part=rgba[(Y[i]-Y[0])*S:(Y[i+1]-Y[0])*S,(X[j]-X[0])*S:(X[j+1]-X[0])*S]
  Image.fromarray(part,'RGBA').save(f,'WEBP',lossless=True,method=6,exact=True);assert np.array_equal(np.asarray(Image.open(f)),part) or np.array_equal(np.asarray(Image.open(f))[:,:,3],part[:,:,3])
  tiles.append(dict(path='/assets/map/'+name,x=X[j],y=Y[i],width=w,height=h,pixelWidth=w*S,pixelHeight=h*S,source='etopo2022NordicBaltic',assetSha256=hashlib.sha256(f.read_bytes()).hexdigest(),bytes=f.stat().st_size,note='Continuous source-pinned Nordic-Baltic physical terrain, transparent feather at exterior only, noninteracting visual artwork.'))
print('bytes',sum(t['bytes']for t in tiles));print('alpha nonzero',int((rgba[:,:,3]>0).sum()),'max',rgba[:,:,3].max());(OUT/'relief-metrics.json').write_text(json.dumps(tiles,indent=2))
