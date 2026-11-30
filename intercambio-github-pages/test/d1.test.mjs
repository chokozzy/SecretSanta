import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import worker from '../cloudflare/worker.mjs';
function binding(db) {
  return { prepare(sql) {
    let values=[];
    const query={
      bind(...next) {values=next;return query;},
      async run() { db.prepare(sql).run(...values); return {success:true}; },
      async all() { return {results:db.prepare(sql).all(...values)}; },
      async first() { return db.prepare(sql).get(...values) || null; }
    };return query;
  }};
}
test('Worker y SQL de D1: sorteo de 40 personas, permisos y persistencia',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'intercambio-d1-'));let db;
  const key='d1-owner-test-secret-00000000000000000000';
  try {
    db=new DatabaseSync(join(directory,'d1.sqlite')); db.exec(await readFile(new URL('../cloudflare/schema.sql',import.meta.url),'utf8'));
    const env={DB:binding(db),ORGANIZER_KEY:key,PUBLIC_BASE_URL:'https://usuario.github.io/intercambio/'};
    async function call(path,access,body,idempotencyKey){
      const response=await worker.fetch(new Request('https://intercambio-api.workers.dev'+path,{method:body?'POST':'GET',headers:{Origin:'https://usuario.github.io',...(access?{Authorization:`Bearer ${access}`} : {}),...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env);
      return {status:response.status,data:await response.json()};
    }
    const participants=Array.from({length:40},(_,i)=>({name:`Persona ${i+1}`,phone:`55000000${String(i).padStart(2,'0')}`}));
    assert.equal((await call('/api/exchanges',null,{participants},'d1-no-owner-test-000000000')).status,403);
    const created=await call('/api/exchanges',key,{participants,familyName:'Familia de 40'},'d1-family40-create-000000000');assert.equal(created.status,201);
    const admin=created.data.token;const panel=(await call('/api/exchange',admin)).data;assert.equal(panel.valid,true);assert.equal(panel.invitations.length,40);assert.equal(panel.familyName,'Familia de 40');
    const recipients=[];
    for(const invitation of panel.invitations){
      const result=await call('/api/invitation/reveal',invitation.token,{});assert.equal(result.status,200);assert.notEqual(result.data.recipient,invitation.name);recipients.push(result.data.recipient);
    }
    assert.equal(new Set(recipients).size,40);
    const invitation=panel.invitations[0];assert.equal((await call('/api/exchange',invitation.token)).status,404);
    assert.equal((await call('/api/exchange/delivery',invitation.token,{index:0,sent:true})).status,403);
    assert.equal((await call('/api/exchange/delivery',admin,{index:0,sent:true})).status,200);
    const before=(await call('/api/invitation/reveal',invitation.token,{})).data;
    db.close();db=new DatabaseSync(join(directory,'d1.sqlite'));env.DB=binding(db);
    assert.deepEqual((await call('/api/invitation/reveal',invitation.token,{})).data,before);
    assert.equal((await call('/api/exchange',admin)).data.invitations[0].sent,true);
    assert.equal((await call('/api/organizer',key)).data.exchanges[0].familyName,'Familia de 40');
  } finally {if(db)db.close();await rm(directory,{recursive:true,force:true});}
});
