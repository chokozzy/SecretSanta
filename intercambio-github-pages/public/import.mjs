import { normalizePhone } from './share.mjs';
export function parseParticipants(text) {
  const participants = [];
  const errors = [];
  const seen = new Map();
  if (typeof text !== 'string' || text.length > 20000) return { participants, errors: [{ line: 0, message: 'La lista es demasiado larga. El máximo es de 100 personas.' }] };
  const lines = text.split(/\r?\n/);
  let nonempty = 0;
  for (let i = 0; i < lines.length; i++) {
    const value = lines[i].trim();
    if (!value) continue;
    nonempty++;
    if (nonempty === 1 && /^(nombre|participante)\s*[,;\t|]\s*(tel[eé]fono|whatsapp|n[uú]mero)$/i.test(value)) continue;
    const parts = value.match(/^(.*?)\s*[,;\t|]\s*(.*?)$/) || value.match(/^(.+?)\s+(\+?\d[\d ().-]*|\(\d[\d ().-]*)$/);
    if (!parts) { errors.push({ line: i + 1, message: 'Usa nombre, teléfono de 10 dígitos.' }); continue; }
    const name = parts[1].trim().replace(/\s+/g, ' ');
    if (!name || name.length > 60) { errors.push({ line: i + 1, message: 'El nombre debe tener entre 1 y 60 caracteres.' }); continue; }
    const key = name.normalize('NFKC').toLocaleLowerCase('es');
    if (seen.has(key)) { errors.push({ line: i + 1, message: `${name} ya aparece en el renglón ${seen.get(key)}. Agrega un apellido para distinguirlos.` }); continue; }
    seen.set(key, i + 1);
    let phone;
    try { phone = normalizePhone(parts[2]); } catch { errors.push({ line: i + 1, message: `${name}: escribe un número mexicano de 10 dígitos.` }); continue; }
    participants.push({ name, phone });
  }
  if (participants.length > 100) errors.push({ line: 0, message: 'El máximo es de 100 participantes.' });
  if (nonempty === 0) errors.push({ line: 0, message: 'Pega tu lista para revisarla.' });
  else if (participants.length < 2 && errors.length === 0) errors.push({ line: 0, message: 'Agrega al menos 2 participantes para sortear.' });
  return { participants, errors };
}
export function participantsText(participants) { return participants.map(p => `${p.name}, ${p.phone}`).join('\n'); }
