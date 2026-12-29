#!/usr/bin/env python3
"""Create display-only Central Iberian uplands from pinned NOAA CC0 ETOPO.
Modern measured physical relief, not historical land cover, roads, structures or gameplay terrain.
No runtime downloads. --source can supply exact tile.
"""
import argparse,hashlib,io,urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
URL='https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_surface_elev_gtif/ETOPO_2022_v1_15s_N45W015_surface.tif'
SOURCE_SHA='4accf0190b62f20c2adc1bf29bd4ee98ddd1be885745276f2476b0d941e0d195'
NAME='iberian-central-uplands-1780.webp'
X,Y,W,H,S=186,726,144,92,3
def render(raw):
    assert hashlib.sha256(raw).hexdigest()==SOURCE_SHA,'Unreviewed source tile'
    e=np.array(Image.open(io.BytesIO(raw)),dtype=np.float32)
    xx,yy=np.meshgrid(X+(np.arange(int(W*S))+.5)/S,Y+(np.arange(int(H*S))+.5)/S)
    lon=(xx-334.7152226720648)/24.79352226720648
    lat=np.degrees(2*np.arctan(np.exp((1376.8951281067657-yy)/793.4130605061828))-np.pi/2)
    col=(lon+15)*240-.5;row=(45-lat)*240-.5
    i=np.floor(row).astype(int);j=np.floor(col).astype(int);a=row-i;c=col-j
    assert i.min()>=0 and i.max()+1<e.shape[0] and j.min()>=0 and j.max()+1<e.shape[1]
    z=e[i,j]*(1-a)*(1-c)+e[i+1,j]*a*(1-c)+e[i,j+1]*(1-a)*c+e[i+1,j+1]*a*c
    dy,dx=np.gradient(z);sx=dx/(145.0*3/S);sy=dy/(145.0*3/S)
    norm=np.sqrt(1+sx*sx+sy*sy);shade=np.clip((.40*sx+.50*sy+.766)/norm-.766,-.60,.36)
    edge=np.minimum.reduce([xx-X,X+W-xx,yy-Y,Y+H-yy]);fade=np.clip(edge/12,0,1)
    alpha=np.round(np.clip(np.abs(shade)*115*fade,0,48)/3)*3
    rgba=np.zeros((int(H*S),int(W*S),4),dtype=np.uint8);rgba[:,:,:3]=np.where(shade[:,:,None]>=0,[255,245,216],[38,50,46])
    rgba[:,:,3]=alpha.astype(np.uint8);rgba[z<=0,3]=0
    out=io.BytesIO();Image.fromarray(rgba,'RGBA').save(out,format='WEBP',quality=69,method=5)
    data=out.getvalue();decoded=np.array(Image.open(io.BytesIO(data)).convert('RGBA'))[:,:,3]
    assert not np.any((z<=0)&(decoded>0))
    return data
def main():
    p=argparse.ArgumentParser();p.add_argument('--source',type=Path);p.add_argument('--out',type=Path,default=Path(__file__).resolve().parent.parent/'public/assets/map'/NAME);a=p.parse_args()
    raw=a.source.read_bytes() if a.source else urllib.request.urlopen(URL,timeout=150).read();b=render(raw);a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_bytes(b);print(NAME,len(b),hashlib.sha256(b).hexdigest())
if __name__=='__main__':main()
