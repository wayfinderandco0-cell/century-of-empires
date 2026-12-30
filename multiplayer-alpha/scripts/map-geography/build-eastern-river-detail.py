"""Replay three exact public-domain Natural Earth original natural-river reaches.
Run after build-extra-hydrography.py. This is display-only, not a new water mask.
usage: build-eastern-river-detail.py prior-alpha rivers.zip output-atlas
"""
from pathlib import Path
import json, math, struct, zipfile, hashlib, subprocess, sys
base, archive, output = map(Path, sys.argv[1:])
assert hashlib.sha256(archive.read_bytes()).hexdigest() == 'ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38'
atlas = json.loads((base/'data/route-atlas-1780.json').read_text())
spec = {776: ('Msta', 0, 3, 185), 815: ('Tvertsa', 0, 9, 88), 894: ('Pripyat', 0, 3, 130)}
with zipfile.ZipFile(archive) as z:
    raw = z.read(next(n for n in z.namelist() if n.endswith('.shp')))
pos = 100
generated = {}
p = atlas['projection']
while pos < len(raw):
    rec, length = struct.unpack_from('>2i',raw,pos)
    d = raw[pos+8:pos+8+length*2]
    pos += 8+length*2
    if rec not in spec: continue
    name, part, first, last = spec[rec]
    assert struct.unpack_from('<i', d)[0] == 3
    nparts, nv = struct.unpack_from('<2i',d,36)
    inds = list(struct.unpack_from('<'+'i'*nparts,d,44))+[nv]
    assert last < inds[part+1]-inds[part]
    coords = list(struct.iter_unpack('<2d',d[44+4*nparts:44+4*nparts+nv*16]))
    generated[name] = [[[round(p['xOffset']+p['xScale']*x,4),round(p['yOffset']+p['yScale']*math.log(math.tan(math.pi/4+y*math.pi/360)),4)] for x,y in coords[inds[part]+first:inds[part]+last+1]]]
assert len(generated)==3
# Node serialization matches the repository's canonical JSON byte format.
verify = """const fs=require('fs'),crypto=require('crypto');const [a,g]=JSON.parse(fs.readFileSync(0,'utf8'));const h=crypto.createHash('sha256').update(JSON.stringify(g)).digest('hex');if(h!=='6133163bd3f0daeb18478285e7a961dac7c38109ad39b79e6256e111fe38b6da')throw Error('source geometry digest '+h);const r=a.hydrography.extraInlandDetail.rivers;for(const [k,v]of Object.entries(g)){if(k in r&&JSON.stringify(r[k])!==JSON.stringify(v))throw Error('would replace existing river '+k);r[k]=v;}process.stdout.write(JSON.stringify(a,null,2)+'\\n');"""
output.write_bytes(subprocess.check_output(['node','-e',verify],input=json.dumps([atlas,generated]).encode()))
