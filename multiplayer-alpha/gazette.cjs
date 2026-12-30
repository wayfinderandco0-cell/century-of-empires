// The newspaper is deliberately separate from both the private operational log
// and the viewer's tactical intelligence. Only completed public events qualify.
const LIMIT=60;
function publicStory(e,names){
 const m=String(e.message||'');
 if(e.courseNation!==undefined||['movement','arrival'].includes(e.report))return null;
 // Never spread through event metadata (province, routes, positions, cargo, etc.).
 const named=Object.values(names).find(n=>m.startsWith(n+' '));
 const participants=[...new Set((e.nations||[]).map(n=>names[n]).filter(Boolean))];
 let message,art;
 if(/^War declared: .+\.$/.test(m)){message=m;art='battle';}
 else if(/^Confirmed (?:march|amphibious landing):/.test(m)&&m.endsWith('War declared.')&&participants.length===2){message='War declared: '+participants.join(' and ')+'.';art='battle';}
 else if(/^ROYAL MARRIAGE:/.test(m)){message=m;art='marriage';}
 else if(/^ROYAL COURT: .+ (?:is now eligible for dynastic marriage negotiations\.|has died;|has died\.)/.test(m)){message=m;art='marriage';}
 else if(/^Peace agreed between .+\.$/.test(m)){message=m;art='peace';}
 else if(named&&/ (?:allied with|ended its alliance with|accepted a trade agreement with) .+\.$/.test(m)){message=m;art=m.includes('trade agreement')?'commerce':'parliament';}
 else if(/^EMPIRE FALLEN:|^INDEPENDENCE:|^PROVINCIAL UPRISING:/.test(m)||named&&/ (?:settled the surrender of|became a protectorate|loses its capital|won the campaign|ceded .+ under the peace treaty)/.test(m)){message=m;art=e.art||'occupation';}
 else if(named&&/^.+ occupies .+\. Legal ownership unchanged until peace\.$/.test(m)){message=m;art='occupation';}
 else if(named&&/ (?:victorious near|repelled at) /.test(m)){
  const losses=m.match(/attacker losses (\d+), defender losses (\d+)\.$/);
  if(!losses||Number(losses[1])+Number(losses[2])<15)return null;
  message=named+(/ victorious near /.test(m)?' won':' was repelled in')+' a major land battle.';art='battle';
 }else if(named&&/ ship sunk(?: by coastal (?:defenses|artillery))?(?: with \d+ embarked troops)?\.$/.test(m)&&participants.length>=2){
  message=named+' lost a ship in naval combat.';art='naval';
 }else if(/^[^:]+ (?:is now eligible for recruitment by|has entered service for) .+\.$/.test(m)){message=m;art='parliament';}
 else if(/^[^:]+ (?:has died; their command is now vacant\.|was lost with their formation\.)$/.test(m)){message=m;art='parliament';}
 else if(e.historical===true&&!e.military){message=m;art=e.art||'general';}
 else return null;
 const person=e.gazettePerson&&typeof e.gazettePerson.id==='string'&&typeof e.gazettePerson.name==='string'&&message.includes(e.gazettePerson.name)?{id:e.gazettePerson.id,name:e.gazettePerson.name}:null;
 return {at:e.at,message,art,...(person?{person}:{}),...(e.historical&&typeof e.gazetteSource==='string'&&e.gazetteSource.startsWith('https://')?{source:e.gazetteSource}:{}),...(e.historical===true?{historical:true}:{}),...(Number.isFinite(e.campaignDay)?{campaignDay:e.campaignDay}:{})};
}
function initializeGazette(game,names){
 if(Array.isArray(game.gazette))return;
 // Only the surviving, safely classifiable old log entries can be recovered.
 game.gazette=[];for(const e of [...(game.log||[])].reverse())recordGazette(game,e,names);
}
function recordGazette(game,e,names){
 const story=publicStory(e,names);if(!story)return;
 const previous=game.gazette[0];
 // Confirmation paths sometimes already emitted an equivalent declaration.
 // Do not suppress later wars or completed repeated agreements.
 if(previous&&previous.message===story.message&&previous.campaignDay===story.campaignDay)return;
 game.gazette.unshift(story);game.gazette=game.gazette.slice(0,LIMIT);
}
module.exports={initializeGazette,recordGazette,publicStory,LIMIT};
