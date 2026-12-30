"""Reproduce the bounded Britain source coast, paths, and movement-only Wash rule from exact prior source.
Requires public-domain Natural Earth 10m land ZIP and GDAL/Pillow/NumPy/SciPy; no network used by generator.
"""
import os,sys,hashlib,pathlib,subprocess,json
if len(sys.argv)!=4:raise SystemExit("usage: run-britain.py exact-prior-multiplayer-alpha land.zip output-directory")
base,archive,out=map(lambda x:pathlib.Path(x).resolve(),sys.argv[1:]);assert hashlib.sha256(archive.read_bytes()).hexdigest()=='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc'
out.mkdir(parents=True,exist_ok=True);(out/'land.zip').write_bytes(archive.read_bytes());d=pathlib.Path(__file__).resolve().parent
env={**os.environ,'MAP_BASE':str(base),'MAP_SCRATCH':str(out),'MAP_PIPELINE':str(d)}
for f in ['find-britain-coast.py','build-britain-coast.py','recut-britain-sectors.py','route-britain-sea.py']:subprocess.run([sys.executable,str(d/f)],env=env,check=True)
g=json.loads((base/'data/land-travel-geography-1780.json').read_text());g['blocked']['manchester:norwich']={'kind':'reroute','via':['oxford','london'],'reason':'Source-corrected Wash estuary separates these current gameplay sectors; use existing lawful dry routes via Oxford and London. Historical roads through adjacent towns not modeled as new edges.'};(out/'britain-geography-candidate.json').write_text(json.dumps(g,indent=2))
t=json.loads((base/'data/terrain-land-routes-1780.json').read_text());del t['records']['manchester:norwich'];(out/'britain-terrain-candidate.json').write_text(json.dumps(t,indent=2))
for f in ['britain-recut-world.json','britain-atlas-candidate.json','britain-geography-candidate.json','britain-terrain-candidate.json']:
 p=out/f;subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(p)],check=True)
