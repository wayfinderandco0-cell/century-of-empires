const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const src=path.join(__dirname,'../portrait-transfer');
const out=process.argv[2];if(!out)throw Error('Specify output directory');
const index=JSON.parse(fs.readFileSync(path.join(src,'index.json'),'utf8'));
const names=[...new Set(Object.values(index).map(p=>p.atlas))];
if(!names.length||Object.keys(index).length!==names.length*9)throw Error('Unexpected atlas inventory');
const assets=names.map(name=>{if(!/^[A-Z_0-9]+\.webp$/.test(name))throw Error('Invalid filename');const encoded=fs.readFileSync(path.join(src,name.replace(/\.webp$/,'.b64')),'utf8').trim();const bytes=Buffer.from(encoded,'base64');if(bytes.toString('base64')!==encoded||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||bytes.readUInt32LE(4)+8!==bytes.length)throw Error('Invalid atlas '+name);return {name,bytes,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};});
fs.mkdirSync(out,{recursive:true});for(const a of assets)fs.writeFileSync(path.join(out,a.name),a.bytes);
fs.writeFileSync(path.join(out,'index.json'),JSON.stringify(index));fs.writeFileSync(path.join(out,'checksums.json'),JSON.stringify(assets.map(({name,sha256,bytes})=>({name,sha256,size:bytes.length})),null,2));console.log('Decoded '+assets.length+' portrait atlases');
