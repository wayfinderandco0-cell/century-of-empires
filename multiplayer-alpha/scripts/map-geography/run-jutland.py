"""Offline source-based Jutland regional batch.
Usage: python run-jutland.py <exact base multiplayer-alpha dir> <pinned Natural Earth land.zip> <empty scratch dir>
Requires GDAL/OGR with topology-safe SetPrecision, PIL, numpy and scipy. No live campaign, no network.
Output includes source polygon and compact old-path-preserving dry/wet route candidates; actual current JS validator checks every route.
"""
import os,sys,pathlib,hashlib,subprocess,shutil
base,source,scratch=map(lambda x:pathlib.Path(x).resolve(),sys.argv[1:])
if hashlib.sha256(source.read_bytes()).hexdigest()!='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc':raise SystemExit('Source digest mismatch')
if scratch.exists() and any(scratch.iterdir()):raise SystemExit('Use empty scratch directory')
scratch.mkdir(parents=True,exist_ok=True);shutil.copyfile(source,scratch/'land.zip')
pipeline=pathlib.Path(__file__).parent.resolve()
env={**os.environ,'MAP_SCRATCH':str(scratch),'MAP_BASE':str(base),'MAP_PIPELINE':str(pipeline)}
for step in ['find-jutland-coast.py','build-jutland-coast.py','route-jutland-sea.py','route-jutland-land.py']:
 subprocess.run([sys.executable,str(pipeline/step)],env=env,check=True)
subprocess.run(['node',str(pipeline/'validate-jutland-current.cjs')],env=env,check=True)
