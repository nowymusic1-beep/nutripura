const domains = {
  instagram: ['instagram.com', 'www.instagram.com'],
  tiktok: ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com'],
  facebook: ['facebook.com', 'www.facebook.com', 'fb.com', 'www.fb.com'],
};

export const contactFields = ['instagram', 'tiktok', 'facebook', 'email', 'whatsapp'];

export function normalizeContacts(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Contactos inválidos');
  const links = {};
  for (const key of contactFields) {
    const raw = input[key] ?? '';
    if (typeof raw !== 'string' || raw.length > 320) throw new Error('Valor inválido para ' + key);
    const value = raw.trim();
    if (!value) continue;
    if (key === 'email') {
      if (!/^[a-z0-9.!#$%&'*+/=?^_{}|~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value)) throw new Error('Ingresa un correo válido');
      links[key] = value;
    } else if (key === 'whatsapp') {
      const number = value.replace(/[+ ()-]/g, '');
      if (!/^[1-9][0-9]{7,14}$/.test(number)) throw new Error('Ingresa WhatsApp con código de país');
      links[key] = number;
    } else {
      let url;
      try { url = new URL(value); } catch { throw new Error('Ingresa una URL HTTPS para ' + key); }
      if (url.protocol !== 'https:' || !domains[key].includes(url.hostname) || url.username || url.password || url.port || url.pathname === '/') throw new Error('Ingresa la URL del perfil de ' + key);
      links[key] = url.href;
    }
  }
  return links;
}

export async function readContacts(db) {
  const {data, error} = await db.from('np_contact_links').select('links').eq('id', 1).maybeSingle();
  if (error) throw error;
  return normalizeContacts(data?.links ?? {});
}

export function contactUrls(links) {
  return Object.fromEntries(Object.entries(links).map(([key,value]) => [
    key, key === 'email' ? 'mailto:' + value.replaceAll('%','%25').replaceAll('#','%23').replaceAll('?','%3F') : key === 'whatsapp' ? 'https://wa.me/' + value : value,
  ]));
}
