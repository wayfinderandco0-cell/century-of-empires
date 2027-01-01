"""Research only. Reproduce diagnostic georeference and source/strategy seam screen.
Run with system Python and numpy, scipy; no downloads or game file modification."""
import json,math
from pathlib import Path
import numpy as np
from scipy.spatial import ConvexHull
from osgeo import ogr
root=Path(__file__).parent
j=json.loads((root/'tver-controls.json').read_text()); t=j['controls'];p=np.asarray([x['pixel'] for x in t],float);l=np.asarray([x['lonLat'] for x in t],float)
def design(p):
 p=np.asarray(p); return np.c_[np.ones(len(p)),(p-[800,650])/500]
def fit(p,l): return np.linalg.lstsq(design(p),l,rcond=None)[0]
def km(v): return np.linalg.norm(v*np.array([60.8,111.12]),axis=-1)
def line(v):
 g=ogr.Geometry(ogr.wkbLineString)
 for x,y in v:g.AddPoint_2D(float(x),float(y))
 return g
def point(v):
 g=ogr.Geometry(ogr.wkbPoint);g.AddPoint_2D(*map(float,v));return g
c=fit(p,l);err=km(design(p)@c-l);loo=[]
for i in range(len(t)):
 cc=fit(np.delete(p,i,axis=0),np.delete(l,i,axis=0));loo.append(float(km(design(p[i:i+1])@cc-l[i:i+1])[0]))
checks=[]
for q in j['checks']:
 pred=(design([q['pixel']])@c)[0];checks.append({'name':q['name'],'prediction':pred.tolist(),'km':float(km(pred-q['lonLat']))})
s=j['sourceBoundaryScreen'];pr=s['projection'];v=np.asarray(s['pixels']);ll=design(v)@c
mappts=np.c_[pr['xScale']*ll[:,0]+pr['xOffset'],pr['yScale']*np.log(np.tan(np.pi/4+ll[:,1]*np.pi/360))+pr['yOffset']];old=line(s['oldSeamMap']);new=line(mappts);cross=new.Intersection(old)
hull=ConvexHull(p);outside=np.max(v@hull.equations[:,:2].T+hull.equations[:,2],axis=1)>1e-8
# sample source-screen distances and line lengths, no accuracy from raster extrapolation
res={'source':j['sha256'],'method':'affine lon/lat (approx local conversion to km), leave one out; coarse hand examples, no release geometry','coeff':c.tolist(),'controls':[{ 'name':q['name'],'fitKm':float(e),'leaveOneOutKm':a} for q,e,a in zip(t,err,loo)],'fitRmsKm':float(np.sqrt(np.mean(err**2))),'looRmsKm':float(np.sqrt(np.mean(np.array(loo)**2))),'looMaxKm':max(loo),'checks':checks,'boundaryScreen':{'sourcePointCount':len(v),'outsideControlHullCount':int(outside.sum()),'approxSourceLonLatEndpoints':[ll[0].tolist(),ll[-1].tolist()],'oldLengthMap':old.Length(),'sourceLengthMap':new.Length(),'minDistanceMap':new.Distance(old),'intersectionsWkt':cross.ExportToWkt(),'chartSamplePointDistanceToOldMapMinMax':[min(point(x).Distance(old) for x in mappts),max(point(x).Distance(old) for x in mappts)],'geometryStatus':'REJECT standalone seam replacement: unlike actual game divider; weak fit, significant extrapolation, only source crossing is not two join points. Never edit gameplay from this screen.'}}
(root/'tver-registration.json').write_text(json.dumps(res,indent=2)+'\n');print(json.dumps(res,indent=2))
