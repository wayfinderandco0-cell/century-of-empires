'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const body=source.slice(source.indexOf('const supplementalLandAtlasPaths='),source.indexOf('function loadMilitaryArtwork()'));
test('RG nine unique cells, only on demand, independent from DK, SA, CH, MA, MT and original atlas',()=>{
 const requests=[],draws=[],images=[];let renders=0;class Img{set src(url){requests.push(url);this.source=url;images.push(this);}}
 const context={Image:Img,document:{createElement(){return{getContext(){return{drawImage(...args){draws.push(args)}}},toDataURL(){return 'data:image/png;base64,'+draws.length}}}},landAtlasNationKeys:{GB:'britain'},landAtlasManifest:{'britain/infantry-1':{x:128,y:0,w:128,h:128}},landAtlasImage:{old:true},landAtlasSprites:Object.create(null),queueArtworkRender(){renders++}};
 vm.createContext(context);vm.runInContext(body,context);assert.deepEqual(requests,[]);
 for(const tag of ['RG','MT','MA','CH','SA','DK'])assert.equal(context.landAtlasSprite('infantry',tag,1,false),null);
 assert.deepEqual(requests,[]);assert.equal(context.landAtlasSprite('infantry','RG',1),null);assert.equal(context.landAtlasSprite('cavalry','RG',3),null);assert.deepEqual(requests,['/assets/land/land-units-RG.webp']);images[0].naturalWidth=images[0].naturalHeight=384;images[0].onload();
 const urls=[];for(const [row,kind] of ['infantry','cavalry','artillery'].entries())for(let level=1;level<=3;level++){urls.push(context.landAtlasSprite(kind,'RG',level));assert.equal(draws.at(-1)[0],images[0]);assert.deepEqual(draws.at(-1).slice(1),[(level-1)*128+.5,row*128+.5,127,127,0,0,128,128]);}
 assert.equal(new Set(urls).size,9);assert.equal(draws.length,9);assert.equal(context.landAtlasSprite('cavalry','RG',3),urls[5]);
 for(const [i,tag]of ['MT','MA','CH','SA','DK'].entries()){assert.equal(context.landAtlasSprite('infantry',tag,1),null);images[i+1].naturalWidth=images[i+1].naturalHeight=384;images[i+1].onload();const data=context.landAtlasSprite('infantry',tag,1);assert.ok(!urls.includes(data));assert.equal(draws.at(-1)[0],images[i+1]);assert.equal(context.landAtlasSprite('infantry','RG',1),urls[0]);}
 assert.deepEqual(requests,['/assets/land/land-units-RG.webp','/assets/land/land-units-MT.webp','/assets/land/land-units-MA.webp','/assets/land/land-units-CH.webp','/assets/land/land-units-SA.webp','/assets/land/land-units-DK.webp']);
 assert.ok(context.landAtlasSprite('infantry','GB',1));assert.equal(draws.at(-1)[0],context.landAtlasImage);assert.equal(context.landAtlasSprite('artillery','XX',1),null);assert.equal(requests.length,6);assert.equal(renders,6);
});
test('RG only visible camera requests, failure does not poison other nations',()=>{
 let overview=true;const requests=[],images=[];class Img{set src(x){this.srcPath=x;requests.push(x);images.push(this)}}
 const cam={x:0,y:0,w:100,h:100},groups=[{dataset:{army:'RG_1',mapX:'50',mapY:'50'}},{dataset:{army:'DK_1',mapX:'200',mapY:'200'}},{dataset:{army:'SA_1',mapX:'350',mapY:'350'}}],ctx={Image:Img,document:{},landAtlasNationKeys:{},landAtlasSprites:Object.create(null),landAtlasManifest:null,landAtlasImage:null,queueArtworkRender(){},mapOnlyOverview:()=>overview,mapUnitScale:()=>1,cam,state:{armies:{RG_1:{nation:'RG'},DK_1:{nation:'DK'},SA_1:{nation:'SA'},RG_hidden:{nation:'RG'}}},svg:{querySelectorAll:()=>groups}};vm.createContext(ctx);vm.runInContext(body,ctx);
 ctx.requestVisibleSupplementalLandArt();assert.deepEqual(requests,[]);overview=false;ctx.requestVisibleSupplementalLandArt();assert.deepEqual(requests,['/assets/land/land-units-RG.webp']);images[0].onerror();ctx.requestVisibleSupplementalLandArt();assert.equal(requests.length,1);
 cam.x=150;cam.y=150;ctx.requestVisibleSupplementalLandArt();cam.x=300;cam.y=300;ctx.requestVisibleSupplementalLandArt();assert.deepEqual(requests,['/assets/land/land-units-RG.webp','/assets/land/land-units-DK.webp','/assets/land/land-units-SA.webp']);
});
