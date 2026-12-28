const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync(require('node:path').join(__dirname,'../server.js'),'utf8'),u=fs.readFileSync(require('node:path').join(__dirname,'../public/index.html'),'utf8');
const map=vm.runInNewContext(u.split('\n').find(l=>l.startsWith('const localHistoricalPortraits='))+'\nlocalHistoricalPortraits');
const index=require('../portrait-transfer/index.json'),repair=require('../portrait-transfer/repair-artwork-manifest.json');
const commanders=vm.runInNewContext(s.slice(s.indexOf('const HISTORICAL_COMMANDERS='),s.indexOf('// Commander bonuses'))+'\n'+s.split('\n').filter(l=>l.startsWith('HISTORICAL_COMMANDERS.')).join('\n')+'\nHISTORICAL_COMMANDERS');
test('every historical commander and admiral, including all 12 opening commanders, has a unique indexed portrait',()=>{
 const seen=new Set();for(const roster of Object.values(commanders))for(const [id,name] of roster){const p=map[id];assert.ok(p,name);const key=p[0]+'/'+String(p[1]).padStart(2,'0');assert.ok(index[key],name);assert.ok(!seen.has(key),name+' reused another commander portrait');seen.add(key);}
 assert.equal(Object.keys(commanders).length,12);
});
test('every new generated artwork identity uses its assigned cell and no two generated identities share a cell',()=>{
 const ids=new Set(),cells=new Set();for(const sheet of repair.sheets)for(const c of sheet.cells){assert.ok(!ids.has(c.characterId),c.characterId);ids.add(c.characterId);const key=sheet.atlas+'/'+String(c.position).padStart(2,'0');assert.ok(!cells.has(key));cells.add(key);assert.deepEqual(Array.from(map[c.characterId]),[sheet.atlas,c.position]);assert.ok(index[key]);}
});
const {SAVOY_CANDIDATES}=require('../savoy-dynasty');const royals=vm.runInNewContext(s.slice(s.indexOf('const ROYAL_CANDIDATES='),s.indexOf('function marriageAcceptanceChance'))+'\nROYAL_CANDIDATES',{SAVOY_CANDIDATES});
test('all previously indexed named historical marriage candidates retain unique identity-specific artwork; new source-verified Savoy adults await exact art',()=>{const used=new Set(),newIds=new Set(SAVOY_CANDIDATES.map(c=>c[0]));for(const [id,nation,name] of royals){const cell=map[id];if(newIds.has(id)){assert.equal(nation,'SA');assert.equal(cell,undefined,id+' must not borrow an unrelated portrait');continue;}assert.ok(cell,nation+' '+name);const key=cell[0]+'/'+String(cell[1]).padStart(2,'0');assert.ok(index[key],name);assert.ok(!used.has(key),name);used.add(key);}assert.deepEqual(royals.filter(c=>c[1]==='SA').map(c=>c[0]).sort().join(','),[...newIds].sort().join(','));});
test('starting government research has artwork but remains non-appointable',()=>{for(const c of require('../portrait-transfer/starting-government-review.json').candidates){assert.equal(c.officeEligible,false,c.id);assert.ok(c.portrait,c.id);assert.ok(index[c.portrait.replace('.webp','')],c.id);assert.ok(map[c.id],c.id);}});
