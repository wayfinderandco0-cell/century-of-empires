import os
import os,json,re,math,heapq
from PIL import Image,ImageDraw
import numpy as np
from scipy.ndimage import distance_transform_edt
R=os.environ['MAP_SCRATCH'];B=os.environ['MAP_BASE'];w=json.load(open(R+'/britain-recut-world.json'));a=json.load(open(B+'/data/route-atlas-1780.json'))
rings=lambda s:[[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)]for z in s.split('M')if z.strip()]
bounds=(150,350,440,610);s=20
px=lambda x,y:(round((x-bounds[0])*s),round((y-bounds[1])*s));shape=((bounds[2]-bounds[0])*s+1,(bounds[3]-bounds[1])*s+1)
im=Image.new('1',shape);dr=ImageDraw.Draw(im)
for q in rings(w['landPath']):
 if min(x for x,y in q)>bounds[2] or max(x for x,y in q)<bounds[0] or min(y for x,y in q)>bounds[3] or max(y for x,y in q)<bounds[1]:continue
 dr.polygon([px(*p)for p in q],fill=1)
new=np.array(im)
exec(open(os.environ['MAP_PIPELINE']+'/bothnia-route-common.py').read().split('dist=distance_transform_edt(~new)/s')[1].join(['dist=distance_transform_edt(~new)/s','']))
bad={"london:plymouth":[1,2,4,5,6,7,10,11],"london:rouen":[1,2],"dublin:plymouth":[37,38],"edinburgh:oslo":[0,1,2,3,4],"london:norwich":[11,12,13],"edinburgh:norwich":[0,1,2,3,4,5,6,73],"edinburgh:gothenburg":[0,1,2,3,4],"amsterdam:bordeaux":[235,236,240,241],"amsterdam:lisbon":[235,236,240,241],"glasgow:plymouth":[6,7,8,65,66],"edinburgh:rotterdam":[0,1,2,3,4,5,6],"edinburgh:torshavn":[0,1,2,3],"bergen:edinburgh":[117,118,119,120],"bristol:plymouth":[84,85]}
ports={'edinburgh':(259.5909,435.6694),'norwich':(379.0956,517.8575)}
for id,port in ports.items():assert safe(*port)
a['portApproaches']['edinburgh']={**a['portApproaches']['edinburgh'],'x':ports['edinburgh'][0],'y':ports['edinburgh'][1],'sources':['northSea1777','leith1780'],'note':'Water-only generalized Firth of Forth access to historical Leith harbour; not exact 1780 berth.','historicalGateway':True,'stationaryWaterBox':{'minX':252,'maxX':272,'minY':426,'maxY':440}}
a['portApproaches']['norwich']={**a['portApproaches']['norwich'],'x':ports['norwich'][0],'y':ports['norwich'][1],'note':'Water-only generalized North Sea offshore approach outside historical Great Yarmouth; River Yare transshipment remains unmodeled.','historicalGateway':True,'stationaryWaterBox':{'minX':376,'maxX':388,'minY':508,'maxY':526}}
a['sources']['leith1780']={'title':'Historic Environment Scotland: Leith harbour and Firth ports defended in 1780','url':'https://portal.historicenvironment.scot/apex/f?p=1505:300::::VIEWTYPE,VIEWREF:designation,LB27221','corroboration':'https://blog.historicenvironment.scot/2018/09/john-paul-jones/','notes':'Generalized historical harbor access based on current physical water mask; not exact surveyed 1780 voyage.'}
changes=[]
for k,v in a['sea'].items():
 if k not in bad and not any(id in k.split(':') for id in ports):continue
 orig=[(p['x'],p['y'])for p in v['points']];ps=orig.copy();badidx=set(bad.get(k,[]))
 if v['from']in ports:ps[0]=ports[v['from']];badidx.add(0)
 if v['to']in ports:ps[-1]=ports[v['to']];badidx.add(len(ps)-2)
 spans=[]
 for i in sorted(badidx):
  j=i;k2=i+1
  while j>0 and not safe(*ps[j]):j-=1
  while k2<len(ps)-1 and not safe(*ps[k2]):k2+=1
  if spans and j<=spans[-1][1]+1:spans[-1][1]=max(spans[-1][1],k2)
  else:spans.append([j,k2])
 out=[];i=0
 for j,k2 in spans:
  out.extend(ps[i:j]);out.extend([ps[j],ps[k2]] if clear(ps[j],ps[k2]) else solve(ps[j],ps[k2]));i=k2+1
 out.extend(ps[i:]);result=[(round(x,4),round(y,4))for x,y in out]
 v['points']=[{'x':x,'y':y}for x,y in result];v['arcLengthProgress']=True;v['notes']=(v.get('notes')or'')+' Local water-only geometry revised to the source-based coast of southern Great Britain and historical Leith/Great Yarmouth approaches.'
 changes.append((k,len(orig),len(result),length(orig),length(result),spans));print(changes[-1],flush=True)
json.dump(a,open(R+'/britain-atlas-candidate.json','w'),indent=2);json.dump(changes,open(R+'/britain-sea-changes.json','w'),indent=2)
