import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, publicOrigin, whatsappLink, invitationLink } from '../public/share.mjs';
import { participantsFrom } from '../core.mjs';
test('números mexicanos de 10 dígitos y compatibilidad con datos anteriores', () => {
  for (const phone of ['5512345678', '55 1234 5678', '(55) 1234-5678', '+52 (55) 1234-5678']) assert.equal(normalizePhone(phone), '5512345678');
  for (const phone of ['+1 202 555 0101','0123456789','551234567','55123456789','525512345678','55abc12345678','+52;alert(1)',null]) assert.throws(()=>normalizePhone(phone));
  assert.deepEqual(participantsFrom([{name:' Ana ',phone:'5512345678'},{name:'Luis',phone:'3312345678'}]),[{name:'Ana',phone:'5512345678'},{name:'Luis',phone:'3312345678'}]);
  assert.throws(()=>participantsFrom([{name:'Ana',phone:'5512345678'},{name:'Luis',phone:'12345'}]));
});
test('WhatsApp lleva solo el enlace individual y el número normalizado', () => {
  const item={name:'Ana & José',phone:'5512345678',token:'individual-123',recipient:'NO_REVELAR_EN_MENSAJE'};
  const url=new URL(whatsappLink('https://familia.example',item));
  assert.equal(new URL(whatsappLink('https://familia.example',{...item,phone:'+525512345678'})).pathname,'/525512345678');
  assert.equal(url.origin,'https://wa.me'); assert.equal(url.pathname,'/525512345678');
  const message=url.searchParams.get('text'); assert.ok(message.includes('Ana & José'));
  assert.ok(message.includes('https://familia.example/#invite=individual-123')); assert.ok(!message.includes('admin=')); assert.ok(!message.includes(item.recipient));
});
test('no genera invitaciones de WhatsApp con direcciones locales', () => {
  for (const base of ['http://127.0.0.1:3000','https://localhost','https://127.0.0.1','https://192.168.1.2','https://10.0.0.1','https://[::1]','https://familia.local','javascript:alert(1)']) {
    assert.equal(publicOrigin(base),false); assert.equal(whatsappLink(base,{name:'Ana',phone:'+525500000001',token:'abc'}),null);
  }
});

test('conserva la ruta del repositorio de GitHub Pages en invitaciones y WhatsApp', () => {
  const base='https://usuario.github.io/intercambio/';
  assert.equal(invitationLink(base,'private-123'),base+'#invite=private-123');
  const message=new URL(whatsappLink(base,{name:'Ana',phone:'5512345678',token:'private-123'},'Familia García')).searchParams.get('text');
  assert.ok(message.includes('Familia García')); assert.ok(message.includes(base+'#invite=private-123'));
});
