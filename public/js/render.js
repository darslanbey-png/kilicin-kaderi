// İzometrik 2D çizim: zemin, yapılar, karakterler, hava durumu, gece-gündüz ışığı ve mini harita.
import { MAP_W, MAP_H, TILE, mulberry32, zoneAt } from '/shared/map.js';
import { CLANS } from '/shared/constants.js';

const HW = 32, HH = 16;                         // yarım karo genişliği / yüksekliği (px)
export const P = (x, y, z = 0) => [(x - y) * HW, (x + y) * HH - z];

const PALETTES = [
  { [TILE.GRASS]: '#7fa65a', [TILE.PATH]: '#b89b6e', [TILE.SAND]: '#d8c391', [TILE.FIELD]: '#79a596', [TILE.STONE]: '#a3a097', [TILE.DIRT]: '#a88a64' },
  { [TILE.GRASS]: '#5f9144', [TILE.PATH]: '#b39463', [TILE.SAND]: '#d6bd86', [TILE.FIELD]: '#66a14a', [TILE.STONE]: '#9c998f', [TILE.DIRT]: '#a2845c' },
  { [TILE.GRASS]: '#a39550', [TILE.PATH]: '#ad8d60', [TILE.SAND]: '#d3b985', [TILE.FIELD]: '#d2ab47', [TILE.STONE]: '#9a968c', [TILE.DIRT]: '#9e7f58' },
  { [TILE.GRASS]: '#e3e8ea', [TILE.PATH]: '#c9c2b6', [TILE.SAND]: '#e6e0d3', [TILE.FIELD]: '#d7dcda', [TILE.STONE]: '#b9b8b2', [TILE.DIRT]: '#cbc3b5' },
];
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const shade = (h, f) => { const [r, g, b] = hex(h); const c = (v) => Math.max(0, Math.min(255, Math.round(v * f))); return `rgb(${c(r)},${c(g)},${c(b)})`; };
const SHADES = [0.93, 1, 1.06];

function poly(ctx, pts, fill) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
function box(ctx, x, y, w, h, z0, z1, top, left, right) {
  poly(ctx, [P(x, y + h, z0), P(x + w, y + h, z0), P(x + w, y + h, z1), P(x, y + h, z1)], left);
  poly(ctx, [P(x + w, y, z0), P(x + w, y + h, z0), P(x + w, y + h, z1), P(x + w, y, z1)], right);
  if (top) poly(ctx, [P(x, y, z1), P(x + w, y, z1), P(x + w, y + h, z1), P(x, y + h, z1)], top);
}
function roof(ctx, x, y, w, h, z, rh, front, side, back) {
  const e = 0.22, X0 = x - e, Y0 = y - e, X1 = x + w + e, Y1 = y + h + e;
  if (w >= h) {
    const ry = (Y0 + Y1) / 2, r1 = P(X0 + (Y1 - Y0) / 2, ry, z + rh), r2 = P(X1 - (Y1 - Y0) / 2, ry, z + rh);
    poly(ctx, [P(X0, Y0, z), P(X1, Y0, z), r2, r1], back);
    poly(ctx, [P(X0, Y0, z), P(X0, Y1, z), r1], back);
    poly(ctx, [P(X0, Y1, z), P(X1, Y1, z), r2, r1], front);
    poly(ctx, [P(X1, Y0, z), P(X1, Y1, z), r2], side);
  } else {
    const rx = (X0 + X1) / 2, r1 = P(rx, Y0 + (X1 - X0) / 2, z + rh), r2 = P(rx, Y1 - (X1 - X0) / 2, z + rh);
    poly(ctx, [P(X0, Y0, z), P(X1, Y0, z), r1], back);
    poly(ctx, [P(X0, Y0, z), P(X0, Y1, z), r2, r1], back);
    poly(ctx, [P(X1, Y0, z), P(X1, Y1, z), r2, r1], front);
    poly(ctx, [P(X0, Y1, z), P(X1, Y1, z), r2], side);
  }
}

export class Renderer {
  constructor(canvas, world, minimap) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.world = world; this.mini = minimap;
    this.zoom = 1; this.userZoom = 1;
    this.cam = { x: 16, y: 25 };
    const rnd = mulberry32(7);
    this.var = new Uint8Array(MAP_W * MAP_H).map(() => Math.floor(rnd() * 3));
    this.dark = document.createElement('canvas');
    this.particles = [];
    this.smoke = [];
    this.miniKey = '';
    this.statics = world.objects.map(o => ({ ...o, depth: o.x + o.w / 2 + o.y + o.h / 2, zone: o.zone || zoneAt(o.x, o.y)?.id }));
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr; this.W = window.innerWidth; this.H = window.innerHeight;
    this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
    this.dark.width = this.cv.width; this.dark.height = this.cv.height;
    this.baseZoom = Math.min(this.W, this.H) < 600 ? 0.72 : 1;
  }
  get z() { return this.baseZoom * this.userZoom; }
  toScreen(x, y, zz = 0) { const [ix, iy] = P(x, y, zz), [cx, cy] = P(this.cam.x, this.cam.y); return [(ix - cx) * this.z + this.W / 2, (iy - cy) * this.z + this.H / 2]; }
  toWorld(sx, sy) {
    const [cx, cy] = P(this.cam.x, this.cam.y);
    const ix = (sx - this.W / 2) / this.z + cx, iy = (sy - this.H / 2) / this.z + cy;
    return [(ix / HW + iy / HH) / 2, (iy / HH - ix / HW) / 2];
  }

  // st: { now, time, ents[], me, graves, kawamura, targets:Set(npcKey), bubbles:Map, hoverEid }
  draw(st) {
    const { ctx, dpr } = this, z = this.z;
    const t = st.now / 1000, season = st.time.season;
    st.night = darkLevel(st.time) > 0.3;
    const [cx, cy] = P(this.cam.x, this.cam.y);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = season === 3 ? '#cfd6da' : '#2d4b3a';
    ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (this.W / 2 - cx * z), dpr * (this.H / 2 - cy * z));

    // görünür karo aralığı
    const cs = [this.toWorld(0, 0), this.toWorld(this.W, 0), this.toWorld(0, this.H), this.toWorld(this.W, this.H)];
    const x0 = Math.max(0, Math.floor(Math.min(...cs.map(c => c[0]))) - 2), x1 = Math.min(MAP_W - 1, Math.ceil(Math.max(...cs.map(c => c[0]))) + 2);
    const y0 = Math.max(0, Math.floor(Math.min(...cs.map(c => c[1]))) - 2), y1 = Math.min(MAP_H - 1, Math.ceil(Math.max(...cs.map(c => c[1]))) + 4);
    const burned = st.kawamura?.state === 'burned';

    // ── zemin (renklere göre gruplanmış tek yol çizimleri)
    const pal = PALETTES[season], groups = new Map();
    const tiles = this.world.tiles;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const tt = tiles[y * MAP_W + x];
      let col;
      if (tt === TILE.WATER) col = season === 3 ? ['#9fb8c8', '#a9c2d0', '#b4cad6'][(Math.floor(t * 1.3 + x * 0.7 + y * 0.45)) % 3] : ['#35627f', '#3d6d8b', '#477a97'][(Math.floor(t * 1.3 + x * 0.7 + y * 0.45)) % 3];
      else if (tt === TILE.BRIDGE) col = '#7c5434';
      else {
        let base = pal[tt] || pal[TILE.GRASS];
        if (burned && tt === TILE.DIRT && x >= 47 && y >= 42) base = '#5b4c3e';
        col = shade(base, SHADES[this.var[y * MAP_W + x]]);
      }
      let g = groups.get(col); if (!g) { g = []; groups.set(col, g); } g.push(x, y);
    }
    for (const [col, arr] of groups) {
      ctx.beginPath();
      for (let i = 0; i < arr.length; i += 2) {
        const x = arr[i], y = arr[i + 1];
        const a = P(x, y), b = P(x + 1, y), c = P(x + 1, y + 1), d = P(x, y + 1);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath();
      }
      ctx.fillStyle = col; ctx.fill();
    }
    // köprü korkulukları
    ctx.strokeStyle = '#4e321e'; ctx.lineWidth = 1.5;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (tiles[y * MAP_W + x] === TILE.BRIDGE) {
      const a = P(x, y, 0), b = P(x + 1, y, 0); ctx.beginPath(); ctx.moveTo(a[0], a[1] - 6); ctx.lineTo(b[0], b[1] - 6); ctx.stroke();
    }

    // ── derinliğe göre sıralanmış nesneler + karakterler
    const items = [];
    for (const o of this.statics) if (o.x + o.w >= x0 && o.x <= x1 && o.y + o.h >= y0 && o.y <= y1) items.push({ d: o.depth, o });
    for (const g of st.graves) items.push({ d: g.x + g.y, grave: g });
    for (const e of st.ents) items.push({ d: e.x + e.y + 0.01, e });
    items.sort((a, b) => a.d - b.d);
    const lights = [];
    for (const it of items) {
      if (it.o) this.drawObject(ctx, it.o, season, t, burned, lights, st.night);
      else if (it.grave) this.drawGrave(ctx, it.grave);
      else this.drawChar(ctx, it.e, t, st);
    }
    if (burned) this.drawSmoke(ctx, t);

    // ── ekran uzayı: hava durumu, ışık, etiketler
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawWeather(ctx, st.time.weather, st.dt);
    this.drawLight(st, lights);
    this.drawLabels(ctx, st);
    this.drawMinimap(st);
  }

  drawObject(ctx, o, season, t, burned, lights, night) {
    const { x, y, w, h } = o;
    const snow = season === 3;
    const charred = burned && o.zone === 'kawamura';
    switch (o.kind) {
      case 'house': case 'clinic': case 'shrine': case 'dojo': {
        const H = o.kind === 'dojo' ? 34 : 26;
        if (charred) {
          box(ctx, x + 0.1, y + 0.1, w - 0.2, h - 0.2, 0, 14, '#2b2420', '#3a3028', '#30281f');
          ctx.strokeStyle = '#1d1815'; ctx.lineWidth = 2;
          const a = P(x + 0.3, y + h - 0.2, 14), b = P(x + w * 0.6, y + h * 0.4, 30); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          break;
        }
        const walls = o.kind === 'shrine' ? ['#b33a2f', '#9b3027'] : ['#ece2cc', '#d9ccb0'];
        box(ctx, x + 0.08, y + 0.08, w - 0.16, h - 0.16, 0, 6, null, '#5e4430', '#4f3826');
        box(ctx, x + 0.08, y + 0.08, w - 0.16, h - 0.16, 6, H, null, walls[0], walls[1]);
        // pencere (gece ışıklı)
        const wc = night ? '#ffd27a' : '#4a3a2a';
        for (let i = 0; i < Math.max(1, w - 1); i++) { const a = P(x + 0.6 + i, y + h - 0.08, 12); ctx.fillStyle = wc; ctx.fillRect(a[0] - 4, a[1] - 7, 8, 7); }
        if (night && o.kind !== 'shrine') lights.push({ x: x + w / 2, y: y + h, r: 70 + w * 14, warm: true });
        const rc = { dojo: ['#5a2c22', '#6e3829', '#43201a'], shrine: ['#3a3a3a', '#4a4a4a', '#2c2c2c'], clinic: ['#3f5a46', '#4c6b53', '#33493a'], house: ['#3e4352', '#4d5364', '#30343f'] }[o.kind];
        roof(ctx, x + 0.08, y + 0.08, w - 0.16, h - 0.16, H, o.kind === 'dojo' ? 26 : 20, snow ? '#e9eef1' : rc[0], snow ? '#f4f7f9' : rc[1], snow ? '#d6dde2' : rc[2]);
        if (o.kind === 'dojo') { const a = P(x + w / 2, y + h, 20); ctx.fillStyle = '#f3ead8'; ctx.fillRect(a[0] - 9, a[1] - 6, 18, 10); ctx.fillStyle = '#222'; ctx.font = 'bold 8px serif'; ctx.textAlign = 'center'; ctx.fillText('道場', a[0], a[1] + 2); }
        if (o.kind === 'clinic') { const a = P(x + w / 2, y + h, 16); ctx.fillStyle = '#f7f2e6'; ctx.fillRect(a[0] - 7, a[1] - 8, 14, 12); ctx.fillStyle = '#2d6a46'; ctx.font = 'bold 9px serif'; ctx.textAlign = 'center'; ctx.fillText('薬', a[0], a[1] + 2); }
        break;
      }
      case 'keep': {
        const s = snow ? ['#e9eef1', '#f4f7f9', '#d6dde2'] : ['#2e3240', '#3b4052', '#252833'];
        box(ctx, x, y, w, h, 0, 14, null, '#7d7a72', '#6b6861');
        box(ctx, x + 0.2, y + 0.2, w - 0.4, h - 0.4, 14, 44, null, '#f2eee4', '#ddd7ca');
        roof(ctx, x + 0.2, y + 0.2, w - 0.4, h - 0.4, 44, 12, ...s);
        box(ctx, x + 0.8, y + 0.8, w - 1.6, h - 1.6, 50, 74, null, '#f2eee4', '#ddd7ca');
        roof(ctx, x + 0.8, y + 0.8, w - 1.6, h - 1.6, 74, 12, ...s);
        box(ctx, x + 1.3, y + 1.3, w - 2.6, h - 2.6, 80, 98, null, '#f2eee4', '#ddd7ca');
        roof(ctx, x + 1.3, y + 1.3, w - 2.6, h - 2.6, 98, 18, ...s);
        if (night) lights.push({ x: x + w / 2, y: y + h, r: 120, warm: true });
        break;
      }
      case 'wall': box(ctx, x, y, 1, 1, 0, 20, snow ? '#eef1f3' : '#5d5a55', '#8f8b83', '#7b7770'); break;
      case 'tree': {
        const [px, py] = P(x + 0.5, y + 0.5);
        ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(px, py, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#4a3423'; ctx.fillRect(px - 2.5, py - 14, 5, 14);
        const greens = season === 2 ? ['#3f5a32', '#4b6a3a', '#57773f'] : ['#244a2c', '#2d5835', '#36663f'];
        for (let i = 0; i < 3; i++) {
          const ty = py - 12 - i * 13, wdt = 18 - i * 4;
          ctx.fillStyle = greens[i]; ctx.beginPath(); ctx.moveTo(px - wdt, ty); ctx.lineTo(px + wdt, ty); ctx.lineTo(px, ty - 20); ctx.closePath(); ctx.fill();
          if (snow) { ctx.fillStyle = '#f2f5f7'; ctx.beginPath(); ctx.moveTo(px - wdt * 0.45, ty - 11); ctx.lineTo(px + wdt * 0.45, ty - 11); ctx.lineTo(px, ty - 20); ctx.closePath(); ctx.fill(); }
        }
        break;
      }
      case 'sakura': {
        const [px, py] = P(x + 0.5, y + 0.5);
        ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.ellipse(px, py, 16, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#4b3328'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 2, py - 22); ctx.stroke();
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px - 2, py - 20); ctx.lineTo(px - 12, py - 32); ctx.moveTo(px - 2, py - 22); ctx.lineTo(px + 10, py - 34); ctx.stroke();
        if (season !== 3) {
          const cols = [['#f4bccb', '#f8d2dc', '#ee9fb5'], ['#5e8f45', '#6f9f52', '#4f7d3a'], ['#d9653a', '#e88a45', '#c44a2c']][season];
          const blobs = [[-12, -34, 11], [10, -36, 12], [0, -44, 12], [-4, -30, 10], [14, -28, 8]];
          blobs.forEach(([bx, by, r], i) => { ctx.fillStyle = cols[i % 3]; ctx.beginPath(); ctx.arc(px + bx, py + by, r, 0, Math.PI * 2); ctx.fill(); });
        }
        break;
      }
      case 'rock': { const [px, py] = P(x + 0.5, y + 0.5); ctx.fillStyle = '#7d7b76'; ctx.beginPath(); ctx.ellipse(px, py - 6, 14, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = snow ? '#f0f3f5' : '#94928c'; ctx.beginPath(); ctx.ellipse(px - 3, py - 10, 8, 4, 0, 0, Math.PI * 2); ctx.fill(); break; }
      case 'lantern': {
        const [px, py] = P(x + 0.5, y + 0.5);
        ctx.fillStyle = '#8e8b84'; ctx.fillRect(px - 3, py - 18, 6, 18); ctx.fillRect(px - 8, py - 20, 16, 4);
        ctx.fillStyle = night ? '#ffcf6b' : '#5b5853'; ctx.fillRect(px - 5, py - 28, 10, 8);
        ctx.fillStyle = '#8e8b84'; ctx.beginPath(); ctx.moveTo(px - 10, py - 28); ctx.lineTo(px + 10, py - 28); ctx.lineTo(px, py - 36); ctx.closePath(); ctx.fill();
        if (night) lights.push({ x: x + 0.5, y: y + 0.5, r: 110, warm: true });
        break;
      }
      case 'well': { box(ctx, x + 0.15, y + 0.15, 0.7, 0.7, 0, 10, '#2f5168', '#8a877f', '#77746d'); break; }
      case 'stall': {
        box(ctx, x + 0.05, y + 0.1, w - 0.1, h - 0.2, 0, 12, '#9a7448', '#7a5634', '#6a4a2c');
        roof(ctx, x, y, w, h, 24, 6, x % 2 ? '#a8323e' : '#2f5a8a', '#c94a55', '#7a222b');
        ctx.strokeStyle = '#4a3423'; ctx.lineWidth = 2; for (const [ax, ay] of [[x, y + h], [x + w, y + h], [x + w, y]]) { const a = P(ax, ay, 0), b = P(ax, ay, 24); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
        break;
      }
      case 'torii': {
        ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 5;
        const a = P(x + 0.1, y + 0.5), b = P(x + w - 0.1, y + 0.5);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[0], a[1] - 58); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0], b[1] - 58); ctx.stroke();
        ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(a[0] - 10, a[1] - 60); ctx.lineTo(b[0] + 10, b[1] - 60); ctx.stroke();
        ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a[0] - 2, a[1] - 48); ctx.lineTo(b[0] + 2, b[1] - 48); ctx.stroke();
        ctx.strokeStyle = '#1e1e1e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a[0] - 12, a[1] - 64); ctx.lineTo(b[0] + 12, b[1] - 64); ctx.stroke();
        break;
      }
      default:
    }
  }

  drawGrave(ctx, g) {
    const [px, py] = P(g.x, g.y);
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(px, py, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = g.ending === 8 ? '#b9a77a' : '#8f8d88'; ctx.fillRect(px - 5, py - 20, 10, 20);
    ctx.fillStyle = '#6f6d68'; ctx.fillRect(px + 2, py - 20, 3, 20);
    ctx.fillStyle = '#f2c6d2'; ctx.beginPath(); ctx.arc(px - 7, py - 1, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(200,200,200,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px + 8, py - 2); ctx.lineTo(px + 8, py - 12); ctx.stroke();
  }

  drawChar(ctx, e, t, st) {
    const m = e.meta || {};
    const [px, py] = P(e.x, e.y);
    if (m.kind === 'object') { // saman kukla
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(px, py, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5a4128'; ctx.fillRect(px - 2, py - 34, 4, 34); ctx.fillRect(px - 12, py - 26, 24, 3);
      ctx.fillStyle = '#d4b066'; ctx.beginPath(); ctx.ellipse(px, py - 22, 7, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(px, py - 36, 5, 0, Math.PI * 2); ctx.fill();
      return;
    }
    const a = (e.dir || 0) * Math.PI / 4, sdx = Math.cos(a) - Math.sin(a);
    const flip = sdx < -0.01 ? -1 : 1;
    const walk = e.moving ? Math.sin(t * 12 + e.x * 3) : 0;
    const bob = e.moving ? Math.abs(walk) * 1.6 : 0;
    const act = e.act;
    const isMe = st.me && e.eid === st.me.eid;
    ctx.save();
    ctx.translate(px, py);
    if (act === 'away') ctx.globalAlpha = 0.45;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0, 0, 10, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    if (isMe) { ctx.strokeStyle = 'rgba(255,230,160,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 0, 13, 6, 0, 0, Math.PI * 2); ctx.stroke(); }
    if (st.hoverEid === e.eid) { ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 0, 14, 6.5, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.scale(flip, 1);
    const child = m.status === 'child';
    const s = child ? 0.82 : 1;
    ctx.scale(s, s);
    // bacaklar
    ctx.fillStyle = '#2a2420';
    ctx.fillRect(-5 + walk * 2, -8, 3.5, 8); ctx.fillRect(1.5 - walk * 2, -8, 3.5, 8);
    // gövde rengi
    let body = '#6d6457', lower = '#3c3a40';
    if (m.kind === 'npc') { body = m.color || body; lower = shade(body.length === 7 ? body : '#555555', 0.6); }
    else if (m.status === 'ronin') { body = '#6b5d4a'; lower = '#3b342b'; }
    else if (m.clan && CLANS[m.clan]) { body = CLANS[m.clan].color; lower = '#2b2a33'; }
    if (m.status === 'child' && m.kind === 'player') body = '#8a7f6c';
    ctx.translate(0, -bob);
    if (act === 'bow') { ctx.translate(0, -8); ctx.rotate(0.45); ctx.translate(0, 8); }
    // hakama
    poly(ctx, [[-8, -8], [8, -8], [6, -20], [-6, -20]], lower);
    // kimono
    poly(ctx, [[-7, -18], [7, -18], [6, -31], [-6, -31]], body);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.moveTo(-2, -31); ctx.lineTo(1, -24); ctx.lineTo(3, -31); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1d1a18'; ctx.fillRect(-7, -21, 14, 3);  // obi
    // kılıç
    if (m.status === 'samurai' || m.status === 'ronin' || ['takeshi', 'akira', 'masanori', 'ren'].includes(m.key)) {
      ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 2.2; ctx.beginPath();
      if (act === 'duel' || act === 'strike') { ctx.moveTo(4, -22); ctx.lineTo(act === 'strike' ? 24 : 14, act === 'strike' ? -18 : -44); }
      else { ctx.moveTo(-9, -15); ctx.lineTo(10, -23); }
      ctx.stroke();
      if (act === 'duel' || act === 'strike') { ctx.strokeStyle = '#d8dde2'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(6, -26); ctx.lineTo(act === 'strike' ? 24 : 13, act === 'strike' ? -18 : -44); ctx.stroke(); }
    }
    // kafa
    ctx.fillStyle = '#f1d4b3'; ctx.beginPath(); ctx.arc(0, -36, 5.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = m.key === 'aiko' || m.key === 'hana' ? '#1a1414' : '#201a17';
    ctx.beginPath(); ctx.arc(-0.8, -37.5, 5.6, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    if (m.key === 'aiko' || m.key === 'hana') { ctx.beginPath(); ctx.arc(-4, -40, 3.4, 0, Math.PI * 2); ctx.fill(); }
    else if (!child) { ctx.fillRect(-1.5, -45, 3, 4); }
    if (m.key === 'akira') { poly(ctx, [[-11, -38], [11, -38], [0, -48]], '#c8a860'); }
    if (m.key === 'masanori') { ctx.fillStyle = '#c9a43b'; ctx.fillRect(-7, -31, 14, 2); poly(ctx, [[-4, -42], [4, -42], [0, -52]], '#151515'); }
    ctx.fillStyle = '#1a1a1a'; ctx.fillRect(2, -37, 1.6, 1.6);
    ctx.restore();
  }

  drawSmoke(ctx, t) {
    if (this.smoke.length < 40 && Math.random() < 0.4) this.smoke.push({ x: 49 + Math.random() * 9, y: 43 + Math.random() * 10, z: 10, a: 0.5, r: 4 });
    for (const s of this.smoke) {
      s.z += 0.5; s.a -= 0.004; s.r += 0.12;
      const [px, py] = P(s.x, s.y, s.z);
      ctx.fillStyle = `rgba(60,55,50,${Math.max(0, s.a)})`; ctx.beginPath(); ctx.arc(px + Math.sin(t + s.z * 0.05) * 6, py, s.r, 0, Math.PI * 2); ctx.fill();
    }
    this.smoke = this.smoke.filter(s => s.a > 0);
  }

  drawWeather(ctx, w, dt) {
    const W = this.W, H = this.H, ps = this.particles;
    const spawn = { rain: 6, storm: 12, snow: 2, sakura: 0.6, leaves: 0.5 }[w] || 0;
    for (let i = 0; i < spawn * (dt * 60); i++) {
      if (w === 'rain' || w === 'storm') ps.push({ k: 'r', x: Math.random() * (W + 200) - 100, y: -20, vx: w === 'storm' ? -6 : -2, vy: 16 + Math.random() * 4 });
      else if (w === 'snow') ps.push({ k: 's', x: Math.random() * W, y: -10, vx: Math.random() - 0.5, vy: 1 + Math.random(), r: 1 + Math.random() * 2 });
      else ps.push({ k: w === 'sakura' ? 'p' : 'l', x: Math.random() * (W + 200), y: -10, vx: -1 - Math.random(), vy: 0.8 + Math.random() * 0.8, rot: Math.random() * 6 });
    }
    if (ps.length > 900) ps.splice(0, ps.length - 900);
    for (const p of ps) {
      p.x += p.vx * dt * 60; p.y += p.vy * dt * 60;
      if (p.k === 'r') { ctx.strokeStyle = 'rgba(190,210,230,0.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + p.vx, p.y + p.vy); ctx.stroke(); }
      else if (p.k === 's') { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(p.x + Math.sin(p.y * 0.03) * 8, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
      else { p.rot += 0.03; ctx.save(); ctx.translate(p.x + Math.sin(p.y * 0.02) * 20, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.k === 'p' ? 'rgba(248,196,210,0.9)' : 'rgba(214,110,50,0.9)'; ctx.beginPath(); ctx.ellipse(0, 0, 4, 2.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    }
    this.particles = ps.filter(p => p.y < H + 20 && p.x > -120);
    if (w === 'fog') { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(225,228,232,0.55)'); g.addColorStop(1, 'rgba(225,228,232,0.25)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (w === 'storm' && Math.random() < 0.003) { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(0, 0, W, H); }
  }

  drawLight(st, lights) {
    const h = st.time.hour, d = darkLevel(st.time);
    const ctx = this.ctx;
    const dusk = Math.max(0, 1 - Math.abs(h - 18.3) / 1.4) * 0.22 + Math.max(0, 1 - Math.abs(h - 6) / 1.2) * 0.16;
    if (dusk > 0.01) { ctx.fillStyle = `rgba(255,120,50,${dusk})`; ctx.fillRect(0, 0, this.W, this.H); }
    if (d <= 0.02) return;
    const dk = this.dark.getContext('2d'), dpr = this.dpr;
    dk.setTransform(1, 0, 0, 1, 0, 0);
    dk.globalCompositeOperation = 'source-over';
    dk.clearRect(0, 0, this.dark.width, this.dark.height);
    dk.fillStyle = `rgba(8,12,34,${d})`; dk.fillRect(0, 0, this.dark.width, this.dark.height);
    dk.globalCompositeOperation = 'destination-out';
    const all = lights.concat(st.ents.filter(e => e.meta?.kind === 'player').map(e => ({ x: e.x, y: e.y, r: 85 })));
    for (const L of all) {
      const [sx, sy] = this.toScreen(L.x, L.y, 16);
      const r = L.r * this.z * dpr;
      if (sx * dpr < -r || sy * dpr < -r || sx * dpr > this.dark.width + r || sy * dpr > this.dark.height + r) continue;
      const g = dk.createRadialGradient(sx * dpr, sy * dpr, 0, sx * dpr, sy * dpr, r);
      g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      dk.fillStyle = g; dk.fillRect(sx * dpr - r, sy * dpr - r, r * 2, r * 2);
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.dark, 0, 0); ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    for (const L of lights) {
      if (!L.warm) continue;
      const [sx, sy] = this.toScreen(L.x, L.y, 16), r = L.r * 0.5 * this.z;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, `rgba(255,170,70,${0.22 * d})`); g.addColorStop(1, 'rgba(255,170,70,0)');
      ctx.fillStyle = g; ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  drawLabels(ctx, st) {
    const now = st.now;
    ctx.textAlign = 'center';
    for (const e of st.ents) {
      const m = e.meta; if (!m) continue;
      const child = m.status === 'child';
      const [sx, sy] = this.toScreen(e.x, e.y, (child ? 44 : 52));
      if (sx < -80 || sy < -80 || sx > this.W + 80 || sy > this.H + 80) continue;
      const isNpc = m.kind !== 'player';
      ctx.font = `${isNpc ? 'italic ' : ''}600 12px "Noto Serif", Georgia, serif`;
      const label = m.kind === 'player' && m.gen > 1 ? `${m.name} ${roman(m.gen)}` : m.name;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(15,12,10,0.85)'; ctx.strokeText(label, sx, sy);
      ctx.fillStyle = isNpc ? '#f2d58a' : (st.me && e.eid === st.me.eid ? '#ffe9b8' : '#ffffff');
      ctx.fillText(label, sx, sy);
      if (m.kind === 'player' && m.rep && m.rep !== 'Bilinmeyen') {
        ctx.font = '10px "Noto Serif", Georgia, serif';
        const rc = ['Hain', 'Kötü şöhretli', 'Şüpheli'].includes(m.rep) ? '#ff9a8a' : '#bfe3b0';
        ctx.strokeText(m.rep, sx, sy + 12); ctx.fillStyle = rc; ctx.fillText(m.rep, sx, sy + 12);
      }
      if (e.act === 'away') { ctx.font = '11px serif'; ctx.fillStyle = '#ccc'; ctx.fillText('z z', sx + 22, sy - 6); }
      if (m.key && st.targets.has(m.key)) {
        const by = sy - 18 + Math.sin(now / 250) * 3;
        ctx.fillStyle = '#ffcc4d'; ctx.strokeStyle = '#3a2a00'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(sx, by - 8); ctx.lineTo(sx + 6, by); ctx.lineTo(sx, by + 8); ctx.lineTo(sx - 6, by); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      const b = st.bubbles.get(e.eid);
      if (b && now - b.at < 7000) this.drawBubble(ctx, sx, sy - (st.targets.has(m.key) ? 30 : 16), b.text, Math.min(1, (7000 - (now - b.at)) / 800));
    }
    // yakındaki mezar taşlarının isimleri
    if (st.me) for (const g of st.graves) {
      if (Math.hypot(g.x - st.me.x, g.y - st.me.y) > 3.2) continue;
      const [sx, sy] = this.toScreen(g.x, g.y, 26);
      ctx.font = 'italic 11px "Noto Serif", Georgia, serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(15,12,10,0.85)';
      const txt = `${g.name} — “${g.title}”`; ctx.strokeText(txt, sx, sy); ctx.fillStyle = '#e8e2d6'; ctx.fillText(txt, sx, sy);
    }
  }

  drawBubble(ctx, x, y, text, alpha) {
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.font = '12px "Noto Serif", Georgia, serif';
    const words = text.split(' '), lines = []; let cur = '';
    for (const w of words) { const tst = cur ? `${cur} ${w}` : w; if (ctx.measureText(tst).width > 170 && cur) { lines.push(cur); cur = w; } else cur = tst; }
    if (cur) lines.push(cur);
    const shown = lines.slice(0, 4); const w = Math.max(...shown.map(l => ctx.measureText(l).width)) + 14, h = shown.length * 15 + 8;
    ctx.fillStyle = 'rgba(250,246,236,0.95)'; ctx.strokeStyle = 'rgba(60,40,30,0.6)'; ctx.lineWidth = 1;
    roundRect(ctx, x - w / 2, y - h, w, h, 6); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x, y + 6); ctx.lineTo(x + 5, y); ctx.fill();
    ctx.fillStyle = '#2a211b'; ctx.textAlign = 'center';
    shown.forEach((l, i) => ctx.fillText(l, x, y - h + 15 + i * 15));
    ctx.restore();
  }

  drawMinimap(st) {
    const cv = this.mini; if (!cv) return;
    const key = `${st.time.season}|${st.kawamura?.state || ''}`;
    if (key !== this.miniKey) {
      this.miniKey = key;
      this.miniBase = document.createElement('canvas'); this.miniBase.width = cv.width; this.miniBase.height = cv.height;
      const c = this.miniBase.getContext('2d'), pal = PALETTES[st.time.season];
      const s = cv.width / (MAP_W * 2);
      for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
        const tt = this.world.tiles[y * MAP_W + x];
        c.fillStyle = tt === TILE.WATER ? '#3d6d8b' : tt === TILE.BRIDGE ? '#7c5434' : this.world.block[y * MAP_W + x] ? '#2d4a33' : pal[tt];
        const mx = (x - y + MAP_H) * s, my = (x + y) * s / 2;
        c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + s, my + s / 2); c.lineTo(mx, my + s); c.lineTo(mx - s, my + s / 2); c.fill();
      }
      for (const o of this.world.objects) if (['house', 'dojo', 'keep', 'clinic', 'shrine'].includes(o.kind)) {
        c.fillStyle = o.kind === 'keep' ? '#f2eee4' : '#3e4352';
        const mx = (o.x + o.w / 2 - o.y - o.h / 2 + MAP_H) * s, my = (o.x + o.y + (o.w + o.h) / 2) * s / 2;
        c.fillRect(mx - 2, my - 1, 4, 3);
      }
    }
    const c = cv.getContext('2d'), s = cv.width / (MAP_W * 2);
    c.clearRect(0, 0, cv.width, cv.height); c.drawImage(this.miniBase, 0, 0);
    const dot = (x, y, col, r) => { const mx = (x - y + MAP_H) * s, my = (x + y) * s / 2 + s / 2; c.fillStyle = col; c.beginPath(); c.arc(mx, my, r, 0, Math.PI * 2); c.fill(); };
    for (const e of st.ents) {
      if (e.meta?.kind === 'player' && e.eid !== st.me?.eid) dot(e.x, e.y, '#ffffff', 2.5);
      if (e.meta?.key && st.targets.has(e.meta.key)) dot(e.x, e.y, '#ffcc4d', 3.5);
    }
    for (const k of st.targets) { const n = st.npcPos.get(k); if (n) dot(n.x, n.y, '#ffcc4d', 3.5); }
    if (st.me) { dot(st.me.x, st.me.y, '#111', 4.5); dot(st.me.x, st.me.y, '#e8433a', 3.2); }
  }

  hitTest(sx, sy, ents) {
    let best = null, bd = Infinity;
    for (const e of ents) {
      const [ex, ey] = this.toScreen(e.x, e.y);
      const dx = sx - ex, dy = sy - (ey - 20 * this.z);
      if (Math.abs(dx) < 16 * this.z && Math.abs(dy) < 26 * this.z) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = e; } }
    }
    return best;
  }
}

export function darkLevel(time) {
  const h = time.hour;
  let d = h >= 7 && h < 17.5 ? 0 : (h >= 20 || h < 5) ? 0.66 : h >= 17.5 ? (h - 17.5) / 2.5 * 0.66 : (7 - h) / 2 * 0.66;
  if (['rain', 'storm', 'fog', 'cloudy'].includes(time.weather)) d += 0.08;
  return d;
}
export function roman(n) { return ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n); }
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
