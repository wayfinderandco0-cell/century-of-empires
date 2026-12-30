"""Separate Western Europe prototype, exact NOAA ETOPO geographic source; no runtime change."""
from pathlib import Path
import json,hashlib,math,sys
import numpy as np
from PIL import Image
P=Path(sys.argv[1]).resolve()
OUT=Path(sys.argv[2]).resolve()
OUT.mkdir(parents=True,exist_ok=True)
SOURCES={
'N60W015':(P/'N60W015.tif','195d7c9235fe4ffe3eb6271a0b3d25ad4ebc2be17b33ee8e76ce8d67fa8f41dc',60,-15),
'N60E000':(P/'N60E000.tif','d69dbf93dcf2f11fb008a57223da41092921ea2f81ef6eeb1807d50609586557',60,0),
'N45W015':(P/'N45W015.tif','4accf0190b62f20c2adc1bf29bd4ee98ddd1be885745276f2476b0d941e0d195',45,-15),
'N45E000':(P/'N45E000.tif','86f7ba59e904807fee7e035ada1ad8e761fd89d658574e91efa9e0e727f8d5d0',45,0)}
X=[0,200,400,550];Y=[470,595,719];S=3
x=X[0]+(np.arange((X[-1]-X[0])*S)+.5)/S;y=Y[0]+(np.arange((Y[-1]-Y[0])*S)+.5)/S
lon=(x-334.7152226720648)/24.79352226720648;lat=np.degrees(2*np.arctan(np.exp((1376.8951281067657-y)/793.4130605061828))-np.pi/2)
row=(60-lat)*240-.5;col=(lon+15)*240-.5;ii=np.floor(row).astype(int);jj=np.floor(col).astype(int);a=row-ii;c=col-jj
z=np.zeros((len(y),len(x)),np.float32);weight=np.zeros_like(z)
for name,(f,h,north,west) in SOURCES.items():
 assert hashlib.sha256(f.read_bytes()).hexdigest()==h
 e=np.asarray(Image.open(f),dtype=np.float32);assert e.shape==(3600,3600)
 r=(60-north)*240;k=(15+west)*240
 for di,wi in [(0,1-a),(1,a)]:
  for dj,wj in [(0,1-c),(1,c)]:
   ri=ii+di-r;cj=jj+dj-k;I=np.where((ri>=0)&(ri<3600))[0];J=np.where((cj>=0)&(cj<3600))[0];ix=np.ix_(I,J);w=wi[I,None]*wj[None,J];z[ix]+=e[ri[I,None],cj[None,J]]*w;weight[ix]+=w
 del e
assert np.allclose(weight,1,atol=1e-5),weight.min()
dy,dx=np.gradient(z);sx=dx/145;sy=dy/145;diff=np.clip((.40*sx+.50*sy+.766)/np.sqrt(1+sx*sx+sy*sy)-.766,-.60,.36)
xx,yy=np.meshgrid(x,y);top=np.where(xx>=400,480,470);edge=np.minimum.reduce([xx-X[0],X[-1]-xx,yy-top,Y[-1]-yy]);fade=np.clip(edge/16,0,1);fade=fade*fade*(3-2*fade)
# Preserve Amsterdam delta benchmark exact at local center, taper smoothly around its reference area.
benchmarkX,benchmarkY=456.2,522.64;d=np.hypot((xx-benchmarkX)/24,(yy-benchmarkY)/20);benchmarkFade=np.clip((d-1)/.75,0,1);benchmarkFade=benchmarkFade*benchmarkFade*(3-2*benchmarkFade)
alpha=np.round(np.clip(np.abs(diff)*108*fade*benchmarkFade,0,46)/3)*3
rgba=np.zeros((*z.shape,4),np.uint8);rgba[:,:,:3]=np.where(diff[:,:,None]>=0,np.array([255,245,216]),np.array([38,50,46]));rgba[:,:,3]=alpha.astype(np.uint8);rgba[z<=0,3]=0
tiles=[]
for i in range(len(Y)-1):
 for j in range(len(X)-1):
  x0,x1=X[j],X[j+1];y0,y1=Y[i],Y[i+1]
  if j==2 and i==0:y0=480
  w,h=x1-x0,y1-y0;name=f'western-europe-relief-{i+1}{j+1}-1780.webp';f=OUT/name;part=rgba[(y0-Y[0])*S:(y1-Y[0])*S,(x0-X[0])*S:(x1-X[0])*S];Image.fromarray(part,'RGBA').save(f,'WEBP',lossless=True,method=6,exact=True);assert np.array_equal(np.asarray(Image.open(f))[:,:,3],part[:,:,3]);tiles.append(dict(path='/assets/map/'+name,x=x0,y=y0,width=w,height=h,pixelWidth=w*S,pixelHeight=h*S,source='etopo2022WesternEurope',assetSha256=hashlib.sha256(f.read_bytes()).hexdigest(),bytes=f.stat().st_size,note='Measured Western European physical terrain; contiguous shading; detail-only and visual. Exact Amsterdam benchmark center preserved.'))
print('bytes',sum(t['bytes']for t in tiles),'area',sum(t['width']*t['height']for t in tiles),'nonzero alpha',int((rgba[:,:,3]>0).sum()),'alpha max',rgba[:,:,3].max())
(OUT/'relief-metrics.json').write_text(json.dumps(tiles,indent=2))
