'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const {pickCampaignObjective}=require('../ai-land-strategy.cjs');
const target=(id,value,ready,required,extra={})=>({id,value,ready,required,visible:true,home:false,committed:false,...extra});
test('weekly review retains committed objectives and comparable old plan, but switches a badly mismatched plan',()=>{
 const old=target('old',20,4,50),better=target('better',15,35,20);
 assert.equal(pickCampaignObjective([old,better],'old','offensive'),'better');
 assert.equal(pickCampaignObjective([{...old,committed:true},better],'old','offensive'),'old');
 assert.equal(pickCampaignObjective([target('old',20,16,20),target('new',24,16,20)],'old','offensive'),'old');
 assert.equal(pickCampaignObjective([better],'old','offensive'),'better');
});
test('recovery focuses on home territory, unknown contact is not presumed defenseless, and peace has no military objective',()=>{
 const own=target('home',40,4,35,{home:true}),other=target('foreign',100,50,8);
 assert.equal(pickCampaignObjective([own,other],'foreign','recovery'),'home');
 assert.equal(pickCampaignObjective([own,other],'foreign','development'),null);
 const unknown=target('unknown',5,35,8,{visible:false}),seen=target('seen',5,35,18);
 assert.equal(pickCampaignObjective([unknown,seen],null,'offensive'),'seen');
 assert.equal(pickCampaignObjective([],null,'offensive'),null);
});
test('new campaign review reverses to the exact original server bytes',()=>{
 const {hash,preCampaignObjective,before,after}=require('./ai-campaign-objective-compat.cjs'),s=fs.readFileSync(path.join(__dirname,'../server.js'));
 assert.equal(hash(require('./map-command-direct-compat.cjs').preCommandMap(s,'server.js')),after);assert.equal(hash(preCampaignObjective(s)),before);
});
function engine(){
 const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
 const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(root,'data','nonexistent-campaign-objective-test.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);
 vm.runInContext(source.slice(0,end)+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 game.players.test={nation:'GB',name:'Test'};
 game.wars=[['PR','AT']]; game.treasury.PR=500; game.resources.PR={food:300,iron:150,timber:150};
 for(const [id,a] of Object.entries(game.armies))if(['PR','AT'].includes(a.nation))delete game.armies[id];
 const u=(id,nation,location,troops)=>({id,nation,location,troops,morale:100,unitType:'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
 for(const a of [u('cap','PR','berlin',20),u('a','PR','frankfurt_oder',43),u('b','PR','breslau',28),u('c','PR','halle',10),u('enemy','AT','pilsen',85),u('enemy2','AT','prague',8)])game.armies[a.id]=a;
 game.aiPlans??={};game.aiPlans.PR={posture:'offensive',objective:'pilsen',reviewDay:1,strength:101,landCount:Object.keys(game.provinces).filter(id=>game.provinces[id].controller==='PR').length,reserveIds:[]};
 globalThis.qa={get game(){return game},turn(day){game.elapsedDays=day;aiTurn(day)},initial(){return {prague:game.provinces.prague.controller,pilsen:game.provinces.pilsen.controller}},stateView};
 `,ctx,{filename:file});return ctx.qa;
}
test('actual game AI reconsiders overmatched pilsen objective and picks viable prague on its scheduled review',()=>{
 const q=engine();assert.deepEqual(JSON.parse(JSON.stringify(q.initial())),{prague:'AT',pilsen:'AT'});
 q.turn(8);const g=q.game;assert.equal(g.aiPlans.PR.objective,'prague');assert.equal(g.aiPlans.PR.reviewDay,8);assert.equal(g.armies.cap.troops,20);assert.equal(g.armies.cap.status,'stationed');assert.equal(g.wars.some(p=>p.includes('PR')&&p.includes('AT')),true);assert.equal(q.stateView('test').aiPlans,undefined);
 const saved=JSON.parse(JSON.stringify(g.aiPlans.PR));q.turn(9);assert.equal(g.aiPlans.PR.reviewDay,saved.reviewDay);
});
test('actual game AI replaces a captured or nonhostile objective before scheduled review without declaring war',()=>{
 const q=engine(),g=q.game;g.provinces.pilsen.controller='FR';
 q.turn(2);assert.notEqual(g.aiPlans.PR.objective,'pilsen');assert.equal(g.aiPlans.PR.reviewDay,2);assert.equal(g.wars.some(p=>p.includes('PR')&&p.includes('FR')),false);
});
