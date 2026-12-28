# Run from multiplayer-alpha with numpy and Pillow; requires network only to regenerate the source-backed asset.
import urllib.request,io,math,hashlib,base64,numpy as np
from PIL import Image
u='https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_surface_elev_gtif/ETOPO_2022_v1_15s_N60W015_surface.tif'
b=urllib.request.urlopen(u,timeout=60).read()
assert hashlib.sha256(b).hexdigest()=='195d7c9235fe4ffe3eb6271a0b3d25ad4ebc2be17b33ee8e76ce8d67fa8f41dc'
im=Image.open(io.BytesIO(b));e=np.array(im,dtype=np.float32)
x0,y0,w,h=160,365,130,105; S=2
xx,yy=np.meshgrid(x0+(np.arange(w*S)+.5)/S,y0+(np.arange(h*S)+.5)/S)
lon=(xx-334.7152226720648)/24.79352226720648
lat=np.degrees(2*np.arctan(np.exp((1376.8951281067657-yy)/793.4130605061828))-np.pi/2)
col=(lon+15)*240-.5;row=(60-lat)*240-.5
i=np.floor(row).astype(int);j=np.floor(col).astype(int);a=row-i;c=col-j
assert i.min()>=0 and i.max()+1<e.shape[0] and j.min()>=0 and j.max()+1<e.shape[1]
z=(e[i,j]*(1-a)*(1-c)+e[i+1,j]*a*(1-c)+e[i,j+1]*(1-a)*c+e[i+1,j+1]*a*c)
dy,dx=np.gradient(z)
slopeX=dx/180.0;slopeY=dy/180.0
norm=np.sqrt(1+slopeX*slopeX+slopeY*slopeY)
diff=np.clip((.40*slopeX+.50*slopeY+.766)/norm-.766,-.60,.36)
edge=np.minimum.reduce([xx-x0,x0+w-xx,yy-y0,y0+h-yy])
fade=np.clip(edge/10,0,1)
alpha=np.round(np.clip(np.abs(diff)*105*fade,0,45)/3)*3
rgba=np.zeros((h*S,w*S,4),dtype=np.uint8)
rgba[:,:,:3]=np.where(diff[:,:,None]>=0,np.array([255,245,216]),np.array([38,50,46]))
rgba[:,:,3]=alpha.astype(np.uint8);rgba[z<=0,3]=0
buf=io.BytesIO();Image.fromarray(rgba,'RGBA').save(buf,format='WEBP',quality=72,method=5)
o=buf.getvalue();print('asset',hashlib.sha256(o).hexdigest(),len(o),float(z.max()),int(alpha.max()),file=__import__('sys').stderr)
open('public/assets/map/scotland-relief-pilot.webp','wb').write(o)
