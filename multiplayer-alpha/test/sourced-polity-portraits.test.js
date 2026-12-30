'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
const createElement=tag=>({tag,children:[],dataset:{},style:{},append(...nodes){this.children.push(...nodes)},setAttribute(k,v){this[k]=v}});
const flatten=e=>[e,...e.children.flatMap(flatten)];
const c={document:{createElement},localHistoricalPortrait:()=>null,appendReviewedLeadership:()=>{}};vm.createContext(c);
vm.runInContext(html.split('\n').filter(l=>l.startsWith('function appendCharacterArtwork(')||l.startsWith('function appendOpeningLeadership(')||l.startsWith('const openingLeadership=')).join('\n'),c);
test('six source-inspired illustrations have distinct local assets, provenance and lazy loading',()=>{
 for(const [id,name] of [['ruler_dk','Christian VII'],['dk_wilhelm_von_huth','Heinrich Wilhelm von Huth'],['ruler_sa','Victor Amadeus III'],['ruler_mt','Emmanuel de Rohan-Polduc'],['sa_victor_emmanuel','Victor Emmanuel, Duke of Aosta'],['sa_carlo_felice','Carlo Felice, Duke of Genevois']]){const parent=createElement('section');c.appendCharacterArtwork(parent,id,name,null);const img=flatten(parent).find(n=>n.tag==='img');assert.equal(img.src,'/assets/history/'+id+'.webp');assert.equal(img.loading,'lazy');assert.match(img.alt,/Generated historical illustration/);assert.ok(flatten(parent).some(n=>n.href?.startsWith('https://commons.wikimedia.org/wiki/File:')));const bytes=fs.readFileSync(path.join(__dirname,'../public',img.src.slice(1)));assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');assert.ok(bytes.length<30000);assert.ok(server.includes("'"+img.src+"'"));}
});
test('minor country reference cards show actual institutions with reputable sources and no borrowed portraits',()=>{
 for(const [tag,desc] of [['MA',/Sultan/],['MT',/Grand Master/],['CH',/Diet/],['RG',/Rector/],['SA',/Sardinia/],['DK',/Denmark/]]){const parent=createElement('section');c.appendOpeningLeadership(parent,tag);const nodes=flatten(parent);assert.ok(nodes.some(n=>desc.test(n.textContent)));assert.ok(nodes.some(n=>n.textContent==='Historical source'&&n.href.startsWith('https://')));if(['DK','MT','SA'].includes(tag))assert.ok(nodes.some(n=>n.src==='/assets/history/ruler_'+tag.toLowerCase()+'.webp'));else assert.ok(nodes.every(n=>!n.src));}
});

test('own government card and map star stay separate; no new startup or map artwork call',()=>{assert.match(html,/button\(panel,'Back to commanders',[\s\S]{0,140}appendOpeningLeadership\(panel,state\.player\.nation\)/);const map=html.split('\n').find(l=>l.startsWith('function appendMapCommanderArtwork('));assert.ok(map.includes("t.textContent='★'"));assert.ok(!map.includes('appendCharacterArtwork'));assert.equal(html.split('/assets/history/').length,2);});
