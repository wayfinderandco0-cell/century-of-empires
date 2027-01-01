import math, json, re, sys
from osgeo import ogr
from collections import defaultdict
from pathlib import Path
w=json.load(open(sys.argv[1])); R={r['id']:r for r in w['regions']}
P=w['routeAtlas']['projection']; geom={}
def xy(path):
    return [re.findall(r'(-?[\d.]+)[, ]+(-?[\d.]+)',p) for p in re.split('[Mm]',path)[1:]]
def poly(points):
    ring=ogr.Geometry(ogr.wkbLinearRing)
    for x,y in points+[points[0]]:ring.AddPoint_2D(x,y)
    g=ogr.Geometry(ogr.wkbPolygon);g.AddGeometry(ring);return g
def line(points):
    g=ogr.Geometry(ogr.wkbLineString)
    for x,y in points:g.AddPoint_2D(x,y)
    return g
edges=defaultdict(list)
for k,r in R.items():
    a=None
    for rings in xy(r['path']):
        pts=[tuple(map(float,p)) for p in rings]
        for a1,b in zip(pts,pts[1:]+pts[:1]):
            if math.dist(a1,b)>=10:edges[tuple(sorted((a1,b)))].append(k)
        g=poly(pts)
        if not g.IsValid():g=g.MakeValid()
        a=g if a is None else a.SymDifference(g)
    geom[k]=a
def anchor(k):
    p=w['landAccessAnchors'].get(k,R[k]);return p['x'],p['y']
roads={}
for a,b in sorted({tuple(sorted((r['id'],q))) for r in R.values() for q in r['landNeighbors']}):
    key=a+':'+b
    r=w['routeAtlas']['land'].get(key) or w['routeAtlas']['terrainLand'].get(key) or {}
    if r.get('validFromYear',1780)>1780 or r.get('validToYear',1780)<1780:r={}
    way=r.get('waypoints',w['landWaypoints'].get(key,[]))
    roads[key]=line([anchor(a),*[(p['x'],p['y']) for p in way],anchor(b)])
seas={k:line([(p['x'],p['y']) for p in r['points']]) for k,r in w['routeAtlas']['sea'].items()}
ds=ogr.Open('/vsizip/'+str(Path(__file__).parent.resolve()/'ne10.zip')+'/ne_10m_rivers_lake_centerlines.shp'); layer=ds.GetLayer(0)
river_parts=[]
for f in layer:
    g=f.GetGeometryRef()
    if not g or f.GetField('featurecla')!='River':continue
    if g.GetGeometryName()=='LINESTRING': parts=[g]
    else: parts=[g.GetGeometryRef(i) for i in range(g.GetGeometryCount())]
    for part,it in enumerate(parts):
        s=[(P['xScale']*lon+P['xOffset'],P['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+P['yOffset']) for lon,lat,*_ in it.GetPoints() if -85<lat<85]
        if len(s)<3:continue
        b=(min(x for x,y in s),max(x for x,y in s),min(y for x,y in s),max(y for x,y in s))
        if b[1]<0 or b[0]>1805 or b[3]<0 or b[2]>1080:continue
        river_parts.append((f.GetFID(),f.GetField('ne_id'),f.GetField('name'),part,s,b))
def cross(a,b,c,d):
    ux,uy=b[0]-a[0],b[1]-a[1]; vx,vy=d[0]-c[0],d[1]-c[1]; den=ux*vy-uy*vx
    if abs(den)<1e-10:return
    wx,wy=c[0]-a[0],c[1]-a[1]; t=(wx*vy-wy*vx)/den; u=(wx*uy-wy*ux)/den
    if 0<t<1 and 0<=u<1:return (a[0]+t*ux,a[1]+t*uy)
out=[]
for (a,b),ks in edges.items():
    if len(ks)!=2 or R[ks[0]]['owner']!=R[ks[1]]['owner']:continue
    aa,bb=sorted([a[0],b[0]]);cc,dd=sorted([a[1],b[1]])
    pair=geom[ks[0]].Union(geom[ks[1]])
    for fid,neid,name,part,s,bounds in river_parts:
        if bounds[1]<aa or bounds[0]>bb or bounds[3]<cc or bounds[2]>dd:continue
        crossings=[(i,p) for i,(c,d) in enumerate(zip(s,s[1:])) if (p:=cross(a,b,c,d)) is not None]
        for (i,p),(j,q) in zip(crossings,crossings[1:]):
            if j-i<2:continue
            arc=[p,*s[i+1:j+1],q];g=poly(arc)
            if not g.IsValid() or g.GetArea()<10:continue
            area=g.GetArea()
            if g.Difference(pair).GetArea()>1e-6:continue
            hits=[k for k,r in roads.items() if g.Intersects(r)]; sh=[k for k,r in seas.items() if g.Intersects(r)]
            if hits or sh:continue
            if any(g.Intersection(geom[k]).GetArea()>1e-6 for k in R if k not in ks):continue
            out.append({'regions':ks,'owner':R[ks[0]]['owner'],'edge':[a,b],'fid':fid,'neid':neid,'name':name,'part':part,'i':i,'j':j,'area':area,'arc':arc,'length':line(arc).Length(),'chord':math.dist(p,q)})
out.sort(key=lambda v:-v['area'])
print(json.dumps(out,indent=2))
