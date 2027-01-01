"""Read-only period-aware cleanup screen. All runtime files unchanged."""
exec(open('regional-chart-audit.py').read().split('# Land masks compare')[0])
from shapely.geometry import mapping
from shapely import get_parts
raw=shape(json.load(open('eastern-extent-review.json'))['components'][0]['geometry'])
ground=unary_union(list(rings(world['landPath'])))
region=unary_union(list(rings(next(o for o in world['regions'] if o['id']=='st_petersburg')['path'])))
# Limit closing to the documented modern dam vicinity. Do NOT apply globally:
# this retains original Vyborg archipelago and delta geometry for later review.
dam_area=transform(proj,box(29.63,59.89,30.03,60.10))
kotlin=transform(proj,box(29.64,59.97,29.80,60.03))
print('input',raw.geom_type, raw.area, 'holes',sum(len(p.interiors) for p in geoms(raw)))
for r in [.06,.10,.15,.20,.30,.40]:
    closed=raw.buffer(r).buffer(-r)
    added=closed.difference(raw).intersection(dam_area).intersection(ground).intersection(region)
    candidate=raw.union(added)
    island=ground.difference(candidate).intersection(kotlin)
    parts=sorted(geoms(ground.difference(candidate).intersection(dam_area)),key=lambda p:p.area,reverse=True)
    print('radius',r,'dam-water additions',round(added.area,6),'component lengths/areas', [(round(p.area,4),tuple(round(v,3) for v in p.bounds)) for p in parts[:6]],'Kotlin dry area',round(island.area,5))
# A small targeted closure, not a historical shoreline reconstruction.
r=.10
add=raw.buffer(r).buffer(-r).difference(raw).intersection(dam_area).intersection(ground).intersection(region)
candidate=raw.union(add)
# Retain substantial holes. Delete sub-pixel isolated dry slivers only if they lie in
# the dam rectangle & not in historical Kotlin footprint. Other islets are unverified.
fill=[]
for pol in geoms(candidate):
 for h in pol.interiors:
  hp=Polygon(h)
  if hp.area<.02 and dam_area.covers(hp) and not kotlin.intersects(hp):
   fill.append(hp)
if fill:candidate=candidate.union(unary_union(fill))
print('tiny post-dam slivers removed:',len(fill),'area',sum(v.area for v in fill))
print('candidate wet',candidate.area,'components',len(list(geoms(candidate))),'holes',sum(len(p.interiors) for p in geoms(candidate)))
print('outside original dry/region',candidate.difference(ground.intersection(region)).area)
# Check that major island remains separated from north/south shores at full extent.
newground=ground.difference(candidate)
kotlin_parts=sorted(geoms(newground.intersection(kotlin)),key=lambda z:z.area,reverse=True)
kpt=kotlin_parts[0].representative_point()
print('island representative lonlat',unproj(kpt.x,kpt.y))
island=next((q for q in geoms(newground) if q.covers(kpt)),None)
print('Kotlin center dry',island is not None,'connected land area',island.area if island else None,'bounds',island.bounds if island else None)
# Review geometry visually with genuine new source rather than imply 1785 precision.
win=transform(proj,box(29.45,59.83,30.33,60.15))
xmin,ymin,xmax,ymax=win.bounds;s=1200/(xmax-xmin)
wh=(int((xmax-xmin)*s)+40,int((ymax-ymin)*s)+80)
def drawpanel(g,label,fn):
 im=Image.new('RGB',wh,'#a8c6d6');d=ImageDraw.Draw(im)
 def xy(v):return (20+(v[0]-xmin)*s,55+(v[1]-ymin)*s)
 for p in geoms(ground.difference(g).intersection(win)):
  d.polygon([xy(v) for v in p.exterior.coords],fill='#c3c8a9',outline='#77967c',width=1)
  for h in p.interiors:d.polygon([xy(v) for v in h.coords],fill='#a8c6d6')
 for p in geoms(g.difference(raw).intersection(win)):
  if p.is_empty:continue
  d.polygon([xy(v) for v in p.exterior.coords],fill='#3e84ba')
 d.rectangle((0,0,wh[0],44),fill='white');d.text((7,5),label,fill='black')
 im.save(fn,quality=94)
drawpanel(raw,'Modern-source diagnostic: Kotlin is tied to land by modern barrier structures.','neva-extent-dam-before.jpg')
drawpanel(candidate,'Targeted .10 map-unit closing diagnostic; blue highlights extra candidate water.\nNot historical GIS; delta reclamation and channels remain unresolved.','neva-extent-dam-after.jpg')
Path('eastern-extent-period-review.json').write_text(json.dumps({'status':'research only; 1785 chart corroborates island separation, not exact coastline; no gameplay change','radius':r,'candidate':mapping(candidate),'addedArea':candidate.difference(raw).area,'rawArea':raw.area,'kotlinIsolated':bool(island and island.area<15),'retainedIslandArea':island.area if island else None},separators=(',',':'))+'\n')
