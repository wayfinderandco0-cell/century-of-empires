#!/usr/bin/env python3
"""Optional developer tool: regenerate the historical-atlas-style relief.
Dependencies: NumPy and Pillow. Nothing is downloaded during game runtime.
Source: Natural Earth II with Shaded Relief (50m v3.2.0, public domain),
idealized land cover and physical relief, not a verified 1780 forest survey.
"""
import argparse,hashlib,io,math,urllib.request,zipfile
from pathlib import Path
import numpy as np
from PIL import Image,ImageEnhance

URL='https://naturalearth.s3.amazonaws.com/50m_raster/NE2_50M_SR.zip'
EXPECTED_SHA='0e9838cb3acb10ce4674b74a8f79bd5aae02e4b715185d54f018afaf4d9451f4'
def generate(raw):
    if hashlib.sha256(raw).hexdigest()!=EXPECTED_SHA: raise ValueError('Unexpected source archive checksum; review before update.')
    z=zipfile.ZipFile(io.BytesIO(raw))
    tif=next(n for n in z.namelist() if n.lower().endswith(('.tif','.tiff')))
    tfw=next(n for n in z.namelist() if n.lower().endswith(('.tfw','.tifw')))
    A,D,B,E,C,F=[float(x) for x in z.read(tfw).decode().split()]
    if abs(D)>1e-12 or abs(B)>1e-12: raise ValueError('Rotated source world file is unsupported.')
    src=Image.open(io.BytesIO(z.read(tif))).convert('RGB')
    sx,tx=24.79352226720648,334.7152226720648
    sy,ty=-793.4130605061828,1376.8951281067657
    w,h=3000,1850
    mapx=(np.arange(w,dtype=np.float64)+.5)*1500/w
    mapy=(np.arange(h,dtype=np.float64)+.5)*925/h
    lon=(mapx-tx)/sx
    lat=(2*np.arctan(np.exp((mapy-ty)/sy))-np.pi/2)*180/np.pi
    u=(lon-C)/A;v=(lat-F)/E
    u1=np.floor(u).astype(int);v1=np.floor(v).astype(int)
    x0=max(0,u1.min()-2);x1=min(src.width,u1.max()+3)
    y0=max(0,v1.min()-2);y1=min(src.height,v1.max()+3)
    arr=np.asarray(src.crop((x0,y0,x1,y1))).astype(np.float32)
    uu=u1-x0;vv=v1-y0;uf=(u-u1).astype(np.float32);vf=(v-v1).astype(np.float32)
    out=np.empty((h,w,3),dtype=np.uint8);parch=np.array([221,211,183],dtype=np.float32)
    for i in range(h):
        a=arr[vv[i],uu]*(1-uf[:,None])+arr[vv[i],uu+1]*uf[:,None]
        b=arr[vv[i]+1,uu]*(1-uf[:,None])+arr[vv[i]+1,uu+1]*uf[:,None]
        row=a*(1-vf[i])+b*vf[i]
        water=(row[:,2]>row[:,0]+15)&(row[:,2]>row[:,1]+6)
        row[water]=parch
        out[i]=np.clip(row*.59+parch*.41,0,255).astype(np.uint8)
    image=ImageEnhance.Contrast(Image.fromarray(out,'RGB')).enhance(1.10)
    buf=io.BytesIO();image.save(buf,format='WEBP',quality=68,method=6)
    return buf.getvalue()
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',type=Path,help='Optional local source ZIP; otherwise download verified public-domain archive.')
    parser.add_argument('--output',type=Path,default=Path(__file__).parent.parent/'public/assets/map/atlas-relief-1780.webp')
    args=parser.parse_args()
    raw=args.source.read_bytes() if args.source else urllib.request.urlopen(URL,timeout=90).read()
    data=generate(raw);args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_bytes(data)
    print('Wrote',args.output,len(data),hashlib.sha256(data).hexdigest())
if __name__=='__main__':main()
