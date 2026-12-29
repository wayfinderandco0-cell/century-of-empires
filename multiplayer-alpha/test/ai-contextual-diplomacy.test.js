'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),Module=require('node:module');
const file=path.resolve(__dirname,'../server.js'),source=fs.readFileSync(file,'utf8');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-p5-')),saveFile=path.join(temp,'fixture.json');
const priorSave=process.env.SAVE_FILE,priorAi=process.env.AI_ENABLED;
process.env.SAVE_FILE=saveFile;process.env.AI_ENABLED='1';
test.after(()=>{fs.rmSync(temp,{recursive:true,force:true});if(priorSave===undefined)delete process.env.SAVE_FILE;else process.env.SAVE_FILE=priorSave;if(priorAi===undefined)delete process.env.AI_ENABLED;else process.env.AI_ENABLED=priorAi;});
// Load the real server module without opening a listener or executing its normal boot/timer.
// All policy, contact visibility, trade validation, state and save functions are production code.
function loadServer(){
 const tail=source.indexOf('\nlet timer;');assert.ok(tail>0,'server boot boundary changed');
 const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));
 mod._compile(source.slice(0,tail)+`
module.exports={fresh,get:()=>game,set:v=>{game=v;dirty();},save,historicalEvents,armedNeutralityPressure,aiOfferSurplusTrade,aiReviewTradeOffers,order,stock,marketView,relation,nations,aiTurn,ensureStartingCommanders,PORTS,observedFleetContact,navalContactContext,blockadedPorts};
`,file);
 return mod.exports;
}
const DAY=182,expiry=366;
let serial=0;
function setupHistory(s,{observer=true,blockade=true,trade=true,partnerWar=true,allied=false,strong=false,humanRussia=false,otherBlockader=false}={}){
 const g=s.fresh();g.elapsedDays=DAY;g.players={p:{nation:humanRussia?'RU':'PR'}};g.fleets={};g.wars=partnerWar?[['GB','FR']]:[];g.treaties=trade?[{from:'RU',to:'FR',type:'trade'},{from:'RU',to:'FR',type:'passage'}]:[];
 if(allied)g.alliances=[['RU','GB']];if(strong)g.relationChanges={'RU:GB':50};
 const port=[...s.PORTS].find(id=>g.provinces[id]?.controller==='FR');assert.ok(port);
 const ship=(id,nation)=>({id,nation,shipType:'frigate',hp:100,location:port,route:[],arriveAt:0});
 if(observer)g.fleets.observer=ship('observer','RU');
 if(blockade)g.fleets.blockader=ship('blockader','GB');
 if(otherBlockader){g.fleets.blockader=ship('blockader','ES');g.wars.push(['ES','FR']);}
 s.set(g);return {g,port};
}
function historicNews(g){return g.log.filter(e=>e.historical&&e.message.startsWith('Russian neutrality'));}
test('Armed Neutrality is a real observed neutral-commerce pressure event, unilateral and idempotent across save/restart',()=>{
 let s=loadServer();const {g,port}=setupHistory(s);
 assert.ok(s.blockadedPorts().includes(port));assert.ok(s.observedFleetContact(g.fleets.blockader,s.navalContactContext('RU')));
 const wars=JSON.stringify(g.wars),treaties=JSON.stringify(g.treaties),alliances=JSON.stringify(g.alliances||[]);
 const initial=s.relation('RU','GB'),other=s.relation('GB','RU');
 s.historicalEvents(DAY-1);assert.deepEqual(g.historicalEventsSeen,[]);
 s.historicalEvents(DAY);s.historicalEvents(DAY);s.historicalEvents(DAY+1);
 assert.equal(s.relation('RU','GB'),initial-6);assert.equal(s.relation('GB','RU'),other);
 assert.equal(historicNews(g).length,1);assert.deepEqual(g.historicalEventsSeen,['armed-neutrality']);
 // The public historical headline must never disclose the contact's identity, port, route or cargo.
 const news=historicNews(g)[0];assert.deepEqual(Object.keys(news).sort(),['art','at','campaignDay','historical','message']);assert.equal(news.message,'Russian neutrality concerns over disruption to neutral trade.');assert.ok(!JSON.stringify(news).includes(port));
 assert.equal(JSON.stringify(g.wars),wars);assert.equal(JSON.stringify(g.treaties),treaties);assert.equal(JSON.stringify(g.alliances||[]),alliances);
 s.save();s=loadServer();s.historicalEvents(DAY+2);assert.equal(s.relation('RU','GB'),initial-6);assert.equal(historicNews(s.get()).length,1);
});
test('No automatic historic grievance: peaceful, no commerce, hidden or misattributed blockade, allied, friendly or human Russia',()=>{
 const s=loadServer();
 for(const opts of [{blockade:false},{trade:false},{observer:false},{otherBlockader:true},{partnerWar:false},{allied:true},{strong:true},{humanRussia:true}]){
  const {g,port}=setupHistory(s,opts);const initial=s.relation('RU','GB');const other=s.relation('GB','RU');
  if(opts.observer===false){assert.ok(s.blockadedPorts().includes(port));assert.equal(s.observedFleetContact(g.fleets.blockader,s.navalContactContext('RU')),null);}
  s.historicalEvents(DAY);assert.equal(g.historicalEventsSeen.length,0,JSON.stringify(opts));assert.equal(s.relation('RU','GB'),initial,JSON.stringify(opts));assert.equal(s.relation('GB','RU'),other);
  s.historicalEvents(expiry);assert.deepEqual(g.historicalEventsSeen,['armed-neutrality']);assert.equal(historicNews(g).length,0);assert.equal(s.relation('RU','GB'),initial);s.historicalEvents(expiry+1);assert.equal(historicNews(g).length,0);
 }
});
test('Legacy seen and eliminated states stay terminal; other dated hooks retain existing policy',()=>{
 const s=loadServer();let {g}=setupHistory(s);g.historicalEventsSeen=['armed-neutrality'];s.historicalEvents(DAY);assert.equal(s.relation('RU','GB'),0);assert.equal(historicNews(g).length,0);
 ({g}=setupHistory(s));g.eliminated=['RU'];s.historicalEvents(DAY);assert.deepEqual(g.historicalEventsSeen,['armed-neutrality']);assert.equal(historicNews(g).length,0);
 ({g}=setupHistory(s,{blockade:false}));const initial=s.relation('FR','AT');const d=(Date.UTC(1789,6,14)-Date.UTC(1780,0,1))/86400000;s.historicalEvents(d);assert.ok(g.historicalEventsSeen.includes('french-revolution'));assert.equal(s.relation('FR','AT'),initial-20);
});
function setupTrade(s,{buyerFood=0,buyerCash=100,sellerFood=100,humanTarget=false,war=false,treaty=true,alliance=false,eliminated=false,expiryDay=null}={}){
 const g=s.fresh();g.elapsedDays=5;g.players={p:{nation:humanTarget?'PT':'PR'}};g.treaties=treaty?[{from:'GB',to:'PT',type:'trade',...(expiryDay===null?{}:{endsDay:expiryDay})}]:[];g.wars=war?[['GB','PT']]:[];if(alliance)g.alliances=[['GB','PT']];if(eliminated)g.eliminated=['PT'];
 s.set(g);Object.assign(s.stock('GB'),{food:sellerFood,iron:60,timber:60});Object.assign(s.stock('PT'),{food:buyerFood,iron:60,timber:60});g.treasury.GB=100;g.treasury.PT=buyerCash;
 return g;
}
function command(s,n,log=[]){return msg=>{log.push(msg);try{s.order({nation:n},msg);return true;}catch(e){return false;}};}
test('Two AI nations make and accept a real resource offer with exact stock and treasury conservation; cooldown survives restart',()=>{
 let s=loadServer();const g=setupTrade(s);const outgoing=[],incoming=[];
 const initial={seller:s.stock('GB').food,buyer:s.stock('PT').food,sellerCash:g.treasury.GB,buyerCash:g.treasury.PT};
 const quote=s.marketView().food;
 assert.equal(s.aiOfferSurplusTrade('GB',5,40,command(s,'GB',outgoing)),true);assert.equal(outgoing[0].target,'PT');
 const offer=g.tradeOffers[0];assert.equal(offer.amount,10);assert.equal(offer.price,Math.floor(10*(quote.buy+quote.sell)/2));assert.equal(offer.resource,'food');
 assert.equal(s.aiOfferSurplusTrade('GB',5,40,command(s,'GB')),false);
 s.aiReviewTradeOffers('PT',40,s.stock('PT'),command(s,'PT',incoming));assert.equal(incoming[0].action,'trade_accept');assert.equal(g.tradeOffers.length,0);
 assert.equal(s.stock('GB').food,initial.seller-10);assert.equal(s.stock('PT').food,initial.buyer+10);
 assert.equal(g.treasury.GB,initial.sellerCash+offer.price);assert.equal(g.treasury.PT,initial.buyerCash-offer.price);
 assert.equal(s.aiOfferSurplusTrade('GB',14,40,command(s,'GB')),false);
 s.save();s=loadServer();assert.equal(s.get().aiSurplusTradeDay.GB,5);assert.equal(s.aiOfferSurplusTrade('GB',14,40,command(s,'GB')),false);
 s.get().elapsedDays=15;assert.equal(s.aiOfferSurplusTrade('GB',15,40,command(s,'GB')),true);
});
test('Offer generation does not inspect buyer hidden stock or cash; independent recipient need/cash rejects transaction',()=>{
 const s=loadServer();let offerShape;
 for(const opts of [{buyerFood:80},{buyerCash:10}]){
  const g=setupTrade(s,opts),outgoing=[],incoming=[];assert.equal(s.aiOfferSurplusTrade('GB',5,40,command(s,'GB',outgoing)),true);
  if(offerShape)assert.deepEqual(outgoing[0],offerShape);offerShape=outgoing[0];const seller=s.stock('GB').food,buyer=s.stock('PT').food;
  s.aiReviewTradeOffers('PT',40,s.stock('PT'),command(s,'PT',incoming));
  assert.equal(incoming[0].action,'trade_reject');assert.equal(g.tradeOffers.length,0);assert.equal(s.stock('GB').food,seller);assert.equal(s.stock('PT').food,buyer);
 }
});
test('Friendly partners and surplus required; no duplicate offers, no human target, hostile, eliminated, expired or no treaty',()=>{
 const s=loadServer();
 for(const opts of [{humanTarget:true},{war:true},{treaty:false},{sellerFood:59},{eliminated:true},{expiryDay:5}]){
  const g=setupTrade(s,opts);assert.equal(s.aiOfferSurplusTrade('GB',5,40,command(s,'GB')),false,JSON.stringify(opts));assert.equal(g.tradeOffers?.length??0,0);
 }
 const g=setupTrade(s,{treaty:false,alliance:true});assert.equal(s.aiOfferSurplusTrade('GB',5,40,command(s,'GB')),true);assert.equal(g.tradeOffers[0].to,'PT');
 g.elapsedDays=11;assert.throws(()=>s.order({nation:'PT'},{action:'trade_accept',offer:g.tradeOffers[0].id}),/expired/);
});
test('Real AI daily turn accepts bilateral food first and buys only remaining shortfall; rejected or absent offers fall back to market',()=>{
 const s=loadServer();
 for(const mode of ['accepted','rejected','none']){
  const g=setupTrade(s);g.fleets={};g.commanders={};s.ensureStartingCommanders();
  // Keep unrelated nations provisioned so the market-food delta belongs to Portugal.
  for(const n of s.nations){
   Object.assign(s.stock(n),{food:n==='PT'?0:100,iron:100,timber:100});
   g.treasury[n]=n==='PT'?100:300;
  }
  // Keep only food eligible for GB's surplus offer: this fixture isolates the buyer's
  // food-before-market behavior, not the seller's public-production preference.
  Object.assign(s.stock('GB'),{iron:60,timber:60});
  g.marketStock={food:600,iron:600,timber:600};
  if(mode==='accepted')assert.equal(s.aiOfferSurplusTrade('GB',5,40,command(s,'GB')),true);
  if(mode==='rejected')s.order({nation:'GB'},{action:'trade_offer',target:'PT',resource:'food',amount:10,price:30});
  g.aiSurplusTradeDay=Object.fromEntries(s.nations.map(n=>[n,5])); // Isolate the existing offer: no unrelated fresh surplus proposal obscures this comparison.
  g.elapsedDays=7;g.log=[];s.aiTurn(7);
  const trades=g.log.filter(e=>e.message.includes('traded 10 food with Portugal'));
  const buys=g.log.filter(e=>/Portugal bought (10|20) food/.test(e.message));
  assert.equal(trades.length,mode==='accepted'?1:0,mode+': actual trade events '+JSON.stringify(g.log));
  assert.equal(buys.length,1,mode+': actual market events '+JSON.stringify(g.log));
  assert.match(buys[0].message,mode==='accepted'?/bought 10 food/:/bought 20 food/);
  if(mode==='accepted')assert.ok(g.log.indexOf(trades[0])>g.log.indexOf(buys[0]),'newest-first journal shows bilateral transaction preceded market fill');
  assert.equal(g.tradeOffers?.length??0,0);
  assert.equal(g.marketStock.food,mode==='accepted'?590:580);
  assert.equal(s.stock('PT').food,20);
 }
});
test('Current AI loop invokes buyer and seller policies, and historical hook belongs to daily economy',()=>{
 assert.match(source,/aiReviewTradeOffers\(nation,foodTarget,reserves,command\);/);
 assert.match(source,/aiDevelop\(nation,day,own,knownArmies,atWar,command\);\s*aiOfferSurplusTrade\(nation,day,foodTarget,command\);/);
 assert.match(source,/historicalEvents\(day\);if\(day%10===0/);
});
