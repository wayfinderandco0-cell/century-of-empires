import json,math,re
from PIL import Image, ImageDraw
from shapely.geometry import LineString,Point,box
w=json.load(open('../data/world.json')); a=json.load(open('../data/route-atlas-1780.json')); p=a['projection']
x0,y0,x1,y1=24.764732945863038,60.008010779565915,25.289558715996222,60.322459882254456
def togame(lon,lat):return p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+math.radians(lat)/2))+p['yOffset']
def toll(x,y):return (x-p['xOffset'])/p['xScale'],math.degrees(2*math.atan(math.exp((y-p['yOffset'])/p['yScale']))-math.pi/2)
bounds=box(*togame(x0,y1),*togame(x1,y0))
im=Image.open('helsinki-1780-82.png').convert('RGB'); d=ImageDraw.Draw(im)
def pix(pt):
 lon,lat=toll(*pt);return (round((lon-x0)/(x1-x0)*im.width),round((y1-lat)/(y1-y0)*im.height))
def line(coords,color,width):
 g=LineString(coords).intersection(bounds)
 if g.is_empty:return 0
 for l in getattr(g,'geoms',[g]):
  if l.geom_type=='LineString':d.line([pix(t) for t in l.coords],fill=color,width=width)
 return g.length
def rings(s):
 for r in re.findall(r'M[^Z]+Z',s):
  q=[tuple(map(float,x)) for x in re.findall(r'(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)',r)]
  if len(q)>2:yield q+[q[0]]
for r in rings(w['landPath']):line(r,'#ff1010',5)
for r in w['regions']:
 for q in rings(r['path']):
  l=line(q,'#ef9b18',2)
  if l:print('territory boundary in chart',r['id'],round(l,4))
for k,r in a['land'].items():
 co=[(v['x'],v['y']) for v in r.get('waypoints',[])]
 if len(co)>1:
  l=line(co,'#a000d0',4)
  if l: print('road',k,round(l,3))
for k,r in a['sea'].items():
 co=[(v['x'],v['y']) for v in r.get('points',[])]
 if len(co)>1:
  l=line(co,'#00a0ff',4)
  if l:print('sea',k,round(l,3))
for r in w['regions']:
 pt=(r['x'],r['y'])
 if bounds.covers(Point(pt)):
  x,y=pix(pt);d.ellipse((x-8,y-8,x+8,y+8),fill='yellow',outline='black',width=2);print('town',r['id'],toll(*pt),pix(pt))
for k,r in a['portApproaches'].items():
 pt=(r['x'],r['y'])
 if bounds.covers(Point(pt)):
  x,y=pix(pt);d.ellipse((x-8,y-8,x+8,y+8),fill='cyan',outline='black',width=2);print('port',k,toll(*pt),pix(pt))
print('map bounds',bounds.bounds)
im.thumbnail((900,1075));im.save('current-game-overlay.jpg',quality=90)
