import os
exec(open(os.environ['MAP_PIPELINE']+'/build-britain-coast.py').read().split("print('unique'")[0])
def point(x,y):q=ogr.Geometry(ogr.wkbPoint);q.AddPoint_2D(x,y);return q
newregs={id:regs[id].Difference(lost)for id,owner,area in lostcells}
for i,area,touch,box in classified:
 id=touch[0][0];assert owners[id]=='GB';newregs[id]=newregs.get(id,regs[id]).Union(geom(gained)[i])
seams={5:((325.73,496.4),(314.0,558.35)),8:((364.26,550.16),(325.73,496.4)),15:((325.48,496.05),(328.62,482.0)),24:((249.54,474.62),(296.23,456.06)),30:((211.06,529.31),(205.87,533.41))}
for i,area,touch,box in shared:
 ids=[q[0]for q in touch];assert len(ids)==2 and {owners[id]for id in ids}=={'GB'};q,r=seams[i];dx=r[0]-q[0];dy=r[1]-q[1];L=math.hypot(dx,dy);ux,uy=dx/L,dy/L;nx,ny=-uy,ux;m=((q[0]+r[0])/2,(q[1]+r[1])/2)
 left=[id for id in ids if regs[id].Contains(point(m[0]+nx*.02,m[1]+ny*.02))];assert len(left)==1,(i,left)
 a=left[0];b=next(id for id in ids if id!=a);g=geom(gained)[i];h=poly([(m[0]-1000*ux,m[1]-1000*uy),(m[0]+1000*ux,m[1]+1000*uy),(m[0]+1000*ux+1000*nx,m[1]+1000*uy+1000*ny),(m[0]-1000*ux+1000*nx,m[1]-1000*uy+1000*ny)])
 g1=g.Intersection(h);g2=g.Difference(h);print('extend',i,a,g1.Area(),b,g2.Area());assert g1.Area()>0 and g2.Area()>0 and abs(g1.Area()+g2.Area()-area)<1e-4
 newregs[a]=newregs.get(a,regs[a]).Union(g1);newregs[b]=newregs.get(b,regs[b]).Union(g2)
# Verify all persistent dry region identity unchanged before precision rounding.
for id,g in newregs.items():
 p=regs[id].Intersection(o).Intersection(new);delta=g.Intersection(o).Intersection(new).SymDifference(p).Area()
 print(id,'persistent identity delta',delta);assert delta<1e-6,(id,delta)
def to_path(g):return ' '.join(path([tuple(v[:2])for v in p.GetGeometryRef(i).GetPoints()])for p in geom(g)if not p.IsEmpty()for i in range(p.GetGeometryCount()))
w=json.load(open(R+'/britain-coast-diagnostic.json'))
for r in w['regions']:
 if r['id'] in newregs:r['path']=to_path(newregs[r['id']].SetPrecision(.000001))
json.dump(w,open(R+'/britain-recut-world.json','w'),indent=2)
