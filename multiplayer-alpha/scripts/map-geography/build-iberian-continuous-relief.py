"""Source-pinned contiguous Iberian visual relief only; no geographic or gameplay data changed. One terrain gradient field split into adjacent WebPs."""
import numpy as np, hashlib, io, json,re
from PIL import Image
from pathlib import Path
import sys
# usage: build-iberian-continuous-relief.py pinned-source.tif output-dir
source,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True);src=source.read_bytes();assert hashlib.sha256(src).hexdigest()=='4accf0190b62f20c2adc1bf29bd4ee98ddd1be885745276f2476b0d941e0d195'
e=np.array(Image.open(io.BytesIO(src)),dtype=np.float32)
X,Y,W,H,S=88,719,242,99,3
xx,yy=np.meshgrid(X+(np.arange(W*S)+.5)/S,Y+(np.arange(H*S)+.5)/S)
lon=(xx-334.7152226720648)/24.79352226720648;lat=np.degrees(2*np.arctan(np.exp((1376.8951281067657-yy)/793.4130605061828))-np.pi/2)
col=(lon+15)*240-.5;row=(45-lat)*240-.5
i=np.floor(row).astype(int);j=np.floor(col).astype(int);a=row-i;c=col-j
assert i.min()>=0 and i.max()+1<e.shape[0] and j.min()>=0 and j.max()+1<e.shape[1]
z=e[i,j]*(1-a)*(1-c)+e[i+1,j]*a*(1-c)+e[i,j+1]*(1-a)*c+e[i+1,j+1]*a*c
dy,dx=np.gradient(z);sx=dx/(145.0*3/S);sy=dy/(145.0*3/S);norm=np.sqrt(1+sx*sx+sy*sy)
shade=np.clip((.40*sx+.50*sy+.766)/norm-.766,-.60,.36)
edge=np.minimum.reduce([xx-X,X+W-xx,yy-Y,Y+H-yy]);fade=np.clip(edge/12,0,1)
alpha=np.round(np.clip(np.abs(shade)*115*fade,0,48)/3)*3
rgba=np.zeros((H*S,W*S,4),np.uint8);rgba[:,:,:3]=np.where(shade[:,:,None]>=0,[255,245,216],[38,50,46]);rgba[:,:,3]=alpha.astype(np.uint8);rgba[z<=0,3]=0
cut=(186-X)*S
names=['iberian-continuous-west-1780.webp','iberian-continuous-central-1780.webp']
for name,arr in zip(names,[rgba[:,:cut],rgba[:,cut:]]):
 p=out/name;Image.fromarray(arr).save(p,format='WEBP',quality=69,method=5)
 print(name,p.stat().st_size,hashlib.sha256(p.read_bytes()).hexdigest(),Image.open(p).size)
assert hashlib.sha256((out/names[0]).read_bytes()).hexdigest()=='cb9da098ebc520b16310ff0bceb22ef2aa0fb64f2f76669dc1aafa103c6a0787'
assert hashlib.sha256((out/names[1]).read_bytes()).hexdigest()=='7714e90e2a1531150585396cbe5cd084a08660722893906fc62222a8da0af85f'
decoded=np.concatenate([np.array(Image.open(out/name).convert('RGBA')) for name in names],axis=1)
assert decoded[:,:,3].max()==48 and not np.any(decoded[z<=0,3])
assert decoded[[0,-1],:,3].max()==decoded[:,[0,-1],3].max()==0

