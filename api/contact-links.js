import { createClient } from '@supabase/supabase-js';
import { contactUrls, readContacts } from '../lib/contact-links.js';

export default async function contacts(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return res.status(503).json({ contacts: {} });
  try {
    const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    return res.json({ contacts: contactUrls(await readContacts(db)) });
  } catch {
    return res.status(503).json({ contacts: {} });
  }
}
