'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
test('close formation slots use full-size non-overlapping touch rectangles and keep clear of nearest town axis',()=>{
 const from=html.indexOf('function broadArmyStackView('),to=html.indexOf('function syncArmySlots(',from);
 assert.ok(from>=0&&to>from);const context={cam:{w:650},world:{regions:[{id:'a',x:0,y:0},{id:'b',x:20,y:1}]}};
 vm.createContext(context);vm.runInContext(html.slice(from,to),context);assert.equal(context.broadArmyStackView(),true);context.cam.w=100;assert.equal(context.broadArmyStackView(),false);
 const at={id:'a',x:0,y:0};const slots=Array.from({length:3},(_,i)=>context.detailedArmySlot(at,i,3));assert.ok(slots.every(s=>s.dx===0),'nearby east/west town should lead to vertical stack');
 for(const count of [2,3,4,6,9,12]){const list=Array.from({length:count},(_,i)=>context.detailedArmySlot(at,i,count));for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const a=list[i],b=list[j];assert.ok(Math.abs(a.dx-b.dx)>=48||Math.abs(a.dy-b.dy)>=52,'overlapping touch slots '+count+' '+i+' '+j);}}
});
test('overview stack is display-only, with visible member list and real formation selection affordance',()=>{
 assert.ok(html.includes('collapseOwnSiteStacks(displayArmies,state.player?.nation'));assert.ok(html.includes('data-army-stack-choices'));
 assert.ok(html.includes("'data-overview-stack':'true'"));assert.ok(html.includes("btn.dataset.localFormation=b.id"));
 assert.ok(html.includes("armySelected=b.id;destination=null;render()"));assert.ok(html.includes("el('circle',{'data-commander-hit':'true'"));
});

test('site stack cycles true logical army representatives; selected member counts and foreign markers stay independent',()=>{
 const from=html.indexOf('function collapseOwnSiteStacks('),to=html.indexOf('function detailedArmySlot(',from);const api=vm.runInNewContext(html.slice(from,to)+';({collapseOwnSiteStacks,nextSiteStackChoice})');
 const army=(id,members,nation='PR',location='halle')=>({id,nation,location,status:'stationed',troops:members.length*10,memberIds:members});
 const input=[army('a',['a','a1']),army('b',['b']),army('enemy',['enemy'],'AT'),army('c',['c'],'PR','berlin')];let view=api.collapseOwnSiteStacks(input,'PR','a1',new Map());
 let stack=view.find(a=>a.location==='halle'&&a.nation==='PR');assert.equal(stack.id,'a');assert.equal(stack.troops,20);assert.deepEqual(JSON.parse(JSON.stringify(stack.stackChoices)),['a','b']);assert.equal(view.length,3);assert.equal(api.nextSiteStackChoice(stack.stackChoices,'a'),'b');assert.equal(api.nextSiteStackChoice(stack.stackChoices,'b'),'a');
 view=api.collapseOwnSiteStacks(input,'PR',null,new Map([['halle','b']]));stack=view.find(a=>a.location==='halle'&&a.nation==='PR');assert.equal(stack.id,'b');assert.equal(stack.troops,10);assert.equal(input.length,4);assert.equal(input[0].troops,20);
});
