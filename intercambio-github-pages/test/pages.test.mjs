import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildPages } from '../scripts/build-pages.mjs';
import { familyNameFrom } from '../core.mjs';
test('nombre de familia: valida, normaliza y conserva compatibilidad con sorteos anteriores',()=>{
  assert.equal(familyNameFrom('  Familia   García  '),'Familia García');
  assert.equal(familyNameFrom(undefined),'Intercambio familiar');
  for(const name of ['', '  ', 42, null, 'a'.repeat(81)]) assert.throws(()=>familyNameFrom(name));
});
test('paquete estático de Pages incluye solo pantallas y URL pública de la API',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'pages-build-')); const output=pathToFileURL(dir+'/');
  try {
    const api='https://intercambio-api.usuario.workers.dev';
    await buildPages(api,output);
    const files=await readdir(dir); assert.deepEqual(files.sort(),['.nojekyll','app.js','config.mjs','fonts','import.mjs','index.html','share.mjs','style.css'].sort());
    const config=await readFile(join(dir,'config.mjs'),'utf8'); assert.ok(config.includes(api)); assert.ok(!config.includes('ORGANIZER_KEY'));
    const html=await readFile(join(dir,'index.html'),'utf8'); assert.ok(html.includes('href="./style.css"')); assert.ok(html.includes('src="./app.js"'));
    assert.ok(html.includes("connect-src 'self' https://intercambio-api.usuario.workers.dev;"),'CSP debe permitir solo el origen de la API');
    assert.ok(html.includes('noindex')); assert.ok(!html.includes('googleapis'));
    const css=await readFile(join(dir,'style.css'),'utf8'); assert.ok(!/https?:\/\//.test(css),'sin recursos de terceros');
    for(const value of ['', 'http://localhost:3000', api+'?secret=x', 'https://user:password@example.com']) await assert.rejects(()=>buildPages(value,output));
  } finally {await rm(dir,{recursive:true,force:true});}
});
