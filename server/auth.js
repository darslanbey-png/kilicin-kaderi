import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = await scrypt(pw, salt, 64, PARAMS);
  return `scrypt$${salt.toString('hex')}$${h.toString('hex')}`;
}

export async function verifyPassword(pw, stored) {
  const [alg, s, h] = String(stored).split('$');
  if (alg !== 'scrypt' || !s || !h) return false;
  const calc = await scrypt(pw, Buffer.from(s, 'hex'), 64, PARAMS);
  const ref = Buffer.from(h, 'hex');
  return ref.length === calc.length && crypto.timingSafeEqual(calc, ref);
}

export const newToken = () => crypto.randomBytes(32).toString('base64url');
export const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

// Kullanıcı adı: Türkçe dahil harfler, rakamlar, _ . -  (3–20)
export const USERNAME_RE = /^[\p{L}\p{N}_.-]{3,20}$/u;
export const normalizeUsername = (u) => String(u ?? '').normalize('NFC').trim();
// Büyük/küçük harf duyarsız anahtar: Türkçe I/İ/ı/i farkı ve aksan dışı varyantlar aynı sayılır
export const foldKey = (s) => String(s ?? '').normalize('NFC').toLocaleLowerCase('tr-TR').replace(/ı/g, 'i');
// Karakter adı: yalnızca ad (soyadı yok — gerçek ailesini tanımıyor). Türkçe/Japonca harfler serbest.
export const CHARNAME_RE = /^\p{L}[\p{L}\p{M}' -]{1,15}$/u;

export function normalizeCharName(name) {
  return String(name || '').normalize('NFC').trim().replace(/\s+/g, ' ');
}
export const nameKey = (name) => foldKey(normalizeCharName(name));

// Basit belirteç kovası (rate limit)
export class TokenBucket {
  constructor(capacity, refillPerSec) { this.cap = capacity; this.tokens = capacity; this.rate = refillPerSec; this.last = Date.now(); }
  take(n = 1) {
    const now = Date.now();
    this.tokens = Math.min(this.cap, this.tokens + ((now - this.last) / 1000) * this.rate);
    this.last = now;
    if (this.tokens < n) return false;
    this.tokens -= n;
    return true;
  }
}
