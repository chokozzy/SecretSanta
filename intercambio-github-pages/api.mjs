import { Buffer } from 'node:buffer';
import { timingSafeEqual } from 'node:crypto';
import { participantsFrom, familyNameFrom, draw, token, digest } from './core.mjs';
/** @param {{store: any, organizerSecret: string, publicBaseUrl?: string | null, allowedOrigin?: string | null}} options */
export function createApi({ store, organizerSecret, publicBaseUrl = null, allowedOrigin = null }) {
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(organizerSecret || '')) throw new Error('Configura una clave privada de organizador válida.');
  const ownerHash = digest(organizerSecret);
  if (publicBaseUrl) {
    const url = new URL(publicBaseUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('Configura la dirección HTTPS pública de la app.');
    publicBaseUrl = url.href.endsWith('/') ? url.href : url.href + '/';
  }
  return async function handle(request, path = new URL(request.url).pathname) {
    const origin = request.headers.get('origin');
    const accepted = !origin || origin === (allowedOrigin || new URL(request.url).origin);
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Vary': 'Origin' };
    if (accepted && origin) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type, Idempotency-Key';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    }
    const json = (status, data) => new Response(JSON.stringify(data), { status, headers });
    if (!accepted) return json(403, { error: 'Origen no permitido.' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    try {
      if (request.method === 'GET' && path === '/api/health') return json(200, { ok: true, storage: store.kind });
    const access = request.headers.get('authorization')?.replace(/^Bearer /, '');
    const isOwner = typeof access === 'string' && timingSafeEqual(Buffer.from(digest(access)), Buffer.from(ownerHash));
    if (request.method === 'GET' && path === '/api/organizer') {
      if (!isOwner) return json(403, { error: 'Solo el organizador puede acceder a este panel.' });
      const records = await store.recent();
      return json(200, { exchanges: records.map(r => ({ token: r.payload.adminToken, names: r.payload.names, familyName: familyNameFrom(r.payload.familyName) })) });
    }
    if (request.method === 'POST' && path === '/api/exchanges') {
      if (!isOwner) return json(403, { error: 'Solo el organizador puede hacer el sorteo.' });
      const key = request.headers.get('idempotency-key');
      if (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{20,100}$/.test(key)) return json(400, { error: 'Identificador de solicitud inválido.' });
      let participants, familyName; try { const input = await body(request); participants = participantsFrom(input.participants); familyName = familyNameFrom(input.familyName); } catch (e) { return json(400, { error: e.message }); }
      const names = participants.map(p => p.name); const phones = participants.map(p => p.phone);
      const recipients = draw(names); const adminToken = token(); const inviteTokens = names.map(() => token());
      const record = { request_hash: digest(key), admin_hash: digest(adminToken), participant_hashes: inviteTokens.map(digest), payload: { adminToken, familyName, names, phones, recipients, inviteTokens } };
      const saved = await store.save(record);
      if (familyNameFrom(saved.payload.familyName) !== familyName || (JSON.stringify(saved.payload.names) !== JSON.stringify(names) || JSON.stringify(saved.payload.phones) !== JSON.stringify(phones))) return json(409, { error: 'Esta solicitud ya se usó con otra lista. Recarga e intenta de nuevo.' });
      return json(201, { token: saved.payload.adminToken });
    }
    if (path.startsWith('/api/')) {
      if (!access || !/^[A-Za-z0-9_-]{32}$/.test(access)) return json(401, { error: 'El enlace está incompleto o no es válido.' });
      const hash = digest(access);
      if (request.method === 'GET' && path === '/api/exchange') {
        const record = await store.admin(hash); if (!record) return json(404, { error: 'No encontramos ese intercambio. Revisa tu enlace.' });
        const { names, phones = [], recipients, inviteTokens } = record.payload;
        const valid = recipients.length === names.length && new Set(recipients).size === names.length && recipients.every((r, i) => Number.isInteger(r) && r >= 0 && r < names.length && r !== i);
        const deliveries = await store.deliveries(hash);
        return json(200, { valid, publicBaseUrl, familyName: familyNameFrom(record.payload.familyName), invitations: names.map((name, i) => ({ name, phone: phones[i] || null, recipient: names[recipients[i]], sent: deliveries.some(d => d.participant_index === i && d.sent), token: inviteTokens[i] })) });
      }
      if (request.method === 'POST' && path === '/api/exchange/delivery') {
        const record = await store.admin(hash);
        if (!record) return json(403, { error: 'Solo el organizador puede registrar envíos.' });
        let data; try { data = await body(request); } catch (e) { return json(400, { error: e.message }); }
        if (!Number.isInteger(data.index) || data.index < 0 || data.index >= record.payload.names.length || typeof data.sent !== 'boolean') return json(400, { error: 'Seguimiento inválido.' });
        await store.mark(hash, data.index, data.sent);
        return json(200, { ok: true });
      }
      if ((request.method === 'GET' && path === '/api/invitation') || (request.method === 'POST' && path === '/api/invitation/reveal')) {
        const record = await store.participant(hash); if (!record) return json(404, { error: 'No encontramos esa invitación. Revisa tu enlace.' });
        const i = record.participant_hashes.indexOf(hash); const { names, recipients } = record.payload;
        return json(200, path.endsWith('/reveal') ? { name: names[i], familyName: familyNameFrom(record.payload.familyName), recipient: names[recipients[i]] } : { name: names[i], familyName: familyNameFrom(record.payload.familyName) });
      }
    }
      return json(404, { error: 'No encontrado.' });
    } catch (error) {
      console.error('Request failed:', error.message);
      return json(503, { error: 'No se pudo guardar o consultar el intercambio. Intenta de nuevo.' });
    }
  };
}
async function body(request) {
  if (!request.body) throw new Error('Solicitud inválida.');
  const reader = request.body.getReader(); const chunks = []; let size = 0;
  while (true) {
    const { value, done } = await reader.read(); if (done) break;
    size += value.byteLength;
    if (size > 20000) { await reader.cancel(); throw new Error('La lista es demasiado grande.'); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error('Solicitud inválida.'); }
}
