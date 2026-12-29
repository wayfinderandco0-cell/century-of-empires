#!/usr/bin/env python3
"""Regenerate the two bounded inland relief overlays from checksum-pinned NOAA CC0 terrain.
No runtime downloads; optional local source files may be supplied.
"""
import argparse,hashlib,io,math,urllib.request
from pathlib import Path
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parent.parent
TILES=[
 ('douro-upland-relief-1780.webp','N45W015',-15,45,112,719,74,74,4,'4accf0190b62f20c2adc1bf29bd4ee98ddd1be885745276f2476b0d941e0d195'),
 ('alpine-corridor-relief-1780.webp','N60E000',0,60,550,590,154,75,3,'d69dbf93dcf2f11fb008a57223da41092921ea2f81ef6eeb1807d50609586557'),
]
def render(spec,raw):
    name,tile,west,north,x0,y0,w,h,S,sha=spec
    if hashlib.sha256(raw).hexdigest()!=sha: raise ValueError('Unreviewed ETOPO source checksum: '+tile)
    e=np.array(Image.open(io.BytesIO(raw)),dtype=np.float32)
    xx,yy=np.meshgrid(x0+(np.arange(w*S)+.5)/S,y0+(np.arange(h*S)+.5)/S)
    lon=(xx-334.7152226720648)/24.79352226720648
    lat=np.degrees(2*np.arctan(np.exp((1376.8951281067657-yy)/793.4130605061828))-np.pi/2)
    col=(lon-west)*240-.5;row=(north-lat)*240-.5
    i=np.floor(row).astype(int);j=np.floor(col).astype(int);a=row-i;c=col-j
    assert i.min()>=0 and i.max()+1<e.shape[0] and j.min()>=0 and j.max()+1<e.shape[1]
    z=(e[i,j]*(1-a)*(1-c)+e[i+1,j]*a*(1-c)+e[i,j+1]*(1-a)*c+e[i+1,j+1]*a*c)
    dy,dx=np.gradient(z);slopeX=dx/(145.0*3/S);slopeY=dy/(145.0*3/S)
    norm=np.sqrt(1+slopeX*slopeX+slopeY*slopeY)
    diff=np.clip((.40*slopeX+.50*slopeY+.766)/norm-.766,-.60,.36)
    edge=np.minimum.reduce([xx-x0,x0+w-xx,yy-y0,y0+h-yy]);fade=np.clip(edge/12,0,1)
    alpha=np.round(np.clip(np.abs(diff)*115*fade,0,48)/3)*3
    rgba=np.zeros((h*S,w*S,4),dtype=np.uint8)
    rgba[:,:,:3]=np.where(diff[:,:,None]>=0,np.array([255,245,216]),np.array([38,50,46]))
    rgba[:,:,3]=alpha.astype(np.uint8);rgba[z<=0,3]=0
    buf=io.BytesIO();Image.fromarray(rgba,'RGBA').save(buf,format='WEBP',quality=72,method=5)
    return buf.getvalue()
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--source-dir',type=Path);parser.add_argument('--out',type=Path,default=ROOT/'public/assets/map');args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    for spec in TILES:
        name,tile,*_=spec
        filename='ETOPO_2022_v1_15s_'+tile+'_surface.tif'
        raw=(args.source_dir/filename).read_bytes() if args.source_dir else urllib.request.urlopen('https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_surface_elev_gtif/'+filename,timeout=150).read()
        b=render(spec,raw);(args.out/name).write_bytes(b);print(name,len(b),hashlib.sha256(b).hexdigest())
if __name__=='__main__':main()
