from osgeo import ogr
import math,json,re,collections,os
from PIL import Image,ImageDraw,ImageFont
import numpy as np
ROOT=os.environ['MAP_SCRATCH']; BASE=os.environ['MAP_BASE']
w=json.load(open(BASE+'/data/world.json'));a=json.load(open(BASE+'/data/route-atlas-1780.json'));p=a['projection']
xmin,ymin,xmax,ymax=-305,-90,1500,925; width,height=xmax-xmin,ymax-ymin
def project(lon,lat):return (p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+max(-85,min(85,lat))*math.pi/360))+p['yOffset'])
def ll(x,y):return ((x-p['xOffset'])/p['xScale'],math.degrees(2*math.atan(math.exp((y-p['yOffset'])/p['yScale']))-math.pi/2))
def rings(s):return [[(float(x),float(y)) for x,y in re.findall(r'(-?[\d.]+),(-?[\d.]+)',z)] for z in s.split('M') if z.strip()]
def draw_ring(img,rr,fill=1):
 if len(rr)>2:ImageDraw.Draw(img).polygon([(x-xmin,y-ymin) for x,y in rr],fill=fill)
def poly_parts(g):
 if g.IsEmpty():return []
 if g.GetGeometryName()=='POLYGON':return [g.Clone()]
 if g.GetGeometryName() in ('MULTIPOLYGON','GEOMETRYCOLLECTION'):return [p for i in range(g.GetGeometryCount()) for p in poly_parts(g.GetGeometryRef(i))]
 return []
lon0,lat0=ll(xmin,ymax);lon1,lat1=ll(xmax,ymin)
box=ogr.CreateGeometryFromWkt('POLYGON ((%s %s,%s %s,%s %s,%s %s,%s %s))'%(lon0,lat0,lon1,lat0,lon1,lat1,lon0,lat1,lon0,lat0))
src=Image.new('L',(width,height),0); ds=ogr.Open('/vsizip/'+ROOT+'/land.zip'); 
for f in ds.GetLayer(0):
 g=f.GetGeometryRef();env=g.GetEnvelope()
 if env[0]>lon1 or env[1]<lon0 or env[2]>lat1 or env[3]<lat0:continue
 for poly in poly_parts(g.Intersection(box)):
  for i in range(poly.GetGeometryCount()):
   ring=poly.GetGeometryRef(i);draw_ring(src,[project(*v[:2]) for v in ring.GetPoints()],1 if i==0 else 0)
old=Image.new('L',(width,height),0)
for rr in rings(w['landPath']):draw_ring(old,rr)
# Geographic context northern land is not included in the playable ground. Compare only original map y>=0.
S=np.array(src)>0;O=np.array(old)>0; compare=np.ones_like(S);compare[:90,:]=False
regions=[];edges=collections.defaultdict(list)
for r in w['regions']:
 rs=rings(r['path']);m=Image.new('L',(width,height),0)
 for rr in rs:
  draw_ring(m,rr)
  for u,v in zip(rr,rr[1:]+rr[:1]):
   if u!=v:edges[tuple(sorted([u,v]))].append(r['id'])
 M=np.array(m)>0;px=int(M.sum());not_land=int((M&~S).sum())
 l=[math.dist(u,v) for rr in rs for u,v in zip(rr,rr[1:]+rr[:1]) if u!=v]
 ix,iy=round(r['x']-xmin),round(r['y']-ymin)
 anchor_src=bool(S[iy,ix]) if 0<=ix<width and 0<=iy<height else None
 regions.append({'id':r['id'],'owner':r['owner'],'vertices':sum(len(rr) for rr in rs),'rings':len(rs),'perimeter':round(sum(l),2),'longestEdge':round(max(l),2),'segmentsOver20':sum(v>=20 for v in l),'polygonPixels':px,'sourceWaterPixels':not_land,'sourceWaterPct':round(100*not_land/max(1,px),2),'sourceLandAtAnchorRasterApprox':anchor_src})
by={x['id']:x for x in regions}; shared=[]
for (u,v),ids in edges.items():
 if len(set(ids))==2:
  ids=sorted(set(ids));shared.append({'ids':ids,'sameOwner':by[ids[0]]['owner']==by[ids[1]]['owner'],'length':math.dist(u,v),'edge':[u,v]})
groups=[('British Isles',-140,340,375,620),('Scandinavia and Baltic',470,0,1040,510),('West/central Europe',130,450,850,740),('Eastern Europe and Black Sea',800,360,1500,810),('Mediterranean and North Africa',90,700,1260,925),('Iceland and Faroes',-305,100,200,360)]
z=[]
for name,x0,y0,x1,y1 in groups:
 v=(slice(y0-ymin,y1-ymin),slice(x0-xmin,x1-xmin)); o,s=O[v],S[v];z.append({'area':name,'oldLandPixels':int(o.sum()),'oldLandSourceWater':int((o&~s).sum()),'sourceLandOldWater':int((s&~o).sum()),'oldLandMismatchPct':round(float((o&~s).sum()/max(1,o.sum())*100),2)})
out={'method':'1 map-unit raster diagnostic of pinned Natural Earth 10m physical land and current world; not surveyed historical boundaries. Approximate raster numbers, exact vector QA required for edits. Source-land-old-water includes deliberately unrepresented land. Old-land-source-water indicates schematic/scale mismatch.', 'regionCount':len(regions),'regions':regions,'regionsUnder25Vertices':sum(r['vertices']<25 for r in regions),'regionsWith20UnitStraightEdge':sum(r['segmentsOver20']>0 for r in regions),'existingSameOwnerSharedEdges':sum(a['sameOwner'] for a in shared),'sameOwnerSharedEdgesOver20':sum(a['sameOwner'] and a['length']>=20 for a in shared),'sameOwnerSharedEdgesLengthOver20':round(sum(a['length'] for a in shared if a['sameOwner'] and a['length']>=20),1),'totalExactSharedEdges':len(shared),'sharedEdgesOver20':sum(a['length']>=20 for a in shared),'exactSharedEdgesOver20':sorted([a for a in shared if a['length']>=20],key=lambda a:-a['length']),'zones':z,'globalOldLandPixels':int((O&compare).sum()),'oldLandSourceWaterPixels':int((O&~S&compare).sum()),'sourceLandOldWaterPixels':int((S&~O&compare).sum())}
json.dump(out,open(ROOT+'/whole-map-audit.json','w'),indent=2)
print({k:v for k,v in out.items() if k not in ('regions','exactSharedEdgesOver20')});print('top physical mismatches',sorted(regions,key=lambda r:-r['sourceWaterPixels'])[:14]);print('longest same-owner seams',[x for x in out['exactSharedEdgesOver20'] if x['sameOwner']][:15])
img=np.zeros((height,width,3),np.uint8);img[:]=[192,212,221];img[S&O]=[224,219,191];img[O&~S]=[201,105,85];img[S&~O]=[104,153,127]
im=Image.fromarray(img);canvas=Image.new('RGB',(width,height+100),'#f4f1e8');canvas.paste(im,(0,70));d=ImageDraw.Draw(canvas);font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',24);small=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',17)
d.text((14,12),'Whole-map cartographic audit | #194 baseline vs source land',font=font,fill='#283b44')
for x,c,t in [(12,'#e0dbbf','Matched land'),(230,'#c96955','Current land / source water'),(650,'#68997f','Source land / current water (incl. unmodeled context)')]:
 d.rectangle((x,45,x+18,63),fill=c);d.text((x+23,44),t,font=small,fill='#283b44')
d.text((14,height+76),'Diagnostic only • no ownership proposed • Natural Earth 1:10m map-unit raster comparison',font=small,fill='#283b44')
canvas.save(ROOT+'/whole-map-physical-audit.png')
