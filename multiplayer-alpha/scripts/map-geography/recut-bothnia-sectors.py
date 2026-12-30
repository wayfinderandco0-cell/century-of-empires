import os
exec(open(os.environ['MAP_PIPELINE']+'/build-bothnia-coast.py').read().split("print('unique'")[0])
newregs={id:regs[id].Difference(lost)for id in clipids}
def point(x,y):q=ogr.Geometry(ogr.wkbPoint);q.AddPoint_2D(x,y);return q
for i,area,touch,box in classified:
 id=touch[0][0];assert owners[id]=='SW';newregs[id]=newregs.get(id,regs[id]).Union(geom(gained)[i])
seams={39:((850.4,209.78),(830.605366,63.73707)),63:((865.931091,276.958229),(866.003975,276.957712)),77:((911.690515,332.767141),(910.24567,335.019302))}
for i,area,touch,box in shared:
 ids=[q[0]for q in touch];assert len(ids)==2 and {owners[id]for id in ids}=={'SW'}
 q,r=seams[i];dx=r[0]-q[0];dy=r[1]-q[1];L=math.hypot(dx,dy);ux,uy=dx/L,dy/L;nx,ny=-uy,ux
 m=((q[0]+r[0])/2,(q[1]+r[1])/2);p=point(m[0]+nx*.003,m[1]+ny*.003);left=[id for id in ids if regs[id].Contains(p)];assert len(left)==1,(i,left)
 a=left[0];b=next(id for id in ids if id!=a);g=geom(gained)[i]
 h=poly([(m[0]-1000*ux,m[1]-1000*uy),(m[0]+1000*ux,m[1]+1000*uy),(m[0]+1000*ux+1000*nx,m[1]+1000*uy+1000*ny),(m[0]-1000*ux+1000*nx,m[1]-1000*uy+1000*ny)])
 g1=g.Intersection(h);g2=g.Difference(h);print('extend existing seam',i,a,g1.Area(),b,g2.Area(),q,r)
 assert g1.Area()>0 and g2.Area()>0 and abs(g1.Area()+g2.Area()-area)<1e-4
 newregs[a]=newregs.get(a,regs[a]).Union(g1);newregs[b]=newregs.get(b,regs[b]).Union(g2)
for r0 in w['regions']:
 if r0['id']in newregs:r0['path']=to_path(newregs[r0['id']].SetPrecision(.000001))
print('affected',list(newregs));json.dump(w,open(R+'/bothnia-recut-world.json','w'),indent=2)
