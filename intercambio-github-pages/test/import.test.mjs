import test from 'node:test';
import assert from 'node:assert/strict';
import { parseParticipants, participantsText } from '../public/import.mjs';
import { participantsFrom } from '../core.mjs';
test('importa la lista completa desde texto y columnas de Excel', () => {
  const result = parseParticipants('Nombre\tTeléfono\r\nAna García\t5512345678\r\n\r\nLuis Pérez, 33 1234 5678\nMaría López; (81) 1234-5678\nJosé | 5556781234\nRosa 6641234567');
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.participants, [{name:'Ana García',phone:'5512345678'},{name:'Luis Pérez',phone:'3312345678'},{name:'María López',phone:'8112345678'},{name:'José',phone:'5556781234'},{name:'Rosa',phone:'6641234567'}]);
  assert.deepEqual(participantsFrom(result.participants),result.participants);
  assert.deepEqual(parseParticipants(participantsText(result.participants)),result);
});
test('identifica renglones incorrectos y nombres repetidos sin omitirlos silenciosamente', () => {
  const result = parseParticipants('Ana, 5512345678\nLuis, 123\n ANA , 3312345678\nMaría sin teléfono\n, 8112345678\nRosa, 5512345678, extra');
  assert.deepEqual(result.errors.map(e=>e.line),[2,3,4,5,6]);
  assert.match(result.errors[1].message,/renglón 1/);
  const unicode = parseParticipants('Ána, 5512345678\nA\u0301na, 3312345678');
  assert.equal(unicode.errors[0].line,2);
});
test('acepta teléfonos compartidos y rechaza listas fuera de los límites', () => {
  assert.deepEqual(parseParticipants('Ana, 5512345678\nLuis, 5512345678').errors,[]);
  for(const text of ['', '\n\n', 'Ana, 5512345678', 'Nombre,Teléfono', 'x'.repeat(20001)]) assert.ok(parseParticipants(text).errors.length);
  const text=Array.from({length:100},(_,i)=>`Persona ${i}, 5512345678`).join('\n');
  assert.deepEqual(parseParticipants(text).errors,[]);
  assert.ok(parseParticipants(text+'\nOtra persona, 3312345678').errors.some(e=>/100/.test(e.message)));
});
test('los nombres se tratan como texto y los teléfonos no aceptan instrucciones', () => {
  const result=parseParticipants('<img src=x onerror=alert(1)>, 5512345678\nAna, 3312345678');
  assert.deepEqual(result.errors,[]); assert.equal(result.participants[0].name,'<img src=x onerror=alert(1)>');
  assert.equal(parseParticipants('Ana, javascript:alert(1)\nLuis, 3312345678').errors[0].line,1);
});
