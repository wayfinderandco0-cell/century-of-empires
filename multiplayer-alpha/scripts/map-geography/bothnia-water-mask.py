import os
import json,re,math
from PIL import Image,ImageDraw
import numpy as np
from scipy.ndimage import distance_transform_edt
R=os.environ['MAP_SCRATCH'];B=os.environ['MAP_BASE']; w=json.load(open(R+'/bothnia-with-stockholm-islands.json')); old=json.load(open(B+'/data/world.json'));a=json.load(open(B+'/data/route-atlas-1780.json'))
rings=lambda s:[[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)] for z in s.split('M') if z.strip()]
# bounded route geometry diagnostic, 0.05 map-unit raster; exact vector validation follows.
bounds=(695,275,1100,495);s=20
px=lambda x,y:(int(round((x-bounds[0])*s)),int(round((y-bounds[1])*s)))
shape=((bounds[2]-bounds[0])*s+1,(bounds[3]-bounds[1])*s+1)
def mask(world):
 im=Image.new('1',shape);d=ImageDraw.Draw(im)
 for r in rings(world['landPath']):
  if min(x for x,y in r)>bounds[2] or max(x for x,y in r)<bounds[0] or min(y for x,y in r)>bounds[3] or max(y for x,y in r)<bounds[1]:continue
  d.polygon([px(*q) for q in r],fill=1)
 return np.array(im)
new=mask(w);old=mask(old);changed=new!=old
def at(m,x,y):
 i,j=px(x,y);return bool(m[j,i]) if 0<=i<shape[0] and 0<=j<shape[1] else None
print('changed pixels',changed.sum())
for k,v in a['sea'].items():
 ps=[(q['x'],q['y']) for q in v['points']];hits=[]
 for i,(p,q) in enumerate(zip(ps,ps[1:])):
  n=math.ceil(math.dist(p,q)*s)
  for j in range(n+1):
   t=j/max(n,1); x=p[0]+t*(q[0]-p[0]);y=p[1]+t*(q[1]-p[1])
   if at(new,x,y) and not at(old,x,y): hits.append((i,round(x,2),round(y,2)))
 if hits:print('sea',k,len(hits),hits[0],hits[-1])
for k,v in a['portApproaches'].items():
 x,y=v['x'],v['y']
 if at(new,x,y)!=at(old,x,y):print('port',k,x,y,at(new,x,y))
for r in w['regions']:
 if r['id'] in ['copenhagen','gothenburg','malmo']:
  x,y=r['x'],r['y']; print('town',r['id'],x,y,at(new,x,y))
# nearest dry/wet
for id in ['copenhagen','malmo','gothenburg']:
 r=next(z for z in w['regions'] if z['id']==id); x,y=r['x'],r['y'];i,j=px(x,y)
 for target,m in [('dry',new),('sea',~new)]:
  d,ind=distance_transform_edt(~m,return_indices=True);jj,ii=ind[:,j,i]; print(id,target,(bounds[0]+ii/s,bounds[1]+jj/s),d[j,i]/s)
