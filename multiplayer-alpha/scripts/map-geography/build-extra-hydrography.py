"""Replay source-backed display-only 1:10m inland water detail.
All lakes are long-established natural basins (not exact 1780 shorelines).
Known artificial basins and existing road conflicts are deliberately omitted.
"""
from osgeo import ogr
from pathlib import Path
import json,math,hashlib,sys,subprocess
if len(sys.argv)!=5: raise SystemExit('usage: build-extra-hydrography.py prior-alpha rivers.zip lakes.zip output-dir')
base,riverzip,lakezip,out=map(lambda p:Path(p).resolve(),sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert hashlib.sha256(riverzip.read_bytes()).hexdigest()=='ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38'
assert hashlib.sha256(lakezip.read_bytes()).hexdigest()=='0803a06f9c3cb4671d89b68c48b142aad9366ba40f665245e12a913fbc61722a'
atlas=json.load(open(base/'data/route-atlas-1780.json'))
p=atlas['projection'];project=lambda x,y:(p['xScale']*x+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+y*math.pi/360))+p['yOffset'])
rds=ogr.Open('/vsizip/'+str(riverzip)); rl=rds.GetLayer(0)
ld=ogr.Open('/vsizip/'+str(lakezip)); ll=ld.GetLayer(0)
spec=[
 ('Khopyor',903,lambda x,y:True,'Natural Don tributary; bounded reach avoids modern reservoirs.'),
 ('Sukhona',970,lambda x,y:x>40.4 and y<60.75,'Middle/lower main river east of artificial Northern Dvina waterway entrance.'),
 ('Onega River',909,lambda x,y:62.5<y<63.65,'White Sea interior river; no canal or tidal mouth.'),
 ('Velikaya',905,lambda x,y:56.45<y<57.7,'Pskov natural river, away from lake mouth and urban bank.'),
 ('Seim',810,lambda x,y:x<34.95 and y>51.18,'Western main river downstream of Kursk artificial cooling reservoir.'),
 ('Struma',809,lambda x,y:41.52<y<42.4,'Natural Kresna Gorge reach north of artificial Lake Kerkini and south of upper dam reach.'),
 ('Tarn',806,lambda x,y:x>2.85 and 43.95<y<44.38,'Gorges du Tarn / upland natural river above modern downstream impoundments.'),
 ('Muonio',852,lambda x,y:67.23<y<68.7,'Northern natural river above Torne junction; no out-of-map continuation.')
]
rivers={};riverMeta={}
for label,fid,ok,note in spec:
 f=rl.GetFeature(fid);g=f.GetGeometryRef();assert f.GetField('featurecla')=='River'
 parts=[g]if g.GetGeometryName()=='LINESTRING' else [g.GetGeometryRef(i)for i in range(g.GetGeometryCount())]
 output=[]
 for part in parts:
  chain=[]
  def finish():
   if len(chain)<2:return
   line=ogr.Geometry(ogr.wkbLineString)
   for x,y in chain:line.AddPoint_2D(x,y)
   if line.Length()<7:return
   output.append([[round(v[0],4),round(v[1],4)]for v in line.Simplify(.19).GetPoints()])
  for lon,lat,*_ in part.GetPoints():
   x,y=project(lon,lat)
   if ok(lon,lat) and -305<x<1500 and 0<y<925:chain.append((x,y))
   else:finish();chain=[]
  finish()
 if output:
  rivers[label]=output;riverMeta[label]={'fid':fid,'neId':f.GetField('ne_id'),'name':f.GetField('name_en'),'scope':note,'sourceFeature':'River','parts':len(output),'vertices':sum(map(len,output))}
# Restrained real lake geometry, not new navigable water, a ford, or a province hole.
# All 10 basins are clear of existing travel paths and anchors by independent replay.
# Known road conflicts, drained / artificial or substantially reconfigured lakes are held.
lakeNames={472:'Ladoga',481:'Onega',484:'Saimaa',501:'Peipus',537:'Vättern',624:'Loch Ness',585:'Võrtsjärv',521:'Pielinen',732:'Müritz',733:'Schweriner'}
def projected(g):
 if g.GetGeometryName()=='MULTIPOLYGON':
  pp=ogr.Geometry(ogr.wkbMultiPolygon)
  for i in range(g.GetGeometryCount()):pp.AddGeometry(projected(g.GetGeometryRef(i)))
  return pp
 assert g.GetGeometryName()=='POLYGON'
 pp=ogr.Geometry(ogr.wkbPolygon)
 for i in range(g.GetGeometryCount()):
  ring=ogr.Geometry(ogr.wkbLinearRing)
  for lon,lat,*_ in g.GetGeometryRef(i).GetPoints():ring.AddPoint_2D(*project(lon,lat))
  pp.AddGeometry(ring)
 return pp
def rings(g):
 if g.GetGeometryName()=='MULTIPOLYGON':
  for i in range(g.GetGeometryCount()):yield from rings(g.GetGeometryRef(i))
 else:
  for i in range(g.GetGeometryCount()):yield g.GetGeometryRef(i).GetPoints()
def path(r):
 pts=[(round(x,2),round(y,2))for x,y,*_ in r]
 if pts[-1]==pts[0]:pts.pop()
 assert len(pts)>=3
 return 'M'+' L'.join(f'{x:.2f},{y:.2f}'for x,y in pts)+'Z'
lakes={};lakeMeta={}
for fid,n in lakeNames.items():
 f=ll.GetFeature(fid);assert f.GetField('featurecla')=='Lake' and f.GetField('name_en')==n
 raw=projected(f.GetGeometryRef());tol=.06 if raw.GetArea()<10 else .14 if raw.GetArea()<50 else .24
 simplified=raw.SimplifyPreserveTopology(tol);assert simplified.IsValid()
 rs=list(rings(simplified));lakes[n]=' '.join(map(path,rs))
 lakeMeta[n]={'fid':fid,'neId':f.GetField('ne_id'),'sourceFeature':'Lake','simplification':tol,'rings':len(rs),'vertices':sum(len(r)-1 for r in rs),'rawArea':round(raw.GetArea(),4),'area':round(simplified.GetArea(),4)}
atlas['hydrography']['extraInlandDetail']={'rivers':rivers,'lakes':lakes}
proof={'sourceArchives':{'rivers':{'url':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_rivers_lake_centerlines.zip','sha256':hashlib.sha256(riverzip.read_bytes()).hexdigest()},'lakes':{'url':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_lakes.zip','sha256':hashlib.sha256(lakezip.read_bytes()).hexdigest()}},'sourceLicense':'Public domain, Natural Earth Terms of Use https://www.naturalearthdata.com/about/terms-of-use/','periodReferences':['https://www.davidrumsey.com/luna/servlet/detail/RUMSEY~8~1~252938~5518698%3ALe-Nord-De-L-europe-Contenant-Le-Da','https://www.davidrumsey.com/luna/servlet/detail/RUMSEY~8~1~252885~5518679%3AL-Europe---par-M-r-Bonne','https://www.loc.gov/resource/gdcwdl.wdl_11627/','https://deriv.nls.uk/dcn23/1276/3942/127639427.23.pdf#page=75'],'scope':'Close-zoom cartographic illustration of long-established natural inland water features using generalized modern physical geography, not a surveyed 1780 coastline/shoreline. No new sea route, province ownership, movement rule, or gameplay water mask. Modern reservoirs/canals, road/anchor-conflicting lakes (including Vänern, Mälaren, Garda, Skadar) and known altered lake extent are omitted. Saimaa, Onega and Vättern are ancient natural basins; broad modern outlines are approximate, not a claim that reference year water levels were identical.','riverFeatures':riverMeta,'lakeFeatures':lakeMeta,'held':['Great Morava and Mureș: substantial engineering uncertainty','Vänern, Mälaren, Skadar, Garda, Øyeren and Bracciano: existing land path crosses source polygon','Constance, Balaton, Como and Pihkva: existing route/marker proximity','Vygozero, Pyaozero, Rybinsk and modern reservoir/canal geometry: avoid changed historical water extent','Hjälmaren and Lough Neagh: historic shoreline changes','IJsselmeer and Lauwersmeer: modern reclamation/closure'] }
for name,data in [('route-atlas-1780.json',atlas),('extra-inland-hydrography-source.json',proof)]:
 f=out/name;f.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n');subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(f)],check=True)
print('rivers',len(rivers),'vertices',sum(m['vertices']for m in riverMeta.values()),'lakes',len(lakes),'vertices',sum(m['vertices']for m in lakeMeta.values()))
