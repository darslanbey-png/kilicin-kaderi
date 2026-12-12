// Ortak dünyadaki NPC'ler. Herkes aynı Takeshi'yi görür; ama her oyuncuyla konuşması o oyuncunun kendi hikâyesine göredir.
import { moveWithCollision } from '../shared/map.js';

export const NPC_DEFS = [
  { key: 'takeshi', name: 'Takeshi', title: 'Samuray · evlat edinen baba', color: '#2b3a55', day: [14, 23], night: [12, 22], wander: 1.5 },
  { key: 'aiko', name: 'Aiko', title: 'Evlat edinen anne', color: '#9b4f6a', day: [11, 23], night: [12, 22], wander: 1.5 },
  { key: 'ren', name: 'Ren', title: 'Soylu bir ailenin oğlu', color: '#6b2430', day: [28, 21], night: [33, 25], wander: 2 },
  { key: 'akira', name: 'Akira', title: 'Gezgin ronin', color: '#5a5040', day: [37, 31], night: [36, 24], wander: 2.5 },
  { key: 'hana', name: 'Hana', title: 'Şifacı', color: '#e8e2d0', day: [11, 41], night: [11, 41], wander: 1.5 },
  { key: 'masanori', name: 'Lord Masanori', title: 'Kageyama klanının efendisi', color: '#4a1020', day: [53, 15], night: [53, 14], wander: 1 },
  { key: 'yuki', name: 'Yuki', title: 'Pazardaki çocuk', color: '#8a7a60', day: [17, 38], night: [15, 39], wander: 2.5 },
  { key: 'genzo', name: 'Genzō', title: 'Kawamura köy yaşlısı', color: '#6f6a4f', day: [53, 46], night: [53, 46], wander: 1.5 },
  { key: 'fuku', name: 'Yaşlı Fuku', title: 'Hikâye anlatıcısı', color: '#4f3b5e', day: [23, 32], night: [21, 33], wander: 0.8 },
  { key: 'goro', name: 'Köylü Gorō', title: 'Pirinç çiftçisi', color: '#6d7a3a', day: [30, 40], night: [33, 25], wander: 4 },
  { key: 'sumi', name: 'Pazarcı Sumi', title: 'Tüccar', color: '#a0662a', day: [15, 37], night: [15, 37], wander: 1 },
  { key: 'post', name: 'Saman kukla', title: 'Antrenman', color: '#c9a65a', day: [32, 22], night: [32, 22], wander: 0, object: true },
];

export function createNpcs() {
  return NPC_DEFS.map(d => ({
    ...d, eid: `n_${d.key}`, x: d.day[0] + 0.5, y: d.day[1] + 0.5, dir: 2, moving: false,
    tx: null, ty: null, idleUntil: 0, talkUntil: 0,
  }));
}

export function tickNpc(n, world, dt, hour, now) {
  if (n.object) return;
  const anchor = hour >= 6 && hour < 20 ? n.day : n.night;
  if (now < n.talkUntil) { n.moving = false; return; }
  if (n.tx === null) {
    if (now < n.idleUntil) { n.moving = false; return; }
    const r = n.wander;
    n.tx = anchor[0] + 0.5 + (Math.random() * 2 - 1) * r;
    n.ty = anchor[1] + 0.5 + (Math.random() * 2 - 1) * r;
    // uzak bir hedefe (gece/gündüz geçişi) doğrudan yürü
  }
  const dx = n.tx - n.x, dy = n.ty - n.y, d = Math.hypot(dx, dy);
  if (d < 0.15) { n.tx = null; n.idleUntil = now + 2000 + Math.random() * 5000; n.moving = false; return; }
  const sp = 1.6 * dt;
  const [nx, ny] = moveWithCollision(world, n.x, n.y, (dx / d) * sp, (dy / d) * sp);
  if (Math.abs(nx - n.x) + Math.abs(ny - n.y) < sp * 0.2) {
    // takıldı: çapaya ışınlanmak yerine yeni hedef seç; çok uzaksa (gece evine dönemiyorsa) yavaşça çapaya yerleş
    if (Math.hypot(anchor[0] + 0.5 - n.x, anchor[1] + 0.5 - n.y) > 8) { n.x = anchor[0] + 0.5; n.y = anchor[1] + 0.5; }
    n.tx = null; n.idleUntil = now + 1000; n.moving = false; return;
  }
  n.dir = dirIndex(nx - n.x, ny - n.y);
  n.x = nx; n.y = ny; n.moving = true;
}

export function dirIndex(dx, dy) { return (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) & 7; }
