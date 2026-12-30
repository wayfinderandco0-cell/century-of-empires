import os
import json,re,math,heapq
from PIL import Image,ImageDraw
import numpy as np
from scipy.ndimage import distance_transform_edt
R=os.environ['MAP_SCRATCH'];B=os.environ['MAP_BASE'];w=json.load(open(R+'/italy-recut-world.json'));a=json.load(open(B+'/data/route-atlas-1780.json'));tr=json.load(open(B+'/data/terrain-land-routes-1780.json'));regions={r['id']:r for r in w['regions']}
rings=lambda s:[[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
bounds=(470,640,870,850);s=16;px=lambda x,y:(round((x-bounds[0])*s),round((y-bounds[1])*s));shape=((bounds[2]-bounds[0])*s+1,(bounds[3]-bounds[1])*s+1)
def mask(paths):
 im=Image.new('1',shape);d=ImageDraw.Draw(im)
 for path in paths:
  for rr in rings(path):
   if min(x for x,y in rr)>bounds[2]or max(x for x,y in rr)<bounds[0]or min(y for x,y in rr)>bounds[3]or max(y for x,y in rr)<bounds[1]:continue
   d.polygon([px(*q)for q in rr],fill=1)
 return np.array(im)
new=mask([w['landPath']]);exec(open(os.environ['MAP_PIPELINE']+'/bothnia-route-common.py').read().split('dist=distance_transform_edt(~new)/s')[1].join(['dist=distance_transform_edt(~new)/s','']).replace('>=.12','>=.25'))
def local_fix(ps,bad):
 spans=[]
 for i in sorted(bad):
  j=i;k2=i+1
  while j>0 and not safe(*ps[j]):j-=1
  while k2<len(ps)-1 and not safe(*ps[k2]):k2+=1
  if spans and j<=spans[-1][1]+1:spans[-1][1]=max(spans[-1][1],k2)
  else:spans.append([j,k2])
 result=[];i=0
 for j,k2 in spans:
  result.extend(ps[i:j]);result.extend([ps[j],ps[k2]]if clear(ps[j],ps[k2])else solve(ps[j],ps[k2]));i=k2+1
 result.extend(ps[i:]);return result,spans
broken=['rome:venice'];changes=[]
for key in broken:
 r=tr['records'][key];ids=[r['from'],r['to']];valid=new&mask([regions[id]['path']for id in ids]);dist=distance_transform_edt(valid)/s
 p1,p2=[(regions[id]['x'],regions[id]['y'])for id in ids];orig=[p1]+[(q['x'],q['y'])for q in r['waypoints']]+[p2]
 print(key,'endpoints clearance',[(p,dist[px(*p)[1],px(*p)[0]])for p in [p1,p2]],flush=True)
 assert safe(*p1) and safe(*p2)
 bad=[i for i,(p,q)in enumerate(zip(orig,orig[1:]))if not clear(p,q)]
 result,spans=local_fix(orig,bad);r['confidence']=(r.get('confidence')or'')+' Local dry path adjusted to verified physical shoreline, within existing legal province pair; not a surveyed historical road.'
 r['waypoints']=[{'x':round(x,4),'y':round(y,4)}for x,y in result[1:-1]];r['length']=round(length(result),2);changes.append((key,length(orig),length(result),spans));print('road',changes[-1],flush=True)
json.dump(tr,open(R+'/italy-terrain-candidate.json','w'),indent=2);json.dump(changes,open(R+'/italy-road-changes.json','w'),indent=2)
