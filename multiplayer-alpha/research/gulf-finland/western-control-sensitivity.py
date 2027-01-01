"""Read-only historical chart calibration sensitivity; uncertain cemetery marker
is not a precise control, and results do not establish a release shoreline."""
import json,math
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parent
old=json.loads((root/'neva-city-alignment.json').read_text());new=json.loads((root/'neva-city-1792-alignment.json').read_text())
c=111320*math.cos(math.radians(59.95));d=111320
def meters(lon,lat):return [(lon-30.3)*c,(lat-59.95)*d]
def mat(points):return np.column_stack([np.array(points),np.ones(len(points))])
def baseline_fit(ctrl):return np.linalg.lstsq(mat([p['source_pixel'] for p in ctrl]),np.array([meters(p['lon'],p['lat']) for p in ctrl]),rcond=None)[0]
def fit_aug(ctrl,px,target,weight=.5):
 x=mat([p['source_pixel'] for p in ctrl]+[px]);y=np.array([meters(p['lon'],p['lat']) for p in ctrl]+[target]);w=np.ones(len(x));w[-1]=weight
 return np.linalg.lstsq(x*w[:,None],y*w[:,None],rcond=None)[0]
def apply(p,m):return mat(p)@m
def inv(p,m):return (np.array(p)-m[2])@np.linalg.inv(m[:2])
target=meters(30+15/60+3.1/3600,59+56/60+46/3600)
oldctrl=old['controls'][:]
ann=next(p for p in new['controls'] if 'Annunciation' in p['name']).copy();ann['source_pixel']=new['old_1776_additional_control']['pixel'];oldctrl.append(ann)
oldm=baseline_fit(oldctrl);newm=baseline_fit(new['controls'])
assert np.max(np.abs(oldm-np.array(new['old_1776_additional_control']['affine_pixel_to_local_metres'])))<1e-5
assert np.max(np.abs(newm-np.array(new['affine_pixel_to_local_metres'])))<1e-5
traceold=inv(apply(new['west_shore_1776_to_1792_pixels'],newm),oldm)
tracenew=np.array(new['west_shore_1792_sample_pixels'])
rects={'1776':[(615,649),(631,649),(615,667),(631,667),(623,658)],'1792':[(799,562),(827,562),(799,588),(827,588),(813,575)]}
summ={}
for key,ctrl,m,trace in [('1776',oldctrl,oldm,traceold),('1792',new['controls'],newm,tracenew)]:
 options=[]
 for px in rects[key]:
  err=float(np.linalg.norm(apply([px],m)[0]-target))
  for weight in [.35,.5,1.]:
   v=fit_aug(ctrl,px,target,weight)
   delta=np.linalg.norm(apply(trace,v)-apply(trace,m),axis=1)
   rms=float(np.sqrt(np.mean(np.sum((apply([p['source_pixel'] for p in ctrl],v)-np.array([meters(p['lon'],p['lat']) for p in ctrl]))**2,axis=1))))
   options.append({'marker_pixel':px,'weight':weight,'held_out_marker_residual_m':err,'max_west_shore_shift_m':float(delta.max()),'rms_existing_controls_m':rms})
 summ[key]={'prior_marker_prediction_px':inv([target],m)[0].tolist(),'min_heldout_marker_error_m':min(o['held_out_marker_residual_m'] for o in options),'max_heldout_marker_error_m':max(o['held_out_marker_residual_m'] for o in options),'max_west_shore_shift_m':max(o['max_west_shore_shift_m'] for o in options),'variants':options}
def line_samples(points):
 chunks=[]
 for a,b in zip(points,points[1:]):
  count=max(2,int(np.linalg.norm(b-a)/5)+1)
  chunks.extend(np.linspace(a,b,count))
 return np.array(chunks)
def approximate_hausdorff(a,b):
 a=line_samples(a);b=line_samples(b);dist=np.sqrt(np.sum((a[:,None,:]-b[None,:,:])**2,axis=2))
 return float(max(dist.min(axis=0).max(),dist.min(axis=1).max()))
# Compare historical lines only within their overlapping sampled range; nearest
# neighbor may be affected by different endpoints. This is not true vertical error.
out={'status':'research only','historical_identity':'1776 item 68 Russian church and cemetery; 1792 item 119 Smolensk Church and cemetery. Stone church constructed on site of older wooden church 1786–90, per Saint Petersburg Encyclopaedia. Approximate marker precinct, NOT exact building point.','source_identity':'https://www.encspb.ru/object/2804009142?dv=2856785120&lc=en','coordinate_source':'https://commons.wikimedia.org/wiki/Category:Church_of_the_Theotokos_of_Smolensk_(Saint_Petersburg,_Smolensk_cemetery)','coordinate':[30+15/60+3.1/3600,59+56/60+46/3600],'results':summ,'prior_trace_hausdorff_m':approximate_hausdorff(apply(traceold,oldm),apply(tracenew,newm)),'warning':'Five approximate locations and three fractional least-squares weights per historical chart. Neither a formal confidence interval nor a precise historical shoreline anchor. Source coverage remains incomplete and coastline must not be manufactured.'}
(root/'western-control-sensitivity.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps({k:{a:b for a,b in v.items() if a!='variants'} for k,v in summ.items()},indent=2))
print('Prior trace Hausdorff m',out['prior_trace_hausdorff_m'])
