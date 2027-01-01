#!/usr/bin/env python3
"""Deterministic original atlas woodland ornament, not an exact historical canopy survey.
Placement is constrained to existing game forest-terrain provinces and to the
pinned public-domain Natural Earth II idealized relief green tint, never to a
modern administrative map. A tiny inline set of coordinates costs no art request.
"""
import hashlib,json,math,random,re
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parent.parent
load=lambda name:json.loads((root/'data'/name).read_text())
world=load('world.json'); atlas=load('route-atlas-1780.json'); terrain=load('terrain-land-routes-1780.json')
travel=load('land-travel-geography-1780.json')
relief=root/'public/assets/map/atlas-relief-1780.webp'
assert hashlib.sha256(relief.read_bytes()).hexdigest()==atlas['terrain']['assetSha256']
img=Image.open(relief).convert('RGB')
assert img.size==(3000,1850)
coords=lambda s:[(float(a),float(b)) for a,b in re.findall(r'(-?[\d.]+),(-?[\d.]+)',s)]
rings=lambda s:[coords(part) for part in s.split('M') if part]
def edges(rr):return [(a,b) for r in rr for a,b in zip(r,r[1:]+r[:1])]
def inside(p,segments):
    x,y=p;n=0
    for (a,b) in segments:
        if (a[1]<=y<b[1]) or (b[1]<=y<a[1]):
            c=(b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1])
            if a[1]<=y<b[1] and c>0:n+=1
            elif b[1]<=y<a[1] and c<0:n-=1
    return n!=0
def point_seg(p,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1];d=dx*dx+dy*dy
    t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/d)) if d else 0
    return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
def point(q):return (q['x'],q['y']) if isinstance(q,dict) else tuple(q)
cell=20
class SegmentIndex:
    def __init__(self,segments):
        self.bins={}
        for a,b in segments:
            for i in range(math.floor(min(a[0],b[0])/cell),math.floor(max(a[0],b[0])/cell)+1):
                for j in range(math.floor(min(a[1],b[1])/cell),math.floor(max(a[1],b[1])/cell)+1):self.bins.setdefault((i,j),[]).append((a,b))
    def clear(self,p,r):
        i,j=math.floor(p[0]/cell),math.floor(p[1]/cell);k=math.ceil(r/cell)
        return all(point_seg(p,a,b)>=r for x in range(i-k,i+k+1) for y in range(j-k,j+k+1) for a,b in self.bins.get((x,y),[]))
def pathseg(ps):return [(point(a),point(b)) for a,b in zip(ps,ps[1:])]
regions={r['id']:r for r in world['regions']}; ground=edges(rings(world['landPath']))
forest=[r for r in regions.values() if r['terrain']=='forest']
ground_index=SegmentIndex(ground); boundaries={r['id']:(edges(rings(r['path'])),SegmentIndex(edges(rings(r['path'])))) for r in forest}
segs=[]
for layer in ('rivers','detailRivers'):
    for parts in atlas['hydrography'].get(layer,{}).values():
        for part in parts:segs+=pathseg(part)
extra=atlas['hydrography']['extraInlandDetail']
for parts in extra['rivers'].values():
    for part in parts:segs+=pathseg(part)
lakes=[edges(rings(path)) for path in extra['lakes'].values()]
for e in lakes:segs+=e
# Existing rendered routes only; including all named/terrain inferred roads conservatively
# avoids painting woodland across an established route even if a particular link is hidden.
anchor=lambda k:point(travel['landAccessAnchors'].get(k,regions[k]))
for coll in (terrain['records'],atlas['land']):
    for rec in coll.values():
        if rec['from'] in regions and rec['to'] in regions:segs+=pathseg([anchor(rec['from']),*rec['waypoints'],anchor(rec['to'])])
for coll in (world.get('splitRouteWaypoints',{}),travel['waypointOverrides']):
    for k,v in coll.items():
        f,t=k.split(':')
        if f in regions and t in regions:segs+=pathseg([anchor(f),*v,anchor(t)])
for r in regions.values():
    for to in r['neighbors']:
        if to in regions:segs+=pathseg([anchor(r['id']),anchor(to)])
obstacles=SegmentIndex(segs)
anchors=[anchor(k) for k in regions]+[point(a) for a in atlas['landmarks']]+[point(a) for a in atlas['portApproaches'].values()]
rng=random.Random(17801127)
# Aperiodic jittered grid with a deterministic clear-distance constraint.
# One 4.2-unit footprint per accepted cluster; never close to towns/road/river/coast.
seeds=[]; proof=[]; by={}
def try_seed(p,r=None,random_gate=True):
    if not 6<p[0]<1494 or not 6<p[1]<919:return False
    r=r or next((r for r in forest if inside(p,boundaries[r['id']][0])),None)
    if not r or not inside(p,boundaries[r['id']][0]) or not boundaries[r['id']][1].clear(p,4.5) or not inside(p,ground) or not ground_index.clear(p,4.5):return False
    if not obstacles.clear(p,5.5) or any(inside(p,e) for e in lakes) or any(math.dist(p,q)<12 for q in anchors):return False
    if any(math.dist(p,q[:2])<18 for q in seeds):return False
    channels=[img.getpixel((round((p[0]+dx)*2),round((p[1]+dy)*2))) for dx in (-2,0,2) for dy in (-2,0,2)]
    green=sum(g-r for r,g,b in channels)/len(channels);chroma=sum(g-b for r,g,b in channels)/len(channels)
    if green<8 or chroma<18:return False
    if random_gate and rng.random()>.82:return False
    signature=rng.randrange(4)
    seeds.append([*p,signature]);proof.append({'seed':seeds[-1],'province':r['id'],'averageGreenDelta':round(green,2),'averageGreenBlueDelta':round(chroma,2)})
    by[r['id']]=by.get(r['id'],0)+1
    return True
for y in range(13,924,25):
    for x in range(12,1499,25):
        try_seed((round(x+rng.uniform(-9.5,9.5),1),round(y+rng.uniform(-9.5,9.5),1)))
# Smaller forest sectors may be missed by the coarse jittered scan; test a
# denser set without changing any clearance or source-green rules. Skip sectors
# with no safe location instead of forcing an inaccurate symbol.
for r in forest:
    if by.get(r['id'],0)>=2:continue
    xy=coords(r['path']);x0,y0=[math.floor(min(v[i] for v in xy)) for i in range(2)];x1,y1=[math.ceil(max(v[i] for v in xy)) for i in range(2)]
    candidates=[(round(x+rng.uniform(-2,2),1),round(y+rng.uniform(-2,2),1)) for x in range(x0,x1+1,6) for y in range(y0,y1+1,6)]
    rng.shuffle(candidates)
    for p in candidates:
        try_seed(p,r,False)
        if by.get(r['id'],0)>=2:break
manifest={'source':atlas['terrain']['source'],'sourceAssetSha256':atlas['terrain']['assetSha256'],'sourceArchiveSha256':atlas['terrain']['sourceSha256'],'classification':'Existing game forest terrain + idealized NE II green shading. Cartographic symbols only, not measured 1780 forest extent or species.','placement':{'minCenterSpacing':18,'coastAndSectorClearance':4.5,'roadRiverClearance':5.5,'townPortLandmarkClearance':12,'greenDelta':8,'greenBlueDelta':18},'countsByProvince':by,'seeds':proof}
out=root/'docs/atlas-woodland-engraving.json';out.write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps(seeds,separators=(',',':')))
print('clusters',len(seeds),'province count',len(by),'by',by)
