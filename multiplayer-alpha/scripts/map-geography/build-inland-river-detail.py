from osgeo import ogr
import json,math,hashlib,sys,subprocess
from pathlib import Path
if len(sys.argv)!=4:raise SystemExit('usage: build-inland-river-detail.py exact-prior-multiplayer-alpha rivers.zip output-dir')
base,archive,root=map(lambda x:Path(x).resolve(),sys.argv[1:]);base=base/'data';root.mkdir(parents=True,exist_ok=True)
a=json.load(open(base/'route-atlas-1780.json'));p=a['projection'];proj=lambda lon,lat:(p['xScale']*lon+p['xOffset'],p['yScale']*math.log(math.tan(math.pi/4+lat*math.pi/360))+p['yOffset'])
file=str(archive);assert hashlib.sha256(Path(file).read_bytes()).hexdigest()=='ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38'
d=ogr.Open('/vsizip/'+file);l=d.GetLayer(0)
# Bounded natural River centerline intervals. Clip out known modern impoundments, canals,
# lake-centerline records, heavily modified lower channels, and out-of-map geography.
# lat/lon conditions use original source vertices; don't generate artificial connectors.
spec=[
('Weser',914,lambda x,y:y<=52.24,'Upper Weser before middle/lower navigation engineering; no lower tidal correction'),
('Dordogne',821,lambda x,y:-.39<x<=.47 and y<45.1,'Lower valley below modern dams and before Gironde estuary'),
('Vienne',799,lambda x,y:y>=46.48,'Lower reach downstream of upper hydropower reach'),
('Guadiana',883,lambda x,y:37.22<y<37.90 and x<-7.1,'Lower border valley below Alqueva/Pedrogão, before mouth'),
('Tiber',898,lambda x,y:42.88<y<43.42,'Upper valley below Montedoglio and above Corbara'),
('Warta',843,lambda x,y:51.90<y<52.60 and x>17,'Middle reach away from Jeziorsko and lower channel works'),
('Neman',919,lambda x,y:x<23.48 and x>21.82 and y>=54.92,'Downstream of Kaunas reservoir, before modified delta'),
('Neris',904,lambda x,y:x<26.38 and x>23.9,'Lithuanian lower main river excluding upper diverted basin'),
('Desna',901,lambda x,y:50.75<y<52.40,'Middle/lower Desna before Kyiv confluence and upper works'),
('Prut',911,lambda x,y:y>48.13 and x<27.05,'Upper Prut above post-1970s Costesti-Stinca reservoir and downstream regulation'),
('Torne',916,lambda x,y:True,'Torne natural main stem; unhydropowered; no lake centerlines'),
('Kalix',None,lambda x,y:True,'Unregulated Kalix natural main stem; no lake centerlines'),
('Northern Dvina',981,lambda x,y:y<64.40,'Natural main river upstream of Arkhangelsk estuary'),
('Pinega',794,lambda x,y:True,'Long-established interior White Sea tributary'),
('Mezen',902,lambda x,y:y<65.65,'Interior natural river excluding tidal mouth; clip playable footprint'),
('Trent',858,lambda x,y:y<53.25,'Interior reaches above lower tidal channel; generalized natural river'),
]
features={}
for f in l:
 n=f.GetField('name_en') or f.GetField('name')
 if n in ['Kalix'] and f.GetField('featurecla')=='River':features[n]=f.GetFID()
spec=[(n,features.get(n) if fid is None else fid,c,note) for n,fid,c,note in spec]
result={};notes={};raw=0
for n,fid,condition,note in spec:
 f=l.GetFeature(fid);g=f.GetGeometryRef();assert f.GetField('featurecla')=='River' and (n=='Torne' or f.GetField('name_en')==n or f.GetField('name')==n)
 parts=[g] if g.GetGeometryName()=='LINESTRING' else [g.GetGeometryRef(i) for i in range(g.GetGeometryCount())]
 output=[]
 for part in parts:
  chain=[]
  def finish():
   global raw
   if len(chain)<2:return
   line=ogr.Geometry(ogr.wkbLineString)
   for x,y in chain:line.AddPoint_2D(x,y)
   if line.Length()<11:return
   pts=line.Simplify(.24).GetPoints()
   output.append([[round(q[0],4),round(q[1],4)] for q in pts]);raw+=len(chain)
  for lon,lat,*_ in part.GetPoints():
   x,y=proj(lon,lat)
   if condition(lon,lat) and -305<=x<=1500 and 0<=y<=925:chain.append((x,y))
   else:finish();chain=[]
  finish()
 if output:
  result[n]=output;notes[n]={'fid':fid,'neId':f.GetField('ne_id'),'scope':note,'sourceFeature':'River','parts':len(output),'vertices':sum(map(len,output))}
 print(n,notes.get(n,'omitted, no usable contiguous reach'))
print('rivers',len(result),'parts',sum(map(len,result.values())),'vertices',sum(sum(map(len,v)) for v in result.values()),'raw',raw,'compact bytes',len(json.dumps(result,separators=(',',':'))))
# Same atlas source with an independent optional display-only layer; no existing river changes.
a['hydrography']['detailRivers']=result
a['hydrography']['detailRiverSource']={'archiveSha256':'ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38','sourceUrl':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_rivers_lake_centerlines.zip','license':'Public domain per Natural Earth Terms of Use','periodReferences':['https://www.davidrumsey.com/luna/servlet/detail/RUMSEY~8~1~252885~5518679%3AL-Europe---par-M-r-Bonne','https://www.loc.gov/item/2002624010/'],'note':'Natural 1:10m River centerlines on well-established historical river reaches; approximate modern generalized physical geography, not 1780 surveyed channel, border, ford or navigability. Lake Centerline and Canal features and known substantially altered segments excluded.','features':notes}
p=root/'inland-river-detail-atlas.json';json.dump(a,open(p,'w'),indent=2)
subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(p)],check=True)

