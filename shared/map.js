// Deterministik dünya haritası. Sunucu (çarpışma otoritesi) ve istemci (çizim + tahmin) aynı haritayı üretir.
import { PLAYER_RADIUS } from './constants.js';

export const MAP_W = 64, MAP_H = 64;
export const TILE = { GRASS: 0, PATH: 1, WATER: 2, BRIDGE: 3, SAND: 4, FIELD: 5, STONE: 6, DIRT: 7 };

export const ZONES = [
  { id: 'home', name: 'Takeshi\'nin evi', x0: 9, y0: 17, x1: 17, y1: 26 },
  { id: 'dojo', name: 'Dojo', x0: 24, y0: 15, x1: 34, y1: 24 },
  { id: 'plaza', name: 'Köy meydanı', x0: 18, y0: 27, x1: 28, y1: 34 },
  { id: 'market', name: 'Pazar', x0: 13, y0: 35, x1: 22, y1: 40 },
  { id: 'clinic', name: 'Hana\'nın şifahanesi', x0: 6, y0: 36, x1: 13, y1: 44 },
  { id: 'shrine', name: 'Kiraz tapınağı', x0: 24, y0: 1, x1: 36, y1: 12 },
  { id: 'fields', name: 'Pirinç tarlaları', x0: 26, y0: 36, x1: 36, y1: 46 },
  { id: 'castle', name: 'Kageyama kalesi', x0: 45, y0: 4, x1: 61, y1: 21 },
  { id: 'kawamura', name: 'Kawamura köyü', x0: 46, y0: 41, x1: 60, y1: 56 },
  { id: 'cemetery', name: 'Mezarlık', x0: 2, y0: 49, x1: 12, y1: 59 },
  { id: 'river', name: 'Nehir kıyısı', x0: 35, y0: 0, x1: 44, y1: 63 },
];

export function zoneAt(x, y) {
  for (const z of ZONES) if (x >= z.x0 && x <= z.x1 + 1 && y >= z.y0 && y <= z.y1 + 1) return z;
  return null;
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Oyuncu/NPC'lerin durduğu, ağaç dikilmemesi gereken noktalar
export const RESERVED = [
  [14, 23], [11, 23], [12, 22], [28, 21], [33, 25], [37, 31], [36, 24], [11, 41], [53, 15], [53, 14],
  [17, 38], [15, 39], [53, 46], [23, 32], [21, 33], [30, 40], [15, 37], [32, 22], [16, 25], [37, 30],
];
export const SPAWN = { x: 16.5, y: 25.5 };
export const GRAVE_SLOTS = (() => {
  const s = [];
  for (let y = 52; y <= 58; y += 2) for (let x = 4; x <= 10; x += 1.5) s.push([x + 0.5, y + 0.5]);
  return s;
})();

export function buildWorld(seed = 1560) {
  const W = MAP_W, H = MAP_H;
  const tiles = new Uint8Array(W * H);
  const block = new Uint8Array(W * H);
  const objects = [];
  const rnd = mulberry32(seed);
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const setT = (x, y, t) => { if (inb(x, y)) tiles[y * W + x] = t; };
  const getT = (x, y) => (inb(x, y) ? tiles[y * W + x] : -1);
  const rect = (x0, y0, x1, y1, t) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) setT(x, y, t); };
  const pave = (x, y) => {
    const t = getT(x, y);
    if (t === TILE.WATER) setT(x, y, TILE.BRIDGE);
    else if (t === TILE.GRASS || t === TILE.FIELD) setT(x, y, TILE.PATH);
  };
  const hline = (y, xa, xb) => { const s = Math.sign(xb - xa) || 1; for (let x = xa; x !== xb + s; x += s) { pave(x, y); pave(x, y + 1); } };
  const vline = (x, ya, yb) => { const s = Math.sign(yb - ya) || 1; for (let y = ya; y !== yb + s; y += s) { pave(x, y); pave(x + 1, y); } };

  // Nehir
  for (let y = 0; y < H; y++) {
    const cx = 40 + Math.round(Math.sin(y / 6) * 1.5);
    for (let x = cx - 1; x <= cx + 1; x++) setT(x, y, TILE.WATER);
  }
  // Alanlar
  rect(18, 28, 27, 34, TILE.SAND);       // meydan
  rect(13, 35, 22, 40, TILE.SAND);       // pazar
  rect(26, 36, 36, 46, TILE.FIELD);      // pirinç tarlaları
  rect(3, 50, 11, 58, TILE.STONE);       // mezarlık
  rect(47, 6, 59, 19, TILE.DIRT);        // kale avlusu
  rect(47, 42, 59, 55, TILE.DIRT);       // Kawamura
  rect(27, 2, 33, 6, TILE.STONE);        // tapınak avlusu
  rect(24, 20, 33, 23, TILE.DIRT);       // dojo avlusu
  // Yollar
  hline(24, 14, 20); vline(20, 24, 28);          // ev → meydan
  hline(22, 28, 24); vline(24, 22, 28);          // dojo → meydan
  hline(28, 26, 30); vline(30, 28, 5);           // meydan → tapınak
  hline(13, 32, 47);                             // tapınak yolu → kuzey köprü → kale kapısı
  hline(13, 47, 52);                             // kale içi
  hline(38, 17, 12); vline(12, 38, 41);          // pazar → şifahane
  vline(24, 35, 48); hline(48, 24, 52);          // güney yolu → güney köprü → Kawamura
  hline(46, 24, 7); vline(7, 46, 50);            // → mezarlık

  const addObj = (kind, x, y, w = 1, h = 1, opt = {}) => {
    const o = { kind, x, y, w, h, ...opt };
    objects.push(o);
    if (opt.solid !== false) for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (inb(xx, yy)) block[yy * W + xx] = 1;
    return o;
  };

  addObj('house', 11, 19, 3, 3, { name: 'Takeshi\'nin evi', id: 'home' });
  for (const [x, y, w, h] of [[16, 19, 2, 2], [9, 31, 3, 2], [14, 31, 2, 2], [29, 31, 3, 2], [33, 26, 2, 2], [21, 19, 2, 2], [17, 43, 2, 2], [28, 50, 2, 2], [19, 51, 3, 2]])
    addObj('house', x, y, w, h);
  addObj('dojo', 26, 16, 4, 3, { name: 'Dojo' });
  addObj('well', 22, 30, 1, 1);
  for (const x of [14, 17, 20]) addObj('stall', x, 36, 2, 1);
  addObj('clinic', 8, 37, 3, 3, { name: 'Şifahane' });
  addObj('shrine', 29, 2, 3, 2, { name: 'Tapınak' });
  addObj('torii', 30, 8, 2, 1, { solid: false });
  addObj('keep', 51, 9, 4, 4, { name: 'Kageyama kalesi' });
  for (let x = 46; x <= 60; x++) { addObj('wall', x, 5); addObj('wall', x, 20); }
  for (let y = 6; y <= 19; y++) { if (y !== 13 && y !== 14) addObj('wall', 46, y); addObj('wall', 60, y); }
  for (const [x, y, w, h] of [[49, 43, 2, 2], [54, 42, 3, 2], [49, 51, 2, 2], [55, 51, 2, 2], [57, 46, 2, 2]])
    addObj('house', x, y, w, h, { zone: 'kawamura' });
  for (const [x, y] of [[3, 50], [11, 50], [28, 7], [33, 7], [49, 13], [19, 33], [26, 29]]) addObj('lantern', x, y);
  for (const [x, y] of [[26, 4], [34, 4], [26, 9], [35, 9], [24, 11], [10, 24], [17, 22], [2, 48], [12, 49], [34, 30], [36, 17], [18, 27], [44, 34], [43, 22]])
    addObj('sakura', x, y);
  for (const [x, y] of [[36, 40], [7, 34], [44, 58], [62, 30]]) addObj('rock', x, y);

  // Ağaçlar (orman kuşakları + seyrek ağaçlar)
  const reservedNear = (x, y) => RESERVED.some(([rx, ry]) => Math.abs(rx - x) <= 1 && Math.abs(ry - y) <= 1);
  const nearNonGrass = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const t = getT(x + dx, y + dy);
      if (t !== TILE.GRASS && t !== -1) return true;
      if (inb(x + dx, y + dy) && block[(y + dy) * W + x + dx]) return true;
    }
    return false;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (getT(x, y) !== TILE.GRASS || block[y * W + x] || reservedNear(x, y) || nearNonGrass(x, y)) continue;
    const forest = x < 5 || y < 2 || x > 61 || y > 60 || (x > 12 && x < 23 && y > 54) || (x > 43 && y > 23 && y < 38) || (x < 9 && y > 5 && y < 16);
    if (rnd() < (forest ? 0.62 : 0.035)) addObj('tree', x, y);
  }
  // Harita kenarları geçilmez
  for (let i = 0; i < W; i++) { block[i] = 1; block[(H - 1) * W + i] = 1; block[i * W] = 1; block[i * W + W - 1] = 1; }
  for (let i = 0; i < W * H; i++) if (tiles[i] === TILE.WATER) block[i] = 1;

  return { w: W, h: H, tiles, block, objects };
}

export function blockedAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return true;
  return world.block[ty * world.w + tx] === 1;
}

function collides(world, x, y, r) {
  return blockedAt(world, Math.floor(x - r), Math.floor(y - r)) || blockedAt(world, Math.floor(x + r), Math.floor(y - r)) ||
         blockedAt(world, Math.floor(x - r), Math.floor(y + r)) || blockedAt(world, Math.floor(x + r), Math.floor(y + r));
}

// Eksen ayrık hareket: duvarlara sürtünerek kayabilir. Sunucu ve istemci tahmini aynı fonksiyonu kullanır.
export function moveWithCollision(world, x, y, dx, dy, r = PLAYER_RADIUS) {
  let nx = x + dx, ny = y;
  if (collides(world, nx, ny, r)) nx = x;
  ny = y + dy;
  if (collides(world, nx, ny, r)) ny = y;
  return [nx, ny];
}
