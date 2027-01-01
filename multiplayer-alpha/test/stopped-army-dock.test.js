'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.resolve(__dirname,'../public/index.html'),'utf8');
class Element{
 constructor(tag='button',text=''){this.tagName=tag.toUpperCase();this.textContent=text;this.dataset={};this.attributes={};this.children=[];this.parent=null;this.disabled=false;}
 append(x){if(x.parent)x.remove();this.children.push(x);x.parent=this;}
 before(x){if(x.parent)x.remove();const p=this.parent,i=p.children.indexOf(this);p.children.splice(i,0,x);x.parent=p;}
 remove(){if(this.parent){const p=this.parent;p.children.splice(p.children.indexOf(this),1);this.parent=null;}}
 get firstElementChild(){return this.children[0];}
 setAttribute(k,v){this.attributes[k]=v;}
 hasAttribute(k){return k.startsWith('data-')?Object.hasOwn(this.dataset,k.slice(5).replace(/-([a-z])/g,(_,x)=>x.toUpperCase())):Object.hasOwn(this.attributes,k);}
 removeAttribute(k){if(k.startsWith('data-'))delete this.dataset[k.slice(5).replace(/-([a-z])/g,(_,x)=>x.toUpperCase())];else delete this.attributes[k];}
}
function fixture(paused=true){const deck=new Element('div'),header=new Element('div'),host=new Element('div'),toolbar=new Element('div');deck.append(header);deck.append(host);host.append(toolbar);toolbar.append(new Element('button','Unit details'));toolbar.append(new Element('button','Dismiss'));
 const add=(text,role)=>{const b=new Element('button',text);b.dataset.mapAction='1';if(role)b.dataset[role]='1';host.append(b);return b;};
 const halt=add('Go to Oxford','stopLandForOrders'),pause=add(paused?'Resume march':'Stop here','movementPause');add('Recall army · London','movementRecall');add('Forced March · 10s next leg');add('Move / Attack','mapSelectionOnly');add('Add Target','addActiveTarget');
 let controllers={london:'GB',oxford:'GB'},field=false;
 const u={id:'army',nation:'GB',status:'marching',route:['oxford','norwich'],location:'london',departAt:1000,arriveAt:2000,...(paused?{pausedAt:1600}:{}),morale:80};
 const c={document:{createElement:t=>new Element(t)},$:id=>id==='commandDeck'?deck:host,state:{nations:{GB:'Great Britain'},serverTime:1600},provinceArmyMembers:()=>[{troops:12,morale:80,unitLevel:1}],NAVAL_TIERS:{},landPermission:(_,nation,owner)=>({friendly:!!owner&&owner===nation}),group:id=>({controller:controllers[id]}),find:id=>({name:id[0].toUpperCase()+id.slice(1)}),ownRoadEngagement:()=>field};
 vm.createContext(c);vm.runInContext(html.slice(html.indexOf('function landStopJunction('),html.indexOf('function applyMapCommand(){')),c);
 c.arrangeMapCommandDock(host,toolbar,u,false,false);
 return {u,c,halt,pause,controllers,setField:v=>field=v,quick:()=>[...host.children,...toolbar.children].filter(e=>e.dataset.unitQuick).map(e=>e.dataset.unitQuick).sort()};
}
test('moving dock prioritizes Stop here, never town travel; paused dock offers resume, new target, optional town and More',()=>{const paused=fixture(),moving=fixture(false);assert.deepEqual(paused.quick(),['junction','more','move','resume']);assert.deepEqual(moving.quick(),['more','move','pace','stop']);assert.equal(paused.halt.attributes['aria-label'],'Go to Oxford');assert.equal(paused.pause.attributes['aria-label'],'Resume march');assert.equal(moving.pause.attributes['aria-label'],'Stop here');assert.equal(moving.halt.hasAttribute('data-map-action'),false);assert.equal(moving.pause.dataset.unitQuick,'stop');assert.equal(paused.halt.dataset.unitQuick,'junction');});
test('stop plan chooses nearest safe real junction, accurately labels paused road and blocks field battles',()=>{const f=fixture();assert.equal(f.c.landStopJunction(f.u).to,'oxford');assert.equal(f.c.landPausedLabel(f.u),'Paused on road · London → Oxford');f.u.pausedAt=1300;assert.equal(f.c.landStopJunction(f.u).to,'london');f.u.pausedAt=1000;assert.equal(f.c.landStopJunction(f.u).here,true);assert.equal(f.c.landPausedLabel(f.u),'Paused at London');f.u.pausedAt=1800;f.controllers.oxford='FR';assert.equal(f.c.landStopJunction(f.u).to,'london');f.controllers.london='FR';assert.equal(f.c.landStopJunction(f.u),null);f.controllers.london='GB';f.setField(true);assert.equal(f.c.landStopJunction(f.u),null);});
