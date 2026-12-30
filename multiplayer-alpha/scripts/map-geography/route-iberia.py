import os
import json,re,math,heapq
from PIL import Image,ImageDraw
import numpy as np
from scipy.ndimage import distance_transform_edt
R=os.environ['MAP_SCRATCH'];B=os.environ['MAP_BASE'];w=json.load(open(R+'/iberia-recut-world.json'));a=json.load(open(B+'/data/route-atlas-1780.json'));tr=json.load(open(B+'/data/terrain-land-routes-1780.json'));regions={r['id']:r for r in w['regions']}
rings=lambda s:[[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
bounds=(55,570,450,880);s=16;px=lambda x,y:(round((x-bounds[0])*s),round((y-bounds[1])*s));shape=((bounds[2]-bounds[0])*s+1,(bounds[3]-bounds[1])*s+1)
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
r=a['sea']['bilbao:porto'];orig=[(q['x'],q['y'])for q in r['points']];out,spans=local_fix(orig,[7,8]);r['points']=[{'x':round(x,4),'y':round(y,4)}for x,y in out];r['arcLengthProgress']=True;r['notes']=(r.get('notes')or'')+' Local water-only path around corrected northwestern Iberian physical shoreline; existing port approaches unchanged.';print('sea bilbao:porto',length(orig),length(out),spans,flush=True);json.dump(a,open(R+'/iberia-atlas-candidate.json','w'),indent=2)
# Actual period royal/post corridor across the Basque coast and southwest France, not a precise surveyed 1780 road.
p=a['projection'];proj=lambda lon,lat:(p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+p['yOffset'])
named=[('San Sebastian',-1.98,43.32),('Irun',-1.79,43.34),('Saint-Jean-de-Luz',-1.66,43.39),('Bayonne',-1.474,43.49),('Dax',-1.05,43.71),('Laharie',-1.081,44.115),('Le Barp',-.769,44.608)]
broken=['bordeaux:nantes','bordeaux:rouen','bilbao:bordeaux','bordeaux:orleans','coimbra:lisbon','evora:lisbon','coimbra:porto'];changes=[]
for key in broken:
 r=tr['records'][key];ids=[r['from'],r['to']];valid=new&mask([regions[id]['path']for id in ids]);dist=distance_transform_edt(valid)/s
 p1,p2=[(regions[id]['x'],regions[id]['y'])for id in ids];orig=[p1]+[(q['x'],q['y'])for q in r['waypoints']]+[p2]
 print(key,'endpoints clearance',[(p,dist[px(*p)[1],px(*p)[0]])for p in [p1,p2]],flush=True)
 assert safe(*p1) and safe(*p2)
 if key in ['bilbao:bordeaux','bordeaux:nantes']:
  selected=named if key=='bilbao:bordeaux' else [('Saintes',-.63,45.75),('Rochefort',-.96,45.94),('La Rochelle',-1.15,46.16)]
  # Source verified named towns; route record begins Bilbao in current exact source.
  actual=[p1]+[proj(lon,lat)for n,lon,lat in selected]+[p2]
  if ids[0]!=key.split(':')[0]:actual=[p1]+[proj(lon,lat)for n,lon,lat in selected[::-1]]+[p2]
  actual=[p if safe(*p) else min(((round(p[0]+i*.05,4),round(p[1]+j*.05,4)) for i in range(-12,13) for j in range(-12,13) if safe(p[0]+i*.05,p[1]+j*.05)),key=lambda q:math.dist(p,q)) for p in actual];result=[actual[0]]
  for q,z in zip(actual,actual[1:]):result.extend(([q,z]if clear(q,z)else solve(q,z))[1:])
  spans='historic named coastal route';r['source']='period-basque-route-1780-source-coast' if key=='bilbao:bordeaux' else 'source-cassini-named-places-dry-coast';r['confidence']='Generalized dry path through historically documented named towns within existing legal province pair, not a surveyed road or new crossing.'
 else:
  bad=[i for i,(p,q)in enumerate(zip(orig,orig[1:]))if not clear(p,q)]
  result,spans=local_fix(orig,bad);r['confidence']=(r.get('confidence')or'')+' Local dry path adjusted to verified physical shoreline, within existing legal province pair; not a surveyed historic route.'
 r['waypoints']=[{'x':round(x,4),'y':round(y,4)}for x,y in result[1:-1]];r['length']=round(length(result),2);changes.append((key,length(orig),length(result),spans));print('road',changes[-1],flush=True)
json.dump(tr,open(R+'/iberia-terrain-candidate.json','w'),indent=2);json.dump(changes,open(R+'/iberia-road-changes.json','w'),indent=2)
