'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const body=source.slice(source.indexOf('const supplementalLandAtlasPaths='),source.indexOf('function loadMilitaryArtwork()'));
test('DK lazily requests a single supplemental atlas and resolves all nine correct cells without touching original atlas',()=>{
 const requests=[],draws=[],created=[];let renders=0;class Img{set src(url){requests.push(url);created.push(this);}}
 const context={Image:Img,document:{createElement(){return{getContext(){return{drawImage(...args){draws.push(args)}}},toDataURL(){return 'data:image/png;base64,'+draws.length}}}},landAtlasNationKeys:{GB:'britain'},landAtlasManifest:{'britain/infantry-1':{x:128,y:0,w:128,h:128}},landAtlasImage:{old:true},landAtlasSprites:Object.create(null),queueArtworkRender(){renders++}};
 vm.createContext(context);vm.runInContext(body,context);assert.deepEqual(requests,[]);
 assert.equal(context.landAtlasSprite('infantry','DK',1),null);assert.equal(context.landAtlasSprite('cavalry','DK',3),null);assert.deepEqual(requests,['/assets/land/land-units-DK.webp']);created[0].naturalWidth=created[0].naturalHeight=384;created[0].onload();assert.equal(renders,1);
 const urls=[];for(const [row,kind] of ['infantry','cavalry','artillery'].entries())for(let level=1;level<=3;level++){urls.push(context.landAtlasSprite(kind,'DK',level));assert.deepEqual(draws.at(-1).slice(1),[(level-1)*128+.5,row*128+.5,127,127,0,0,128,128]);}
 assert.equal(new Set(urls).size,9);assert.equal(context.landAtlasSprite('cavalry','DK',3),urls[5]);assert.equal(draws.length,9);
 assert.ok(context.landAtlasSprite('infantry','GB',1));assert.equal(draws.at(-1)[0],context.landAtlasImage);assert.equal(context.landAtlasSprite('artillery','MA',1),null);assert.equal(requests.length,1);
});
test('malformed dimensions and transport errors fall back without perpetual retries',()=>{
 let calls=0,img;class Img{set src(x){calls++;img=this;}}
 const ctx={Image:Img,document:{},landAtlasNationKeys:{},landAtlasSprites:Object.create(null),landAtlasManifest:null,landAtlasImage:null,queueArtworkRender(){}};vm.createContext(ctx);vm.runInContext(body,ctx);
 assert.equal(ctx.landAtlasSprite('infantry','DK',1),null);img.naturalWidth=128;img.naturalHeight=384;img.onload();assert.equal(ctx.landAtlasSprite('infantry','DK',1),null);assert.equal(calls,1);
});
test('fog-visible but camera-hidden units do not load; panning requests only the newly visible nation once',()=>{
 let overview=true;const requests=[];class Img{set src(x){requests.push(x)}}
 const cam={x:0,y:0,w:100,h:100},groups=[{dataset:{army:'DK_1',mapX:'200',mapY:'200'}},{dataset:{army:'GB_1',mapX:'50',mapY:'50'}}],ctx={Image:Img,document:{},landAtlasNationKeys:{},landAtlasSprites:Object.create(null),landAtlasManifest:null,landAtlasImage:null,queueArtworkRender(){},mapOnlyOverview:()=>overview,mapUnitScale:()=>1,cam,state:{armies:{DK_1:{nation:'DK'},GB_1:{nation:'GB'},DK_hidden:{nation:'DK'}}},svg:{querySelectorAll:()=>groups}};vm.createContext(ctx);vm.runInContext(body,ctx);
 assert.equal(ctx.landAtlasSprite('infantry','DK',1,false),null);assert.equal(ctx.supplementalLandVisible(50,50),false);ctx.requestVisibleSupplementalLandArt();assert.deepEqual(requests,[]);
 overview=false;assert.equal(ctx.supplementalLandVisible(200,200),false);ctx.requestVisibleSupplementalLandArt();assert.deepEqual(requests,[]);cam.x=150;cam.y=150;assert.equal(ctx.supplementalLandVisible(200,200),true);ctx.requestVisibleSupplementalLandArt();ctx.requestVisibleSupplementalLandArt();assert.deepEqual(requests,['/assets/land/land-units-DK.webp']);
});
