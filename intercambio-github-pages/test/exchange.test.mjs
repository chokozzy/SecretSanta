import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
const FAMILY = 'Familia García';
const OWNER = 'test-owner-secret-key-00000000000000000000';
import { namesFrom, participantsFrom, draw } from '../core.mjs';
test('cada persona da y recibe una vez, sin autoasignaciones', () => {
  for (const n of [2,3,4,5,10,30,100]) for (let k=0;k<500;k++) {
    const result=draw(Array.from({length:n},(_,i)=>String(i)));
    assert.equal(new Set(result).size,n); assert.ok(result.every((r,i)=>r!==i&&r>=0&&r<n));
  }
});
test('validación de nombres',()=>{
  for(const input of [[],['Ana'],['Ana',' ANA '],['Ána','A\u0301na'],['Ana',''],['Ana',3],Array(101).fill('x')]) assert.throws(()=>namesFrom(input));
  assert.deepEqual(namesFrom([' Ana  María ','Luis']),['Ana María','Luis']);
});
async function start(db){
  const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,ORGANIZER_KEY:OWNER,PORT:'0',DATABASE_PATH:db},stdio:['ignore','pipe','pipe']});
  let stderr='';child.stderr.on('data',chunk=>{stderr+=chunk;});
  const url=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{child.kill();reject(new Error('Startup timeout '+stderr));},10000);
    child.stdout.on('data',chunk=>{const match=String(chunk).match(/http:\/\/127.0.0.1:\d+/);if(match){clearTimeout(timer);resolve(match[0]);}});
    child.on('exit',code=>{clearTimeout(timer);reject(new Error(`Server exited ${code} ${stderr}`));});
  });
  return {url,async stop(){const exited=once(child,'exit');child.kill('SIGTERM');await exited;}};
}
test('API: concurrencia, privacidad y persistencia tras reiniciar',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'intercambio-test-'));let server;
  try{
    server=await start(join(dir,'test.sqlite'));
    async function request(path,token,body,key){
      const res=await fetch(server.url+path,{method:body?'POST':'GET',headers:{...(token?{Authorization:`Bearer ${token}`} : {}),...(key?{'Idempotency-Key':key}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
      return {status:res.status,data:await res.json()};
    }
    const names=['Ana','Luis','Gus','María']; const participants=names.map((name,i)=>({name,phone:`550000000${i}`})); const key='test-idempotency-key-00000001';
    assert.equal((await request('/api/exchanges',null,{participants},key)).status,403);
    assert.equal((await request('/api/organizer')).status,403);
    assert.equal((await request('/api/organizer','fake-organizer-secret-000000000000')).status,403);
    const attempts=await Promise.all(Array.from({length:6},()=>request('/api/exchanges',OWNER,{participants,familyName:FAMILY},key)));
    attempts.forEach(r=>assert.equal(r.status,201));const admin=attempts[0].data.token;
    attempts.forEach(r=>assert.equal(r.data.token,admin));
    assert.equal((await request('/api/exchanges',OWNER,{participants:participants.slice(0,2)},key)).status,409);
    assert.equal((await request('/api/exchange')).status,401);
    const panel=(await request('/api/exchange',admin)).data; assert.equal(panel.valid,true); assert.equal(panel.familyName,FAMILY);
    assert.equal((await request('/api/exchanges',OWNER,{participants,familyName:'Otra familia'},key)).status,409);
    assert.equal((await request('/api/exchanges',OWNER,{participants,familyName:''},'invalid-family-name-request-00000')).status,400);
    const invitations=panel.invitations;
    assert.equal((await request('/api/exchanges',OWNER,{participants:participants.map((p,i)=>({...p,phone:i===0?'5511111111':p.phone}))},key)).status,409);
    assert.equal(invitations.length,4);const recipients=[];
    assert.ok(invitations.every(p=>p.sent===false));
    assert.equal((await request('/api/exchanges',admin,{participants},'new-draw-from-exchange-link-00000')).status,403);
    assert.equal((await request('/api/exchanges',invitations[0].token,{participants},'new-draw-from-participant-000000')).status,403);
    assert.equal((await request('/api/organizer',invitations[0].token)).status,403);
    assert.equal((await request('/api/exchange/delivery',invitations[0].token,{index:0,sent:true})).status,403);
    assert.equal((await request('/api/exchange/delivery',admin,{index:99,sent:true})).status,400);
    assert.equal((await request('/api/exchange/delivery',admin,{index:0,sent:'true'})).status,400);
    assert.equal((await request('/api/exchange/delivery',admin,{index:0,sent:true})).status,200);
    invitations[0].sent=true;
    const history=(await request('/api/organizer',OWNER)).data.exchanges;
    assert.equal(history.length,1);assert.equal(history[0].token,admin);assert.equal(history[0].familyName,FAMILY);
    for(const invite of invitations){
      assert.deepEqual((await request('/api/invitation',invite.token)).data,{name:invite.name,familyName:FAMILY});
      assert.equal((await request('/api/exchange',invite.token)).status,404);
      const result=await request('/api/invitation/reveal',invite.token,{});
      assert.notEqual(result.data.recipient,invite.name); assert.equal(invite.recipient,result.data.recipient); assert.equal(invite.phone,participants.find(p=>p.name===invite.name).phone);
      assert.deepEqual(Object.keys(result.data).sort(),['familyName','name','recipient']); recipients.push(result.data.recipient);
      assert.deepEqual((await request('/api/invitation/reveal',invite.token,{})).data,result.data);
    }
    assert.deepEqual([...recipients].sort(),[...names].sort());
    const invite=invitations[0];const before=(await request('/api/invitation/reveal',invite.token,{})).data;
    await server.stop();server=await start(join(dir,'test.sqlite'));
    assert.deepEqual((await request('/api/invitation/reveal',invite.token,{})).data,before);
    assert.equal((await request('/api/exchange',admin)).data.familyName,FAMILY);
    assert.deepEqual((await request('/api/exchange',admin)).data.invitations,invitations);
    assert.equal((await request('/api/exchange/delivery',admin,{index:0,sent:false})).status,200);
    assert.equal((await request('/api/exchange',admin)).data.invitations[0].sent,false);
    assert.equal((await request('/api/organizer',OWNER)).data.exchanges[0].token,admin);
    assert.equal((await request('/api/exchanges',OWNER,{participants:[{name:'Ana',phone:'5500000001'},{name:'ana',phone:'5500000002'}]},'test-invalid-list-0000000001')).status,400);
  }finally{if(server)await server.stop();await rm(dir,{recursive:true,force:true});}
});
