"""Reproduce verified source Italy/Albania arcs, matching sectors and single existing road."""
import os,sys,hashlib,pathlib,subprocess
if len(sys.argv)!=4:raise SystemExit('usage: run-italy-albania.py exact-prior-multiplayer-alpha land.zip output-directory')
base,archive,out=map(lambda x:pathlib.Path(x).resolve(),sys.argv[1:]);assert hashlib.sha256(archive.read_bytes()).hexdigest()=='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc'
out.mkdir(parents=True,exist_ok=True);(out/'land.zip').write_bytes(archive.read_bytes());d=pathlib.Path(__file__).resolve().parent
env={**os.environ,'MAP_BASE':str(base),'MAP_SCRATCH':str(out),'MAP_PIPELINE':str(d)}
for f in ['find-italy-albania-coast.py','recut-italy-albania-sectors.py','route-italy-albania.py']:subprocess.run([sys.executable,str(d/f)],env=env,check=True)
for f in ['italy-recut-world.json','italy-terrain-candidate.json']:
 p=out/f;subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(p)],check=True)
