import json,re,subprocess
from shapely.geometry import Polygon,LineString
from shapely.ops import unary_union
from pathlib import Path
root=Path(__file__).resolve().parents[1]; data=json.loads(subprocess.check_output(['node','scripts/sweden-sector-geometry.cjs'],cwd=root)); proof=json.loads((root/'research/natural-river-preview/sweden-source.json').read_text())
def polygons(p):
 return unary_union([Polygon([(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',r)]) for r in p.split('M') if len(re.findall(r'(-?[\d.]+),(-?[\d.]+)',r))>=3])
a,b=proof['regions']; prev={r['id']:r for r in data['old']['regions']}; curr={r['id']:r for r in data['w']['regions']}; p,q=map(lambda k:polygons(prev[k]['path']),(a,b)); x,y=map(lambda k:polygons(curr[k]['path']),(a,b))
assert all(g.is_valid for g in [p,q,x,y]);u=p.union(q);v=x.union(y);assert u.symmetric_difference(v).area<1e-7;assert x.intersection(y).area<1e-7
strip=p.symmetric_difference(x);assert 84<strip.area<85;assert prev[a]['terrain']==prev[b]['terrain']=='forest';assert not any(strip.intersection(polygons(r['path'])).area>1e-7 for k,r in prev.items() if k not in (a,b))
ink=LineString(proof['riverInk']);assert ink.difference(u).length<1e-7
for typ in ['roads','sea']:
 for k,points in data[typ].items():
  if len(points)<2: continue
  line=LineString([(r['x'],r['y']) for r in points]);assert line.intersection(strip).length<1e-7,(typ,k);assert not line.intersects(ink),(typ,k)
print(json.dumps(dict(pairUnionDifference=u.symmetric_difference(v).area,newOverlap=x.intersection(y).area,stripArea=strip.area,landEdges=len(data['roads']),seaLanes=len(data['sea']),sameTerrainMask=True,otherRegionsUnaffected=True,riverInkClear=True)))
