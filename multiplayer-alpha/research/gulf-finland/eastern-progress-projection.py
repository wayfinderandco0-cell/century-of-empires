"""Research-only nearest-point active-leg migration screen; never mutates saves.
Models current game route interpolation; preserving position, arrival time and
effective speed simultaneously can be incompatible after geometric redesign."""
import json,math
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parent
inputs=json.load(open(root/'eastern-projection-input.json'))
t=np.linspace(0,1,1001)
def cumulative(pts,arc):
 pts=np.array(pts);return np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))] if arc else np.arange(len(pts),dtype=float)
def sample(pts,arc,p):
 pts=np.array(pts);cum=cumulative(pts,arc);return np.column_stack([np.interp(p*cum[-1],cum,pts[:,j]) for j in [0,1]])
def project(p,pts,arc):
 pts=np.array(pts);v=np.diff(pts,axis=0);a=pts[:-1];s=np.sum(v*v,axis=1);assert np.all(s>0)
 h=np.clip(np.sum((p[:,None,:]-a[None,:,:])*v[None,:,:],axis=2)/s[None,:],0,1)
 q=a[None,:,:]+h[:,:,None]*v[None,:,:];dist=np.sum((q-p[:,None,:])**2,axis=2);i=np.argmin(dist,axis=1);u=h[np.arange(len(p)),i];z=np.sqrt(dist[np.arange(len(p)),i]);cum=cumulative(pts,arc)
 progress=(cum[i]+u*(cum[i+1]-cum[i]))/cum[-1]
 return progress,z
def summarize(old,new,arc):
 a=sample(old,arc,t);b=sample(new,arc,t);p,err=project(a,new,arc);base=np.linalg.norm(a-b,axis=1)
 ideal=sample(new,arc,p);assert np.max(np.abs(np.linalg.norm(ideal-a,axis=1)-err))<1e-9
 return {'arcLengthProgress':arc,'equal_progress_max_shift':float(base.max()),'nearest_max_shift':float(err.max()),'nearest_shift_p95':float(np.quantile(err,.95)),'nearest_fraction_shift_over_0_1_mapunits':float(np.mean(err>.1)),'max_abs_progress_rebase':float(np.max(np.abs(t-p))),'min_arrival_delta_fraction_of_leg':float(np.min(t-p)),'max_arrival_delta_fraction_of_leg':float(np.max(t-p)),'nearest_progress_monotonic':bool(np.all(np.diff(p)>=-1e-9)),'max_backward_progress_step':float(min(0,np.min(np.diff(p)))),'projected_start_progress':float(p[0]),'projected_finish_progress':float(p[-1])}
out={}
for k,v in inputs.items():
 old,new,arc=v['old'],v['new'],v['arc']
 f=summarize(old,new,arc);r=summarize(list(reversed(old)),list(reversed(new)),arc)
 if 'duration_ms_speed1' in v:
  for u in [f,r]:
   u['nominal_engine_leg_ms_speed1']=v['duration_ms_speed1']
   u['max_abs_eta_change_ms_at_speed1']=u['max_abs_progress_rebase']*v['duration_ms_speed1']
 out[k]={'forward':f,'reverse':r}
result={'status':'read-only theoretical migration screen; no save or routes changed','warning':'Nearest-point projection cannot ensure exact physics, timing, synchronized groups, pursuit, active battles, or safe terrain and may be nonmonotone on curved routes. Docked ships remain a separate geometry issue. Use a maintenance gate unless actual tested migration meets tolerances and user agrees timing. These are diagnostics, not implementation authority.','routes':out}
(root/'eastern-progress-projection.json').write_text(json.dumps(result,indent=2)+'\n')
for key,v in out.items():
 f=v['forward'];r=v['reverse'];print(key,'old max',round(f['equal_progress_max_shift'],3),'projected max',round(max(f['nearest_max_shift'],r['nearest_max_shift']),3),'ETA fraction',round(f['max_abs_progress_rebase'],3),'monotone',f['nearest_progress_monotonic'] and r['nearest_progress_monotonic'],'ETA ms',round(f.get('max_abs_eta_change_ms_at_speed1',0)))
