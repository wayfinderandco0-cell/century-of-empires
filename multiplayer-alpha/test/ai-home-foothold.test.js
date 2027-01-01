'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),file=path.join(root,'server.js'),source=fs.readFileSync(file,'utf8'),end=source.indexOf("process.on('SIGTERM',shutdown)");assert.ok(end>0);
function fixture(code,src=source){
 const ctx={require:createRequire(file),__dirname:root,process:{env:{AI_ENABLED:'1',DAY_SEC:'45',REALTIME_SCALE:'1',SAVE_FILE:path.join(__dirname,'nonexistent-home-foothold-test.json')}},console,URL,setTimeout,clearTimeout,setInterval,clearInterval,assert};
 vm.createContext(ctx);vm.runInContext(src.slice(0,src.indexOf("process.on('SIGTERM',shutdown)"))+`
 game=fresh();migrateTerritoryState(game,WORLD);initializeMinorPolities(game);initializeDenmarkNorway(game,WORLD);ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;
 game.players={test:{nation:'PR',name:'Test'}};game.wars=[['PR','PL']];game.alliances=[];game.treaties=[];game.elapsedDays=9;
 game.treasury.PL=150;game.resources.PL={food:100,iron:80,timber:80};game.aiWarReviews={'PL:PR':{firstDay:1,lastActivityDay:5}};game.aiPlans={PL:{objective:'vilnius',posture:'offensive',reviewDay:9}};
 for(const id of ['warsaw','krakow','lublin','grodno','kielce']){game.provinces[id].controller='PL';game.provinces[id].morale=100;}
 game.provinces.vilnius.controller='PR';game.provinces.vilnius.fort=0;game.provinces.warsaw.barracks=1;
 const unit=(id,nation,location,troops,status='stationed')=>({id,nation,location,troops,morale:100,unitType:'infantry',unitLevel:1,status,route:[],arriveAt:0,departAt:0,origin:null});
 game.armies={g:unit('g','PL','grodno',12),l:unit('l','PL','lublin',20),w1:unit('w1','PL','warsaw',12),w2:unit('w2','PL','warsaw',12),enemy:unit('enemy','PR','vilnius',32)};
 const n='PL',doctrine={ratio:1.55,reserve:.22},ctx=()=>{const visible=formationVisibility(n),own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===n),known=()=>Object.values(game.armies).filter(a=>a.nation===n||visible.has(a.location)).map(a=>a.nation===n?a:{...a,route:[]}),obs=aiLandObservation(n,own,known(),visible),land=aiLandCommandContext(n,obs,visible),m=aiHomeFoothold(n,Math.floor(game.elapsedDays),obs,visible,known,land,game.aiPlans[n],doctrine);return {m,obs,visible,known,own,land}};
 const run=()=>{const c=ctx();return aiCoordinateHomeMuster(n,c.m,c.land)};
 const active=()=>Object.values(game.armies).filter(a=>a.nation===n&&a.status==='marching'),home=()=>Object.values(game.armies).filter(a=>a.nation===n&&a.location==='warsaw'&&a.status==='stationed').reduce((z,a)=>z+a.troops,0);
 const prepareActual=()=>{for(const p of Object.values(game.provinces))if(p.controller==='PR'&&p.owner==='PR')p.controller='RU';game.provinces.vilnius.controller='PR';game.armies.g.troops=26;game.armies.l.troops=24;game.armies.w1.troops=24;game.armies.w2.troops=24;reviewAiWarStalls(5);game.aiWarReviews['PL:PR'].lastActivityDay=5;game.aiPlans.PL={objective:'vilnius',posture:'offensive',reviewDay:9,strength:98,landCount:5,reserveIds:[]};};
 `+code,ctx,{filename:file});
}
test('exact persistent invaded foothold: 56 troops cannot safely stage or assault a 32-troop forest position',()=>fixture(`
 const c=ctx();assert.ok(c.m);assert.ok(c.m.required>=65);assert.ok(c.m.shortfall>0);assert.equal(run(),false);assert.equal(active().length,0);assert.equal(home(),24);
 `));
test('when both legal frontier forces and the retained national reserve are sufficient, issue one synchronized attack',()=>fixture(`
 game.armies.g.troops=40;game.armies.l.troops=36;game.armies.w1.troops=20;game.armies.w2.troops=20;
 const c=ctx();assert.ok(c.m);const enemy=JSON.stringify(game.armies.enemy),wars=JSON.stringify(game.wars),total=Object.values(game.armies).filter(a=>a.nation===n).reduce((z,a)=>z+a.troops,0);
 assert.ok(aiCoordinateHomeMuster(n,c.m,c.land));assert.equal(active().length,2);assert.ok(active().every(a=>a.route.at(-1)==='vilnius'));assert.equal(active()[0].arriveAt,active()[1].arriveAt);
 assert.ok(home()>=Math.ceil(total*doctrine.reserve));assert.equal(JSON.stringify(game.armies.enemy),enemy);assert.equal(JSON.stringify(game.wars),wars);
 step(active()[0].arriveAt+1);assert.ok(game.battles.vilnius);assert.equal(game.armies.g.status,'engaged');assert.equal(game.armies.l.status,'engaged');
 `));
test('stage a genuinely viable group from a whole surplus Warsaw formation, never spend the capital floor',()=>fixture(`
 game.armies.g.troops=26;game.armies.l.troops=24;game.armies.w1.troops=24;game.armies.w2.troops=24;
 assert.ok(run());assert.equal(active().length,1);assert.ok(['grodno','lublin'].includes(active()[0].route.at(-1)));assert.equal(home(),24);
 const id=active()[0].id;step(marchEta(active()[0])+1);assert.equal(game.armies[id].status,'stationed');
 game.elapsedDays++;assert.ok(run());assert.equal(active().length,3);assert.ok(active().every(a=>a.route.at(-1)==='vilnius'));assert.equal(home(),24);
 `));
test('no new campaign investment or staging for an unseen foothold, a newly changed front, or actual direct emergency',()=>fixture(`
 const c=ctx();assert.equal(aiHomeFoothold(n,9,c.obs,new Set(['warsaw','grodno','lublin']),c.known,c.land,game.aiPlans[n],doctrine),null);
 game.aiWarReviews['PL:PR'].lastActivityDay=8;assert.equal(ctx().m,null);game.aiWarReviews['PL:PR'].lastActivityDay=5;
 game.armies.intruder=unit('intruder','PR','warsaw',60);assert.equal(ctx().m,null);delete game.armies.intruder;
 game.players.human={nation:'PL'};assert.equal(ctx().m,null);delete game.players.human;
 game.wars=[];assert.equal(ctx().m,null);
 `));
const {preHomeFoothold,record}=require('./ai-home-foothold-compat.cjs');
const {preCanopy}=require('./atlas-canopy-compat.cjs'),priorSource=preHomeFoothold(preCanopy(source,'server.js'),'server.js');
test('exact prior #286 source restored, including every existing economy and peace rule',()=>{const crypto=require('node:crypto');assert.equal(crypto.createHash('sha256').update(priorSource).digest('hex'),record.before);});
test('actual #286 daily turn cannot muster the three available individually insufficient formations',()=>fixture(`
 prepareActual();aiTurn(9);assert.ok(!active().some(a=>['w1','w2'].includes(a.id)&&['grodno','lublin'].includes(a.route.at(-1))));
 `,priorSource));
test('actual daily turn demonstrates changed reserve-aware muster while preserving the capital',()=>fixture(`
 prepareActual();aiTurn(9);assert.equal(active().filter(a=>['w1','w2'].includes(a.id)&&['grodno','lublin'].includes(a.route.at(-1))).length,1);assert.equal(home(),24);
 `));
test('all nations with applicable playable frontline can synchronize against occupied home without reserve stripping',()=>fixture(`
 let tested=0;for(const n of nations){
 game=fresh();migrateTerritoryState(game,WORLD);initializeMinorPolities(game);initializeDenmarkNorway(game,WORLD);ensureStartingCommanders();saveDirty=false;lastSaved=Number.MAX_SAFE_INTEGER;game.elapsedDays=9;
 const cap=CAPITALS[n],targets=WORLD.regions.filter(p=>p.owner===n&&p.id!==cap).map(p=>({p,front:landTravelNeighbors(p.id).filter(x=>game.provinces[x]?.owner===n&&x!==cap)})).filter(x=>x.front.length>=2);if(!targets.length)continue;
 const t=targets[0],e=nations.find(x=>x!==n);game.players={test:{nation:e}};game.wars=[[n,e]];game.alliances=[];game.treaties=[];game.provinces[t.p.id].controller=e;game.provinces[t.p.id].fort=0;
 game.aiWarReviews={[aiWarKey(n,e)]:{firstDay:1,lastActivityDay:5}};
 game.armies={cap:unit('cap',n,cap,40),a:unit('a',n,t.front[0],40),b:unit('b',n,t.front[1],40),enemy:unit('enemy',e,t.p.id,32)};
 const visible=formationVisibility(n),own=Object.keys(game.provinces).filter(id=>game.provinces[id].controller===n),known=()=>Object.values(game.armies),obs=aiLandObservation(n,own,known(),visible),land=aiLandCommandContext(n,obs,visible),m=aiHomeFoothold(n,9,obs,visible,known,land,{objective:t.p.id},{ratio:1.55,reserve:.22});
 assert.ok(m,n);assert.ok(aiCoordinateHomeMuster(n,m,land),n);assert.equal(game.armies.cap.status,'stationed',n);assert.equal(game.armies.cap.troops,40,n);assert.equal(game.armies.a.arriveAt,game.armies.b.arriveAt,n);assert.equal(game.wars.length,1,n);tested++;
 }
 assert.ok(tested>=7,tested);console.log('Actual two-origin occupied-home muster nations:',tested);
 `));
