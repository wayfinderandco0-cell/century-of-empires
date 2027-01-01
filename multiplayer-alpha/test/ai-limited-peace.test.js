'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");
assert.ok(end>0);
function fixture(code){const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-limited-peace.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};vm.createContext(ctx);vm.runInContext(source.slice(0,end)+`
 const setup=()=>{game=fresh();ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 game.players={test:{nation:'GB',name:'Test'}};game.wars=[['PR','PL'],['PR','FR']];game.alliances=[];game.treaties=[];game.peaceOffers=[];game.aiWarReviews={};game.elapsedDays=0;reviewAiWarStalls(0);game.provinces.kielce.controller='PR';game.provinces.krakow.controller='PR';game.elapsedDays=7;reviewAiWarStalls(7);};
 const sent=[];const send=(nation,msg)=>{sent.push(msg);try{order({nation},msg);return true}catch{return false}};
 const propose=(n='PR',e='PL',d=7)=>aiOfferLimitedPeace(n,e,d,msg=>send(n,msg));setup();
 `+code,ctx,{filename:file});}
test('strained victor proposes only one legally occupied adjacent noncapital; actual recipient must independently accept',()=>fixture(`
 game.players.test.nation='PL';const relations=JSON.stringify(game.relationChanges);
 assert.equal(propose(),true);assert.equal(game.peaceOffers.length,1);
 const o=game.peaceOffers[0];assert.equal(o.cede.length,1);assert.ok(['kielce','krakow'].includes(o.cede[0]));
 const remaining=['kielce','krakow'].find(id=>id!==o.cede[0]);assert.equal(game.provinces[o.cede[0]].owner,'PL');assert.equal(game.provinces[remaining].controller,'PR');assert.ok(nationWars('PR','PL'));
 aiTurn(7);assert.ok(nationWars('PR','PL'),'human must consent');
 order(game.players.test,{action:'accept_peace',target:'PR'});
 assert.equal(game.provinces[o.cede[0]].owner,'PR');assert.equal(game.provinces[remaining].controller,'PL');assert.ok(!nationWars('PR','PL'));assert.ok(nationWars('PR','FR'));assert.equal(game.provinces.warsaw.controller,'PL');assert.ok(aiPeaceCooling('PR','PL',7));
`));
test('unstrained, early, unsafe, allied, pending and human cases fail closed',()=>fixture(`
 assert.equal(propose('PR','PL',6),false);game.wars=[['PR','PL']];game.treasury.PR=500;game.supplyShortages={};assert.equal(propose(),false);
 game.treasury.PR=10;game.provinces.breslau.controller='PL';assert.equal(propose(),false);game.provinces.breslau.controller='PR';
 game.provinces.warsaw.controller='PR';assert.equal(propose(),false);game.provinces.warsaw.controller='PL';
 game.wars.push(['AT','PL']);game.alliances=[['PR','AT']];assert.equal(propose(),false);game.alliances=[];
 order({nation:'PL'},{action:'offer_peace',target:'PR'});assert.equal(propose(),false);order({nation:'PR'},{action:'reject_peace',target:'PL'});
 game.players.test.nation='PR';assert.equal(propose(),false);game.players.test.nation='GB';assert.equal(propose(),true);
 order({nation:'PL'},{action:'reject_peace',target:'PR'});assert.equal(propose('PR','PL',20),false);assert.equal(propose('PR','PL',21),true);
`));
test('no hidden opponent resources or forces affect initiative, and active contacts block offer',()=>fixture(`
 game.treasury.PR=10;game.wars=[['PR','PL']];game.roadEngagements={test:{nations:['PR','PL'],endsAt:Date.now()+100000}};assert.equal(propose(),false);game.roadEngagements={};
 game.armies.PL_1.troops=999;game.treasury.PL=99999;game.resources.PL={food:5000,iron:5000,timber:5000};assert.ok(propose());const terms=JSON.stringify(game.peaceOffers[0].cede);
 setup();game.treasury.PR=10;game.wars=[['PR','PL']];game.armies.PL_1.troops=1;game.treasury.PL=0;game.resources.PL={food:1,iron:1,timber:1};assert.ok(propose());assert.equal(JSON.stringify(game.peaceOffers[0].cede),terms);
`));
test('daily AI produces a real limited offer for a human seat, no automatic peace',()=>fixture(`
 game.players.test.nation='PL';aiTurn(7);
 const o=game.peaceOffers.find(p=>p.from==='PR'&&p.to==='PL');
 assert.ok(o);assert.equal(o.cede.length,1);assert.ok(['kielce','krakow'].includes(o.cede[0]));assert.ok(nationWars('PR','PL'));assert.equal(game.provinces[o.cede[0]].owner,'PL');
`));
