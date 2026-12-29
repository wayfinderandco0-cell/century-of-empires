'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),Module=require('node:module');
const file=path.resolve(__dirname,'../server.js'),source=fs.readFileSync(file,'utf8'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-ai-peace-')),saveFile=path.join(temp,'fixture.json');
const previous={SAVE_FILE:process.env.SAVE_FILE,AI_ENABLED:process.env.AI_ENABLED};process.env.SAVE_FILE=saveFile;process.env.AI_ENABLED='1';
test.after(()=>{fs.rmSync(temp,{recursive:true,force:true});for(const[k,v]of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
function loadServer(){const tail=source.indexOf('\nlet timer;');assert.ok(tail>0);const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));mod._compile(source.slice(0,tail)+`
module.exports={fresh,get:()=>game,set:v=>{game=v;dirty()},save,order,stock,nations,aiTurn,reviewAiWarStalls,aiStalemateReady,aiOfferStalematePeace,aiWhitePeace,aiPeaceCooling,aiWarKey,nationWars,ensureStartingCommanders};
`,file);return mod.exports;}
function setup(s,{human='GB',wars=[['AT','RU']]}={}){const g=s.fresh();g.elapsedDays=0;g.players={qa:{nation:human}};g.wars=wars;g.fleets={};g.peaceOffers=[];g.alliances=[];g.treaties=[];g.aiWarReviews={};g.aiPeaceCooldown={};s.set(g);s.ensureStartingCommanders();for(const n of s.nations){Object.assign(s.stock(n),{food:400,iron:200,timber:200});g.treasury[n]=400;}return g;}
function send(s,n,orders=[]){return msg=>{orders.push(msg);try{s.order({nation:n},msg);return true}catch{return false}}}
function observe(s,g,d){g.elapsedDays=d;s.reviewAiWarStalls(d);}
test('War review starts when observed, not on a made-up historical date; normal stale offer, retry limit, saved memory',()=>{
 let s=loadServer(),g=setup(s);delete g.aiWarReviews;delete g.aiPeaceCooldown;observe(s,g,20);
 assert.equal(s.aiStalemateReady('AT','RU',49),false);observe(s,g,55);assert.equal(s.aiStalemateReady('AT','RU',55),true);
 const orders=[];assert.equal(s.aiOfferStalematePeace('AT','RU',55,send(s,'AT',orders)),true);assert.deepEqual(orders,[{action:'offer_peace',target:'RU'}]);assert.equal(g.peaceOffers.length,1);assert.equal(s.nationWars('AT','RU'),true,'offer never auto-ends war');
 s.order({nation:'RU'},{action:'reject_peace',target:'AT'});g.elapsedDays=68;assert.equal(s.aiOfferStalematePeace('RU','AT',68,send(s,'RU')),false);s.save();s=loadServer();g=s.get();observe(s,g,69);assert.equal(s.aiOfferStalematePeace('RU','AT',69,send(s,'RU')),true);assert.equal(g.aiWarReviews['AT:RU'].firstDay,20);
});
test('Real changes in control and mutual contact reset inactivity, third-party hidden troop or stock changes do not',()=>{
 const s=loadServer();const g=setup(s);observe(s,g,0);const signature=g.aiWarReviews['AT:RU'].signature;
 g.armies.RU_1.troops=98;g.armies.RU_1.route=['invalid-hidden-route'];g.treasury.RU=99999;Object.assign(s.stock('RU'),{food:1,iron:1000,timber:0});observe(s,g,35);assert.equal(g.aiWarReviews['AT:RU'].signature,signature);assert.equal(s.aiStalemateReady('AT','RU',35),true);
 const occupied=Object.values(g.provinces).find(p=>p.owner==='AT');occupied.controller='RU';observe(s,g,36);assert.equal(g.aiWarReviews['AT:RU'].lastActivityDay,36);observe(s,g,80);assert.equal(s.aiStalemateReady('AT','RU',80),false,'no unconditional white peace while an opponent holds territory');
 occupied.controller='AT';observe(s,g,81);assert.equal(s.aiStalemateReady('AT','RU',100),false);observe(s,g,116);assert.equal(s.aiStalemateReady('AT','RU',116),true);
 g.roadEngagements={test:{nations:['AT','RU'],endsAt:Date.now()+100000}};observe(s,g,117);assert.equal(g.aiWarReviews['AT:RU'].lastActivityDay,117);assert.equal(s.aiStalemateReady('AT','RU',117),false);g.roadEngagements={};observe(s,g,151);assert.equal(s.aiStalemateReady('AT','RU',151),false);observe(s,g,152);assert.equal(s.aiStalemateReady('AT','RU',152),true);
 g.wars=[];observe(s,g,153);assert.equal(g.aiWarReviews['AT:RU'],undefined);
});
test('Only exact white peace qualifies; demanding land, payment, protectorate or DMZ never receives a stall concession',()=>{
 const s=loadServer();const variants=[{reparations:{treasury:1}},{dmz:['vienna']},{protectorate:true}];
 for(const terms of variants){const g=setup(s);g.armies.AT_1.troops=100;observe(s,g,0);observe(s,g,35);assert.equal(s.aiStalemateReady('AT','RU',35),true);
 s.order({nation:'RU'},{action:'offer_peace',target:'AT',...terms});assert.equal(s.aiWhitePeace(g.peaceOffers[0]),false);
 const before=g.treasury.AT;s.aiTurn(35);assert.equal(s.nationWars('AT','RU'),true,JSON.stringify(terms));assert.ok(!(g.protectorates||[]).some(x=>x.subject==='AT'));assert.ok(!(g.demilitarized||[]).some(x=>x.nation==='AT'));if(terms.reparations)assert.ok(!g.log.some(x=>x.message.includes('paid 1 treasury')&&x.message.includes('peace reparations')));assert.ok(before>0);
 }
});
test('Actual daily AI accepts a neutral white-peace proposal after a long stall, even where own strength would make it reject early',()=>{
 const s=loadServer();const g=setup(s);g.armies.AT_1.troops=100;observe(s,g,0);observe(s,g,7);
 s.order({nation:'RU'},{action:'offer_peace',target:'AT'});s.aiTurn(7);assert.equal(s.nationWars('AT','RU'),true,'early ordinary peace still rejected without losing pressure');
 observe(s,g,35);s.order({nation:'RU'},{action:'offer_peace',target:'AT'});const owners=JSON.stringify(Object.fromEntries(Object.entries(g.provinces).map(([id,p])=>[id,[p.owner,p.controller]])));
 s.aiTurn(35);assert.equal(s.nationWars('AT','RU'),false);assert.equal(JSON.stringify(Object.fromEntries(Object.entries(g.provinces).map(([id,p])=>[id,[p.owner,p.controller]]))),owners);assert.ok(g.log.some(x=>x.message==='Peace agreed between Austria and Russia.'));assert.equal(g.aiWarReviews['AT:RU'],undefined);assert.equal(s.aiPeaceCooling('AT','RU',55),true);assert.equal(s.aiPeaceCooling('AT','RU',56),false);
});
test('Human remains in command: AI makes offer but never accepts for human or locks out their legal redeclaration',()=>{
 let s=loadServer(),g=setup(s,{human:'RU'});observe(s,g,0);observe(s,g,35);assert.equal(s.aiOfferStalematePeace('AT','RU',35,send(s,'AT')),true);assert.equal(s.aiOfferStalematePeace('RU','AT',35,send(s,'RU')),false);
 s.aiTurn(35);assert.equal(s.nationWars('AT','RU'),true);assert.ok(g.peaceOffers.some(o=>o.to==='RU'&&o.from==='AT'));
 s.order(g.players.qa,{action:'accept_peace',target:'AT'});assert.equal(s.nationWars('AT','RU'),false);assert.equal(s.aiPeaceCooling('AT','RU',35),true);
 s.save();s=loadServer();g=s.get();assert.equal(s.aiPeaceCooling('AT','RU',35),true,'cooling survives save/restart');assert.equal(g.aiWarReviews['AT:RU'],undefined,'old war review cleared on peace before restart');
 s.order(g.players.qa,{action:'declare_war',target:'AT'});assert.equal(s.nationWars('AT','RU'),true);observe(s,g,36);assert.equal(g.aiWarReviews['AT:RU'].firstDay,36);
});
test('Autonomous aggression respects negotiated pair cooling but resumes normal rules after it expires',()=>{
 const s=loadServer();const g=setup(s,{human:'AT',wars:[['AT','PR']]});
 g.armies.PR_1.troops=100;g.armies.extra={...g.armies.PR_1,id:'extra'};g.armies.extra2={...g.armies.PR_1,id:'extra2'};
 g.treaties=s.nations.filter(n=>n!=='PR'&&n!=='AT').map(to=>({from:'PR',to,type:'non_aggression'}));
 g.elapsedDays=19;s.order(g.players.qa,{action:'offer_peace',target:'PR'});s.order({nation:'PR'},{action:'accept_peace',target:'AT'});
 g.elapsedDays=20;s.aiTurn(20);assert.equal(s.nationWars('AT','PR'),false,'AI cannot immediately restart a negotiated war');
 g.elapsedDays=40;s.aiTurn(40);assert.equal(s.aiPeaceCooling('PR','AT',40),false);assert.equal(s.nationWars('AT','PR'),true,'ordinary strategic declaration resumes after cooling');
});
test('Exact AI peace delta restores #194 production server Git blob for all prior historical proofs',()=>{const p=require('./ai-stalemate-compat.cjs').preAiStalemateServer(Buffer.from(source));assert.equal(crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+p.length+'\0'),p])).digest('hex'),'ac32c128e92815b4ff40b3136c1abf59a6d61f8e');});

test('Never use white-peace stall heuristic to split a linked allied or protectorate war, abandon claims, or interrupt surrender terms',()=>{const s=loadServer();const g=setup(s,{wars:[['AT','RU'],['FR','RU']]});observe(s,g,0);observe(s,g,70);
 g.alliances=[['AT','FR']];assert.equal(s.aiStalemateReady('AT','RU',70),false);assert.equal(s.aiStalemateReady('RU','AT',70),false);
 g.alliances=[];g.protectorates=[{subject:'AT',overlord:'FR'}];assert.equal(s.aiStalemateReady('AT','RU',70),false);g.protectorates=[];
 g.peaceOffers=[{from:'AT',to:'RU',reparations:{treasury:1}}];assert.equal(s.aiStalemateReady('AT','RU',70),false);g.peaceOffers=[];
 g.surrenderSettlements=[{winner:'AT',defeated:'RU',provinces:[]}];assert.equal(s.aiStalemateReady('AT','RU',70),false);g.surrenderSettlements=[];
 assert.equal(s.aiStalemateReady('AT','RU',70),true,'unlinked independent conflicts do not constitute allied obligation');});
