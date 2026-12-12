import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  root: ROOT,
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  dbFile: process.env.DB_FILE || path.join(ROOT, 'data', 'kilic.db'),
  // 1 oyun saati kaç gerçek milisaniye? Varsayılan: 1 dakika (1 oyun günü = 24 dk, 1 mevsim ≈ 2,8 saat)
  msPerGameHour: Number(process.env.MS_PER_GAME_HOUR || 60_000),
  sessionDays: Number(process.env.SESSION_DAYS || 30),
  // Virgülle ayrılmış izinli Origin listesi; boşsa kontrol yapılmaz (LAN testi için)
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
  trustProxy: process.env.TRUST_PROXY === '1',
  maxPlayers: Number(process.env.MAX_PLAYERS || 200),
  villageRebuildMs: Number(process.env.VILLAGE_REBUILD_MS || 2 * 3600_000),
  trainingCooldownMs: Number(process.env.TRAINING_COOLDOWN_MS || 3 * 60_000),
};
