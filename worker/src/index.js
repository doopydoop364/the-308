// The 3:08 letters inbox. The offline reader app posts feedback and letters here; the papers'
// scheduled runs read them from the D1 database with the Cloudflare connector and mark them handled.
// Each paper has its own key. Only its sha256 is here; the key itself is sealed in the app's
// encrypted settings, so only an unlocked device can post.
const PAPERS = { weekday: 'WEEKDAY_KEY_SHA256', weekend: 'WEEKEND_KEY_SHA256' };
const ORIGIN = 'https://doopydoop364.github.io', MAX_BODY = 8000, MAX_PER_DAY = 60;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);

export default {
  async fetch(req, env) {
    const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
    const out = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname === '/health' && req.method === 'GET') { await env.DB.prepare('SELECT 1 FROM letters LIMIT 1').all(); return out(200, { ok: true }) }
    if (url.pathname !== '/letters' || req.method !== 'POST') return out(404, { error: 'not found' });
    const text = await req.text();
    if (text.length > MAX_BODY) return out(413, { error: 'too long' });
    let r; try { r = JSON.parse(text) } catch { return out(400, { error: 'not json' }) }
    const want = PAPERS[r?.paper] && env[PAPERS[r.paper]];
    if (!want || typeof r.key !== 'string') return out(403, { error: 'no' });
    const got = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(r.key)));
    if (got !== want) return out(403, { error: 'no' });
    if (!/^[\w-]{8,64}$/.test(r.id || '') || !Array.isArray(r.fields) || !r.fields.length || r.fields.length > 20) return out(400, { error: 'bad letter' });
    const fields = r.fields.map(f => [clean(f?.[0], 80), clean(f?.[1], 2000)]).filter(f => f[1]);
    if (!fields.length) return out(400, { error: 'empty' });
    const day = new Date(Date.now() - 864e5).toISOString();
    const { n } = await env.DB.prepare('SELECT count(*) AS n FROM letters WHERE paper = ? AND received > ?').bind(r.paper, day).first();
    if (n >= MAX_PER_DAY) return out(429, { error: 'too many today' });
    await env.DB.prepare('INSERT OR IGNORE INTO letters (id, paper, edition, written, received, fields) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(r.id, r.paper, clean(r.edition, 10), clean(r.at, 30), new Date().toISOString(), JSON.stringify(fields)).run();
    return out(200, { ok: true });
  }
};
