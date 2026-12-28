#!/usr/bin/env python3
"""Reproduce the geographic approximation used for the Cork/Munster strategic seam.

Usage: python3 scripts/extract-munster-seam.py /path/to/ne_10m_admin_1_states_provinces.zip
Requires GDAL/OGR. Input is the public-domain Natural Earth source zip recorded in
data/cork-historical-port-1780.json; no downloads at application runtime.
The period Scale atlas confirms the historic province; the modern generalized
county geometry is a geographic context only, not an exact 1780 cadastral claim.
"""
import hashlib, json, math, sys
from osgeo import ogr, gdal
EXPECTED = "efc59726337323058f9446210adc96673179cd344e053666ee3d28cb58ba2b05"
raw = open(sys.argv[1], "rb").read()
assert hashlib.sha256(raw).hexdigest() == EXPECTED
gdal.FileFromMemBuffer("/vsimem/munster.zip", raw)
ds = ogr.Open("/vsizip//vsimem/munster.zip/ne_10m_admin_1_states_provinces.shp")
layer = ds.GetLayer()
layer.SetAttributeFilter("adm0_a3 = 'IRL'")
names = {"Cork", "Kerry", "Limerick", "Clare", "North Tipperary", "South Tipperary", "Waterford"}
munster = other = None
for feature in layer:
    g = feature.GetGeometryRef().Clone()
    if feature.GetField("name") in names:
        munster = g if munster is None else munster.Union(g)
    else:
        other = g if other is None else other.Union(g)
shared = munster.Boundary().Intersection(other.Boundary())
segments = []
def collect(g):
    if g.GetGeometryName() == "LINESTRING":
        segments.append(g.GetPoints())
    elif g.GetGeometryName() != "POINT":
        for i in range(g.GetGeometryCount()):
            collect(g.GetGeometryRef(i))
collect(shared)
graph = {}
for line in segments:
    for a, b in zip(line, line[1:]):
        a = tuple(round(v, 10) for v in a[:2])
        b = tuple(round(v, 10) for v in b[:2])
        graph.setdefault(a, set()).add(b)
        graph.setdefault(b, set()).add(a)
ends = sorted(p for p, near in graph.items() if len(near) == 1)
assert len(ends) == 2 and all(len(v) in (1, 2) for v in graph.values())
chain = []
prev, at = None, ends[0]
while at is not None:
    chain.append(at)
    nxt = next(iter(graph[at] - {prev}), None)
    prev, at = at, nxt
assert len(chain) == 321
def project(q):
    lon, lat = q
    return (24.79352226720648*lon + 334.7152226720648,
            1376.8951281067657 - 793.4130605061828*math.log(math.tan(math.pi/4 + lat*math.pi/360)))
def distance(p,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1]
    t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy or 1)))
    return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
def rdp(points,tol):
    vals=[(distance(p,points[0],points[-1]),i) for i,p in enumerate(points[1:-1],1)]
    best,i=max(vals,default=(0,0))
    return rdp(points[:i+1],tol)[:-1]+rdp(points[i:],tol) if best>tol else [points[0],points[-1]]
projected=[tuple(round(v,2) for v in p) for p in rdp(list(map(project,chain)),.12)]
assert len(projected)==76
print(json.dumps({"rawSharedInlandLine":chain,"projectedSimplifiedLine":projected}))
