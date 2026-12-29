'use strict';
// Exact inverse for the post-191 AI commerce runtime only, preserving all old geometry
// and movement source hashes. Direct engine tests use the real current server.
const assert=require('node:assert/strict');
const patches=[
  [
    "// Public potential, not secret stock, infrastructure, troop strength or production.\n// Static map resources plus visible territorial control imply likely trading needs only.\nfunction aiPublicResourceMix(nation){\n const counts=Object.fromEntries(RESOURCES.map(k=>[k,0]));let total=0;\n for(const p of WORLD.regions){if(game.provinces[p.id]?.controller!==nation||!RESOURCES.includes(p.resource))continue;counts[p.resource]++;total++;}\n return {total,share:Object.fromEntries(RESOURCES.map(k=>[k,total?counts[k]/total:0]))};\n}\nfunction aiTradePactCount(nation,day){\n return (game.treaties||[]).filter(t=>t.type==='trade'&&[t.from,t.to].includes(nation)&&(t.endsDay==null||t.endsDay>day)).length;\n}\nfunction aiOfferComplementaryTreaty(nation,day,command){\n if(day<5||humanControlsNation(nation)||game.eliminated?.includes(nation)||aiTradePactCount(nation,day)>=2)return false;\n game.aiTradeTreatyDay??={};\n if(day-(game.aiTradeTreatyDay[nation]??-10)<10)return false;\n const pending=(game.treatyOffers||[]).filter(o=>o.type==='trade'&&[o.from,o.to].includes(nation));\n if(pending.length)return false;\n const mine=aiPublicResourceMix(nation);if(!mine.total)return false;\n const candidates=nations.filter(t=>t!==nation&&!humanControlsNation(t)&&!game.eliminated?.includes(t)&&!nationWars(nation,t)&&!allied(nation,t)&&reliability(t)>=55&&relation(nation,t)>=25&&!activeTradeTreaty(nation,t,day)).map(t=>{\n  const partner=aiPublicResourceMix(t);const difference=RESOURCES.reduce((v,k)=>v+Math.abs(mine.share[k]-partner.share[k]),0)/2;\n  return {t, difference,score:difference*60+relation(nation,t)+(reliability(t)-65)*.3,total:partner.total};\n }).filter(p=>p.total&&p.difference>=.5).sort((a,b)=>b.score-a.score||a.t.localeCompare(b.t));\n // No automatic agreement: normal recipient decision and treaty order remain authoritative.\n for(const p of candidates)if(command({action:'treaty_offer',target:p.t,type:'trade'})){game.aiTradeTreatyDay[nation]=day;dirty();return true;}\n return false;\n}\n",
    ""
  ],
  [
    " const available=RESOURCES.map(resource=>({resource,surplus:own[resource]-(resource==='food'?foodTarget:60)})).filter(o=>o.surplus>=20&&quotes[o.resource]?.buy>quotes[o.resource]?.sell&&quotes[o.resource]?.sell>=1);\n if(!available.length)return false;\n // Prefer an export the prospective recipient cannot readily produce from its\n // public territory mix. Actual need and affordability are decided only by it.\n const offers=partners.flatMap(target=>{const {share}=aiPublicResourceMix(target);return available.map(({resource,surplus})=>({target,resource,surplus,score:100*(1-share[resource])+relation(nation,target)*.2+Math.min(10,surplus/20)}));}).sort((a,b)=>b.score-a.score||b.surplus-a.surplus||a.target.localeCompare(b.target)||a.resource.localeCompare(b.resource));\n const {target,resource}=offers[0],amount=10,q=quotes[resource],price=Math.floor(amount*(q.buy+q.sell)/2);\n if(!command({action:'trade_offer',target,resource,amount,price}))return false;\n game.aiSurplusTradeDay[nation]=day;dirty();return true;",
    " const available=RESOURCES.map(resource=>({resource,surplus:own[resource]-(resource==='food'?foodTarget:60)})).filter(o=>o.surplus>=20).sort((a,b)=>b.surplus-a.surplus||a.resource.localeCompare(b.resource));\n if(!available.length)return false;\n const resource=available[0].resource,amount=10,q=quotes[resource];\n if(!q||q.buy<=q.sell||q.sell<1)return false;\n const price=Math.floor(amount*(q.buy+q.sell)/2);\n if(!command({action:'trade_offer',target:partners[0],resource,amount,price}))return false;\n game.aiSurplusTradeDay[nation]=day;dirty();return true;"
  ],
  [
    "const useful=!(offer.type==='trade'&&!humanControlsNation(t)&&aiTradePactCount(nation,day)>=2)&&!nationWars(nation,t)&&score>=({passage:35,trade:10,non_aggression:0}[offer.type]??100)",
    "const useful=!nationWars(nation,t)&&score>=({passage:35,trade:10,non_aggression:0}[offer.type]??100)"
  ],
  [
    " aiOfferComplementaryTreaty(nation,day,command);\n",
    ""
  ]
];
function preAiTradeServer(content){content=require('./ai-stalemate-compat.cjs').preAiStalemateServer(content);const buffer=Buffer.isBuffer(content);let text=content.toString();if(!text.includes('// Public potential, not secret stock, infrastructure, troop strength or production.'))return content;for(const [next,prior] of patches){assert.equal(text.split(next).length,2,'Exact AI commerce delta must occur once');text=text.replace(next,prior);}return buffer?Buffer.from(text):text;}
module.exports={preAiTradeServer};
