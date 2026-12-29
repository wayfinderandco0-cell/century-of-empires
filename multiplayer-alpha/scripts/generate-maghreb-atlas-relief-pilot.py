#!/usr/bin/env python3
"""Create one feathered physical Maghreb Atlas relief tile from two pinned NOAA CC0 DEMs.
Display texture only. No historical land-cover, infrastructure, border or movement inference.
Download only during manual build; optional exact local source files for reproducibility.
"""
import argparse,hashlib,io,math,urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
BASE='https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_surface_elev_gtif/ETOPO_2022_v1_15s_'
SOURCE_SHA={'N45W015':'4accf0190b62f20c2adc1bf29bd4ee98ddd1be885745276f2476b0d941e0d195','N45E000':'86f7ba59e904807fee7e035ada1ad8e761fd89d658574e91efa9e0e727f8d5d0'}
NAME='maghreb-atlas-relief-1780.webp'
X,Y,W,H,PW,PH=88,818,524,107,786,160
def render(data):
    assert all(hashlib.sha256(data[n]).hexdigest()==h for n,h in SOURCE_SHA.items()),'Unreviewed source tile'
    e=np.concatenate([np.array(Image.open(io.BytesIO(data[n])),dtype=np.float32) for n in SOURCE_SHA],axis=1)
    assert e.shape==(3600,7200)
    xx,yy=np.meshgrid(X+(np.arange(PW)+.5)*W/PW,Y+(np.arange(PH)+.5)*H/PH)
    lon=(xx-334.7152226720648)/24.79352226720648
    lat=np.degrees(2*np.arctan(np.exp((1376.8951281067657-yy)/793.4130605061828))-np.pi/2)
    col=(lon+15)*240-.5;row=(45-lat)*240-.5
    i=np.floor(row).astype(int);j=np.floor(col).astype(int);a=row-i;c=col-j
    assert i.min()>=0 and i.max()+1<e.shape[0] and j.min()>=0 and j.max()+1<e.shape[1]
    z=e[i,j]*(1-a)*(1-c)+e[i+1,j]*a*(1-c)+e[i,j+1]*(1-a)*c+e[i+1,j+1]*a*c
    # Smooth northern context fade prevents adding this regional overlay to Iberia.
    cut=842-20*np.clip((xx-280)/85,0,1);context=np.clip((yy-cut)/12,0,1)
    dy,dx=np.gradient(z);sx=dx/(145.0*3*W/PW);sy=dy/(145.0*3*H/PH)
    norm=np.sqrt(1+sx*sx+sy*sy)
    shade=np.clip((.40*sx+.50*sy+.766)/norm-.766,-.60,.36)
    edge=np.minimum.reduce([xx-X,X+W-xx,yy-Y,Y+H-yy]);fade=np.clip(edge/16,0,1)*context
    alpha=np.round(np.clip(np.abs(shade)*115*fade,0,45)/3)*3
    rgba=np.zeros((PH,PW,4),dtype=np.uint8)
    rgba[:,:,:3]=np.where(shade[:,:,None]>=0,[255,245,216],[38,50,46])
    rgba[:,:,3]=alpha.astype(np.uint8);rgba[z<=0,3]=0
    out=io.BytesIO();Image.fromarray(rgba,'RGBA').save(out,format='WEBP',quality=68,method=5)
    return out.getvalue()
def main():
    p=argparse.ArgumentParser();p.add_argument('--west-source',type=Path);p.add_argument('--east-source',type=Path);p.add_argument('--out',type=Path,default=Path(__file__).resolve().parent.parent/'public/assets/map'/NAME);a=p.parse_args()
    locations={'N45W015':a.west_source,'N45E000':a.east_source}
    data={n:(v.read_bytes() if v else urllib.request.urlopen(BASE+n+'_surface.tif',timeout=180).read()) for n,v in locations.items()}
    b=render(data);a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_bytes(b);print(NAME,len(b),hashlib.sha256(b).hexdigest())
if __name__=='__main__':main()
