'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
const dir=path.join(__dirname,'..'),html=fs.readFileSync(path.join(dir,'public/index.html'),'utf8'),server=fs.readFileSync(path.join(dir,'server.js'),'utf8'),hash=s=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
const {preDutchRoster}=require('./dutch-roster-compat.cjs');
function create(tag){const e={tag,tagName:tag.toUpperCase(),children:[],dataset:{},style:{},open:false,events:{},append(...nodes){this.children.push(...nodes)},setAttribute(k,v){this[k]=v},hasAttribute(k){return Object.hasOwn(this,k)},addEventListener(k,fn){this.events[k]=fn},removeEventListener(k,fn){if(this.events[k]===fn)delete this.events[k]}};return e;}
const flat=e=>[e,...e.children.flatMap(flat)],c={document:{createElement:create},localHistoricalPortrait:()=>null,appendReviewedLeadership:()=>{}};
vm.createContext(c);vm.runInContext(html.split('\n').filter(l=>['function appendCharacterArtwork(','function appendOpeningLeadership(','const openingLeadership=','function appendCommanderPortrait(','const commanderPortraits=','function appendCommanderSources(','const commanderSources=','const commanderBiographies='].some(x=>l.startsWith(x))).join('\n'),c);
test('exact #250 source inversion removes presentation only; no balance or role remap',()=>{
 assert.equal(hash(preDutchRoster(server,'server.js')),'1033ecc97d014dd762b93bc7d1f3bf741a957874');
 assert.equal(hash(preDutchRoster(html,'public/index.html')),'eb4526e1f68081af1a665877c180aa4f8cf551d4');
 assert.match(server,/NL:\[\['zoutman','Johan Zoutman',1780,'naval',\.12\]/);
 assert.doesNotMatch(server,/\[["']ruler_nl["'],["']NL["']/);
});
test('source-linked Dutch cards load the right local WebP, including true closed-detail deferral',()=>{
 const host=create('section');c.appendOpeningLeadership(host,'NL');const panel=host.children[0],img=flat(panel).find(n=>n.tag==='img');
 assert.equal(panel.tagName,'DETAILS');assert.equal(img.dataset.characterId,'ruler_nl');assert.equal(img.src,undefined);assert.equal(img.loading,'lazy');assert.ok(flat(panel).some(n=>n.href==='https://id.rijksmuseum.nl/20027285'));assert.ok(flat(panel).some(n=>n.href==='https://www.royal-house.nl/topics/history/stadholders/prince-william-v-1748-1806'));assert.ok(flat(panel).some(n=>/not a royal crown.*not a marriage candidate/.test(n.textContent)));
 panel.events.toggle();assert.equal(img.src,undefined);panel.open=true;panel.events.toggle();assert.equal(img.src,'/assets/history/ruler_nl.webp');assert.equal(panel.events.toggle,undefined);
 const commander=create('article');c.appendCommanderPortrait(commander,'zoutman','Johan Zoutman');c.appendCommanderSources(commander,'zoutman');const pic=flat(commander).find(n=>n.tag==='img');assert.equal(pic.src,'/assets/history/zoutman.webp');assert.match(pic.alt,/Generated historical illustration.*likeness unverified/);assert.ok(flat(commander).some(n=>n.href?.includes('nationaalarchief.nl')));assert.ok(flat(commander).some(n=>n.href?.includes('rijksmuseum.nl')));assert.match(vm.runInContext('commanderBiographies.zoutman',c),/rear-admiral.*1781, not yet in January 1780/);
 for(const id of ['ruler_nl','zoutman']){const src='/assets/history/'+id+'.webp',b=fs.readFileSync(path.join(dir,'public',src.slice(1)));assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<30000);assert.ok(server.includes("'"+src+"'"));}
});
