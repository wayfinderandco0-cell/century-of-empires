import os
src=open(os.path.join(os.environ['MAP_PIPELINE'],'route-sea.py')).read()
src=src[:src.index('# use actual port endpoints')]
# reuse same routing algorithm, land validity via inverted distance.
exec(src)
tr=json.load(open(B+'/data/terrain-land-routes-1780.json'))
reg={r['id']:r for r in w['regions']}
for k in ['gothenburg:oslo','gothenburg:malmo']:
 r=tr['records'][k]; ids=[r['from'],r['to']];p0,p1=[(reg[id]['x'],reg[id]['y']) for id in ids]
 ps=[p0]+[(p['x'],p['y']) for p in r['waypoints']]+[p1]
 im=Image.new('1',shape); draw=ImageDraw.Draw(im)
 for id in ids:
  for rr in rings(reg[id]['path']):draw.polygon([px(*q) for q in rr],fill=1)
 valid=np.array(im)&new
 dist=distance_transform_edt(valid)/s
 bad=[]
 for i,(p,q) in enumerate(zip(ps,ps[1:])):
  if not clear(p,q):bad.append(i)
 spans=[]
 for i in bad:
  j=i;k2=i+1
  while j>0 and not safe(*ps[j]):j-=1
  while k2<len(ps)-1 and not safe(*ps[k2]):k2+=1
  if spans and j<=spans[-1][1]+1:spans[-1][1]=max(spans[-1][1],k2)
  else:spans.append([j,k2])
 print(k,'bad',len(bad),'spans',spans,flush=True)
 out=[];i=0
 for j,k2 in spans:
  out.extend(ps[i:j]);out.extend(solve(ps[j],ps[k2]));i=k2+1
 out.extend(ps[i:])
 # Existing source paths are already sampled; new controls may be sparse. runtime uses arc point? preserve dense geometry.
 result=[]
 for p,q in zip(out,out[1:]):
  n=max(1,math.ceil(math.dist(p,q)/.3));result.extend([(round(p[0]+(q[0]-p[0])*i/n,4),round(p[1]+(q[1]-p[1])*i/n,4)) for i in range(n)])
 result.append(out[-1])
 r['waypoints']=[{'x':x,'y':y} for x,y in result[1:-1]]
 print('length',length(ps),length(result),flush=True)
json.dump(tr,open(R+'/terrain-candidate.json','w'),indent=2)
