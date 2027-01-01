'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{createRequire}=require('node:module'),{preLimitedPeace}=require('./ai-limited-peace-compat.cjs');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),prior=preLimitedPeace(source,'server.js');
function fixture(src,code){const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-peace-rebase.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};vm.createContext(ctx);vm.runInContext(src.slice(0,src.indexOf("process.on('SIGTERM',shutdown)"))+`
 game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 game.players={human:{nation:'PL',name:'Test'}};game.wars=[['PR','PL'],['PR','FR']];game.alliances=[];game.treaties=[];game.peaceOffers=[];game.aiWarReviews={};game.elapsedDays=0;reviewAiWarStalls(0);game.provinces.kielce.controller='PR';game.provinces.krakow.controller='PR';game.elapsedDays=7;reviewAiWarStalls(7);
 const unit=(id,nation,location,troops)=>({id,nation,location,troops,morale:100,unitType:'infantry',unitLevel:1,status:'stationed',route:[],arriveAt:0,departAt:0,origin:null});
 const a=unit('patrol','PR','breslau',18),e=unit('scout','PL','krakow',5);game.armies={patrol:a,scout:e};game.battles={};game.resources.PR={food:300,iron:150,timber:150};game.supplyShortages={};
 const send=msg=>{order({nation:'PR'},msg);return true};
 const run=()=>{const n='PR',visible=formationVisibility(n),known=Object.values(game.armies).filter(u=>u.nation===n||visible.has(u.location)).map(u=>u.nation===n?u:{...u,route:[]}),own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===n),obs=aiLandObservation(n,own,known,visible);return aiLocalContactResponse(n,visible,aiLandCommandContext(n,obs,visible,true));};
 const accept=()=>{assert.ok(run());assert.equal(a.route[0],'krakow');assert.ok(a.targetPursuit);order(game.players.human,{action:'accept_peace',target:'PR'});assert.equal(a.status,'stationed');assert.equal(a.route.length,0);assert.ok(!nationWars('PR','PL'));assert.ok(nationWars('PR','FR'));assert.equal(game.provinces.kielce.owner,'PR');assert.equal(game.provinces.krakow.owner,'PL');assert.equal(game.provinces.krakow.controller,'PL');};
 const nextContact=()=>{game.provinces.prague.controller='PR';game.armies.other=unit('other','FR','prague',5);game.elapsedDays=8;return run();};
 `+code,ctx,{filename:file});}
test('exact live #283 inverse and actual pre-existing peace cancellation leaves stale pursuit blocking the next legal contact',()=>{
 assert.equal(crypto.createHash('sha256').update(prior).digest('hex'),'e9057612a474a1e38e54d8b57f5499851e0b6d5fdadc1ec2878e932640814295');
 fixture(prior,`send({action:'offer_peace',target:'PL',cede:['kielce']});accept();assert.ok(a.targetPursuit);assert.equal(nextContact(),false);assert.deepEqual(a.route,[]);`);
});
test('actual limited peace cleans only canceled course pursuit so a new lawful contact in another war can be answered',()=>fixture(source,`
 assert.ok(aiOfferLimitedPeace('PR','PL',7,send));assert.equal(game.peaceOffers[0].cede[0],'kielce');accept();
 assert.equal(a.targetPursuit,undefined);assert.equal(a.battleJoin,undefined);assert.equal(a.allyDefenseSupport,undefined);
 assert.ok(nextContact());assert.equal(a.route.at(-1),'prague');assert.equal(a.targetPursuit.id,'other');assert.equal(game.wars.length,1);assert.ok(nationWars('PR','FR'));assert.ok(!nationWars('PR','PL'));assert.equal(game.aiPeaceCooldown['PL:PR'],49);
`));
test('human can reject or receive stale territorial proposal without unauthorized ownership transfer or cooldown',()=>fixture(source,`
 assert.ok(aiOfferLimitedPeace('PR','PL',7,send));const o=game.peaceOffers[0];assert.equal(o.cede.length,1);game.provinces[o.cede[0]].controller='PL';
 assert.throws(()=>order(game.players.human,{action:'accept_peace',target:'PR'}),/no longer valid/);assert.ok(nationWars('PR','PL'));assert.equal(game.provinces[o.cede[0]].owner,'PL');assert.ok(!aiPeaceCooling('PR','PL',7));
 order(game.players.human,{action:'reject_peace',target:'PR'});assert.ok(nationWars('PR','PL'));assert.equal(game.peaceOffers.length,0);assert.ok(!aiPeaceCooling('PR','PL',7));
`));
