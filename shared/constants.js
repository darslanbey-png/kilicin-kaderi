// Sunucu ve istemcinin paylaştığı sabitler. Gizli hikâye verisi (özellikler, kader koşulları) burada YOKTUR.

export const TICK_HZ = 20;          // sunucu simülasyon hızı
export const SNAP_HZ = 15;          // durum yayın hızı
export const SPEED = 4;             // karo / saniye
export const PLAYER_RADIUS = 0.28;
export const VIEW_RADIUS = 24;      // ilgi alanı (karo)
export const INTERACT_RANGE = 2.6;  // NPC ile konuşma mesafesi
export const SOCIAL_RANGE = 8;      // selam, dostluk, ticaret, düello mesafesi
export const CHAT_RANGE = 14;       // yerel sohbet duyulma mesafesi

export const ITEMS = {
  koban:   { name: 'Koban',        desc: 'Oval altın sikke.' },
  onigiri: { name: 'Pirinç topu',  desc: 'Aiko\'nun sardığı onigiri.' },
  bandage: { name: 'Sargı bezi',   desc: 'Temiz keten sargı.' },
  tea:     { name: 'Çay yaprağı',  desc: 'Uji\'den gelmiş yeşil çay.' },
  sake:    { name: 'Sake',         desc: 'Küçük bir şişe pirinç şarabı.' },
  omamori: { name: 'Omamori',      desc: 'Tapınaktan koruma tılsımı.' },
};

export const CLANS = {
  Kageyama: { name: 'Kageyama', color: '#8c2232', desc: 'Lord Masanori\'nin klanı. Köy ve kale onların.' },
  Kurogane: { name: 'Kurogane', color: '#25427f', desc: 'Doğudaki demir dağların klanı. Kageyama\'nın rakibi.' },
  Asagiri:  { name: 'Asagiri',  color: '#2f6b4a', desc: 'Yirmi yıl önce yok edildi. Artıkları hâlâ dolaşıyor.' },
};

export const STATUS_NAMES = { child: 'Çocuk', samurai: 'Samuray', ronin: 'Ronin' };

export const CHAPTERS = {
  1: { title: 'Ait Olmadığın Ev', ages: '7–10' },
  2: { title: 'Tahta Kılıç', ages: '11–14' },
  3: { title: 'İlk Gerçek Kılıç', ages: '15–17' },
  4: { title: 'Kanla Yazılan Emir', ages: '18' },
  5: { title: 'Babanın Sırrı', ages: '19–20' },
  6: { title: 'Efendisiz Kalanlar', ages: '21' },
  7: { title: 'Sonbaharın Son Günü', ages: '22' },
  8: { title: 'Kılıcın Ötesinde', ages: '22+' },
};
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

export const SEASONS = ['İlkbahar', 'Yaz', 'Sonbahar', 'Kış'];
export const WEATHER_NAMES = {
  clear: 'Açık', sakura: 'Kiraz yağmuru', rain: 'Yağmur', fog: 'Sis',
  cloudy: 'Bulutlu', storm: 'Fırtına', leaves: 'Yaprak rüzgârı', snow: 'Kar',
};
const WEATHER_TABLE = [
  [['clear', .40], ['sakura', .30], ['rain', .18], ['fog', .12]],
  [['clear', .50], ['cloudy', .20], ['rain', .18], ['storm', .12]],
  [['clear', .38], ['leaves', .30], ['rain', .17], ['fog', .15]],
  [['snow', .45], ['clear', .30], ['fog', .25]],
];

export const START_YEAR = 1560;
export const DAYS_PER_SEASON = 7;

function hash32(n) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Oyun saati: gerçek zamandan deterministik olarak türetilir, bu yüzden sunucu kapalıyken de "akar".
export function gameTime(nowMs, epochMs, msPerHour) {
  const gh = (nowMs - epochMs) / msPerHour + 6; // dünya sabah 6'da başladı
  const day = Math.floor(gh / 24);
  const season = Math.floor(day / DAYS_PER_SEASON) % 4;
  const year = START_YEAR + Math.floor(day / (DAYS_PER_SEASON * 4));
  const block = Math.floor(gh / 3);
  const r = hash32(block * 2654435761 + 1560);
  let acc = 0, weather = WEATHER_TABLE[season][0][0];
  for (const [w, p] of WEATHER_TABLE[season]) { acc += p; if (r < acc) { weather = w; break; } }
  return { hours: gh, hour: gh % 24, day, season, year, weather };
}

export function timeLabel(t) {
  const h = Math.floor(t.hour), m = Math.floor((t.hour % 1) * 60);
  return `${t.year} · ${SEASONS[t.season]} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} · ${WEATHER_NAMES[t.weather]}`;
}

export function repTitle(rep) {
  if (rep >= 10) return 'Efsanevi';
  if (rep >= 5) return 'Saygın';
  if (rep >= 2) return 'Tanınan';
  if (rep > -2) return 'Bilinmeyen';
  if (rep > -5) return 'Şüpheli';
  if (rep > -10) return 'Kötü şöhretli';
  return 'Hain';
}
