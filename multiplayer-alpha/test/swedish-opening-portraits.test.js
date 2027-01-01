'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
const dir=path.join(__dirname,'..'),html=fs.readFileSync(path.join(dir,'public/index.html'),'utf8'),server=fs.readFileSync(path.join(dir,'server.js'),'utf8'),hash=s=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
const {preSwedishRoster}=require('./swedish-roster-compat.cjs');
function create(tag){const e={tag,tagName:tag.toUpperCase(),children:[],dataset:{},style:{},open:false,events:{},append(...nodes){this.children.push(...nodes)},setAttribute(k,v){this[k]=v},hasAttribute(k){return Object.hasOwn(this,k)},addEventListener(k,fn){this.events[k]=fn},removeEventListener(k,fn){if(this.events[k]===fn)delete this.events[k]}};return e;}
const flat=e=>[e,...e.children.flatMap(flat)],c={document:{createElement:create},localHistoricalPortrait:()=>null,appendReviewedLeadership:()=>{}};
vm.createContext(c);vm.runInContext(html.split('\n').filter(l=>['function appendCharacterArtwork(','function appendOpeningLeadership(','const openingLeadership=','function appendCommanderPortrait(','const commanderPortraits=','function appendCommanderSources(','const commanderSources=','const commanderBiographies='].some(x=>l.startsWith(x))).join('\n'),c);
test('exact independent Swedish inversion restores verified Dutch cumulative runtime; no balance or role remap',()=>{
 const sha=s=>crypto.createHash('sha256').update(s).digest('hex'),{previous,preCumulativeSwedish}=require('./cumulative-swedish-compat.cjs'),relief=require('./iberian-continuous-relief-compat.cjs');
 const sansRelief=relief.preContinuousReliefServer(server);
 assert.equal(sha(preSwedishRoster(sansRelief,'server.js')),previous['server.js']);
 assert.equal(sha(preSwedishRoster(html,'public/index.html')),previous['public/index.html']);
 assert.equal(sha(preCumulativeSwedish('server.js',sansRelief)),previous['server.js']);
 assert.equal(sha(preCumulativeSwedish('public/index.html',html)),previous['public/index.html']);
 assert.match(server,/SW:\[\['ehrensvard','Carl August Ehrensvärd',1780,'naval',\.12\]/);
 assert.doesNotMatch(server,/\[["']ruler_sw["'],["']SW["']/);
});
test('source-linked Swedish cards load the right local WebP, including true closed-detail deferral',()=>{
 const host=create('section');c.appendOpeningLeadership(host,'SW');const panel=host.children[0],img=flat(panel).find(n=>n.tag==='img');
 assert.equal(panel.tagName,'DETAILS');assert.equal(img.dataset.characterId,'ruler_sw');assert.equal(img.src,undefined);assert.equal(img.loading,'lazy');assert.ok(flat(panel).some(n=>n.href==='https://collection.nationalmuseum.se/en/collection/item/19407/'));assert.ok(flat(panel).some(n=>n.href==='https://www.kungahuset.se/sveriges-monarki/monarkins-historia'));assert.ok(flat(panel).some(n=>/Married Sofia Magdalena.*not a marriage candidate/.test(n.textContent)));
 panel.events.toggle();assert.equal(img.src,undefined);panel.open=true;panel.events.toggle();assert.equal(img.src,'/assets/history/ruler_sw.webp');assert.equal(panel.events.toggle,undefined);
 const commander=create('article');c.appendCommanderPortrait(commander,'ehrensvard','Carl August Ehrensvärd');c.appendCommanderSources(commander,'ehrensvard');const pic=flat(commander).find(n=>n.tag==='img');assert.equal(pic.src,'/assets/history/ehrensvard.webp');assert.match(pic.alt,/Generated historical illustration.*likeness unverified/);assert.ok(flat(commander).some(n=>n.href?.includes('collection.nationalmuseum.se')));assert.ok(flat(commander).some(n=>n.href?.includes('commons.wikimedia.org')));assert.match(vm.runInContext('commanderBiographies.ehrensvard',c),/colonel.*1777.*campaign opening/);
 for(const id of ['ruler_sw','ehrensvard']){const src='/assets/history/'+id+'.webp',b=fs.readFileSync(path.join(dir,'public',src.slice(1)));assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<30000);assert.ok(server.includes("'"+src+"'"));}
});
