import os
from osgeo import ogr,osr
import json,math
R=os.environ['MAP_SCRATCH'];P=os.environ['MAP_BASE']+'/data';a=json.load(open(P+'/route-atlas-1780.json'))['projection'];ds=ogr.Open('/vsizip/'+R+'/france-watersheds.zip');l=ds.GetLayer(0);crs=l.GetSpatialRef();crs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER);out=osr.SpatialReference();out.ImportFromEPSG(4326);out.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER);tf=osr.CoordinateTransformation(out,crs)
def feature(x,y):
 lon=(x-a['xOffset'])/a['xScale'];lat=(2*math.atan(math.exp((y-a['yOffset'])/a['yScale']))-math.pi/2)*180/math.pi
 u,v,_=tf.TransformPoint(lon,lat);p=ogr.Geometry(ogr.wkbPoint);p.AddPoint_2D(u,v);l.SetSpatialFilter(p);l.ResetReading();matches=[f.GetFID()for f in l if f.GetGeometryRef().Contains(p)];l.SetSpatialFilter(None);return matches
rows=json.load(open(R+'/france-watershed-candidates.json'));good=[]
for i,r in enumerate(rows):
 if 'canal'in r['sourceMeta']['TopoOH'].lower():continue
 arc=r['arc'];segments=[(p,q,math.dist(p,q))for p,q in zip(arc,arc[1:]) if math.dist(p,q)>.12]
 if len(segments)<5:continue
 selected=[segments[round(k*(len(segments)-1)/4)]for k in range(5)];result=[]
 for p,q,L in selected:
  x,y=(p[0]+q[0])/2,(p[1]+q[1])/2;nx,ny=-(q[1]-p[1])/L,(q[0]-p[0])/L;f=.12
  A,B=feature(x+nx*f,y+ny*f),feature(x-nx*f,y-ny*f);ok=len(A)==len(B)==1 and A!=B and r['sourceFID'] in A+B;result.append([x,y,A,B,ok])
 r['neighborProof']=result
 print(i,r['ids'],r['sourceFID'],round(r['span'],2),sum(x[-1]for x in result),'of5',[[x[2],x[3]]for x in result])
 if all(x[-1]for x in result):good.append(r)
json.dump(good,open(R+'/france-watershed-verified.json','w'),indent=2)
