const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const ctx={};vm.runInNewContext(html.slice(html.indexOf('const UNVERIFIED_LEGACY_ROAD_ART'),html.indexOf('function landPoints('))+';this.drawableLandRoad=drawableLandRoad;this.visualRoadNeighbors=visualRoadNeighbors;',ctx);
test('Only reciprocal actual land links render, legacy unsafe paths are withheld until official dry graph exists',()=>{
 assert.ok(ctx.drawableLandRoad({id:'london',neighbors:['oxford']},{id:'oxford',neighbors:['london']}));
 assert.ok(!ctx.drawableLandRoad({id:'london',neighbors:['oxford']},{id:'oxford',neighbors:[]}));
 assert.ok(!ctx.drawableLandRoad({id:'bucharest',neighbors:['constantinople']},{id:'constantinople',neighbors:['bucharest']}));
 assert.ok(ctx.drawableLandRoad({id:'bucharest',neighbors:['constantinople'],landNeighbors:['constantinople']},{id:'constantinople',neighbors:['bucharest'],landNeighbors:['bucharest']}));
 assert.ok(!ctx.drawableLandRoad({id:'helsinki',neighbors:['stockholm'],landNeighbors:[]},{id:'stockholm',neighbors:['helsinki'],landNeighbors:[]}));
});
test('Static roads fade into detail, remain independent from marching selection and hide in overview',()=>{
 vm.runInNewContext(html.slice(html.indexOf('function roadNetworkOpacity('),html.indexOf('function cameraRatio('))+';this.roadNetworkOpacity=roadNetworkOpacity;',ctx);
 assert.ok(ctx.roadNetworkOpacity(599,640)<ctx.roadNetworkOpacity(400,400));assert.equal(ctx.roadNetworkOpacity(150,200),1);assert.ok(ctx.roadNetworkOpacity(600,650)>=.28);
 assert.match(html,/#atlas\.mapOnlyOverview #staticLandRoads\{display:none!important/);
 const block=html.slice(html.indexOf("const roadLayer=$('landRoads'),roadBase="),html.indexOf('if(ownRoadArmy&&destination'));
 assert.doesNotMatch(block,/roadBase\.style\.display\s*=\s*['"]none/);assert.doesNotMatch(block,/data-route-access/);assert.doesNotMatch(block,/roadAccess/);
 assert.match(block,/drawableLandRoad\(p,q\)/);assert.match(block,/landPoints\(p,q\)/);
});
