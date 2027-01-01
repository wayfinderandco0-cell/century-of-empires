const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{publicStory}=require('../gazette.cjs'),{preGazetteArt}=require('./gazette-art-compat.cjs');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'public/index.html'),'utf8'),read=n=>fs.readFileSync(path.join(root,n));
test('Gazette art-only patch is reversible to exact live #282 server and HTML without alteration of event classification',()=>{
 for(const name of ['server.js','public/index.html'])assert.equal(crypto.createHash('sha256').update(preGazetteArt(read(name),name)).digest('hex'),name==='server.js'?'5e1f976162db8b9e144f73e6e298352d4e5726ffd6d6560481fe532d56aa9865':'f4317c6284cdce6cd08fd5a54c2772fa27eec0975bc40925a76a799946703aeb');
 const names={PL:'Poland',PR:'Prussia'};
 for(const [message,kind] of [['Poland occupies Lublin. Legal ownership unchanged until peace.','occupation'],['Prussia occupies Lublin. Legal ownership unchanged until peace.','occupation'],['Prussia occupies Krakow. Legal ownership unchanged until peace.','occupation'],['War declared: Prussia and Poland.','battle']])assert.deepEqual(publicStory({message,at:1},names),{message,art:kind,at:1});
 assert.equal(publicStory({message:'Prussia issued a march to private territory.',courseNation:'PR'},names),null);
});
test('every credited local thumbnail is a genuine compact WebP and all file hashes are documented',()=>{
 const names=['war','occupation','peace','commerce','naval','court'],credits=read('docs/GAZETTE-ART-CREDITS.md').toString(),assets=names.map(n=>read('public/assets/gazette/'+n+'-v1.webp'));
 for(const [i,b] of assets.entries()){assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<30000);assert.ok(credits.includes(crypto.createHash('sha256').update(b).digest('hex')),names[i]);}
 assert.ok(assets.reduce((n,b)=>n+b.length,0)<90000);assert.match(credits,/Rvalette.*CC BY-SA 4.0/s);assert.match(credits,/CC0 1.0/);assert.match(credits,/faithful/);
});
test('explicit public story categories resolve war, occupation, treaties, naval combat, commerce and court to local scenes',()=>{
 const part=html.slice(html.indexOf('function gazetteArtCategory('),html.indexOf('function gazettePortraitOptions(')),category=vm.runInNewContext(part+';gazetteArtCategory');
 for(const [kind,military,treaty,want] of [['battle',null,null,'war'],['occupation','occupation',null,'occupation'],['peace',null,'peace','peace'],['parliament',null,null,'peace'],['naval',null,null,'naval'],['commerce',null,null,'commerce'],['marriage',null,null,'court']])assert.equal(category(kind,military,treaty),want);
 const mount=html.slice(html.indexOf('function mountGazetteIllustration('),html.indexOf('function openGazette('));assert.match(mount,/engraving\.append\(picture\)/);assert.match(mount,/ink\.loading='lazy'/);assert.match(mount,/ink\.onerror=\(\)=>\{ink\.remove\(\);fallback\(\);\}/);assert.match(mount,/ink\.src='\/assets\/gazette\/'/);assert.doesNotMatch(mount,/Special:FilePath|fetch\(/);
});
