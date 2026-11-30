import { normalizePhone } from './public/share.mjs';
import { randomInt, randomBytes, createHash } from 'node:crypto';
export const token = () => randomBytes(24).toString('base64url');
export const digest = value => createHash('sha256').update(value).digest('hex');
export function namesFrom(input) {
  if (!Array.isArray(input) || input.length < 2 || input.length > 100) throw new Error('Agrega entre 2 y 100 participantes.');
  const names = input.map(n => typeof n === 'string' ? n.trim().replace(/\s+/g, ' ') : '');
  if (names.some(n => !n || n.length > 60)) throw new Error('Cada nombre debe tener entre 1 y 60 caracteres.');
  if (new Set(names.map(n => n.normalize('NFKC').toLocaleLowerCase('es'))).size !== names.length) throw new Error('Hay nombres repetidos. Usa un apellido para distinguirlos.');
  return names;
}
export function draw(names) {
  let recipients;
  do {
    recipients = names.map((_, i) => i);
    for (let i = recipients.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [recipients[i], recipients[j]] = [recipients[j], recipients[i]];
    }
  } while (recipients.some((r, i) => r === i));
  return recipients;
}
export function participantsFrom(input) {
  if (!Array.isArray(input)) throw new Error('Agrega los nombres y números de los participantes.');
  const names = namesFrom(input.map(p => p?.name));
  return input.map((p, i) => {
    let phone;
    try { phone = normalizePhone(p.phone); } catch (e) { throw new Error(`${names[i]}: ${e.message}`); }
    return { name: names[i], phone };
  });
}

export function familyNameFrom(value) {
  if (value === undefined) return 'Intercambio familiar';
  if (typeof value !== 'string') throw new Error('Escribe el nombre de la familia.');
  const name = value.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 80) throw new Error('El nombre de la familia debe tener entre 1 y 80 caracteres.');
  return name;
}
