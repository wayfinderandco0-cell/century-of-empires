import json, math, re, sys
from osgeo import ogr
from pathlib import Path
here=Path(__file__).parent
world=json.load(open(sys.argv[1]))
proof=json.load(open(here/'sweden-source.json')); a,b=proof['regions']
def polygon(s):
    acc=None
    for p in re.split('[Mm]',s)[1:]:
        xy=[tuple(map(float, a)) for a in re.findall(r'(-?[\d.]+)[, ]+(-?[\d.]+)',p)]
        ring=ogr.Geometry(ogr.wkbLinearRing)
        for x,y in xy+[xy[0]]: ring.AddPoint_2D(x,y)
        g=ogr.Geometry(ogr.wkbPolygon);g.AddGeometry(ring)
        if not g.IsValid(): g=g.MakeValid()
        acc=g if acc is None else acc.SymDifference(g)
    return acc
def line(points):
    g=ogr.Geometry(ogr.wkbLineString)
    for p in points:g.AddPoint_2D(p['x'],p['y'])
    return g
regions={r['id']:r for r in world['regions']}
old={k:polygon(regions[k]['path']) for k in proof['regions']}
def splice(k):
    p=regions[k]['path']; first,second=[','.join(f'{n:.6f}' for n in xy) for xy in proof['edge']]
    if first+' L'+second in p:A,B=first,second
    else:A,B=second,first
    assert p.count(A+' L'+B)==1
    av=tuple(map(float,A.split(',')));arc=proof['arc']
    if math.dist(av,arc[0])>math.dist(av,arc[-1]):arc=arc[::-1]
    return p.replace(A+' L'+B,A+''.join(' L%.10f,%.10f'%tuple(pt) for pt in arc)+' L'+B)
new={k:polygon(splice(k)) for k in proof['regions']}
for k in old: assert old[k].IsValid() and new[k].IsValid()
pair=old[a].Union(old[b])
npair=new[a].Union(new[b])
diff=old[a].SymDifference(new[a])
assert diff.GetArea()>84 and diff.GetArea()<85
assert old[a].Intersection(old[b]).GetArea()==0 and new[a].Intersection(new[b]).GetArea()==0
assert pair.SymDifference(npair).GetArea()<1e-7
assert diff.Difference(polygon(world['landPath'])).GetArea()<1e-7
others=[k for k,r in regions.items() if k not in old and diff.Intersection(polygon(r['path'])).GetArea()>1e-7]
assert not others,others
def anchor(k):return world['landAccessAnchors'].get(k,regions[k])
edges=sorted({tuple(sorted((r['id'],q))) for r in regions.values() for q in r['landNeighbors']})
hits=[]
for u,v in edges:
    key=u+':'+v
    r=world['routeAtlas']['land'].get(key) or world['routeAtlas']['terrainLand'].get(key) or {}
    if r.get('validFromYear',1780)>1780 or r.get('validToYear',1780)<1780:r={}
    way=r.get('waypoints',world['landWaypoints'].get(key,[]))
    if diff.Intersects(line([anchor(u),*way,anchor(v)])):hits.append(key)
assert not hits,hits
sea=world['routeAtlas']['sea']
sea_hits=[k for k,r in sea.items() if diff.Intersects(line(r['points']))]
assert not sea_hits,sea_hits
probe=polygon("M"+" L".join(",".join(map(str,p)) for p in proof["arc"])+" Z").PointOnSurface(); xy={'x':probe.GetX(),'y':probe.GetY()}
before=next(k for k in old if old[k].Contains(probe));after=next(k for k in new if new[k].Contains(probe)); assert before!=after
print(json.dumps({'worldVersion':world['worldVersion'],'pairUnionDifference':pair.SymDifference(npair).GetArea(),'newOverlap':new[a].Intersection(new[b]).GetArea(),'stripArea':diff.GetArea(),'otherRegions':others,'landEdges':len(edges),'roadHits':hits,'seaLanes':len(sea),'seaHits':sea_hits,'probe':xy,'beforeId':before,'afterId':after},indent=2))
