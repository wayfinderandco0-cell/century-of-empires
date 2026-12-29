"""Offline developer-only source geography pass. Requires GDAL/OGR, numpy, scipy, Pillow.
Usage: python run-oresund.py <base multiplayer-alpha dir> <Natural Earth land.zip> <new scratch dir>.
No network, no live campaign, no production writes. JSON intermediate outputs can be serialized as
canonical JS JSON for the repo; source QA checks their exact provenance and validates gameplay.
"""
import os,sys,pathlib,hashlib,subprocess,shutil
base,source,scratch=map(lambda x:pathlib.Path(x).resolve(),sys.argv[1:])
digest=hashlib.sha256(source.read_bytes()).hexdigest()
if digest!='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc':raise SystemExit('Natural Earth source digest mismatch')
if scratch.exists() and any(scratch.iterdir()):raise SystemExit('Use a new empty scratch directory')
scratch.mkdir(parents=True,exist_ok=True);shutil.copyfile(source,scratch/'land.zip')
pipeline=pathlib.Path(__file__).parent.resolve()
env={**os.environ,'MAP_SCRATCH':str(scratch),'MAP_BASE':str(base),'MAP_PIPELINE':str(pipeline)}
for step in ['find-coast.py','build-coast.py','route-sea.py','route-land.py','validate-vector.py']:
 subprocess.run([sys.executable,str(pipeline/step)],env=env,check=True)
print('Review candidate world, sea and land geometry and exact vector report in',scratch)
