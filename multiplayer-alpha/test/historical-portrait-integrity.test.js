const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'../portrait-transfer');
const index=JSON.parse(fs.readFileSync(path.join(dir,'index.json'),'utf8'));
const profiles=JSON.parse(fs.readFileSync(path.join(dir,'character-profiles.json'),'utf8'));
test('valid WebP atlas containers and unique portrait cells',()=>{
 const names=fs.readdirSync(dir).filter(n=>n.endsWith('.b64'));assert.equal(names.length,new Set(Object.values(index).map(p=>p.atlas)).size);
 const cells=new Set();assert.equal(Object.keys(index).length,names.length*9);
 for(const name of names){const s=fs.readFileSync(path.join(dir,name),'utf8').trim();const b=Buffer.from(s,'base64');assert.equal(b.toString('base64'),s);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.equal(b.readUInt32LE(4)+8,b.length);assert.equal(b.toString('ascii',12,16),'VP8 ');assert.equal(b.readUInt16LE(26)&16383,384);assert.equal(b.readUInt16LE(28)&16383,480);}
 for(const [id,p] of Object.entries(index)){assert.ok(names.includes(p.atlas.replace(/\.webp$/,'.b64')));assert.equal(p.width,128);assert.equal(p.height,160);assert.ok([0,128,256].includes(p.x));assert.ok([0,160,320].includes(p.y));const key=[p.atlas,p.x,p.y].join(':');assert.ok(!cells.has(key),id);cells.add(key);}
});
test('79 distinct provisional profiles reference valid portrait cells',()=>{assert.equal(profiles.length,79);assert.equal(new Set(profiles.map(p=>p.id)).size,79);for(const p of profiles){assert.ok(p.name);assert.equal(p.review_status,'pending');for(const img of p.portrait_paths||[])assert.ok(index[img.replace(/\.webp$/,'')],img);}});
