export function normalizePhone(value) {
  if (typeof value !== 'string' || !/^[+\d\s().-]+$/.test(value.trim())) throw new Error('Escribe un número de México de 10 dígitos.');
  let phone = value.trim().replace(/[\s().-]/g, '');
  // Keep previously saved Mexican numbers compatible with the new local format.
  if (/^\+52\d{10}$/.test(phone)) phone = phone.slice(3);
  if (!/^[2-9]\d{9}$/.test(phone)) throw new Error('Escribe los 10 dígitos del número de México, sin +52.');
  return phone;
}
export function publicOrigin(value) {
  try {
    const url = new URL(value); const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === '[::1]' || /^(127\.|10\.|192\.168\.|0\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return false;
    return url.origin;
  } catch { return false; }
}
export function siteLink(base, hash) { const url = new URL(base); url.search = ''; url.hash = ''; if (!url.pathname.endsWith('/')) url.pathname += '/'; url.hash = hash; return url.href; }
export function invitationLink(base, token) { return siteLink(base, `invite=${encodeURIComponent(token)}`); }
export function whatsappLink(base, item, familyName = 'Intercambio familiar') {
  if (!publicOrigin(base)) return null;
  const phone = normalizePhone(item.phone);
  const text = `¡Hola, ${item.name}! 🎁 Ya hicimos el sorteo de ${familyName}. Abre tu enlace privado para descubrir a quién le regalas:\n${invitationLink(base, item.token)}\nGuarda este enlace y no lo compartas: es solo para ti. 🤫`;
  return `https://wa.me/52${phone}?text=${encodeURIComponent(text)}`;
}
