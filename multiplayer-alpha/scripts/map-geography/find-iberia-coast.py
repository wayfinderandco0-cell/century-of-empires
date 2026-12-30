import os
from osgeo import ogr
import json,re,math
R=os.environ['MAP_SCRATCH'];P=os.environ['MAP_BASE']+'/data';w=json.load(open(P+'/world.json'));a=json.load(open(P+'/route-atlas-1780.json'))['projection'];proj=lambda lon,lat:(a['xScale']*lon+a['xOffset'],a['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+a['yOffset'])
old=[(float(x),float(y))for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',w['landPath'].split('M')[1])]
if old[0]==old[-1]:old=old[:-1]
d=ogr.Open('/vsizip/'+R+'/land.zip');f=d.GetLayer(0).GetFeature(0);coords=f.GetGeometryRef().GetGeometryRef(4).GetGeometryRef(0).GetPoints()
def cross(a,b,c,d):
 x,y=a;u,v=b;m,n=c;s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den;l=((m-x)*dy-(n-y)*dx)/den
 if -1e-7<=k<=1+1e-7 and -1e-7<=l<=1+1e-7:return k,l,(x+k*dx,y+k*dy)
hits=[]
for i,(u,v) in enumerate(zip(coords,coords[1:])):
 if max(u[0],v[0])<-12 or min(u[0],v[0])>6 or max(u[1],v[1])<35 or min(u[1],v[1])>48:continue
 p,q=proj(*u[:2]),proj(*v[:2])
 for j in list(range(1698,1741))+list(range(1780,1801)):
  h=cross(old[j],old[j+1],p,q)
  if h:hits.append({'oldIndex':j,'oldFrac':h[0],'newIndex':i,'newFrac':h[1],'point':h[2]})
hits.sort(key=lambda h:h['oldIndex']+h['oldFrac'])
for h in hits:print(h)
json.dump({'hits':hits,'coords':coords,'old':old},open(R+'/iberia-coast-source.json','w'))
