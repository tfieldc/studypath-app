// StudyPath Classroom server on Cloudflare.
// It serves the website (the "classroom" folder) and translates teacher announcements for parents.
// Translation uses Cloudflare's free AI allowance. Only signed-in users can ask for translations.
const MODEL = '@cf/google/gemma-4-26b-a4b-it';
export const LANGS = {
  fr: 'French', es: 'Spanish', ar: 'Arabic', ur: 'Urdu', ta: 'Tamil', pa: 'Punjabi', zh: 'Simplified Chinese',
  tl: 'Tagalog (Filipino)', hi: 'Hindi', fa: 'Persian (Farsi)', pt: 'Portuguese', gu: 'Gujarati', bn: 'Bengali',
  so: 'Somali', ko: 'Korean', vi: 'Vietnamese', uk: 'Ukrainian', ru: 'Russian', pl: 'Polish', it: 'Italian',
  tr: 'Turkish', ja: 'Japanese', ps: 'Pashto', am: 'Amharic', ti: 'Tigrinya'
};
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function signedIn(req, env) {
  const auth = req.headers.get('Authorization') || '';
  if (!/^Bearer \S+$/.test(auth)) return false;
  const r = await fetch(env.SUPABASE_URL + '/auth/v1/user', { headers: { Authorization: auth, apikey: env.SUPABASE_KEY } });
  return r.ok;
}
async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export function readAnswer(r) {
  const c = r && r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content;
  return String(c || (r && r.response) || '').trim();
}
async function translateOne(text, lang, env) {
  if (!text.trim()) return text;
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request('https://translate.cache/' + lang + '/' + await sha(text));
  if (cache) { const hit = await cache.match(key); if (hit) return await hit.text(); }
  const r = await env.AI.run(MODEL, {
    messages: [
      { role: 'system', content: `You translate messages from a school teacher to parents, from English into ${LANGS[lang]}. Translate everything, including days of the week and months. Keep people's names, numbers, amounts, times and web links unchanged. Reply with only the translation, nothing else.` },
      { role: 'user', content: text }
    ],
    max_tokens: Math.min(2000, Math.ceil(text.length * 1.5) + 100),
    temperature: 0.2,
    chat_template_kwargs: { enable_thinking: false }
  });
  const out = readAnswer(r);
  if (!out) throw new Error('empty translation');
  if (cache) await cache.put(key, new Response(out, { headers: { 'Cache-Control': 'max-age=2592000' } }));
  return out;
}
export async function translate(req, env) {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  if (!await signedIn(req, env)) return json({ error: 'Sign in first' }, 401);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const lang = body && body.lang;
  const items = Array.isArray(body && body.items) ? body.items.slice(0, 10) : [];
  if (!Object.prototype.hasOwnProperty.call(LANGS, lang)) return json({ error: 'That language is not supported' }, 400);
  try {
    const out = await Promise.all(items.map(async it => ({
      id: String(it.id || ''),
      title: await translateOne(String(it.title || '').slice(0, 200), lang, env),
      body: await translateOne(String(it.body || '').slice(0, 4000), lang, env)
    })));
    return json({ items: out });
  } catch (e) {
    return json({ error: 'Translation is not available right now' }, 502);
  }
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/api/translate') return translate(req, env);
    return env.ASSETS.fetch(req);
  }
};
