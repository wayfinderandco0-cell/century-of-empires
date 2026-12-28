const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const code=html.slice(html.indexOf('function openFieldGuide(){'),html.indexOf("let batchArmies=new Set()"));
test('field guide is discoverable before joining and in More',()=>{
 assert.match(html,/id="fieldGuideLobby"[^>]*>Quick start &amp; controls/);
 assert.match(html,/\$\('fieldGuideLobby'\)\.onclick=openFieldGuide/);
 assert.match(html,/action\('Field Guide',openFieldGuide,true\)/);
 assert.doesNotMatch(html,/then Execute/);
});
test('guide is optional, accessible, and has no game-order side effects',()=>{
 assert.match(code,/document\.createElement\('dialog'\)/);
 assert.match(code,/aria-labelledby','fieldGuideTitle'/);
 assert.match(code,/dialog\.showModal\(\)/);
 assert.match(code,/dialog\.close\(\)/);
 assert.match(code,/continuous-time shared campaign, not a turn-based game/);
 assert.match(code,/not an issued order/);
 assert.match(code,/may reset the campaign if you are the last human player/);
 assert.doesNotMatch(code,/\b(?:issue|fetch|refresh)\s*\(|localStorage|\/api\//);
});
