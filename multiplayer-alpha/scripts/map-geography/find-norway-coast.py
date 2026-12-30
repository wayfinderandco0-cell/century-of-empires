from osgeo import ogr
import json,re,math
import os
R=os.environ['MAP_SCRATCH'];B=os.environ['MAP_BASE']
w=json.load(open(B+'/data/world.json'));a=json.load(open(B+'/data/route-atlas-1780.json'))['projection'];proj=lambda lon,lat:(a['xScale']*lon+a['xOffset'],a['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+a['yOffset'])
old=[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',w['landPath'].split('M')[1])]
ds=ogr.Open('/vsizip/'+R+'/land.zip');f=ds.GetLayer(0).GetFeature(0);g=f.GetGeometryRef().GetGeometryRef(4);coords=g.GetGeometryRef(0).GetPoints()
def cross(a,b,c,d):
 x,y=a;u,v=b;m,n=c;s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den;l=((m-x)*dy-(n-y)*dx)/den
 if -1e-7<=k<=1+1e-7 and -1e-7<=l<=1+1e-7:return k,l,(x+k*dx,y+k*dy)
hits=[]
for j in range(len(coords)-1):
 a1,b1=coords[j],coords[j+1]
 if max(a1[0],b1[0])<3 or min(a1[0],b1[0])>18 or max(a1[1],b1[1])<58 or min(a1[1],b1[1])>70:continue
 u,v=proj(*a1[:2]),proj(*b1[:2])
 for k in range(1729,1744):
  q=cross(old[k],old[k+1],u,v)
  if q:hits.append({'oldIndex':k,'oldFrac':q[0],'newIndex':j,'newFrac':q[1],'point':q[2]})
hits=sorted(hits,key=lambda h:h['oldIndex']+h['oldFrac'])
for h in hits:print(h)
json.dump({'hits':hits,'coords':coords,'old':old},open(R+'/norway-source-coast.json','w'))
