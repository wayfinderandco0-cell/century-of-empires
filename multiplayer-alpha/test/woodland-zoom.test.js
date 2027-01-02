'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{preWoodlandZoom,record}=require('./woodland-zoom-compat.cjs');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'public/index.html'));
test('woodland overview source is one bounded baked asset; exact inverse to #290',()=>{
 assert.equal(crypto.createHash('sha256').update(require('./brandenburg-woodland-compat.cjs').preBrandenburg(preWoodlandZoom(html))).digest('hex'),'e31618f2e04a0a13fdf599087118c82ba594bbdc36ef873c434705a18cbabefd');
 const data=Buffer.from(html.toString().match(/const woodlandOverviewSource='data:image\/webp;base64,([^']+)'/)[1],'base64');
 assert.ok(data.length<50000);assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');
 assert.match(html.toString(),/if\(!visible\|\|mapGestureActive\|\|!state\?\.player\)return/);
 assert.match(html.toString(),/function syncWoodlandContinuity\(\)/);
 assert.match(html.toString(),/if\(!mapGestureActive&&atlasWoodlandVisible\(\)\)/);
 assert.match(html.toString(),/if\(scale!==null&&woodlandGestureScale===scale\)return;/);
 assert.equal(crypto.createHash('sha256').update(require('./woodland-zoom-v2-compat.cjs').preWoodlandV2(html)).digest('hex'),require('./woodland-zoom-v2-compat.cjs').record.before);
 assert.match(html.toString(),/Brandenburg woods: Landesbetrieb Forst Brandenburg,.*DL-DE BY 2\.0.*data modified/);
});
test('continuity camera state matrix: no blank in the covered closer views, no request initiation',()=>{
 const vm=require('node:vm'),s=html.toString(),code=s.slice(s.indexOf('let woodlandGestureScale=null;'),s.indexOf('function syncAtlasWoodland(){'));
 const low={style:{opacity:'0'}},detail={style:{opacity:'1'},children:[{getAttribute:k=>({x:500,y:185,width:250,height:185})[k],hasAttribute:()=>true}]};
 const historic={style:{opacity:'1'},children:[{getAttribute:k=>({x:610,y:487,width:96,height:69})[k],hasAttribute:()=>true}]};
 const ctx={cam:{x:550,y:250,w:160,h:350},mapGestureActive:false,atlasWoodlandVisible(){return ctx.cam.w<=250&&ctx.cam.h<=440;},$:id=>id==='atlasWoodlandOverview'?low:id==='atlasHistoricalWoodland'?historic:detail};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 for(const w of [120,200,250,300,400,500,590,650,700,500,300,200,120]){
   ctx.cam.w=w;ctx.cam.h=w*2;ctx.mapGestureActive=true;ctx.syncWoodlandContinuity();
   if(Math.max(w,w*2*.60)<680)assert.ok(+low.style.opacity>0);
   assert.equal(detail.style.opacity,'0');assert.equal(historic.style.opacity,'0');
 }
 ctx.cam.w=160;ctx.cam.h=350;ctx.mapGestureActive=false;ctx.syncWoodlandContinuity();assert.equal(low.style.opacity,'0');assert.equal(detail.style.opacity,'1');
 detail.children[0].hasAttribute=()=>false;ctx.syncWoodlandContinuity();assert.equal(low.style.opacity,'1');assert.equal(detail.style.opacity,'0');
 ctx.cam={x:615,y:488,w:100,h:150};historic.children[0].hasAttribute=()=>false;ctx.syncWoodlandContinuity();assert.equal(low.style.opacity,'1');assert.equal(historic.style.opacity,'0');historic.children[0].hasAttribute=k=>k==='data-historic-loaded';ctx.syncWoodlandContinuity();assert.equal(low.style.opacity,'0');assert.equal(historic.style.opacity,'1');
});
