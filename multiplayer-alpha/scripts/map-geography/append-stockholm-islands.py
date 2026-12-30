import json,os
from pathlib import Path
R=Path(os.environ['MAP_SCRATCH']);w=json.loads((R/'bothnia-recut-world.json').read_text());r=next(x for x in w['regions']if x['id']=='stockholm');q=json.loads((R/'stockholm-islands-source.json').read_text());assert all(x['oldLand']==0 and not x['modeled']for x in q)
paths=['M'+' L'.join('%.6f,%.6f'%tuple(p)for p in x['points'])+'Z'for x in q]
w['landPath']+=' '+' '.join(paths);r['path']+=' '+' '.join(paths)
(R/'bothnia-with-stockholm-islands.json').write_text(json.dumps(w,indent=2))
print('added',len(paths),'islands',sum(x['area']for x in q))

geo=json.loads((Path(os.environ['MAP_BASE'])/'data/land-travel-geography-1780.json').read_text());geo['landAccessAnchors']['stockholm']={'x':782.73,'y':350.38};(R/'bothnia-geo-candidate.json').write_text(json.dumps(geo,indent=2))
