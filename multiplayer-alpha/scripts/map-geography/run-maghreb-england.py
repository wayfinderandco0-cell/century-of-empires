"""Exact source-backed England and existing North African sector geographic detail replay."""
import os,sys,hashlib,pathlib,subprocess,json
if len(sys.argv)!=5:raise SystemExit('usage: run-maghreb-england.py exact-prior-multiplayer-alpha land.zip uk-wfd-cycle1.zip output-directory')
base,land,uk,out=map(lambda x:pathlib.Path(x).resolve(),sys.argv[1:]);assert hashlib.sha256(land.read_bytes()).hexdigest()=='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc'
out.mkdir(parents=True,exist_ok=True);(out/'land.zip').write_bytes(land.read_bytes());d=pathlib.Path(__file__).resolve().parent
env={**os.environ,'MAP_BASE':str(base),'MAP_SCRATCH':str(out),'MAP_PIPELINE':str(d)}
for f in ['find-maghreb-mainland.py','recut-maghreb-mainland.py']:subprocess.run([sys.executable,str(d/f)],env=env,check=True)
subprocess.run([sys.executable,str(d/'build-english-network-divides.py'),str(base),str(uk),str(out)],check=True)
old=json.load(open(base/'data/world.json'));a=json.load(open(out/'maghreb-recut-world.json'));b=json.load(open(out/'english-network-world.json'));atlas=json.load(open(out/'english-network-atlas.json'))
assert b['landPath']==old['landPath'];old['landPath']=a['landPath']
for r,ra,rb in zip(old['regions'],a['regions'],b['regions']):
 assert r['id']==ra['id']==rb['id'];pa,pb=ra['path'],rb['path'];assert pa==r['path'] or pb==r['path']
 if pa!=r['path']:r['path']=pa
 elif pb!=r['path']:r['path']=pb
atlas['sources']['naturalEarthMaghrebMainland2026']={'title':'Natural Earth 1:10m Physical Land v5.1.1','license':'Public domain','licenseUrl':'https://www.naturalearthdata.com/about/terms-of-use/','dataUrl':'https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip','archiveSha256':'e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc','attribution':'Made with Natural Earth. Adapted for Century of Empires.','historicalContext':'Period Bonne 1780 and Bellin 1764 Barbary charts preserve the existing modeled autonomous regencies; only physical coast detail refined, no new region or sovereignty, and western Oran/modern harbour or lake works omitted. Modern low-level geographic source is not an exact surveyed 1780 chart.'}
for filename,obj in [('maghreb-england-world.json',old),('maghreb-england-atlas.json',atlas)]:
 p=out/filename;json.dump(obj,open(p,'w'),indent=2,ensure_ascii=False)
 subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(p)],check=True)
