"""Read-only, modern source only. Candidate region excludes political changes."""
exec(open('regional-chart-audit.py').read().split('# Land masks compare')[0])
import rasterio
from rasterio.merge import merge
from rasterio.enums import Resampling
from rasterio.features import shapes
from shapely.geometry import mapping
files=sorted(Path('.').glob('worldcover-*.tif'))
extent=(27.55,59.40,30.38,60.70)
ds=[rasterio.open(f) for f in files]
arr,tr=merge(ds,bounds=extent,res=1/1200,resampling=Resampling.mode)
arr=arr[0]
print('WorldCover classes',arr.shape,dict(zip(*np.unique(arr,return_counts=True))))
land=(arr!=80) # unknown cells remain blocked
ll=unary_union([make_valid(shape(gg)) for gg,v in shapes(land.astype('uint8'),mask=land,transform=tr)])
modern_wc=transform(proj,ll)
g=unary_union(list(rings(world['landPath'])))
reg=unary_union(list(rings(next(o for o in world['regions'] if o['id']=='st_petersburg')['path'])))
win=transform(proj,box(*extent))
clip=win.intersection(reg)
# Raw discrepancy: strict modern water inside existing Russian land.
raw=clip.intersection(g).difference(modern_wc)
comps=sorted(geoms(raw),key=lambda p:p.area,reverse=True)
print('raw water components',[(round(v.area,5),[round(x,4) for x in v.bounds]) for v in comps[:15]])
# Identify large connected water bodies only; both sides of modern Kotlin dam,
# but water itself never shows historical dam. Deliberately avoid selecting small
# inland lake/river components unless independent period evidence validates.
for i,c in enumerate(comps[:10]):
 print(i,'touch current water',round(c.boundary.intersection(g.boundary).length,5),'coord',tuple(round(v,4) for v in unproj(c.representative_point().x,c.representative_point().y)))
# Produce a visual diagnostic clipping to the entire east region, including dams.
xmin,ymin,xmax,ymax=win.bounds;s=1250/(xmax-xmin);wh=(int((xmax-xmin)*s)+50,int((ymax-ymin)*s)+75)
im=Image.new('RGB',wh,'#aac6d4');d=ImageDraw.Draw(im)
def xy(pt):return (25+(pt[0]-xmin)*s,45+(pt[1]-ymin)*s)
def draw(g,fill,outline=None,w=1,holes=None):
 for p in geoms(g.intersection(win)):
  if p.is_empty:continue
  d.polygon([xy(v) for v in p.exterior.coords],fill=fill,outline=outline,width=w)
  if holes:
   for r in p.interiors:d.polygon([xy(v) for v in r.coords],fill=holes)
draw(modern_wc,'#bec5a1','#72936f',holes='#aac6d4')
for c in comps:
 if c.area>.3:draw(c,'#74a9dc','#6395c4',holes='#bec5a1')
for p in geoms(g.intersection(win)):
 d.line([xy(v) for v in p.exterior.coords],fill='#b4523a',width=2)
for k,r in atlas['sea'].items():
 path=LineString([(p['x'],p['y']) for p in r['points']]).intersection(win)
 if not path.is_empty:
  for seg in [path] if path.geom_type=='LineString' else getattr(path,'geoms',[]):
   if seg.geom_type=='LineString':d.line([xy(v) for v in seg.coords],fill='#41378e',width=2)
for i,c in enumerate(comps[:10]):
 pt=c.representative_point();x,y=xy((pt.x,pt.y));d.text((x,y),str(i),fill='#142d56',stroke_width=1,stroke_fill='white')
d.rectangle((0,0,wh[0],35),fill='white');d.text((6,4),'READ-ONLY MODERN WATER DIAGNOSTIC | blue = water under existing Russian dry land\nred = current ground outline; purple = routes; modern dams/reclamation not period accurate',fill='black')
im.save('eastern-worldcover-screen.jpg',quality=95)
# Store compact diagnostic, not a candidate. Source components generalized for investigation only.
Path('eastern-worldcover-screen.json').write_text(json.dumps({'extent':extent,'source':'ESA WorldCover 2021 v200, 1/1200 degree dominant cells, CC BY 4.0','components':[{'area':v.area,'geometry':mapping(v.simplify(.035,preserve_topology=True))} for v in comps[:10]]},separators=(',',':'))+'\n')
for s in ds:s.close()
