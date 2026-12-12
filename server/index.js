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
  const { server, cfg, close } = createServer();
  server.listen(cfg.port, cfg.host, () => {
    console.log(`⚔  Kılıcın Kaderi sunucusu çalışıyor: http://localhost:${cfg.port}  (veri tabanı: ${cfg.dbFile})`);
  });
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
