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
test('accepted territorial settlement preserves player agency and grants 42-day AI pair recovery',()=>fixture(`
 game.players.test.nation='PL';assert.ok(propose());const o=game.peaceOffers[0];order(game.players.test,{action:'accept_peace',target:'PR'});assert.equal(game.provinces[o.cede[0]].owner,'PR');assert.ok(!nationWars('PR','PL'));assert.ok(aiPeaceCooling('PR','PL',48));assert.equal(aiPeaceCooling('PR','PL',49),false);assert.ok(!aiPeaceCooling('PR','FR',7));
 order(game.players.test,{action:'declare_war',target:'PR'});assert.ok(nationWars('PR','PL'),'human choices unchanged');
`));
test('standard white peace retains 21-day AI recovery and no ownership transfer',()=>fixture(`
 game.provinces.kielce.controller='PL';game.provinces.krakow.controller='PL';order({nation:'PR'},{action:'offer_peace',target:'PL'});order({nation:'PL'},{action:'accept_peace',target:'PR'});assert.ok(aiPeaceCooling('PR','PL',27));assert.equal(aiPeaceCooling('PR','PL',28),false);assert.equal(game.provinces.kielce.owner,'PL');
`));
