import os
import sys
sys.argv=[sys.argv[0],"thrace-aegean","bulgaria","turkish-blacksea","west-anatolia","south-anatolia-west","south-anatolia-east"]
exec(open(os.environ['MAP_PIPELINE']+'/build-anatolia-coast.py').read().split("print('unique'")[0])
assert not shared and not unmodeled
newregs={id:regs[id].Difference(lost)for id,owner,area in losscells}
for i,area,touch,box in unique:
 id=touch[0][0];newregs[id]=newregs.get(id,regs[id]).Union(geom(gained)[i])
for id,g in newregs.items():
 persistent=oldland.Intersection(newland);delta=g.Intersection(persistent).SymDifference(regs[id].Intersection(persistent)).Area();print(id,'persistent dry regional identity delta',delta);assert delta<1e-6
def path(rr):return 'M'+' L'.join(f'{x:.6f},{y:.6f}'for x,y in rr)+'Z'
def to_path(g):return ' '.join(path([tuple(v[:2])for v in polo.GetGeometryRef(i).GetPoints()])for polo in geom(g)if not polo.IsEmpty()for i in range(polo.GetGeometryCount()))
for r in w['regions']:
 if r['id']in newregs:r['path']=to_path(newregs[r['id']].SetPrecision(.000001))
json.dump(w,open(R+'/blacksea-recut-world.json','w'),indent=2)
