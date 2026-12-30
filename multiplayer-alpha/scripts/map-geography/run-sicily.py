"""Pinned source replay: actual full Sicily physical island shape and local eight affected lawful Strait courses."""
import sys,os,json,pathlib,hashlib,subprocess
base,archive,out=map(lambda x:pathlib.Path(x).resolve(),sys.argv[1:])
out.mkdir(parents=True,exist_ok=True);assert hashlib.sha256(archive.read_bytes()).hexdigest()=='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc'
d=pathlib.Path(__file__).resolve().parent
subprocess.run([sys.executable,str(d/'build-sicily-island.py'),str(base),str(archive),str(out)],check=True)
env={**os.environ,'MAP_BASE':str(base),'MAP_SCRATCH':str(out),'MAP_LAND_ARCHIVE':str(archive)}
for f in ['route-sicily-strait.py','validate-sicily-source-strait.py']:subprocess.run([sys.executable,str(d/f)],env=env,check=True)
a=json.load(open(out/'atlas.json'))
a['sources']['naturalEarthSicilyStrait2026']={'title':'Natural Earth 1:10m Physical Land v5.1.1','attribution':'Made with Natural Earth. Adapted by Century of Empires.','license':'Public domain','licenseUrl':'https://www.naturalearthdata.com/about/terms-of-use/','dataUrl':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip','archiveSha256':'e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc','adaptation':'Whole existing Palermo Sicily island ring uses original Natural Earth FID6 part23; all separate Calabria mainland, period ownership, gameplay routes/IDs and timing formula preserved. Eight existing sea lanes locally adjusted through actual source-and-mask Strait of Messina. Modern generalized physical source, not literal surveyed 1780 shoreline; historic Strait included in existing Sicily/Bellin route sources.'}
json.dump(a,open(out/'atlas.json','w'),indent=2,ensure_ascii=False)
for file in [out/'atlas.json',out/'world.json']:
 subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(file)],check=True)
