"""Research-only candidate. Check documented island additions and local route samples.
Not runtime geometry. Use 1780–82 reconnaissance chart as independent visual evidence,
modern WorldCover as generalized shape reference, not exact period coastline."""
import runpy,json,math,re
from shapely.geometry import Polygon,Point,LineString,box
from shapely import make_valid
from shapely.ops import unary_union
v=runpy.run_path('route-prototype.py')
old,modern,chartbox=v['old'],v['modern'],v['chartbox']
w,a=v['w'],v['a']
def pieces(g):return [p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon']
def poly(path):
 return unary_union([make_valid(Polygon([tuple(map(float,p)) for p in re.findall(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',r)])) for r in re.findall(r'M[^Z]+Z',path)])
# Three named historical southern islands / clusters and Isosaari. Do not use broad
# mainland disagreement, modern central harbor or blank chart margins.
parts=sorted(pieces(modern.intersection(chartbox).difference(old.intersection(chartbox))),key=lambda p:p.area,reverse=True)
chosen=[1,11,12,15]
delta=unary_union([parts[i-1].simplify(.025,preserve_topology=True).intersection(chartbox).difference(old) for i in chosen])
print('candidate added map area',delta.area,'parts',len(pieces(delta)))
for i in chosen:
 p=parts[i-1]; rp=p.representative_point()
 print('component',i,'area',p.area,'lonlat',v['toll'](rp.x,rp.y))
h=next(r for r in w['regions'] if r['id']=='helsinki')
hpoly=poly(h['path'])
assert delta.intersection(old).area<1e-7
for r in w['regions']:
 if r['id']=='helsinki':continue
 inter=poly(r['path']).intersection(delta).area
 assert inter<1e-7,(r['id'],inter)
assert hpoly.intersection(chartbox).symmetric_difference(old.intersection(chartbox)).area<1e-6
candidate=old.union(delta)
assert candidate.covers(Point(h['x'],h['y']))
# Reconnect routes with original point counts and prefix index join location.
# For index-interpolated edges this preserves the entire tail positions at
# every old progress fraction. Arc-length edges intentionally follow actual lengths.
p=json.load(open('route-prototype.json'))
out={}
for k,r in a['sea'].items():
 if 'helsinki' not in k:continue
 raw=[(q['x'],q['y']) for q in r['points']]
 if r['from']!='helsinki':raw=raw[::-1]
 pp=p['routes'][k];i=pp['joinIndex']
 new=LineString(pp['newLocal'])
 # Preserve corner vertices (resampling alone cuts corners). Allocate remaining
 # interior sample vertices proportionally to segment length.
 nodes=list(new.coords)
 segs=[math.dist(nodes[j],nodes[j+1]) for j in range(len(nodes)-1)]
 if i<len(segs):raise AssertionError((k,i,len(segs)))
 n=[1]*len(segs)
 for _ in range(i-len(segs)):
  best=max(range(len(n)),key=lambda j:segs[j]/n[j]);n[best]+=1
 prefix=[nodes[0]]
 for j,(s,t) in enumerate(zip(nodes,nodes[1:])):
  for h in range(1,n[j]+1):prefix.append(tuple(s[d]+(t[d]-s[d])*h/n[j] for d in range(2)))
 prefix[-1]=raw[i]
 result=prefix+raw[i+1:]
 assert len(result)==len(raw)
 line=LineString(result);local=LineString(prefix)
 assert not candidate.intersects(line.intersection(v['clip']))
 # Only modern-source window; entire game mask checked later.
 assert not v['blocked'].intersects(line.intersection(v['clip']))
 assert result[i:]==raw[i:]
 oldline=LineString(raw)
 def position(coords,progress,arc):
  if arc:return LineString(coords).interpolate(progress,normalized=True)
  ix=progress*(len(coords)-1);j=min(len(coords)-2,int(ix));t=ix-j
  return Point(*[coords[j][d]+(coords[j+1][d]-coords[j][d])*t for d in range(2)])
 shifts=[position(raw,x/1000,r.get('arcLengthProgress')).distance(position(result,x/1000,r.get('arcLengthProgress'))) for x in range(1001)]
 if not r.get('arcLengthProgress'):
  assert max(shifts[math.ceil(i/(len(raw)-1)*1000):])<1e-8
 print(k,'points',len(result),'join',i,'min local clearance',round(local.distance(candidate),5),'max same-progress displacement',round(max(shifts),5),'length change',round(line.length-oldline.length,5))
 out[k]={'joinIndex':i,'pointsFromHelsinki':result,'maxProgressDisplacement':max(shifts),'oldLength':oldline.length,'newLength':line.length,'arcLengthProgress':bool(r.get('arcLengthProgress'))}
# Confirm no new intersections on any other stored sea lane, port, or land route.
for k,record in a['sea'].items():
 pts=out[k]['pointsFromHelsinki'] if k in out else [(q['x'],q['y']) for q in record['points']]
 assert not LineString(pts).intersects(delta),k
for k,record in a['land'].items():
 pts=[(q['x'],q['y']) for q in record.get('points',[])]
 if len(pts)>1:assert not LineString(pts).intersects(delta),k
for k,q in a['portApproaches'].items():
 if k!='helsinki':assert not delta.covers(Point(q['x'],q['y'])),k
print('no new delta collision across',len(a['sea']),'stored sea lanes,',len(a['portApproaches']),'approaches; no other province overlap')
print('Not an effective whole-game road/route test; runtime town docking and active saves remain untested.')
from shapely.geometry import mapping
open('island-pilot-review.json','w').write(json.dumps({'diagnosticOnly':True,'selectedComponents':chosen,'candidateLandDelta':mapping(delta),'routes':out},indent=2)+'\n')
