import { config } from './config.mjs';
import { parseParticipants, participantsText } from './import.mjs';
import { normalizePhone, publicOrigin, invitationLink, siteLink, whatsappLink } from './share.mjs';
const appBaseUrl = new URL('./', location.href).href;
const $ = id => document.getElementById(id);
const participants = [];
let invitations = [];
let revealed = false;
const params = new URLSearchParams(location.hash.slice(1));
// La clave del organizador se toma una vez del enlace y se quita de la URL al instante:
// queda solo en esta pestaña (sessionStorage), no en el historial, marcadores ni capturas.
const OWNER_KEY = 'organizer-access';
function storedOwner() { try { return sessionStorage.getItem(OWNER_KEY); } catch { return null; } }
if (params.has('organizer')) {
  try { sessionStorage.setItem(OWNER_KEY, params.get('organizer')); } catch {}
  const rest = new URLSearchParams(params); rest.delete('organizer');
  history.replaceState(null, '', location.pathname + location.search + (rest.toString() ? '#' + rest : ''));
}
const ownerAccess = params.has('invite') ? null : (params.get('organizer') || storedOwner());
const exchangeAccess = params.get('exchange') || params.get('admin');
const mode = params.has('invite') ? 'invite' : ownerAccess ? 'owner' : exchangeAccess ? 'admin' : 'welcome';
const access = params.get('invite') || exchangeAccess || ownerAccess;
let panelData = null;
let openedIndex = null;
function ownerHeaders() { return { Authorization: `Bearer ${ownerAccess}` }; }
function status(message = '') { $('status').textContent = message; }
async function api(path, options = {}) {
  const response = await fetch(config.apiBaseUrl ? config.apiBaseUrl.replace(/\/$/,'') + path : path, { ...options, headers: { 'Content-Type': 'application/json', ...(access ? { Authorization: `Bearer ${access}` } : {}), ...options.headers }, cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'No se pudo completar la solicitud.'), { status: response.status });
  return data;
}
function show(section) {
  ['welcome', 'setup', 'organizer', 'participant'].forEach(id => { $(id).hidden = id !== section; });
}
function nameRow(name) {
  const row = document.createElement('li');
  const avatar = document.createElement('span'); avatar.className = 'avatar'; avatar.textContent = name[0].toLocaleUpperCase('es');
  const label = document.createElement('span'); label.className = 'person'; label.textContent = name;
  row.append(avatar, label); return row;
}
function renderNames() {
  $('names').replaceChildren(...participants.map(({name, phone}, index) => {
    const row = nameRow(name); const remove = document.createElement('button');
    remove.type = 'button'; remove.className = 'remove'; remove.textContent = '×'; remove.setAttribute('aria-label', `Quitar a ${name}`);
    remove.onclick = () => { participants.splice(index, 1); $('bulk-list').value = participantsText(participants); delete $('create').dataset.key; reviewList(); };
    const number = document.createElement('small'); number.className = 'phone-number'; number.textContent = phone; row.querySelector('.person').append(number);
    row.append(remove); return row;
  }));
  $('count').textContent = `${participants.length} participante${participants.length === 1 ? '' : 's'}`;
  $('empty').hidden = participants.length > 0; $('create').disabled = participants.length < 2 || !$('family-name').value.trim();
}
function reviewList() {
  const result = parseParticipants($('bulk-list').value);
  participants.splice(0);
  $('import-feedback').replaceChildren();
  delete $('create').dataset.key;
  if (result.errors.length) {
    const heading = document.createElement('p'); heading.textContent = 'Corrige estos datos y vuelve a revisar:';
    const list = document.createElement('ul');
    for (const error of result.errors) { const row = document.createElement('li'); row.textContent = `${error.line ? `Renglón ${error.line}: ` : ''}${error.message}`; list.append(row); }
    $('import-feedback').append(heading, list); $('import-feedback').className = 'notice';
    $('bulk-list').setAttribute('aria-invalid', 'true');
  } else {
    participants.push(...result.participants);
    $('import-feedback').textContent = `✓ ${participants.length} participantes listos. Revisa nombres y números antes de sortear.`;
    $('import-feedback').className = 'validation'; $('bulk-list').removeAttribute('aria-invalid');
  }
  renderNames(); status();
}
$('bulk-form').onsubmit = event => { event.preventDefault(); reviewList(); };
$('bulk-list').oninput = () => {
  participants.splice(0); delete $('create').dataset.key; renderNames(); status();
  $('bulk-list').removeAttribute('aria-invalid');
  $('import-feedback').className = 'field-help'; $('import-feedback').textContent = 'Lista modificada. Pulsa Revisar lista para continuar.';
};
$('add-form').onsubmit = event => {
  event.preventDefault(); const name = $('name').value.trim().replace(/\s+/g, ' ');
  if (!name) return;
  let phone; try { phone = normalizePhone($('phone').value); } catch (error) { return status(error.message); }
  if (/[,;|\t\n]/.test(name)) return status('Escribe el nombre sin comas, punto y coma ni barras.');
  $('bulk-list').value = [$('bulk-list').value.trimEnd(), `${name}, ${phone}`].filter(Boolean).join('\n');
  $('name').value = ''; $('phone').value = ''; reviewList(); $('name').focus();
};
async function copyLink(value, button) {
  try { await navigator.clipboard.writeText(value); const original = button.textContent; button.textContent = '¡Copiado!'; setTimeout(() => { button.textContent = original; }, 2000); }
  catch { status('No se pudo copiar automáticamente. Copia el enlace del campo.'); const input = document.createElement('input'); input.value = value; input.readOnly = true; button.after(input); input.select(); }
}
function renderInvites(data) {
  $('exchange-family').textContent = data.familyName; document.title = `${data.familyName} · Entre nosotros`;
  panelData = data; invitations = data.invitations; show('organizer');
  if (ownerAccess) { $('new-exchange').hidden = false; $('new-exchange').href = siteLink(appBaseUrl, 'nuevo'); }
  const base = data.publicBaseUrl || appBaseUrl;
  const canShare = Boolean(publicOrigin(base));
  $('validation').textContent = data.valid ? `✓ Sorteo válido: ${invitations.length} personas dan y reciben una vez, sin autoasignaciones.` : 'No se pudo validar el sorteo. No compartas estas invitaciones.';
  $('validation').classList.toggle('invalid', !data.valid);
  $('share-warning').hidden = canShare;
  $('share-warning').textContent = 'Modo local: los enlaces solo abren en esta computadora. WhatsApp se habilitará al publicar la app con una dirección HTTPS accesible para tu familia.';
  $('assignments').replaceChildren(...invitations.map(item => {
    const row = document.createElement('tr');
    for (const value of [item.name, item.recipient]) { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); }
    return row;
  }));
  $('invites').replaceChildren(...invitations.map((item, index) => {
    const row = nameRow(item.name); row.classList.add('invite-row');
    const number = document.createElement('small'); number.className = 'phone-number'; number.textContent = item.phone ? (() => { try { return normalizePhone(item.phone); } catch { return 'Revisa el número guardado'; } })() : 'Sin número (sorteo anterior)'; row.querySelector('.person').append(number);
    const actions = document.createElement('div'); actions.className = 'invite-actions';
    const copy = document.createElement('button'); copy.className = 'copy'; copy.textContent = 'Copiar enlace'; copy.disabled = !data.valid;
    copy.onclick = () => copyLink(invitationLink(base, item.token), copy);
    let href = null;
    if (data.valid && item.phone && canShare) { try { href = whatsappLink(base, item, data.familyName); } catch {} }
    const send = document.createElement(href ? 'a' : 'button'); send.className = 'whatsapp'; send.textContent = 'Enviar por WhatsApp';
    if (href) { send.href = href; send.target = 'family-whatsapp'; send.rel = 'noopener noreferrer'; send.setAttribute('aria-label', `Enviar por WhatsApp a ${item.name}`); }
    else { send.disabled = true; send.title = !canShare ? 'Publica la app para compartir los enlaces.' : 'Se necesita un número válido y un sorteo validado.'; }
    const checkLabel = document.createElement('label'); checkLabel.className = 'sent-check';
    const check = document.createElement('input'); check.type = 'checkbox'; check.checked = Boolean(item.sent); check.setAttribute('aria-label', `Ya envié la invitación a ${item.name}`);
    check.onchange = async () => { check.disabled = true; await markSent(index, check.checked); };
    checkLabel.append(check, document.createTextNode('Ya lo envié'));
    actions.append(send, copy, checkLabel); row.append(actions); return row;
  }));
  renderQueue();
}
function renderQueue() {
  const sent = invitations.filter(p => p.sent).length;
  const next = invitations.findIndex(p => !p.sent);
  $('queue-progress').textContent = next < 0 ? `¡Listo! Marcaste ${sent} invitaciones como enviadas.` : `${sent} de ${invitations.length} marcadas como enviadas · Sigue: ${invitations[next].name}`;
  const button = $('queue-open'); button.hidden = true; button.removeAttribute('href');
  $('queue-confirm').hidden = next < 0;
  $('queue-confirm').disabled = next < 0 || openedIndex !== next;
  if (next < 0) return;
  let href = null;
  try { if (panelData.valid) href = whatsappLink(panelData.publicBaseUrl || appBaseUrl, invitations[next], panelData.familyName); } catch {}
  if (!href) {
    if (publicOrigin(panelData.publicBaseUrl || appBaseUrl)) $('queue-progress').textContent += ' · Revisa su número antes de continuar.';
    return;
  }
  button.hidden = false; button.href = href; button.textContent = `Abrir WhatsApp de ${invitations[next].name} ↗`;
  button.onclick = () => { openedIndex = next; $('queue-confirm').disabled = false; };
}
async function markSent(index, sent) {
  status('Guardando avance…');
  try {
    await api('/api/exchange/delivery', { method: 'POST', body: JSON.stringify({ index, sent }) });
    invitations[index].sent = sent; openedIndex = null; renderInvites(panelData); status();
  } catch (error) { renderInvites(panelData); status(error.message); }
}
$('queue-confirm').onclick = async () => {
  if (openedIndex === null) return;
  $('queue-confirm').disabled = true;
  await markSent(openedIndex, true);
};
$('toggle-results').onclick = () => {
  const open = $('results').hidden; $('results').hidden = !open;
  $('toggle-results').setAttribute('aria-expanded', String(open));
  $('toggle-results').textContent = open ? 'Ocultar asignaciones' : 'Ver quién le regala a quién';
};
$('family-name').oninput = () => { delete $('create').dataset.key; renderNames(); };
$('create').onclick = async () => {
  if (!$('family-name').reportValidity()) return;
  $('create').disabled = true; $('family-name').disabled = true; $('bulk-list').disabled = true; $('review-list').disabled = true; $('name').disabled = true; $('phone').disabled = true; document.querySelector('.add').disabled = true;
  document.querySelectorAll('.remove').forEach(b => { b.disabled = true; }); status('Guardando y sorteando…');
  try {
    // Reuse the same key after a network failure: a retry cannot create a different draw.
    const key = $('create').dataset.key ||= crypto.randomUUID();
    const result = await api('/api/exchanges', { method: 'POST', headers: { 'Idempotency-Key': key, ...ownerHeaders() }, body: JSON.stringify({ participants, familyName: $('family-name').value }) });
    location.hash = `exchange=${result.token}`; location.reload();
  } catch (error) { status(error.message); $('create').disabled = false; }
  finally { $('family-name').disabled = false; $('bulk-list').disabled = false; $('review-list').disabled = false; $('name').disabled = false; $('phone').disabled = false; document.querySelector('.add').disabled = false; document.querySelectorAll('.remove').forEach(b => { b.disabled = false; }); }
};
// Editing the draft means the next creation request represents a new exchange.
$('names').addEventListener('click', () => { delete $('create').dataset.key; });
$('copy-admin').onclick = () => copyLink(siteLink(appBaseUrl, `admin=${exchangeAccess}`), $('copy-admin'));
$('reveal').onclick = async () => {
  if (revealed) { $('secret').hidden = true; revealed = false; $('reveal').textContent = 'Volver a ver mi resultado'; return; }
  $('reveal').disabled = true; status();
  try { const data = await api('/api/invitation/reveal', { method: 'POST' }); $('recipient').textContent = data.recipient; $('secret').hidden = false; revealed = true; $('reveal').textContent = 'Ocultar mi resultado'; }
  catch (error) { status(error.message); }
  finally { $('reveal').disabled = false; }
};
async function init() {
  if (mode === 'welcome') return;
  status('Cargando…');
  try {
    if (mode === 'owner') {
      const data = await api('/api/organizer', { headers: ownerHeaders() });
      $('history').hidden = data.exchanges.length === 0; $('history').open = data.exchanges.length > 0;
      $('history-list').replaceChildren(...data.exchanges.map(item => {
        const row = document.createElement('li'); const link = document.createElement('a');
        link.textContent = `${item.familyName} · ${item.names.length} participantes: ${item.names.slice(0, 3).join(', ')}${item.names.length > 3 ? '…' : ''}`;
        link.href = siteLink(appBaseUrl, `exchange=${item.token}`); row.append(link); return row;
      }));
      if (exchangeAccess) renderInvites(await api('/api/exchange'));
      else show('setup');
    } else if (mode === 'admin') renderInvites(await api('/api/exchange'));
    else { const data = await api('/api/invitation'); $('participant-family').textContent = data.familyName; document.title = `${data.familyName} · Entre nosotros`; $('greeting').textContent = `Hola, ${data.name}.`; show('participant'); }
    status();
  } catch (error) {
    if (mode === 'owner' && error.status === 403) { try { sessionStorage.removeItem(OWNER_KEY); } catch {} }
    show('welcome'); status(error.message);
  }
}
init();
// Invitation links also work when opened in the same tab as another exchange.
window.addEventListener('hashchange', () => location.reload());
