const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const net=require('node:net');
test('only last human quitting resets shared campaign',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coe-quit-'));
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const child=spawn(process.execPath,[path.join(__dirname,'../server.js')],{env:{...process.env,PORT:String(port),SAVE_FILE:path.join(dir,'save.json'),UPSTASH_REDIS_REST_URL:'',UPSTASH_REDIS_REST_TOKEN:'',AI_ENABLED:'0'},stdio:'ignore'});
 t.after(async()=>{if(child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));}fs.rmSync(dir,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+port;
 let ready=false;for(let i=0;i<100;i++){try{ready=(await fetch(base+'/health')).ok;if(ready)break;}catch{}await new Promise(r=>setTimeout(r,50));}assert.ok(ready);
 async function post(route,body,token=''){const r=await fetch(base+route,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)});return {status:r.status,...await r.json()};}
 const a=await post('/api/join',{nation:'PR',name:'A'}),b=await post('/api/join',{nation:'FR',name:'B'});assert.equal(a.status,200);assert.equal(b.status,200);
 assert.equal((await post('/api/quit',{confirm:true},'invalid')).status,400);
 assert.equal((await post('/api/quit',{confirm:false},a.token)).status,400);
 assert.equal((await post('/api/quit',{confirm:true},a.token)).reset,false);
 const remaining=await (await fetch(base+'/api/state?token='+b.token)).json();assert.equal(remaining.player.nation,'FR');
 assert.equal((await post('/api/quit',{confirm:true},a.token)).status,400);
 assert.equal((await post('/api/quit',{confirm:true},b.token)).reset,true);
 const health=await (await fetch(base+'/health')).json();assert.equal(health.players,0);
 const fresh=await post('/api/join',{nation:'PR',name:'New'});assert.equal(fresh.status,200);
 const state=await (await fetch(base+'/api/state?token='+fresh.token)).json();assert.equal(state.player.nation,'PR');assert.match(state.date,/1780/);
});
