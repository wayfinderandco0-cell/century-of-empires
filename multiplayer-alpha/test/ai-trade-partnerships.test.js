'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),Module=require('node:module');
const file=path.resolve(__dirname,'../server.js'),source=fs.readFileSync(file,'utf8');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-ai-commerce-')),saveFile=path.join(temp,'fixture.json');
const previous={SAVE_FILE:process.env.SAVE_FILE,AI_ENABLED:process.env.AI_ENABLED};process.env.SAVE_FILE=saveFile;process.env.AI_ENABLED='1';
test.after(()=>{fs.rmSync(temp,{recursive:true,force:true});for(const[k,v]of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
function loadServer(){
 const tail=source.indexOf('\nlet timer;');assert.ok(tail>0);
 const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));mod._compile(source.slice(0,tail)+`
module.exports={fresh,set:v=>{game=v;dirty()},get:()=>game,save,order,stock,marketView,aiTurn,aiOfferComplementaryTreaty,aiOfferSurplusTrade,aiReviewTradeOffers,aiPublicResourceMix,aiTradePactCount,nations,ensureStartingCommanders};
`,file);return mod.exports;
}
function setup(s){const g=s.fresh();g.players={qa:{nation:'GB'}};g.elapsedDays=5;g.treaties=[];g.treatyOffers=[];g.tradeOffers=[];g.wars=[];g.alliances=[];g.fleets={};g.marketStock={food:600,iron:600,timber:600};s.set(g);s.ensureStartingCommanders();
 for(const n of s.nations){Object.assign(s.stock(n),{food:200,iron:60,timber:60});g.treasury[n]=300;}
 Object.assign(s.stock('AT'),{food:300,iron:60,timber:0});Object.assign(s.stock('RU'),{food:0,iron:60,timber:300});
 return g;
}
function command(s,n,log=[]){return m=>{log.push(m);try{s.order({nation:n},m);return true}catch{return false}};}
function pair(a,b,t){return t.type==='trade'&&[t.from,t.to].includes(a)&&[t.from,t.to].includes(b);}
test('Complementary Austria–Russia commerce can start without a human or a pre-existing alliance; actual accept, paid export and persistent cooldown',()=>{
 let s=loadServer(),g=setup(s),offers=[];
 assert.equal(s.aiOfferComplementaryTreaty('AT',5,command(s,'AT',offers)),true);
 assert.deepEqual(offers,[{action:'treaty_offer',target:'RU',type:'trade'}]);
 assert.equal(g.treaties.length,0,'no automatic agreement');
 assert.equal(s.aiOfferComplementaryTreaty('AT',5,command(s,'AT')),false);
 s.order({nation:'RU'},{action:'treaty_accept',target:'AT',type:'trade'});assert.ok(g.treaties.some(t=>pair('AT','RU',t)));
 assert.equal(s.aiOfferSurplusTrade('AT',5,40,command(s,'AT')),true);
 const o=g.tradeOffers[0],quote=s.marketView().food;
 assert.deepEqual({to:o.to,resource:o.resource,amount:o.amount,price:o.price},{to:'RU',resource:'food',amount:10,price:Math.floor(10*(quote.buy+quote.sell)/2)});
 const start={seller:s.stock('AT').food,buyer:s.stock('RU').food,sellerGold:g.treasury.AT,buyerGold:g.treasury.RU};
 s.aiReviewTradeOffers('RU',40,s.stock('RU'),command(s,'RU'));
 assert.equal(s.stock('AT').food,start.seller-10);assert.equal(s.stock('RU').food,start.buyer+10);assert.equal(g.treasury.AT,start.sellerGold+o.price);assert.equal(g.treasury.RU,start.buyerGold-o.price);
 s.save();s=loadServer();g=s.get();assert.equal(g.aiTradeTreatyDay.AT,5);g.elapsedDays=14;g.treaties=[];assert.equal(s.aiOfferComplementaryTreaty('AT',14,command(s,'AT')),false);
});
test('Treaty initiation is bounded to fairly disposed complementary computer countries, never hostile, allied, human or disappeared partners',()=>{
 const s=loadServer();
 for(const mode of ['war','human','eliminated','allied','lowReliability','lowRelation','occupied','cap','pending','tooEarly']){
  const g=setup(s);if(mode==='war')g.wars=[['AT','RU']];if(mode==='human')g.players.r={nation:'RU'};if(mode==='eliminated')g.eliminated=['RU'];if(mode==='allied')g.alliances=[['AT','RU']];if(mode==='lowReliability')g.reliability={RU:20};if(mode==='lowRelation')g.relationChanges={'AT:RU':-15};
  if(mode==='occupied')for(const p of Object.values(g.provinces))if(p.controller==='RU')p.controller='PL';
  if(mode==='cap')g.treaties=[{type:'trade',from:'AT',to:'FR'},{type:'trade',from:'AT',to:'ES'}];
  if(mode==='pending')g.treatyOffers=[{type:'trade',from:'FR',to:'AT'}];
  assert.equal(s.aiOfferComplementaryTreaty('AT',mode==='tooEarly'?4:5,command(s,'AT')),false,mode);
 }
});
test('Export selection prefers likely need from public territory resource mix over raw surplus or highest relations, with private noninterference',()=>{
 const s=loadServer();let shape;
 for(const hidden of [false,true]){
  const g=setup(s);g.treaties=[{type:'trade',from:'AT',to:'FR'},{type:'trade',from:'AT',to:'RU'}];
  Object.assign(s.stock('AT'),{food:500,iron:60,timber:60});
  if(hidden){Object.assign(s.stock('RU'),{food:99999,iron:99999,timber:99999});g.treasury.RU=0;
   for(const p of Object.values(g.provinces))if(p.controller==='RU'){p.industry=3;p.morale=25;}}
  const commands=[];assert.equal(s.aiOfferSurplusTrade('AT',5,40,command(s,'AT',commands)),true);
  assert.equal(commands[0].target,'RU','public timber country rather than higher-relation food country');
  if(shape)assert.deepEqual(commands[0],shape);shape=commands[0];
  const original=s.stock('AT').food;
  s.aiReviewTradeOffers('RU',40,s.stock('RU'),command(s,'RU'));assert.equal(s.stock('AT').food,original-(hidden?0:10));
 }
});
test('Treaty offer itself does not inspect foreign secret stocks or cash, regardless of actual need',()=>{
 const s=loadServer();let shape;
 for(const hidden of [false,true]){const g=setup(s);if(hidden){Object.assign(s.stock('RU'),{food:99999,timber:0,iron:0});g.treasury.RU=0;for(const p of Object.values(g.provinces))if(p.controller==='RU')p.industry=3;}
 const offers=[];assert.equal(s.aiOfferComplementaryTreaty('AT',5,command(s,'AT',offers)),true);if(shape)assert.deepEqual(offers,shape);shape=offers;}
});
test('Actual daily AI turn initiates and independently accepts a complementary treaty, then uses bilateral trade',()=>{
 const s=loadServer(),g=setup(s);
 s.aiTurn(5);assert.ok(g.treaties.some(t=>pair('AT','RU',t)),'daily turn creates normal agreement');
 assert.ok(g.tradeOffers.some(o=>o.from==='RU'&&o.to==='AT'&&o.resource==='timber'),'real seller chooses public resource need');
 const o=g.tradeOffers.find(o=>o.from==='RU'&&o.to==='AT'&&o.resource==='timber');assert.equal(o.amount,10);
 // Same normal daily order path; recipient reviews before buying remaining material.
 g.elapsedDays=6;s.aiTurn(6);
 assert.ok(!g.tradeOffers.some(t=>t.id===o.id),'recipient reviews real queued offer');
 assert.ok(g.log.some(e=>e.message==='Russia traded 10 timber with Austria.'),'actual paid bilateral trade completed');
});
test('AI-only treaty cap does not decline an otherwise valid human offer; an additional AI-origin offer is independently rejected',()=>{
 const s=loadServer(),g=setup(s);g.players={qa:{nation:'GB'},f:{nation:'FR'}};
 g.treaties=[{type:'trade',from:'AT',to:'ES'},{type:'trade',from:'AT',to:'PL'}];
 g.treatyOffers=[{type:'trade',from:'RU',to:'AT'},{type:'trade',from:'FR',to:'AT'}];
 s.aiTurn(5);assert.ok(!g.treaties.some(t=>pair('AT','RU',t)));assert.ok(g.treaties.some(t=>pair('AT','FR',t)));assert.equal(s.aiTradePactCount('AT',5),3);
});

test('Exact new AI runtime delta reverses to #191 production server Git blob without disturbing prior proof chain',()=>{const crypto=require('node:crypto'),prior=require('./ai-trade-compat.cjs').preAiTradeServer(Buffer.from(source));assert.equal(crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+prior.length+'\0'),prior])).digest('hex'),'70def00668d81a40254e5c33b9f67197f791c135');});
