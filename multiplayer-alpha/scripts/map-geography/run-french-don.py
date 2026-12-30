"""Offline source replay of natural same-owner drainage divides and exact historical Don arc.
Pass previous exact multiplayer-alpha tree, two official BD TOPAGE archive paths,
Natural Earth 10m rivers ZIP, and output directory. Uses no network.
"""
import pathlib,sys,os,hashlib,subprocess
if len(sys.argv)!=6:raise SystemExit('usage: run-french-don.py previous-alpha france-basins.zip france-watersheds.zip rivers.zip output-directory')
base,major,local,rivers,out=map(lambda p:pathlib.Path(p).resolve(),sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
for f,n,h in [(major,'france-basins.zip','78dc22ceec2ac5914465f5f6e03a2ed0cc8afc20d49bb36f8f693a1c559ccecb'),(local,'france-watersheds.zip','e2f89b84f22cc0dd9b3d90863c36345f76eb24bdbf42b6715c749aedc2148d33'),(rivers,'rivers.zip','ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38')]:
 b=f.read_bytes();assert hashlib.sha256(b).hexdigest()==h;(out/n).write_bytes(b)
d=pathlib.Path(__file__).resolve().parent;env={**os.environ,'MAP_BASE':str(base),'MAP_SCRATCH':str(out),'MAP_PIPELINE':str(d)}
for f in ['scan-france-divides.py','scan-france-watersheds.py','verify-france-watersheds.py','don-safe-first.py','apply-france-seams.py']:subprocess.run([sys.executable,str(d/f)],env=env,check=True)
p=out/'france-don-candidate.json';subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(p)],check=True)
