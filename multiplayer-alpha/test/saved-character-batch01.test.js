const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),s=fs.readFileSync(path.join(root,'server.js'),'utf8'),u=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const batch=require('../portrait-transfer/reviewed-saved-character-batch01.json'),index=require('../portrait-transfer/index.json'),profiles=require('../portrait-transfer/character-profiles.json');
const uiDecl=u.split('\n').filter(l=>['const localHistoricalPortraits=','const reviewedHistoricalLeaders=','function reviewedHistoricalLeader('].some(p=>l.startsWith(p))).join('\n');
const map=vm.runInNewContext(uiDecl+'\nlocalHistoricalPortraits');
function shift(date,delta){return new Date(Date.parse(date)+delta*86400000).toISOString().slice(0,10);}
test('each of six recovered identities references its own previously unused indexed saved portrait',()=>{
  for(const c of [...batch.candidates,...batch.leaders]){
    const key=c.atlas+'/'+String(c.cell).padStart(2,'0'),m=map[c.id];
    assert.deepEqual(Array.from(m),[c.atlas,c.cell],c.id);assert.ok(index[key],key);
    const p=profiles.find(p=>p.id===c.profile);assert.ok(p?.portrait_paths.includes(key+'.webp'),c.id);
    assert.equal(Object.entries(map).filter(([id,v])=>v[0]===c.atlas&&v[1]===c.cell).length,1,key);
    assert.ok(c.sources.length&&c.sources.every(x=>x.startsWith('https://')),c.id);
  }
});
test('new marriage candidates respect historical eligibility, adult gate, real nation and in-game reservation',()=>{
  let date='1780-01-01';const game={marriages:[],eliminated:[]};const ctx={dateLabel:()=>date,game};ctx.SAVOY_CANDIDATES=require('../savoy-dynasty').SAVOY_CANDIDATES;vm.createContext(ctx);
  vm.runInContext(s.slice(s.indexOf('const ROYAL_CANDIDATES='),s.indexOf('function marriageAcceptanceChance'))+'\n'+s.split('\n').find(l=>l.startsWith('function royalEligible('))+'\nthis.roster=ROYAL_CANDIDATES;',ctx);
  for(const c of batch.candidates){
    const rows=ctx.roster.filter(x=>x[0]===c.id);assert.equal(rows.length,1,c.id);const x=rows[0];
    assert.deepEqual(Array.from(x),[c.id,c.nation,c.name,c.birth,c.death,c.marriage,c.sex,c.bio,c.availableFrom]);
    date='1780-01-01';assert.equal(ctx.royalEligible(x),false);
    date=shift(c.availableFrom,-1);assert.equal(ctx.royalEligible(x),false);
    date=c.availableFrom;assert.ok(ctx.royalEligible(x),c.id);
    game.marriages=[{spouses:[c.id],ended:false}];assert.equal(ctx.royalEligible(x),false);game.marriages=[];
    game.eliminated=[c.nation];assert.equal(ctx.royalEligible(x),false);game.eliminated=[];
    date=shift(c.marriage,-1);assert.ok(ctx.royalEligible(x),c.id);
    date=c.marriage;assert.equal(ctx.royalEligible(x),false);
    date=c.death;assert.equal(ctx.royalEligible(x),false);
  }
});
test('later leadership reference follows exact date windows but does not mutate campaign succession',()=>{
  const ctx=vm.createContext({});vm.runInContext(uiDecl,ctx);
  for(const c of batch.leaders){
    for(const date of [c.from,shift(c.until,-1)])assert.equal(ctx.reviewedHistoricalLeader(c.nation,date).id,c.id);
    for(const date of [shift(c.from,-1),c.until])assert.notEqual(ctx.reviewedHistoricalLeader(c.nation,date)?.id,c.id);
    assert.equal(ctx.reviewedHistoricalLeader(c.nation,'1780-01-01'),null);
    assert.equal(ctx.reviewedHistoricalLeader('FR',c.from),null);
    assert.ok(!s.includes(c.id),'reference role must not be installed in authoritative server state');
  }
  assert.ok(u.includes('Historical leadership at campaign date · reference only'));
});
