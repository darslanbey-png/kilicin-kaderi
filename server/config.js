import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Ortam değişkenleri panelden elle girilir; boşluklu ya da hatalı değer sunucuyu çökertmesin.
const num = (name, fallback, min = 0, max = Infinity) => {
  const raw = String(process.env[name] ?? '').trim();
  const n = Number(raw);
  if (raw === '' ) return fallback;
  if (!Number.isFinite(n) || n < min || n > max) { console.warn(`[ayar] ${name}="${raw}" geçersiz, ${fallback} kullanılıyor`); return fallback; }
  return n;
};

export const config = {
  root: ROOT,
  port: num('PORT', 3000, 1, 65535),
  host: process.env.HOST?.trim() || '0.0.0.0',
  // Railway'de volume hangi yola bağlanırsa bağlansın veritabanı oraya yazılır (kalıcı olur).
  dbFile: (process.env.RAILWAY_VOLUME_MOUNT_PATH?.trim() && path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH.trim(), 'kilic.db')) ||
    process.env.DB_FILE?.trim() || path.join(ROOT, 'data', 'kilic.db'),
  // 1 oyun saati kaç gerçek milisaniye? Varsayılan: 1 dakika (1 oyun günü = 24 dk, 1 mevsim ≈ 2,8 saat)
  msPerGameHour: num('MS_PER_GAME_HOUR', 60_000, 1000),
  sessionDays: num('SESSION_DAYS', 30, 1),
  // Virgülle ayrılmış izinli Origin listesi; boşsa kontrol yapılmaz (LAN testi için)
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
  // Railway / Fly / Render gibi platformlarda istekler bir ara sunucudan gelir; gerçek IP X-Forwarded-For'dadır.
  // Bunu açmazsak hız sınırı tüm oyuncular için tek bir IP'ye uygulanır ve kayıt/giriş kilitlenir.
  trustProxy: process.env.TRUST_PROXY?.trim() === '1' ||
    (process.env.TRUST_PROXY?.trim() !== '0' && !!(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_ENVIRONMENT_NAME || process.env.FLY_APP_NAME || process.env.RENDER)),
  maxPlayers: num('MAX_PLAYERS', 200, 1),
  villageRebuildMs: num('VILLAGE_REBUILD_MS', 2 * 3600_000),
  trainingCooldownMs: num('TRAINING_COOLDOWN_MS', 3 * 60_000),
};

if (process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_ENVIRONMENT_NAME) {
  if (process.env.RAILWAY_VOLUME_MOUNT_PATH) console.log(`[ayar] Railway volume bulundu: ${process.env.RAILWAY_VOLUME_MOUNT_PATH} — veriler kalıcı.`);
  else console.warn('[ayar] UYARI: Railway volume bağlı değil! Her güncellemede hesaplar ve karakterler silinir. Servise bir Volume ekleyin.');
}
