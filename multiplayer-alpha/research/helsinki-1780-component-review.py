# Diagnostic: large local disagreement components marked on the historical chart.
import runpy
v=runpy.run_path('helsinki-1780-route-prototype.py')
from shapely.geometry import Polygon,box
from PIL import Image,ImageDraw,ImageFont
old,modern,bounds=v['old'],v['modern'],v['chartbox']
old=old.intersection(bounds);modern=modern.intersection(bounds)
im=Image.open('helsinki-1780-82.png').convert('RGB');d=ImageDraw.Draw(im)
x0,y0,x1,y1=v['chart'];toll=v['toll']
def pix(pt):
 lon,lat=toll(*pt);return (round((lon-x0)/(x1-x0)*im.width),round((y1-lat)/(y1-y0)*im.height))
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',24)
def polys(geom):
 return [g for g in getattr(geom,'geoms',[geom]) if g.geom_type=='Polygon']
report=[]
for kind,diff,color in [('W',old.difference(modern),'#0065ff'),('L',modern.difference(old),'#ed1e24')]:
 for i,g in enumerate(sorted(polys(diff),key=lambda g:g.area,reverse=True)[:15],1):
  if g.area<.015:continue
  name=kind+str(i);p=g.representative_point();ll=toll(p.x,p.y);x,y=pix((p.x,p.y))
  d.line([pix(t) for t in g.exterior.coords],fill=color,width=3);d.text((x+3,y-12),name,font=font,fill='white',stroke_width=2,stroke_fill=color)
  print(name,round(g.area,5),tuple(round(r,6) for r in ll),'touch chart edge',round(g.distance(bounds.boundary),5))
  report.append((name,g))
im.thumbnail((1260,1505));im.save('component-review.jpg',quality=93)
