from osgeo import ogr
import json, math, sys, re
from pathlib import Path
w=json.load(open(sys.argv[1])); P=w['routeAtlas']['projection']; here=Path(__file__).parent
s=json.load(open(here/'sweden-source.json'))
def line(pts):
 g=ogr.Geometry(ogr.wkbLineString)
 for x,y in pts:g.AddPoint_2D(x,y)
 return g
def ground(s):
 acc=None
 for p in re.split('[Mm]',s)[1:]:
  pts=[tuple(map(float,a)) for a in re.findall(r'(-?[\d.]+)[, ]+(-?[\d.]+)',p)]
  ring=ogr.Geometry(ogr.wkbLinearRing)
  for x,y in pts+[pts[0]]:ring.AddPoint_2D(x,y)
  g=ogr.Geometry(ogr.wkbPolygon);g.AddGeometry(ring)
  if not g.IsValid():g=g.MakeValid()
  acc=g if acc is None else acc.SymDifference(g)
 return acc
ds=ogr.Open('/vsizip/'+str(here.resolve()/'ne10.zip')+'/ne_10m_rivers_lake_centerlines.shp');f=ds.GetLayer(0).GetFeature(s['fid']);assert f.GetField('featurecla')=='River' and f.GetField('ne_id')==s['neid']
g=f.GetGeometryRef().GetGeometryRef(0)
native=[(P['xScale']*lon+P['xOffset'],P['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+P['yOffset']) for lon,lat,*_ in g.GetPoints()]
land=ground(w['landPath'])
for start,end in [(0,129),(35,120),(35,115),(45,110),(54,101)]:
 l=line(native[start:end+1]);print(start,end,'length',l.Length(),'offland',l.Difference(land).Length())
h=w['routeAtlas']['hydrography'];others={**h['rivers'],**h['detailRivers'],**h['extraInlandDetail']['rivers']}
l=line(native)
print('nearest existing:', sorted((l.Distance(line(p)),k) for k,parts in others.items() for p in parts)[:6])
def anchor(k):
 r=next(r for r in w['regions'] if r['id']==k);return w['landAccessAnchors'].get(k,r)
edges=sorted({tuple(sorted((r['id'],q))) for r in w['regions'] for q in r['landNeighbors']})
for start,end in [(0,129),(35,120),(35,115),(45,110),(54,101)]:
 l=line(native[start:end+1]);hits=[]
 for a,b in edges:
  key=a+':'+b; r=w['routeAtlas']['land'].get(key) or w['routeAtlas']['terrainLand'].get(key) or {}
  way=r.get('waypoints',w['landWaypoints'].get(key,[]))
  if l.Intersects(line([(p['x'],p['y']) for p in [anchor(a),*way,anchor(b)]])):hits.append(key)
 print(start,end,'roadHits',hits)
