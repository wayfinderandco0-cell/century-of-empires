import os
exec(open(os.environ['MAP_PIPELINE']+'/scan-france-divides.py').read().split('ds=ogr.Open')[0])
ds=ogr.Open('/vsizip/'+R+'/france-watersheds.zip');l=ds.GetLayer(0);crs=l.GetSpatialRef();crs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER);out=osr.SpatialReference();out.ImportFromEPSG(4326);out.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER);transform=osr.CoordinateTransformation(crs,out)
exec(open(os.environ['MAP_PIPELINE']+'/scan-france-divides.py').read().split('def cross(')[1].split('def merged_lines(')[0].join(['def cross(','']))
def polys(g):
 if g.GetGeometryName()=='POLYGON':return [g]
 if g.GetGeometryName() in ('MULTIPOLYGON','GEOMETRYCOLLECTION'):return [p for i in range(g.GetGeometryCount())for p in polys(g.GetGeometryRef(i))]
 return []
candidates=[];seen=set()
for f in l:
 g=f.GetGeometryRef().Clone();g.Transform(transform)
 for part,poly in enumerate(polys(g)):
  # Only exterior rings; excluded others may reflect unmapped data voids.
  rr=poly.GetGeometryRef(0)
  xy=[project(*p[:2])for p in rr.GetPoints()]
  box=(min(x for x,y in xy),min(y for x,y in xy),max(x for x,y in xy),max(y for x,y in xy))
  es=[(e,ids)for e,ids in shared if max(e[0][0],e[1][0])>=box[0] and min(e[0][0],e[1][0])<=box[2] and max(e[0][1],e[1][1])>=box[1] and min(e[0][1],e[1][1])<=box[3]]
  if not es:continue
  xy=[tuple(p[:2])for p in line(xy).Simplify(.045).GetPoints()]
  for (p,q),ids in es:
   hits=[]
   for k,(u,v)in enumerate(zip(xy,xy[1:])):
    h=cross(p,q,u,v)
    if h:hits.append((k,h[0],h[1],h[2]))
   if len(hits)<2:continue
   for i,c in enumerate(hits):
    d=hits[(i+1)%len(hits)]
    span=math.dist(c[3],d[3]);arc=[c[3]]+(xy[c[0]+1:d[0]+1] if i<len(hits)-1 else xy[c[0]+1:]+xy[1:d[0]+1])+[d[3]]
    maxdev=max(distseg(x,p,q)for x in arc);length=sum(math.dist(x,y)for x,y in zip(arc,arc[1:]))
    key=tuple(sorted(tuple(round(t,2)for t in x)for x in [arc[0],arc[-1]]))+(round(length,1),)
    if span>=5 and .5<=maxdev<=8 and length<=max(3.5*span,15) and key not in seen:
     seen.add(key);candidates.append({'sourceFID':f.GetFID(),'sourcePart':part,'sourceMeta':f.items(),'ids':ids,'edge':[p,q],'span':round(span,2),'length':round(length,2),'maxdev':round(maxdev,2),'arc':arc})
candidates.sort(key=lambda x:-x['span']);print('source watershed candidates',len(candidates))
for c in candidates[:80]:print({k:v for k,v in c.items()if k not in ('arc','sourceMeta')})
json.dump(candidates,open(R+'/france-watershed-candidates.json','w'),indent=2)
