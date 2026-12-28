/* Exercises actual restored temporary campaign dates with the real server and delivered UI. */
const {chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'coe-saved-characters-'));
const out=process.env.SAVED_CHARACTER_QA_OUT||path.join(tmp,'evidence');fs.mkdirSync(out,{recursive:true});
const port=18791,base='http://127.0.0.1:'+port,seed=path.join(tmp,'seed.json');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const batch=require('../portrait-transfer/reviewed-saved-character-batch03.json');
let active=null,activeBrowser=null;
async function boot(file){
  const child=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),DAY_SEC:'86400',SAVE_FILE:file,UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:''},stdio:'inherit'});active=child;
  for(let i=0;i<80;i++){if(child.exitCode!==null)throw Error('Test server exited '+child.exitCode);try{if((await fetch(base+'/health')).ok)return child;}catch{}await sleep(200);}
  throw Error('Test server unavailable');
}
async function stop(){if(active){const child=active;active=null;if(child.exitCode===null){const exit=once(child,'exit');child.kill('SIGTERM');await exit;}}}
async function verifyPortrait(locator,c){
  await locator.waitFor({state:'visible'});
  const data=await locator.evaluate(async e=>{const i=e.querySelector('img');await i.decode();const a=e.getBoundingClientRect(),b=i.getBoundingClientRect();return {atlas:e.dataset.portraitAtlas,cell:+e.dataset.portraitCell,natural:[i.naturalWidth,i.naturalHeight],frame:[a.width,a.height],offset:[b.left-a.left,b.top-a.top]};});
  assert.equal(data.atlas,c.atlas);assert.equal(data.cell,c.cell);assert.deepEqual(data.natural,[384,480]);
  assert.ok(data.frame[0]>0&&data.frame[1]>0);
  assert.ok(Math.abs(data.offset[0]+data.frame[0]*((c.cell-1)%3))<1);
  assert.ok(Math.abs(data.offset[1]+data.frame[1]*Math.floor((c.cell-1)/3))<1);
  return data;
}
const results=[];
async function run(){
  await boot(seed);await stop();const initial=JSON.parse(fs.readFileSync(seed,'utf8'));
  assert.equal(initial.version,1);
  for(const scenario of [
  {
    "date": "1780-01-01",
    "leaders": [],
    "consorts": [
      "historical_gb_queen_charlotte",
      "historical_fr_marie_antoinette"
    ]
  },
  {
    "date": "1789-04-06",
    "leaders": [],
    "consorts": [
      "historical_gb_queen_charlotte",
      "historical_fr_marie_antoinette"
    ]
  },
  {
    "date": "1789-04-07",
    "leaders": [
      "historical_ot_selim_iii"
    ],
    "consorts": [
      "historical_gb_queen_charlotte",
      "historical_fr_marie_antoinette"
    ]
  },
  {
    "date": "1792-09-21",
    "leaders": [
      "historical_ot_selim_iii"
    ],
    "consorts": [
      "historical_gb_queen_charlotte"
    ]
  },
  {
    "date": "1807-05-28",
    "leaders": [
      "historical_ot_selim_iii"
    ],
    "consorts": [
      "historical_gb_queen_charlotte"
    ]
  },
  {
    "date": "1807-05-29",
    "leaders": [
      "historical_ot_mustafa_iv"
    ],
    "consorts": [
      "historical_gb_queen_charlotte"
    ]
  },
  {
    "date": "1808-03-19",
    "leaders": [
      "historical_ot_mustafa_iv",
      "historical_es_ferdinand_vii"
    ],
    "consorts": [
      "historical_gb_queen_charlotte"
    ]
  },
  {
    "date": "1808-05-06",
    "leaders": [
      "historical_ot_mustafa_iv"
    ],
    "consorts": [
      "historical_gb_queen_charlotte"
    ]
  },
  {
    "date": "1808-07-28",
    "leaders": [
      "historical_ot_mahmud_ii"
    ],
    "consorts": [
      "historical_gb_queen_charlotte"
    ]
  },
  {
    "date": "1814-03-21",
    "leaders": [
      "historical_ot_mahmud_ii"
    ],
    "consorts": [
      "historical_gb_queen_charlotte"
    ]
  },
  {
    "date": "1814-03-22",
    "leaders": [
      "historical_ot_mahmud_ii",
      "historical_es_ferdinand_vii"
    ],
    "consorts": [
      "historical_gb_queen_charlotte"
    ]
  },
  {
    "date": "1814-04-06",
    "leaders": [
      "historical_ot_mahmud_ii",
      "historical_es_ferdinand_vii",
      "historical_fr_louis_xviii"
    ],
    "consorts": [
      "historical_gb_queen_charlotte"
    ]
  },
  {
    "date": "1815-03-20",
    "leaders": [
      "historical_ot_mahmud_ii",
      "historical_es_ferdinand_vii"
    ],
    "consorts": [
      "historical_gb_queen_charlotte"
    ]
  },
  {
    "date": "1815-07-08",
    "leaders": [
      "historical_ot_mahmud_ii",
      "historical_es_ferdinand_vii",
      "historical_fr_louis_xviii"
    ],
    "consorts": [
      "historical_gb_queen_charlotte"
    ]
  },
  {
    "date": "1818-11-17",
    "leaders": [
      "historical_ot_mahmud_ii",
      "historical_es_ferdinand_vii",
      "historical_fr_louis_xviii"
    ],
    "consorts": []
  },
  {
    "date": "1824-09-16",
    "leaders": [
      "historical_ot_mahmud_ii",
      "historical_es_ferdinand_vii"
    ],
    "consorts": []
  },
  {
    "date": "1833-09-29",
    "leaders": [
      "historical_ot_mahmud_ii"
    ],
    "consorts": []
  },
  {
    "date": "1839-06-28",
    "leaders": [],
    "consorts": []
  }
]){
    const save=path.join(tmp,scenario.date+'.json'),fixture=structuredClone(initial);
    fixture.elapsedDays=Math.round((Date.parse(scenario.date)-Date.parse('1780-01-01'))/86400000);
    fs.writeFileSync(save,JSON.stringify(fixture));await boot(save);
    const join=await fetch(base+'/api/join',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nation:'NL',name:'Saved character QA'})});assert.ok(join.ok,await join.clone().text());const {token}=await join.json();
    const stateResponse=await fetch(base+'/api/state',{headers:{authorization:'Bearer '+token}});assert.ok(stateResponse.ok);const state=await stateResponse.json();assert.equal(state.date,scenario.date);
    for(const [type,engine] of [['chromium',chromium],['webkit',webkit]]){
      activeBrowser=await engine.launch({headless:true});const ctx=await activeBrowser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});const p=await ctx.newPage();p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
      await ctx.addInitScript(t=>localStorage.setItem('coe_alpha_token',t),token);
      await p.goto(base,{waitUntil:'domcontentloaded'});await p.locator('#lobby').waitFor({state:'hidden'});
      await p.locator('#navDiplomacy').click();
      for(const tag of ['ES','FR','OT','GB']){
        const row=p.locator('#diplomacyList details[data-nation="'+tag+'"]');await row.locator(':scope > summary').click();
        for(const c of [...batch.leaders,...batch.consorts].filter(c=>c.nation===tag)){
          const consort=batch.consorts.some(x=>x.id===c.id);
          const panel=row.locator(consort?'.reviewedHistoricalConsort[data-consort-id="'+c.id+'"]':'.reviewedHistoricalLeadership[data-leader-id="'+c.id+'"]');
          const expected=(consort?scenario.consorts:scenario.leaders).includes(c.id);
          if(!expected){assert.equal(await panel.count(),0,scenario.date+' '+c.id);continue;}
          await panel.locator(':scope > summary').click();const frame=panel.locator('.characterPortrait[data-character-id="'+c.id+'"]');
          results.push({date:scenario.date,type,id:c.id,...await verifyPortrait(frame,c)});
          const window=(c.periods||[{from:c.from,until:c.until}]).find(w=>scenario.date>=w.from&&scenario.date<w.until);
          const copy=await panel.innerText();assert.ok(copy.includes(window.from+' to '+window.until+' (exclusive)'));assert.ok(copy.includes(consort?'not a marriage candidate':'does not enforce succession'));
          await panel.screenshot({path:path.join(out,type+'-'+scenario.date+'-'+c.id+'.png')});
        }
      }
      assert.equal(await p.locator('#atlas image[href*="/assets/portraits/"]').count(),0);
      assert.deepEqual(errors,[]);await ctx.close();await activeBrowser.close();activeBrowser=null;
    }
    await stop();
  }
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(activeBrowser)await activeBrowser.close();await stop();});
