from osgeo import ogr
import json,re,math
import os
R=os.environ['MAP_SCRATCH'];B=os.environ['MAP_BASE']
w=json.load(open(B+'/data/world.json'));a=json.load(open(B+'/data/route-atlas-1780.json'))['projection']
proj=lambda lon,lat:(a['xScale']*lon+a['xOffset'],a['yScale']*math.log(math.tan(math.pi/4+max(-85,min(85,lat))*math.pi/360))+a['yOffset'])
old=[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',w['landPath'].split('M')[1])]
ds=ogr.Open('/vsizip/'+R+'/land.zip')
def cross(a,b,c,d):
 x,y=a;u,v=b; m,n=c; s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den;l=((m-x)*dy-(n-y)*dx)/den
 if -1e-7<=k<=1+1e-7 and -1e-7<=l<=1+1e-7:return k,l,(x+k*dx,y+k*dy)
for f in ds.GetLayer(0):
 g=f.GetGeometryRef();parts=[g.GetGeometryRef(i) for i in range(g.GetGeometryCount())] if g.GetGeometryName()=='MULTIPOLYGON' else [g]
 for ix,poly in enumerate(parts):
  bb=poly.GetEnvelope()
  if not(bb[0]<14 and bb[1]>15 and bb[2]<55 and bb[3]>57):continue
  ring=poly.GetGeometryRef(0)
  coords=ring.GetPoints()
  # only source points within South Sweden + margin
  hits=[]
  for j in range(len(coords)-1):
   aa,bb=coords[j],coords[j+1]
   if max(aa[0],bb[0])<10.5 or min(aa[0],bb[0])>17.5 or max(aa[1],bb[1])<54.5 or min(aa[1],bb[1])>58.5:continue
   u,v=proj(*aa[:2]),proj(*bb[:2])
   for k in range(1742,1753):
    q=cross(old[k],old[k+1],u,v)
    if q:hits.append({'oldIndex':k,'oldFrac':q[0],'newIndex':j,'newFrac':q[1],'point':q[2]})
  if hits:
   print('feature',f.GetFID(),'part',ix,'size',len(coords),'hits',sorted(hits,key=lambda x:x['oldIndex']+x['oldFrac']))
   json.dump({'feature':f.GetFID(),'part':ix,'hits':hits,'old':old,'coords':coords},open(R+'/sweden-source-coast.json','w'))
