// Gizli kader sistemi birim testi: sekiz sonun her biri ulaşılabilir mi, çok oyunculu ilişkiler kaderi etkiliyor mu?
import assert from 'node:assert/strict';
import { resolveFate } from '../server/story/endings.js';

const good = () => ({
  traits: { honor: 6, loyalty: 4, mercy: 8, discipline: 7, ambition: 1, wisdom: 12 },
  memory: { ren: { bond: 4 } },
  flags: { fullTruth: 1, innocentSaved: 2, akira: 3, questioned: 3, village: 'proven', helperYuki: 1, c6: 'defend', renPeace: 1 },
});
const with_ = (patch) => { const c = good(); patch(c); return c; };
const cases = [
  ['Kılıcın Ötesinde (8)', good(), 'path', {}, 8],
  ['Son Sadık (1)', good(), 'loyal', {}, 1],
  ['Kırılmış Onur (2) — gizli itaatsizlik, Ren sır tutmadı', with_(c => { c.flags.secretDisobey = 1; c.memory.ren.bond = 0; }), 'loyal', {}, 2],
  ['Kırılmış Onur (2) — gerçek bir oyuncuya ihanet', with_(c => { c.flags.betrayedPlayer = 1; }), 'path', {}, 2],
  ['Kanlı Taht (3)', with_(c => { c.flags.c6 = 'usurp'; }), 'throne', {}, 3],
  ['İsimsiz Adam (4) — yalnız yol', good(), 'alone', {}, 4],
  ['İsimsiz Adam (4) — eğitimsiz', with_(c => { c.traits.discipline = 3; }), 'path', {}, 4],
  ['İntikamın Bedeli (5)', with_(c => { c.flags.revenge = 1; }), 'revenge', {}, 5],
  ['Yarım Kalan Bahar (6)', with_(c => { c.flags.romance = 1; }), 'hana', {}, 6],
  ['Kardeşin Kılıcı (7)', with_(c => { c.memory.ren.bond = -4; c.flags.renEnemy = 1; }), 'path', {}, 7],
  ['Gerçek düşmanlar dostlardan fazlaysa hayatta kalınmaz', with_(c => { c.flags.helperYuki = 0; c.flags.village = 'refused'; }), 'path', { helpersReal: 1, swornEnemies: 2 }, 4],
  ['Gerçek dostlar yardım eder', with_(c => { c.flags.helperYuki = 0; c.flags.village = 'refused'; }), 'path', { helpersReal: 2, swornEnemies: 1 }, 8],
  ['Takeshi\'nin bütün gerçeği öğrenilmezse', with_(c => { c.flags.fullTruth = 0; }), 'path', {}, 4],
];
let n = 0;
for (const [name, c, choice, ctx, want] of cases) {
  const { ending } = resolveFate(c, choice, ctx);
  assert.equal(ending, want, `${name}: beklenen ${want}, gelen ${ending}`);
  console.log(`  ✓ ${name}`); n++;
}
const reached = new Set(cases.map(c => c[4]));
assert.equal(reached.size, 8, 'sekiz sonun hepsi test edilmeli');
console.log(`\nKader testleri geçti (${n}), 8/8 son ulaşılabilir.`);
