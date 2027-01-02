'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const names=['withMapPixels','mapScreenPixels','mapMarkerScale','mapUnitScale','broadArmyStackView','mapOnlyOverview','veteranMapDetail','cameraRatio','mapExtent','cameraHeight','settlementMarkerScale','markerScaleFor','zoomTo','zoomFromAnchor','pan','flushGestureCamera','queueGestureCamera'];
const declarations=html.split('\n').filter(line=>names.some(name=>line.startsWith('function '+name+'('))).join('\n');
function setup(){let scale=.25,reads=0;const attrs={};const c={svg:{clientWidth:390,clientHeight:650,getScreenCTM(){reads++;return {a:scale,b:0}},getAttribute(k){return attrs[k]},setAttribute(k,v){attrs[k]=v}},pointers:new Map(),isPinching:false,cam:{x:0,y:-90,w:1500,h:1015},world:null,state:null,render(){},updateMapScale(){},syncWoodlandContinuity(){},scheduleProvinceLabelLayout(){}};vm.createContext(c);vm.runInContext('let mapZoomAnchor=null,mapPixelScope=null,dragPanInverse=null,mapGestureActive=false,mapGestureFrame=0,mapGestureZoomed=false,mapGestureNeedsRender=false;\n'+declarations,c);return {c,attrs,scale(s){scale=s},reads(){return reads}};}
test('armies and fleets grow in screen pixels as the map zooms; fixed UI stays compact',()=>{
 const {c,scale}=setup();let last=0;const widths=[];
 for(const px of [.18,.26,.5,1,2,4,8,12]){
  scale(px);const factor=c.mapUnitScale()*px;const w=36*factor;widths.push(w);
  assert.ok(w>=last-1e-8,'unit size regressed at '+px);assert.ok(w<=56+1e-8);last=w;
  assert.ok(c.mapMarkerScale()*px<=1.05+1e-8);assert.ok(c.settlementMarkerScale()*px<=1+1e-8);
 }
 assert.ok(widths.at(-1)>widths[1]*2.5);assert.ok(widths[2]>widths[1]);
 for(const type of ['data-army','data-fleet'])assert.equal(c.markerScaleFor({hasAttribute:k=>k===type}),c.mapUnitScale());
 assert.equal(c.markerScaleFor({hasAttribute:k=>k==='data-settlement-marker'}),c.settlementMarkerScale());
 assert.equal(c.markerScaleFor({hasAttribute:()=>false}),c.mapMarkerScale());
});
test('closer zoom clamps at 35 map units and remains inside map bounds',()=>{
 const {c,attrs}=setup();for(const [w,h] of [[390,650],[844,300]]){
  c.svg.clientWidth=w;c.svg.clientHeight=h;
  c.zoomTo(-100,-100,2);assert.equal(c.cam.w,35);assert.equal(c.cam.x,0);assert.equal(c.cam.y,-90);
  c.zoomTo(1800,1200,35);assert.ok(c.cam.x+c.cam.w<=1500+1e-8);assert.ok(c.cam.y+c.cam.h<=925+1e-8);
  assert.equal(attrs.viewBox.split(' ').length,4);
 }
});
test('movement animation and initial render use the same unit-specific scale',()=>{
 assert.equal(html.split('transform:`translate(${x} ${y}) scale(${mapUnitScale()})`},units)').length-1,2);
 assert.equal(html.split("g.setAttribute('transform','translate('+g.dataset.mapX+','+g.dataset.mapY+') scale('+mapUnitScale()+')')").length-1,2);
 assert.ok(html.includes('scale(${markerScaleFor(g)})'));
});
test('compact settlement marks and distinct non-gold friendly routes preserve map commander stars',()=>{
 assert.ok(html.includes("'data-settlement-marker':capital?'capital':'town'"));
 assert.ok(html.includes('◉ Capital · ★ Commander'));
 assert.ok(!html.includes("legal?'#f1d078'"));
 assert.ok(!html.includes("friendly(destination)?'#ffe19a'"));
 assert.ok(!html.includes("const color=friendly?'#e9ce79'"));
 assert.ok(html.includes("stroke:plan.hostile?'#f29b78':'#83d3b2'"));
 assert.ok(html.includes("'data-route-preview':plan.hostile?'attack':'move'"));
 assert.ok(!html.includes("'data-route-access':legal?'move':hostile?'attack':'blocked'"));assert.ok(html.includes("stroke:mapped?'#705d46':'#766a57'"));
 assert.ok(html.includes("const color=friendly?'#83d3b2':ally?'#65b9ef':'#e34c4c'"));
 assert.ok(html.includes("appendMapCommanderArtwork(g,l.id,x,y)"));
 assert.ok(!html.includes("class:'march preview'"));
 assert.ok(html.includes('color:#705d46;background:#e1d4b0">━</span> Mapped road (zoom in)'));
 assert.ok(html.includes('color:#766a57;background:#e1d4b0">┄</span> Approximate dry corridor'));
 assert.ok(html.includes('color:#83d3b2">━</span> Selected own move / march'));
 assert.ok(html.includes('color:#f29b78">━</span> Selected attack preview'));
 assert.ok(html.includes('color:#ffb48b">➜</span> Observed foreign direction'));
 assert.ok(html.includes("anchor.setAttribute('data-unit-anchor','true')"));
 assert.ok(html.includes("reserved.push({l:l-pad,r:r+pad,t:t-pad,b:b+pad})"));
 assert.ok(html.includes("provinceLabelMetrics.set(e.t,e.cache)"));const prepare=html.indexOf("const measurable=[];"),read=html.indexOf("for(const e of measurable){if(e.unit)continue;const bounds=e.t.getBBox()"),place=html.indexOf("for(const e of measurable){const {t,x,y,id,important,capital,fontSize,unit}=e");assert.ok(prepare>=0&&read>prepare&&place>read,"prepare visible labels, read metrics, then place");
 assert.ok(html.includes("updateMapScale(false)"));
});

test('button zoom keeps intended nation center after a broad portrait camera clamps',()=>{
 const {c}=setup();const x=392.98,y=599.28;
 c.zoomTo(x,y,1000);
 assert.ok(Math.abs(c.cam.y+c.cam.h/2-y)>100,'test requires the broad portrait clamp');
 for(let i=0;i<12;i++)c.zoomFromAnchor(.72);
 assert.equal(c.cam.w,35);assert.ok(Math.abs(c.cam.x+c.cam.w/2-x)<1e-8);assert.ok(Math.abs(c.cam.y+c.cam.h/2-y)<1e-8);
 c.pan(20,-30);c.zoomFromAnchor(1.38);
 assert.ok(Math.abs(c.cam.x+c.cam.w/2-(x+20))<1e-8);assert.ok(Math.abs(c.cam.y+c.cam.h/2-(y-30))<1e-8);
});

test('crossing the formation-detail zoom threshold rebuilds display once, without changing camera mechanics',()=>{
 const {c}=setup();c.zoomTo(390,600,300);let rebuilt=0;c.world={};c.state={};c.render=()=>rebuilt++;
 c.zoomTo(390,600,300);assert.equal(rebuilt,0);c.zoomTo(390,600,100);assert.equal(rebuilt,1);c.zoomTo(390,600,70);assert.equal(rebuilt,1);c.zoomTo(390,600,300);assert.equal(rebuilt,2);
});


test('full continental zoom fits both map axes in portrait and landscape and disables military LOD',()=>{const {c,attrs}=setup();for(const [w,h] of [[390,844],[844,390],[1024,768]]){c.svg.clientWidth=w;c.svg.clientHeight=h;c.zoomTo(780,150,3000);assert.equal(JSON.stringify(c.cam),JSON.stringify({x:0,y:-90,w:1500,h:1015}));assert.equal(attrs.viewBox,'0 -90 1500 1015');assert.ok(c.mapOnlyOverview());c.pan(500,-500);assert.equal(attrs.viewBox,'0 -90 1500 1015');c.zoomFromAnchor(.72);assert.equal(c.cam.w,1080);assert.ok(c.mapOnlyOverview());for(let i=0;i<6&&c.mapOnlyOverview();i++)c.zoomFromAnchor(.72);assert.ok(!c.mapOnlyOverview());assert.ok(c.cam.w<600&&c.cam.h<650);assert.ok(c.cam.x>=0&&c.cam.y>=-90&&c.cam.x+c.cam.w<=1500&&c.cam.y+c.cam.h<=925);}});
test('entering/exiting map-only overview rebuilds once and excludes stationary-only route alternatives',()=>{const {c}=setup();c.zoomTo(750,462,300);let n=0;c.world={};c.state={};c.render=()=>n++;c.zoomTo(750,462,1500);assert.equal(n,1);c.zoomTo(750,462,1400);assert.equal(n,1);c.zoomTo(750,462,1000);assert.equal(n,1);c.zoomTo(750,462,300);assert.equal(n,2);assert.ok(html.includes('#atlas.mapOnlyOverview #units'));assert.ok(html.includes("selectedRoadArmy.status==='stationed'"));assert.ok(html.includes("u.route?.length&&!u.pausedAt"));assert.ok(html.includes("point=mapOnlyOverview()?null:fireRangePosition(unit)"));assert.ok(html.includes("if(mapOnlyOverview()){drawFireRadius();return;}"));});


test('real territory labels have priority over optional landmarks and close seats are not dropped for overlap',()=>{assert.ok(html.includes('detail=cam.w<=240'));assert.ok(html.includes('(!detail&&!important&&best.conflict>0)'));assert.ok(html.includes("data-province-label-leader"));assert.ok(html.includes("selectedProvinceLabel"));assert.ok(html.includes("data-open-formation-label"));assert.ok(!html.includes("data-combined-formation-badge"));assert.ok(html.includes("data-formation-flag-frame"));assert.ok(html.includes("data-formation-commander-medal"));});


test('repeated minimum/maximum zoom avoids redundant layout without changing visible camera bounds',()=>{const {c,attrs}=setup();let layouts=0;c.updateMapScale=()=>layouts++;c.zoomTo(300,400,35);assert.equal(layouts,1);c.zoomTo(300,400,10);assert.equal(layouts,1);const min=attrs.viewBox;c.zoomTo(300,400,2);assert.equal(attrs.viewBox,min);c.zoomTo(300,400,1500);assert.equal(layouts,2);c.zoomTo(300,400,1800);assert.equal(layouts,2);assert.equal(attrs.viewBox,'0 -90 1500 1015');});

 test('one synchronous map paint shares a single SVG scale read and the next paint observes the new scale',()=>{const {c,scale,reads}=setup();scale(.4);let first;const start=reads();c.withMapPixels(()=>{first=c.mapScreenPixels();assert.equal(c.mapScreenPixels(),first);assert.equal(c.mapUnitScale()*first,c.mapUnitScale()*first);});assert.equal(reads()-start,1);scale(.8);assert.equal(c.withMapPixels(()=>c.mapScreenPixels()),.8);assert.equal(reads()-start,2);});

test('portrait tall nation fit and continental landscape hide military until regional detail',()=>{const {c}=setup();for(const [w,h,hidden]of [[513.2,925,true],[708.2,1015,true],[369.5,666,true],[266,479.5,false],[1000,323.5,true],[720,232.9,true],[518.4,167.7,false]]){c.cam.w=w;c.cam.h=h;assert.equal(c.mapOnlyOverview(),hidden,`${w} × ${h}`);}});
