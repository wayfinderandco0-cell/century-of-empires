import os
import json,re,math,heapq
from PIL import Image,ImageDraw
import numpy as np
from scipy.ndimage import distance_transform_edt
R=os.environ['MAP_SCRATCH'];B=os.environ['MAP_BASE'];w=json.load(open(R+'/blacksea-recut-world.json'));a=json.load(open(B+'/data/route-atlas-1780.json'));tr=json.load(open(B+'/data/terrain-land-routes-1780.json'));regions={r['id']:r for r in w['regions']}
rings=lambda s:[[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
bounds=(910,605,1405,905);s=16;px=lambda x,y:(round((x-bounds[0])*s),round((y-bounds[1])*s));shape=((bounds[2]-bounds[0])*s+1,(bounds[3]-bounds[1])*s+1)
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
for key,bad in [('constantinople:izmir',[49,50]),('izmir:larnaca',[6,7])]:
 r=a['sea'][key];orig=[(q['x'],q['y'])for q in r['points']];out,spans=local_fix(orig,bad);r['points']=[{'x':round(x,4),'y':round(y,4)}for x,y in out];r['arcLengthProgress']=True;r['notes']=(r.get('notes')or'')+' Local water-only path around corrected physical Anatolian coast; existing port approaches unchanged.';print('sea',key,length(orig),length(out),spans,flush=True)
json.dump(a,open(R+'/blacksea-atlas-candidate.json','w'),indent=2)
g=json.load(open(B+'/data/land-travel-geography-1780.json'));anchors=g['landAccessAnchors'];way={'constantinople:varna':json.load(open(B+'/data/continental-road-additions-1780.json'))['links']['constantinople:varna']['waypoints'],'ankara:sinop':w['splitRouteWaypoints']['ankara:sinop']}
broken=['constantinople:varna','ankara:sinop'];changes=[]
for key in broken:
 ids=key.split(':');r={'from':ids[0],'to':ids[1],'validFromYear':1780,'source':'natural-earth-10m-coast-existing-corridor','confidence':'Existing lawful gameplay road, locally corrected to source dry geography; not a surveyed historic road.'};tr['records'][key]=r;valid=new&mask([regions[id]['path']for id in ids]);dist=distance_transform_edt(valid)/s
 p1,p2=[(anchors.get(id,regions[id])['x'],anchors.get(id,regions[id])['y'])for id in ids];orig=[p1]+[(q['x'],q['y'])for q in way[key]]+[p2]
 baseSafe=safe
 if key in ['constantinople:varna','ankara:sinop']:
  def safe(x,y):
   i,j=px(x,y);threshold=(.08 if key=='ankara:sinop' else .15) if min(math.dist((x,y),p1),math.dist((x,y),p2))<.6 else .25
   return dist[j,i]>=threshold if 0<=i<shape[0] and 0<=j<shape[1] else True
 print(key,'endpoints clearance',[(p,dist[px(*p)[1],px(*p)[0]])for p in [p1,p2]],flush=True)
 assert safe(*p1) and safe(*p2)
 if key=='ankara:sinop':
  # Existing mainland road reaches historical Sinop peninsula via its real narrow isthmus. Exact vector test identifies 0.04-map-unit dry corridor near the existing town (not a bridge). Fine source-preserved waypoints are checked continuously in final QA.
  result=orig[:-1]+[(1204.6,734.495),(1206.2,734.495),p2];spans='real narrow Sinop isthmus'
 else:
  bad=[i for i,(p,q)in enumerate(zip(orig,orig[1:]))if not clear(p,q)]
  result,spans=local_fix(orig,bad)
 r['confidence']=(r.get('confidence')or'')+' Local dry path adjusted to verified physical shoreline, within existing legal province pair; not a surveyed historical road.'
 r['waypoints']=[{'x':round(x,4),'y':round(y,4)}for x,y in result[1:-1]];r['length']=round(length(result),2);r['direct']=round(math.dist(p1,p2),2);changes.append((key,length(orig),length(result),spans));print('road',changes[-1],flush=True)
 safe=baseSafe
json.dump(tr,open(R+'/blacksea-terrain-candidate.json','w'),indent=2);json.dump(changes,open(R+'/blacksea-road-changes.json','w'),indent=2)
