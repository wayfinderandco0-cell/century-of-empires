"""Replay pinned Natural Earth source coastlines for Russia and Morocco, retaining all persistent dry IDs."""
import os,sys,hashlib,pathlib,subprocess,json,re
if len(sys.argv)!=4:raise SystemExit('usage: run-polar-maghreb.py exact-prior-multiplayer-alpha land.zip output-directory')
base,archive,out=map(lambda x:pathlib.Path(x).resolve(),sys.argv[1:]);assert hashlib.sha256(archive.read_bytes()).hexdigest()=='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc'
out.mkdir(parents=True,exist_ok=True);(out/'land.zip').write_bytes(archive.read_bytes());d=pathlib.Path(__file__).resolve().parent
env={**os.environ,'MAP_BASE':str(base),'MAP_SCRATCH':str(out),'MAP_PIPELINE':str(d)}
for f in ['find-whitesea-coast.py','recut-whitesea-coast.py','find-morocco-coast.py','recut-morocco-coast.py']:subprocess.run([sys.executable,str(d/f)],env=env,check=True)
old=json.load(open(base/'data/world.json'));a=json.load(open(out/'whitesea-recut-world.json'));b=json.load(open(out/'morocco-recut-world.json'))
pieces=re.findall(r'M[^M]+',old['landPath']);pieces[0]=re.findall(r'M[^M]+',a['landPath'])[0];pieces[155]=re.findall(r'M[^M]+',b['landPath'])[155];old['landPath']=''.join(pieces)
for r,ra,rb in zip(old['regions'],a['regions'],b['regions']):
 assert r['id']==ra['id']==rb['id'];pa,pb=ra['path'],rb['path'];assert pa==r['path'] or pb==r['path']
 if pa!=r['path']:r['path']=pa
 elif pb!=r['path']:r['path']=pb
p=out/'polar-maghreb-recut-world.json';json.dump(old,open(p,'w'),indent=2)
subprocess.run(['node','-e',"const fs=require('fs'),p=process.argv[1];fs.writeFileSync(p,JSON.stringify(JSON.parse(fs.readFileSync(p)),null,2)+'\\n')",str(p)],check=True)
