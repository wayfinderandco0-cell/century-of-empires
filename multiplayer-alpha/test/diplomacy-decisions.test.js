const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const source=html.slice(html.indexOf('function diplomacyRelationship('),html.indexOf('function diplomacyNote('));
const api=vm.runInNewContext(source+';({diplomacyRelationship,diplomacyBlock})');
test('diplomacy prioritizes incoming decisions and keeps active/outgoing relationships distinct',()=>{
 const s={treaties:[{from:'FR',to:'GB',type:'passage'},{from:'PR',to:'GB',type:'trade'}],treatyOffers:[{from:'GB',to:'FR',type:'non_aggression'},{from:'FR',to:'GB',type:'trade'},{from:'PR',to:'GB',type:'passage'}],allianceOffers:[{from:'GB',to:'FR'}],marriageOffers:[{from:'FR',to:'GB'}],tradeOffers:[{from:'GB',to:'FR'}],wars:[],alliances:[]};
 const r=api.diplomacyRelationship(s,'FR','GB');assert.equal(r.category,0);assert.equal(r.active.length,1);assert.deepEqual(Array.from(r.incoming),['Alliance','Non-aggression','Resource sale']);assert.deepEqual(Array.from(r.outgoing),['Trade agreement','Royal marriage']);
 assert.equal(api.diplomacyRelationship({wars:[['FR','GB']]},'FR','GB').category,1);
 assert.equal(api.diplomacyRelationship({alliances:[['FR','GB']]},'FR','GB').category,2);
 assert.equal(api.diplomacyRelationship({treaties:[{from:'FR',to:'GB',type:'trade'}]},'FR','GB').category,3);
 assert.equal(api.diplomacyRelationship({treatyOffers:[{from:'FR',to:'GB',type:'trade'}]},'FR','GB').category,4);
 assert.equal(api.diplomacyRelationship({},'FR','GB').category,5);
});
test('diplomacy explains only authoritative invalid actions, not simulated decision outcomes',()=>{
 const b=api.diplomacyBlock,me='FR',tag='GB';
 assert.match(b({treaties:[{from:'FR',to:'GB',type:'trade',endsDay:1}]},me,tag,'declare_war'),/End active treaties/);
 assert.match(b({protectorates:[{subject:'FR',overlord:'PR'}]},me,tag,'declare_war'),/Protectorate/);
 assert.match(b({coalitions:[{members:['FR','GB']}]},me,tag,'leave_alliance'),/coalition/);
 assert.match(b({players:[{nation:'GB'}]},me,tag,'request_aid'),/AI nations/);
 assert.match(b({players:[{nation:'GB'}]},me,tag,'request_mediation'),/AI nations/);
 assert.equal(b({},me,tag,'request_aid'),'');assert.equal(b({},me,tag,'request_intervention'),'');
 assert.equal(b({treaties:[{from:'PR',to:'GB',type:'trade'}]},me,tag,'declare_war'),'');
 assert.equal(b({},me,tag,'declare_war'),'');
});
