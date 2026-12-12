import fs from 'node:fs';
import path from 'node:path';
import { hashPassword, verifyPassword, newToken, hashToken, USERNAME_RE, CHARNAME_RE, normalizeCharName, normalizeUsername, nameKey, TokenBucket } from './auth.js';
import { SPAWN } from '../shared/map.js';
import { ENDINGS } from './story/endings.js';
import { START_STEP } from './story/engine.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

export function createHttpHandler({ db, game, config }) {
  const ipBuckets = new Map();
  const roots = { '/shared/': path.join(config.root, 'shared'), '/': path.join(config.root, 'public') };
  setInterval(() => { const now = Date.now(); for (const [k, b] of ipBuckets) if (now - b.last > 600_000) ipBuckets.delete(k); }, 600_000).unref();

  const clientIp = (req) => (config.trustProxy && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress || '?';
  // IP + işlem başına hız sınırı. Aynı evdeki/kafedeki arkadaşlar tek IP paylaşabilir; sınırlar buna göre cömert.
  const limited = (req, kind, cap, perSec) => {
    const key = `${kind}:${clientIp(req)}`;
    let b = ipBuckets.get(key);
    if (!b) { b = new TokenBucket(cap, perSec); ipBuckets.set(key, b); }
    return !b.take();
  };
  const reject = (res, code, reason, error) => { console.log(`[hesap] ${reason} (${code})`); return json(res, code, { error }); };
  const json = (res, code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
    res.end(JSON.stringify(obj));
  };
  const body = (req) => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 8192) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { resolve({}); } });
    req.on('error', reject);
  });
  const auth = (req) => {
    const h = req.headers.authorization || '';
    const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
    if (!tok || tok.length > 200) return null;
    const s = db.getSession(hashToken(tok));
    return s ? { accountId: s.account_id, tokenHash: hashToken(tok) } : null;
  };
  const newSession = (accountId) => {
    const token = newToken();
    db.createSession(hashToken(token), accountId, Date.now() + config.sessionDays * 86400_000);
    return token;
  };
  const endingList = (ids) => ids.map(id => ({ id, title: ENDINGS[id].title, survived: ENDINGS[id].survived }));

  async function api(req, res, url) {
    const route = `${req.method} ${url.pathname}`;
    switch (route) {
      case 'POST /api/register': {
        if (limited(req, 'register', 20, 20 / 3600)) return reject(res, 429, 'kayıt: hız sınırı', 'Bu bağlantıdan çok fazla hesap açıldı. Biraz sonra tekrar dene.');
        const b = await body(req);
        const username = normalizeUsername(b.username), password = b.password;
        if (!USERNAME_RE.test(username)) return reject(res, 400, 'kayıt: geçersiz kullanıcı adı', 'Kullanıcı adı 3–20 karakter olmalı: harf (Türkçe dahil), rakam, _ . - kullanabilirsin. Boşluk ve @ olmaz.');
        if (typeof password !== 'string' || password.length < 6 || password.length > 72) return reject(res, 400, 'kayıt: geçersiz şifre', 'Şifre en az 6 karakter olmalı.');
        if (db.accountByName(username)) return reject(res, 409, 'kayıt: kullanıcı adı alınmış', 'Bu kullanıcı adı alınmış. Başka bir ad dene.');
        let id;
        try { id = db.createAccount(username, await hashPassword(password)); }
        catch { return reject(res, 409, 'kayıt: eş zamanlı çakışma', 'Bu kullanıcı adı alınmış. Başka bir ad dene.'); }
        console.log('[hesap] yeni kayıt');
        return json(res, 201, { token: newSession(id), username });
      }
      case 'POST /api/login': {
        if (limited(req, 'login', 30, 30 / 60)) return reject(res, 429, 'giriş: hız sınırı', 'Çok fazla deneme. Bir dakika bekle.');
        const { username, password } = await body(req);
        const acc = typeof username === 'string' ? db.accountByName(normalizeUsername(username)) : null;
        if (!acc) return reject(res, 401, 'giriş: hesap yok', 'Bu kullanıcı adıyla bir hesap yok. Yeni misin? Üstten “Kayıt ol”u seç.');
        if (typeof password !== 'string' || !(await verifyPassword(password, acc.pass_hash))) return reject(res, 401, 'giriş: yanlış şifre', 'Şifre hatalı.');
        return json(res, 200, { token: newSession(acc.id), username: acc.username });
      }
      case 'POST /api/logout': {
        const a = auth(req); if (a) db.deleteSession(a.tokenHash);
        return json(res, 200, { ok: true });
      }
      case 'GET /api/me': {
        const a = auth(req); if (!a) return json(res, 401, { error: 'Oturum geçersiz.' });
        const acc = db.accountById(a.accountId);
        const c = db.livingCharacter(a.accountId), dead = db.lastDeadCharacter(a.accountId);
        return json(res, 200, {
          username: acc.username,
          character: c && { id: c.id, name: c.name, status: c.status, clan: c.clan, chapter: c.chapter, generation: c.generation, survived: c.ending === 8 },
          lastDead: dead && { name: dead.name, generation: dead.generation, title: ENDINGS[dead.ending]?.title, epitaph: dead.epitaph },
          endings: endingList(db.accountEndings(a.accountId)),
          nextGeneration: db.nextGeneration(a.accountId),
        });
      }
      case 'POST /api/character': {
        const a = auth(req); if (!a) return json(res, 401, { error: 'Oturum geçersiz.' });
        if (limited(req, 'character', 20, 20 / 60)) return json(res, 429, { error: 'Çok fazla deneme.' });
        if (db.livingCharacter(a.accountId)) return json(res, 409, { error: 'Zaten yaşayan bir karakterin var.' });
        const name = normalizeCharName((await body(req)).name);
        if (!CHARNAME_RE.test(name)) return json(res, 400, { error: 'İsim 2–16 harf olmalı. Yalnızca ad: soyadını bilmiyorsun.' });
        const key = nameKey(name);
        if (db.livingNameTaken(key)) return json(res, 409, { error: 'Bu isimde yaşayan biri var. Başka bir isim seç.' });
        const prev = db.lastDeadCharacter(a.accountId);
        const generation = db.nextGeneration(a.accountId);
        const t = game.time();
        const traits = { honor: 0, loyalty: 0, mercy: 0, discipline: 0, ambition: 0, wisdom: 0 };
        let c;
        try {
          c = db.createCharacter({ accountId: a.accountId, name, nameKey: key, generation, traits, inventory: { koban: 10, onigiri: 1, bandage: 1 },
            x: SPAWN.x, y: SPAWN.y, bornYear: t.year });
        } catch { return json(res, 409, { error: 'Bu isimde yaşayan biri var.' }); }
        const date = game.gameDate();
        db.addChronicle(date, 'birth', `${date}: Savaşın ardından terk edilmiş bir köyde bulunan bir bebek—${name}—Takeshi ile Aiko'nun evine getirildi.`, c.id);
        if (prev) db.addChronicle(date, 'legacy', `${date}: ${prev.name} adlı savaşçı toprağa verildikten sonra, onun ruhunu taşıdığı fısıldanan bir çocuk—${name}—köye geldi.`, c.id, prev.id);
        if (c.step !== START_STEP) throw new Error('beklenmeyen başlangıç adımı');
        return json(res, 201, { character: { id: c.id, name: c.name, generation } });
      }
      case 'GET /api/legends':
        return json(res, 200, { chronicle: db.listChronicle(80), graves: db.listGraves() });
      case 'GET /api/status':
        return json(res, 200, game.stats());
      default:
        return json(res, 404, { error: 'Bulunamadı.' });
    }
  }

  function serveStatic(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    const prefix = pathname.startsWith('/shared/') ? '/shared/' : '/';
    const root = roots[prefix];
    let rel = decodeURIComponent(pathname.slice(prefix.length));
    if (!rel || rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(root, rel));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Bulunamadı'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache', ...SECURITY_HEADERS });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    });
  }

  return async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname === '/healthz') return json(res, 200, { ok: true });
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      return serveStatic(req, res, url.pathname);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) json(res, 500, { error: 'Sunucu hatası.' });
    }
  };
}
