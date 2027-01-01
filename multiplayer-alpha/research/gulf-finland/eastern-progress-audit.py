"""Use exact staged interpolation semantics to screen active route position changes.
Read-only; no engine, save, or runtime writes. A saved leg preserves ETA but positions
may move. This is a guard against deploying during an affected active journey."""
import json, math,re
import numpy as np
from pathlib import Path
from shapely.geometry import LineString,Point,Polygon,shape
from shapely.ops import unary_union
from shapely import make_valid
atlas=json.load(open('../coe-helsinki-stage/data/route-atlas-1780.json'))
graph=json.load(open('../coe-helsinki-stage/effective-graph.json'))
w=json.load(open('../coe-helsinki-stage/data/world.json'))
cut=shape(json.load(open('eastern-extent-period-review.json'))['candidate'])
ground=unary_union([make_valid(Polygon([tuple(map(float,z)) for z in re.findall(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',r)])) for r in re.findall(r'M[^Z]+Z',w['landPath'])]).difference(cut)
routes=json.load(open('eastern-extent-route-review.json'))['routes']
ts=np.linspace(0,1,1001)
def interpolate(pts,arc):
 pts=np.array(pts)
 if arc:
  cumulative=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
 else:cumulative=np.linspace(0,1,len(pts))
 t=ts*cumulative[-1]
 return np.column_stack([np.interp(t,cumulative,pts[:,j]) for j in range(2)])
out={}
for k,v in routes.items():
 old=graph['sea'][k];new=v['points'];arc=bool(atlas['sea'][k].get('arcLengthProgress'))
 a,b=interpolate(old,arc),interpolate(new,arc);displ=np.linalg.norm(a-b,axis=1)
 old_wet=LineString(old).intersection(ground).length;new_wet=LineString(new).intersection(ground).length
 print(k,'arc',arc,'shift max',round(float(displ.max()),3),'p50',round(float(displ[500]),3),'p90',round(float(displ[900]),3),'fraction shifted over 1',round(float(np.mean(displ>1)),3),'old/new on dry',old_wet,new_wet)
 out[k]={'arcLengthProgress':arc,'maximumShift':float(displ.max()),'midpointShift':float(displ[500]),'reverse75Shift':float(displ[250]),'fractionShiftedOver1':float(np.mean(displ>1)),'oldDryOverlap':old_wet,'newDryOverlap':new_wet}
road=json.load(open('eastern-extent-road-review.json'));a,b=interpolate(road['old'],True),interpolate(road['candidate'],True);delta=np.linalg.norm(a-b,axis=1)
print('road max shift',delta.max(),'fraction over1',np.mean(delta>1),'old wet',LineString(road['old']).intersection(cut).length,'new wet',LineString(road['candidate']).intersection(cut).length)
out['road']={'maxShift':float(delta.max()),'fractionShiftedOver1':float(np.mean(delta>1)),'oldWetOverlap':LineString(road['old']).intersection(cut).length,'newWetOverlap':LineString(road['candidate']).intersection(cut).length}
# Check all effective routes against the delta. All roads except identified Helsinki-StP
# and all existing sea lanes retain baseline compatibility (cut only adds water).
print('ALL road conflicts',[(k,LineString(v).intersection(cut).length) for k,v in graph['roads'].items() if LineString(v).intersection(cut).length>1e-6])
print('ALL sea dry overlap count',sum(LineString(v).intersection(ground).length>1e-6 for v in graph['sea'].values()))
# Confirm bounding box no contact with prior artificial truncation limits.
p=atlas['projection'];bounds=json.load(open('eastern-extent-review.json'))['extent'];lat=math.degrees(2*math.atan(math.exp((cut.bounds[1]-p['yOffset'])/p['yScale']))-math.pi/2)
print('north edge lat',lat,'source boundary',bounds[3]);print('cut area',cut.area)
Path('eastern-progress-audit.json').write_text(json.dumps({'status':'not released; active journeys require migration or a verified no-affected-journey gate','metrics':out},indent=2)+'\n')
