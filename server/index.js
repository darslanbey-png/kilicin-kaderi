import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { config } from './config.js';
import { openDb } from './db.js';
import { Game } from './game.js';
import { createHttpHandler } from './http.js';

export function createServer(overrides = {}) {
  const cfg = { ...config, ...overrides };
  const db = openDb(cfg.dbFile);
  const game = new Game({ db, config: cfg });
  const server = http.createServer(createHttpHandler({ db, game, config: cfg }));
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });

  server.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname !== '/ws') return socket.destroy();
    if (cfg.allowedOrigins.length && !cfg.allowedOrigins.includes(req.headers.origin)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => game.handleSocket(ws));
  });

  game.start();
  const close = () => new Promise((resolve) => {
    game.stop();
    for (const c of wss.clients) c.terminate();
    server.close(() => { db.close(); resolve(); });
  });
  return { server, game, db, cfg, close };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  // Tek bir beklenmeyen hata 20 kişinin oyununu kapatmasın: kaydet ve devam et.
  process.on('uncaughtException', (e) => console.error('[hata] yakalanmamış istisna:', e));
  process.on('unhandledRejection', (e) => console.error('[hata] yakalanmamış söz:', e));
  let created;
  try { created = createServer(); }
  catch (e) { console.error('[hata] sunucu başlatılamadı:', e); process.exit(1); }
  const { server, cfg, close } = created;
  server.on('error', (e) => { console.error('[hata] port dinlenemedi:', cfg.port, e.code); process.exit(1); });
  server.listen(cfg.port, cfg.host, () => {
    console.log(`⚔  Kılıcın Kaderi sunucusu çalışıyor: http://localhost:${cfg.port}  (veri tabanı: ${cfg.dbFile})`);
  });
  // Barındırma platformu (Railway vb.) farklı bir PORT verirse, alan adı 3000'e yönlendirilmiş olabilir:
  // aynı sunucuyu 3000'de de dinle ki iki durumda da çalışsın.
  if (cfg.port !== 3000 && process.env.NO_EXTRA_PORT !== '1') {
    const extra = http.createServer();
    extra.on('request', (req, res) => server.emit('request', req, res));
    extra.on('upgrade', (req, sock, head) => server.emit('upgrade', req, sock, head));
    extra.on('error', (e) => console.warn('3000 portu dinlenemedi:', e.code));
    extra.listen(3000, cfg.host, () => console.log('   (ek olarak 3000 portunda da dinleniyor)'));
  }
  let closing = false;
  const shutdown = async (sig) => {
    if (closing) return; closing = true;
    console.log(`\n${sig} alındı, dünya kaydediliyor...`);
    await close();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
