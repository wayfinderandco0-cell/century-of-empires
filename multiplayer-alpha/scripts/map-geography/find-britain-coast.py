import os
from osgeo import ogr
import json,math,re
R=os.environ['MAP_SCRATCH'];P=os.environ['MAP_BASE']+'/data';w=json.load(open(P+'/world.json'));a=json.load(open(P+'/route-atlas-1780.json'))['projection'];project=lambda lon,lat:(a['xScale']*lon+a['xOffset'],a['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+a['yOffset'])
old=[(float(x),float(y))for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',w['landPath'].split('M')[162])];assert old[-1]==old[0];old=old[:-1]
d=ogr.Open('/vsizip/'+R+'/land.zip');feat=d.GetLayer(0).GetFeature(0);coords=feat.GetGeometryRef().GetGeometryRef(24).GetGeometryRef(0).GetPoints()
src=[project(*q[:2])for q in coords]
def cross(a,b,c,d):
 x,y=a;u,v=b;m,n=c;s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den;l=((m-x)*dy-(n-y)*dx)/den
 if -1e-7<=k<=1+1e-7 and -1e-7<=l<=1+1e-7:return k,l,(x+k*dx,y+k*dy)
hits=[]
for k in list(range(0,21))+list(range(335,365))+list(range(505,510)):
 p,q=old[k],old[(k+1)%len(old)]
 for i,(u,v)in enumerate(zip(src,src[1:])):
  h=cross(p,q,u,v)
  if h:hits.append({'oldIndex':k,'oldFrac':h[0],'newIndex':i,'newFrac':h[1],'point':h[2]})
hits.sort(key=lambda x:x['oldIndex']+x['oldFrac'])
for h in hits:print(h)
json.dump({'source':src,'old':old,'hits':hits},open(R+'/britain-source.json','w'))
