"""Render two missing northern British Isles relief strips from pinned NOAA CC0 DEM; leaves benchmark and spatial data unchanged."""
import numpy as np, hashlib, io, json,re
from PIL import Image
from pathlib import Path
import sys
source,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True);src=source.read_bytes();assert hashlib.sha256(src).hexdigest()=='195d7c9235fe4ffe3eb6271a0b3d25ad4ebc2be17b33ee8e76ce8d67fa8f41dc'
e=np.array(Image.open(io.BytesIO(src)),dtype=np.float32)

tiles=[('donegal-relief-gap-1780.webp',110,440,50,30),('eastern-britain-relief-gap-1780.webp',290,390,22,80)]
S=3
for name,X,Y,W,H in tiles:
 xx,yy=np.meshgrid(X+(np.arange(W*S)+.5)/S,Y+(np.arange(H*S)+.5)/S)
 lon=(xx-334.7152226720648)/24.79352226720648
 lat=np.degrees(2*np.arctan(np.exp((1376.8951281067657-yy)/793.4130605061828))-np.pi/2)
 col=(lon+15)*240-.5;row=(60-lat)*240-.5
 i=np.floor(row).astype(int);j=np.floor(col).astype(int);a=row-i;c=col-j
 assert i.min()>=0 and i.max()+1<e.shape[0] and j.min()>=0 and j.max()+1<e.shape[1]
 z=e[i,j]*(1-a)*(1-c)+e[i+1,j]*a*(1-c)+e[i,j+1]*(1-a)*c+e[i+1,j+1]*a*c
 dy,dx=np.gradient(z);sx=dx/(180.0*2/S);sy=dy/(180.0*2/S);norm=np.sqrt(1+sx*sx+sy*sy)
 shade=np.clip((.40*sx+.50*sy+.766)/norm-.766,-.60,.36)
 edge=np.minimum.reduce([xx-X,X+W-xx,yy-Y,Y+H-yy]);fade=np.clip(edge/8,0,1)
 alpha=np.round(np.clip(np.abs(shade)*105*fade,0,45)/3)*3
 rgba=np.zeros((H*S,W*S,4),dtype=np.uint8);rgba[:,:,:3]=np.where(shade[:,:,None]>=0,[255,245,216],[38,50,46]);rgba[:,:,3]=alpha.astype(np.uint8);rgba[z<=0,3]=0
 p=out/name;Image.fromarray(rgba).save(p,format='WEBP',quality=69,method=5)
 decoded=np.array(Image.open(p).convert('RGBA'));assert not np.any(decoded[z<=0,3]);assert decoded[[0,-1],:,3].max()==decoded[:,[0,-1],3].max()==0
 print(name,p.stat().st_size,hashlib.sha256(p.read_bytes()).hexdigest(),'max alpha',decoded[:,:,3].max(),'nonzero pixels',np.count_nonzero(decoded[:,:,3]),'max elevation',z.max(),flush=True)

assert hashlib.sha256((out/'donegal-relief-gap-1780.webp').read_bytes()).hexdigest()=='ccc30dcb27b31d5c5e9019e67d5f7ecf672e1a320eeb0b8211f13d3859ecfd12'
assert hashlib.sha256((out/'eastern-britain-relief-gap-1780.webp').read_bytes()).hexdigest()=='16821c861c67e385165d8779e101ae6485c87dd6e2c06c072aa3e22d1bb6ab19'
