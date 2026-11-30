import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createApi } from '../api.mjs';
import { openStore } from '../store.mjs';
const OWNER='edge-api-organizer-test-00000000000000000';
test('API compartida con Workers: CORS de Pages, tokens y familia en los resultados',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'edge-api-test-')); const saved={...process.env}; let store;
  try {
    process.env.DATABASE_PATH=join(dir,'test.sqlite');
    store=await openStore();
    const handle=createApi({store,organizerSecret:OWNER,publicBaseUrl:'https://usuario.github.io/intercambio/',allowedOrigin:'https://usuario.github.io'});
    const request=(path,options={})=>new Request('https://intercambio-api.usuario.workers.dev'+path,{...options,headers:{Origin:'https://usuario.github.io',...options.headers}});
    const preflight=await handle(request('/api/exchanges',{method:'OPTIONS'}),'/api/exchanges');
    assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),'https://usuario.github.io');assert.match(preflight.headers.get('access-control-allow-headers'),/Idempotency-Key/);
    const blocked=await handle(request('/api/exchanges',{method:'OPTIONS',headers:{Origin:'https://otro.example'}}),'/api/exchanges');assert.equal(blocked.status,403);assert.equal(blocked.headers.get('access-control-allow-origin'),null);
    const input={familyName:'Familia de prueba',participants:[{name:'Ana',phone:'5512345678'},{name:'Luis',phone:'3312345678'}]};
    const options={method:'POST',headers:{Authorization:`Bearer ${OWNER}`,'Idempotency-Key':'edge-create-idempotency-0000000','Content-Type':'application/json'},body:JSON.stringify(input)};
    const created=await handle(request('/api/exchanges',options),'/api/exchanges');assert.equal(created.status,201);const admin=(await created.json()).token;
    const panel=await (await handle(request('/api/exchange',{headers:{Authorization:`Bearer ${admin}`}}),'/api/exchange')).json();
    assert.equal(panel.familyName,input.familyName);assert.equal(panel.publicBaseUrl,'https://usuario.github.io/intercambio/');
    const invite=panel.invitations[0].token;
    const info=await (await handle(request('/api/invitation',{headers:{Authorization:`Bearer ${invite}`}}),'/api/invitation')).json();assert.deepEqual(info,{name:'Ana',familyName:input.familyName});
    const forbidden=await handle(request('/api/exchanges',{...options,headers:{...options.headers,Authorization:`Bearer ${invite}`}}),'/api/exchanges');assert.equal(forbidden.status,403);
  } finally { if(store)store.close();for(const key of ['DATABASE_PATH']){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}await rm(dir,{recursive:true,force:true}); }
});
