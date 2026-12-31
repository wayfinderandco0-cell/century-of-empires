'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
const dir=path.join(__dirname,'..'),html=fs.readFileSync(path.join(dir,'public/index.html'),'utf8'),server=fs.readFileSync(path.join(dir,'server.js'),'utf8'),hash=s=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
const {prePortugueseRoster}=require('./portuguese-roster-compat.cjs');
function create(tag){const e={tag,tagName:tag.toUpperCase(),children:[],dataset:{},style:{},open:false,events:{},append(...nodes){this.children.push(...nodes)},setAttribute(k,v){this[k]=v},hasAttribute(k){return Object.hasOwn(this,k)},addEventListener(k,fn){this.events[k]=fn},removeEventListener(k,fn){if(this.events[k]===fn)delete this.events[k]}};return e;}
const flat=e=>[e,...e.children.flatMap(flat)],c={document:{createElement:create},localHistoricalPortrait:()=>null,appendReviewedLeadership:()=>{}};
vm.createContext(c);vm.runInContext(html.split('\n').filter(l=>['function appendCharacterArtwork(','function appendOpeningLeadership(','const openingLeadership=','function appendCommanderPortrait(','const commanderPortraits=','function appendCommanderSources(','const commanderSources=','const commanderBiographies='].some(x=>l.startsWith(x))).join('\n'),c);
test('exact #254 source inversion removes presentation only; no balance or role remap',()=>{
 const previousServer=require('./britain-relief-gap-compat.cjs').preBritainReliefServer(server);
 assert.equal(hash(prePortugueseRoster(previousServer,'server.js')),'bf74ff30995b3745b532c85cc8caae539d2ec7ca');
 assert.equal(hash(prePortugueseRoster(html,'public/index.html')),'4c91acad9f51dd1cfc93533b67a14795aa2c7411');
 assert.match(server,/PT:\[\['forbes','John Forbes of Skellater',1780,'infantry',\.10\]/);
 assert.doesNotMatch(server,/\[["']ruler_pt["'],["']PT["']/);
});
test('source-linked Portuguese cards load the right local WebP, including true closed-detail deferral',()=>{
 const host=create('section');c.appendOpeningLeadership(host,'PT');const panel=host.children[0],img=flat(panel).find(n=>n.tag==='img');
 assert.equal(panel.tagName,'DETAILS');assert.equal(img.dataset.characterId,'ruler_pt');assert.equal(img.src,undefined);assert.equal(img.loading,'lazy');assert.ok(flat(panel).some(n=>n.href==='https://id.rijksmuseum.nl/20042117'));assert.ok(flat(panel).some(n=>n.href==='https://www.parquesdesintra.pt/media/itkahu2d/queluz_eng.pdf#page=1'));assert.ok(flat(panel).some(n=>/Married Pedro III.*not a marriage candidate/.test(n.textContent)));
 panel.events.toggle();assert.equal(img.src,undefined);panel.open=true;panel.events.toggle();assert.equal(img.src,'/assets/history/ruler_pt.webp');assert.equal(panel.events.toggle,undefined);
 const commander=create('article');c.appendCommanderPortrait(commander,'forbes','John Forbes of Skellater');c.appendCommanderSources(commander,'forbes');const pic=flat(commander).find(n=>n.tag==='img');assert.equal(pic.src,'/assets/history/forbes.webp');assert.match(pic.alt,/Generated historical illustration.*likeness unverified/);assert.ok(flat(commander).some(n=>n.href?.includes('ahm-exercito.defesa.gov.pt')));assert.ok(flat(commander).some(n=>n.href?.includes('commons.wikimedia.org')));assert.match(vm.runInContext('commanderBiographies.forbes',c),/1778.*brigadier commanding the Almeida Cavalry Regiment.*1801.*gameplay design/);
 for(const id of ['ruler_pt','forbes']){const src='/assets/history/'+id+'.webp',b=fs.readFileSync(path.join(dir,'public',src.slice(1)));assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<30000);assert.ok(server.includes("'"+src+"'"));}
});
