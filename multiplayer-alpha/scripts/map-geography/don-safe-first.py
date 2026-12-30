import os
import json,math,re
from osgeo import ogr
P=os.environ['MAP_BASE']+'/data';R=os.environ['MAP_SCRATCH'];w=json.load(open(P+'/world.json'));a=json.load(open(P+'/route-atlas-1780.json'))['projection'];proj=lambda lon,lat:(a['xScale']*lon+a['xOffset'],a['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+a['yOffset'])
p=(1301.02556282,511.92907542);q=(1333.95,677.18)
def cross(a,b,c,d):
 x,y=a;u,v=b;m,n=c;s,t=d;dx=u-x;dy=v-y;ex=s-m;ey=t-n;den=dx*ey-dy*ex
 if abs(den)<1e-10:return None
 k=((m-x)*ey-(n-y)*ex)/den;l=((m-x)*dy-(n-y)*dx)/den
 if -1e-7<=k<=1+1e-7 and -1e-7<=l<=1+1e-7:return k,l,(x+k*dx,y+k*dy)
ds=ogr.Open('/vsizip/'+R+'/rivers.zip');f=ds.GetLayer(0).GetFeature(941);g=f.GetGeometryRef();print(f.GetField('name'),f.GetField('ne_id'),g.GetGeometryName())
parts=[g.GetGeometryRef(i)for i in range(g.GetGeometryCount())]if g.GetGeometryName()=='MULTILINESTRING'else[g]
arcs=[]
for ix,part in enumerate(parts):
 xy=[proj(*v[:2])for v in part.GetPoints()];hits=[]
 for i,(u,v)in enumerate(zip(xy,xy[1:])):
  h=cross(p,q,u,v)
  if h:hits.append((i,h[0],h[1],h[2]))
 print('part',ix,'crossings',hits)
 if len(hits)<2:continue
 groups=[]
 if any(abs(h[3][1]-513.112243748)<.01 for h in hits):
  beg=next(h for h in hits if abs(h[3][1]-513.112243748)<.01);end=next(h for h in hits if abs(h[3][1]-529.580003861)<.01);groups=[(beg,end)]
 elif any(abs(h[3][1]-533.360869)<.01 for h in hits):
  beg=next(h for h in hits if abs(h[3][1]-532.727071759)<.01);end=next(h for h in hits if abs(h[3][1]-553.267660681)<.01);groups=[(beg,end)]
 for beg,end in groups:
  if beg[0]>end[0]:
   arc=[beg[3]]+xy[beg[0]:end[0]:-1]+[end[3]]
  else:arc=[beg[3]]+xy[beg[0]+1:end[0]+1]+[end[3]]
  arcs.append({'part':ix,'joins':[beg,end],'arc':arc})
  print('actual arc vertices',len(arc),'span',math.dist(arc[0],arc[-1]),'length',sum(math.dist(x,y)for x,y in zip(arc,arc[1:])))
arcs.sort(key=lambda v:v['joins'][0][1]);assert len(arcs)==2;arcs=arcs[:1]
x=lambda p:f'{p[0]:.8f},{p[1]:.8f}'
oldp='1301.02556282,511.92907542';oldq='1333.95,677.18';allpts=[pt for row in arcs for pt in row['arc']];s=' L'.join([x(pt)for pt in allpts])
for r in w['regions']:
 if r['id']=='ryazan':
  old=oldp+' L'+oldq;assert r['path'].count(old)==1;r['path']=r['path'].replace(old,oldp+' L'+s+' L'+oldq)
 if r['id']=='tula':
  old=oldq+' L'+oldp;assert r['path'].count(old)==1;r['path']=r['path'].replace(old,oldq+' L'+' L'.join([x(pt)for pt in allpts[::-1]])+' L'+oldp)
json.dump(w,open(R+'/don-first-safe-candidate.json','w'),indent=2)
json.dump({'sourceFeature':941,'ne_id':f.GetField('ne_id'),'edge':[p,q],'arcs':arcs,'history':'https://www.prlib.ru/item/1798764','periodTownPlan':'https://imperiia.omeka.fas.harvard.edu/document/3955'},open(R+'/don-first-safe-source.json','w'),indent=2)
