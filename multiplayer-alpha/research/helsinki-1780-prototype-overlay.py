import json,math
from PIL import Image,ImageDraw
from shapely.geometry import LineString,box,Point
a=json.load(open('../data/route-atlas-1780.json'));d=json.load(open('route-prototype.json'));p=a['projection']
x0,y0,x1,y1=24.764732945863038,60.008010779565915,25.289558715996222,60.322459882254456
def tog(lon,lat):return p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+math.radians(lat)/2))+p['yOffset']
def toll(x,y):return (x-p['xOffset'])/p['xScale'],math.degrees(2*math.atan(math.exp((y-p['yOffset'])/p['yScale']))-math.pi/2)
bounds=box(*tog(x0,y1),*tog(x1,y0))
im=Image.open('helsinki-1780-82.png').convert('RGB');draw=ImageDraw.Draw(im)
def pix(pt):
 lon,lat=toll(*pt);return (round((lon-x0)/(x1-x0)*im.width),round((y1-lat)/(y1-y0)*im.height))
def line(coords,color,width):
 g=LineString(coords).intersection(bounds)
 if not g.is_empty:
  for l in getattr(g,'geoms',[g]):
   if l.geom_type=='LineString':draw.line([pix(t) for t in l.coords],fill=color,width=width)
for k,r in d['routes'].items():
 old=[(v['x'],v['y']) for v in a['sea'][k]['points']]
 if a['sea'][k]['from']!='helsinki':old=old[::-1]
 line(old[:r['joinIndex']+1],'#de1650',6)
 line(r['newLocal'],'#00843d',6)
x,y=pix(d['approach']);draw.ellipse((x-12,y-12,x+12,y+12),fill='#00843d',outline='yellow',width=4)
im.thumbnail((900,1075));im.save('route-prototype-overlay.jpg',quality=90)
