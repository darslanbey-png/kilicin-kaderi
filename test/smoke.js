// Uçtan uca test: gerçek HTTP + WebSocket istemcileriyle iki oyuncu aynı dünyaya bağlanır.
// Çalıştır: npm test
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createServer } from '../server/index.js';

const { server, game, close } = createServer({ dbFile: ':memory:', msPerGameHour: 60_000, trainingCooldownMs: 0 });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let passed = 0;
const ok = (name) => { passed++; console.log(`  ✓ ${name}`); };

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
}

class Client {
  constructor(token) { this.token = token; this.msgs = []; this.snap = new Map(); this.waiters = []; }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(BASE.replace('http', 'ws') + '/ws');
      this.ws.on('open', () => this.ws.send(JSON.stringify({ t: 'auth', token: this.token })));
      this.ws.on('message', (d) => {
        const m = JSON.parse(String(d));
        if (m.t === 's') { for (const e of m.e) this.snap.set(e[0], e); for (const g of m.g || []) this.snap.delete(g); }
        else this.msgs.push(m);
        if (m.t === 'welcome') { this.you = m.you; resolve(m); }
        this.waiters = this.waiters.filter(w => !(w.pred(m) && (w.res(m), true)));
      });
      this.ws.on('close', (code) => { this.closedCode = code; });
      this.ws.on('error', reject);
    });
  }
  send(m) { this.ws.send(JSON.stringify(m)); }
  wait(pred, ms = 3000) {
    if (typeof pred === 'string') { const t = pred; pred = (m) => m.t === t; }
    return new Promise((res, rej) => { const w = { pred, res }; this.waiters.push(w); setTimeout(() => rej(new Error('zaman aşımı: ' + String(pred).slice(0, 80))), ms); });
  }
  async talk(npcKey, ...choiceIds) {
    
    const n = game.npcs.find(x => x.key === npcKey);
    const p = game.players.get(this.you.id);
    p.x = n.x + 0.6; p.y = n.y; n.talkUntil = Date.now() + 60_000;   // test için ışınla
    this.send({ t: 'interact', id: n.eid });
    let dlg = await this.wait('dlg').catch(e => { console.error('SON MESAJLAR', JSON.stringify(this.msgs.slice(-4)), npcKey, game.players.get(this.you.id)?.c.step); throw e; });
    const replies = [];
    for (const id of choiceIds) {
      assert.ok(dlg.node.choices.some(c => c.id === id), `${npcKey}: '${id}' seçeneği yok → ${dlg.node.choices.map(c => c.id)}`);
      this.send({ t: 'choose', id });
      const r = await this.wait((m) => m.t === 'dlg_reply' || m.t === 'dlg_end').catch(e => { console.error('CEVAP YOK', npcKey, id, JSON.stringify(this.msgs.slice(-3)).slice(0,600), !!game.players.get(this.you.id)?.dialog); throw e; });
      replies.push(r);
      if (r.next) dlg = { node: r.next };
    }
    return replies;
  }
}

async function newPlayer(username, charName) {
  const reg = await api('/api/register', { method: 'POST', body: { username, password: 'katana123' } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const cr = await api('/api/character', { method: 'POST', token: reg.data.token, body: { name: charName } });
  assert.equal(cr.status, 201, JSON.stringify(cr.data));
  const c = new Client(reg.data.token);
  await c.connect();
  return c;
}

try {
  console.log('Hesap ve karakter');
  const bad = await api('/api/register', { method: 'POST', body: { username: 'x', password: '1' } });
  assert.equal(bad.status, 400); ok('geçersiz kayıt reddedildi');
  const A = await newPlayer('kenji_dev', 'Kenji');
  const B = await newPlayer('mobil_oyuncu', 'Sakura');
  ok('iki hesap kaydoldu, karakter oluşturdu ve WebSocket ile bağlandı');
  const dup = await api('/api/register', { method: 'POST', body: { username: 'KENJI_dev', password: 'katana123' } });
  assert.equal(dup.status, 409); ok('aynı kullanıcı adı (büyük/küçük harf) reddedildi');
  const login = await api('/api/login', { method: 'POST', body: { username: 'kenji_dev', password: 'yanlis' } });
  assert.equal(login.status, 401); ok('yanlış şifre reddedildi');
  const tr = await api('/api/register', { method: 'POST', body: { username: 'Işık.Çağrı-ğü', password: 'katana123' } });
  assert.equal(tr.status, 201, JSON.stringify(tr.data)); ok('Türkçe karakterli kullanıcı adıyla kayıt');
  const trDup = await api('/api/register', { method: 'POST', body: { username: 'ışık.çağrı-ĞÜ', password: 'katana123' } });
  assert.equal(trDup.status, 409); ok('Türkçe büyük/küçük harf farkı aynı ad sayılıyor');
  const trLogin = await api('/api/login', { method: 'POST', body: { username: ' IŞIK.ÇAĞRI-ĞÜ ', password: 'katana123' } });
  assert.equal(trLogin.status, 200); ok('Türkçe adla, farklı harf büyüklüğü ve boşlukla giriş');
  const noAcc = await api('/api/login', { method: 'POST', body: { username: 'olmayan_hesap', password: 'katana123' } });
  assert.equal(noAcc.status, 401); assert.match(noAcc.data.error, /Kayıt ol/); ok('hesabı olmayan kişiye kayıt olması söyleniyor');
  for (let i = 0; i < 12; i++) await api('/api/login', { method: 'POST', body: { username: 'kenji_dev', password: 'yanlis' } });
  const many = [];
  for (let i = 0; i < 12; i++) many.push((await api('/api/register', { method: 'POST', body: { username: `oyuncu_${i}`, password: 'katana123' } })).status);
  assert.ok(many.every(s => s === 201), String(many)); ok('aynı IP\'den (ör. aynı Wi-Fi) çok sayıda kayıt; başarısız girişler kaydı kilitlemiyor');
  const me = await api('/api/me', { token: A.token });
  assert.equal(me.data.character.name, 'Kenji'); assert.equal(me.data.character.traits, undefined);
  ok('/api/me karakteri döndürüyor, gizli özellikleri sızdırmıyor');

  console.log('Dünya senkronizasyonu');
  await sleep(300);
  assert.ok(A.snap.has(B.you.eid) && B.snap.has(A.you.eid)); ok('oyuncular birbirini görüyor');
  assert.ok(A.snap.has('n_takeshi')); ok('NPC\'ler anlık görüntüde');
  const startX = B.snap.get(A.you.eid)[1];
  for (let i = 0; i < 10; i++) { A.send({ t: 'in', dx: 1, dy: 0, s: i + 1 }); await sleep(50); }
  await sleep(200);
  const movedX = B.snap.get(A.you.eid)[1];
  assert.ok(movedX > startX + 0.5, `${startX} → ${movedX}`); ok(`A'nın hareketi B'nin ekranına yansıdı (${startX} → ${movedX})`);
  const pA = game.players.get(A.you.id);
  const before = pA.x;
  A.send({ t: 'in', dx: 500, dy: 0, s: 99 }); await sleep(250); A.send({ t: 'in', dx: 0, dy: 0, s: 100 });
  assert.ok(pA.x - before < 1.6, 'hız hilesi'); ok(`hız hilesi engellendi (dx:500 → ${(pA.x - before).toFixed(2)} karo / 250 ms)`);

  console.log('Sohbet');
  A.send({ t: 'chat', ch: 'local', text: 'Merhaba Sakura!' });
  const lc = await B.wait((m) => m.t === 'chat' && m.ch === 'local');
  assert.equal(lc.text, 'Merhaba Sakura!'); ok('yerel sohbet');
  B.send({ t: 'chat', ch: 'whisper', to: 'kenji', text: 'gizli' });
  const wh = await A.wait((m) => m.t === 'chat' && m.ch === 'whisper');
  assert.equal(wh.from, 'Sakura'); ok('özel mesaj (isimle, büyük/küçük harf duyarsız)');
  A.send({ t: 'chat', ch: 'clan', text: 'Kageyama için!' });
  await B.wait((m) => m.t === 'chat' && m.ch === 'clan'); ok('klan sohbeti');

  console.log('Sosyal sistemler');
  const pB = game.players.get(B.you.id);
  pB.x = pA.x + 1; pB.y = pA.y;
  A.send({ t: 'social', a: 'friend', target: B.you.eid });
  const req = await B.wait('request');
  B.send({ t: 'social', a: 'accept', kind: 'friend', from: req.from });
  await A.wait((m) => m.t === 'notice' && m.text.includes('dostsunuz'));
  assert.equal(game.db.getRelation(A.you.id, B.you.id).status, 'friend'); ok('dostluk teklifi ve kabulü (kalıcı)');
  A.send({ t: 'trade_offer', target: B.you.eid, give: { item: 'koban', qty: 4 }, ask: { item: 'bandage', qty: 1 } });
  const to = await B.wait('trade_offer');
  B.send({ t: 'trade_answer', id: to.id, accept: true });
  const inv = await A.wait('inv');
  assert.equal(inv.inventory.koban, 6); assert.equal(inv.inventory.bandage, 2); ok('ticaret atomik olarak tamamlandı');
  A.send({ t: 'trade_offer', target: B.you.eid, give: { item: 'koban', qty: 999 }, ask: { item: 'tea', qty: 0 } });
  await A.wait((m) => m.t === 'notice' && m.text.includes('sahip değilsin')); ok('sahip olunmayan eşyayla ticaret reddedildi');
  B.send({ t: 'social', a: 'duel', target: A.you.eid });
  const dreq = await A.wait((m) => m.t === 'request' && m.kind === 'duel');
  A.send({ t: 'social', a: 'accept', kind: 'duel', from: dreq.from });
  await A.wait('duel_round');
  A.send({ t: 'duel_move', move: 'strike' }); B.send({ t: 'duel_move', move: 'feint' });
  const dr = await A.wait('duel_result');
  assert.ok(dr.hp[B.you.eid] < 100); ok(`düello turu çözüldü: ${dr.text}`);
  B.send({ t: 'duel_yield' });
  const de = await A.wait('duel_end');
  assert.equal(de.winner, A.you.eid); ok('teslim olma ile düello bitti');

  console.log('Yeniden bağlanma');
  const xBefore = game.players.get(A.you.id).x;
  A.ws.terminate(); await sleep(200);
  assert.ok(game.players.has(A.you.id)); ok('bağlantı kopunca karakter 15 sn dünyada kalıyor');
  await A.connect();
  assert.equal(game.players.get(A.you.id).x, xBefore); assert.ok(A.you.x - xBefore < 0.01); ok('yeniden bağlanınca aynı konumdan devam');

  console.log('Hikâye: hayatta kalınan son (8)');
  await A.talk('takeshi', 'bow');
  await A.talk('ren', 'talk');
  const r1 = await A.talk('aiko', 'help');
  assert.ok(A.msgs.some(m => m.t === 'chapter' && m.card.n === 2)); ok('Bölüm I tamamlandı → Bölüm II kartı');
  await A.talk('akira', 'lord'); await A.talk('takeshi', 'sword'); await A.talk('akira', 'past');
  await A.talk('post', 'train');   // saman kuklada antrenman (gizli koşul: yeterli eğitim)
  await A.talk('yuki', 'blame');
  await A.talk('ren', 'together');
  await A.talk('takeshi', 'reason');
  await A.talk('masanori', 'protect');
  assert.equal(game.players.get(A.you.id).c.status, 'samurai'); ok('Genpuku: samuray oldu');
  await A.talk('masanori', 'evidence');
  await A.talk('genzo', 'investigate');
  await A.talk('masanori', 'ok');
  assert.equal(game.world.kawamura?.state, 'saved'); ok('Kawamura kurtarıldı (ortak dünya durumu değişti)');
  await A.talk('akira', 'listen');
  await A.talk('takeshi', 'investigate');
  await A.talk('aiko', 'ok'); await A.talk('akira', 'ok');
  await A.talk('takeshi', 'forgive');
  await A.talk('masanori', 'defend');
  await A.talk('ren', 'reconcile');
  await A.talk('hana', 'help');
  await A.talk('yuki', 'go');
  const fin = await A.talk('masanori', 'path');
  const end = A.msgs.find(m => m.t === 'ending') || await A.wait('ending');
  assert.equal(end.id, 8, JSON.stringify(game.db.characterById(A.you.id).flags.fate) + JSON.stringify(game.db.characterById(A.you.id).traits)); assert.ok(end.survived);
  ok(`son: “${end.title}” — hayatta kaldı`);
  assert.equal(game.players.get(A.you.id).c.status, 'ronin'); ok('açık dünyada ronin olarak devam ediyor');
  void fin; void r1;

  console.log('Hikâye: ölüm, mezar, yeni nesil');
  await B.talk('takeshi', 'ask'); await B.talk('ren', 'fight'); await B.talk('aiko', 'strong');
  await B.talk('takeshi', 'sword'); await B.talk('takeshi', 'sword'); await B.talk('takeshi', 'sword');
  await B.talk('yuki', 'report'); await B.talk('ren', 'trick'); await B.talk('takeshi', 'obey');
  await B.talk('masanori', 'rank'); await B.talk('masanori', 'accept');
  await B.talk('genzo', 'burn');
  assert.equal(game.world.kawamura?.state, 'burned'); ok('B Kawamura\'yı yaktı — dünya durumu herkes için değişti');
  await B.talk('masanori', 'take'); await B.talk('akira', 'angry'); await B.talk('takeshi', 'revenge');
  await B.talk('masanori', 'usurp'); await B.talk('ren', 'provoke'); await B.talk('hana', 'farewell'); await B.talk('yuki', 'go');
  { const a = game.players.get(A.you.id), b = game.players.get(B.you.id); b.x = a.x + 1; b.y = a.y; }
  B.send({ t: 'social', a: 'betray', target: A.you.eid });   // gerçek bir oyuncuya ihanet
  await B.wait((m) => m.t === 'notice' && m.text.includes('ihanet'));
  await B.talk('masanori', 'throne');
  const endB = B.msgs.find(m => m.t === 'ending') || await B.wait('ending');
  assert.equal(endB.id, 3); assert.equal(endB.survived, false); ok(`son: “${endB.title}” — kalıcı ölüm`);
  await sleep(1000);
  assert.equal(B.closedCode, 4100); ok('ölen karakterin bağlantısı kapatıldı');
  assert.ok(A.msgs.some(m => m.t === 'grave' && m.grave.name === 'Sakura')); ok('mezar taşı tüm oyunculara yayınlandı');
  const meB = await api('/api/me', { token: B.token });
  assert.equal(meB.data.character, null); assert.equal(meB.data.lastDead.name, 'Sakura'); assert.equal(meB.data.nextGeneration, 2);
  assert.deepEqual(meB.data.endings.map(e => e.id), [3]); ok('hesapta kiraz çiçeği (son 3) açıldı');
  const cr2 = await api('/api/character', { method: 'POST', token: B.token, body: { name: 'Sakura' } });
  assert.equal(cr2.status, 201); assert.equal(cr2.data.character.generation, 2); ok('aynı isimle 2. nesil karakter oluşturuldu');
  assert.equal(game.db.getRelation(A.you.id, (await api('/api/me', { token: B.token })).data.character.id).status, 'none');
  const legends = await api('/api/legends');
  const texts = legends.data.chronicle.map(c => c.text).join('\n');
  assert.ok(texts.includes('ihanet etti') && texts.includes('Kawamura') && texts.includes('kendi yolunu seçti') && texts.includes('ruhunu taşıdığı'));
  ok('kronik: ihanet, köy, sonlar ve yeni nesil kayıtlı — eski karakterin izi silinmedi');
  A.send({ t: 'interact', id: 'n_fuku' });
  const pA2 = game.players.get(A.you.id); const fuku = game.npcs.find(n => n.key === 'fuku'); pA2.x = fuku.x + 0.5; pA2.y = fuku.y;
  A.send({ t: 'interact', id: 'n_fuku' });
  const tale = await A.wait((m) => m.t === 'dlg' && m.node.npc === 'fuku');
  assert.ok(tale.node.text.includes('Sakura')); ok('Yaşlı Fuku, ölen oyuncunun hikâyesini yeni gelenlere anlatıyor');

  console.log('Hile önleme');
  A.send({ t: 'choose', id: 'throne' }); await sleep(100);
  assert.equal(game.players.get(A.you.id).c.ending, 8); ok('sunulmamış seçenek kabul edilmedi');
  const pA3 = game.players.get(A.you.id); pA3.x = 3; pA3.y = 3;
  A.send({ t: 'interact', id: 'n_masanori' });
  await A.wait((m) => m.t === 'notice' && m.text.includes('uzakta')); ok('uzaktan NPC etkileşimi reddedildi');

  console.log(`\nTüm testler geçti (${passed}).`);
} catch (e) {
  console.error('\n✗ TEST BAŞARISIZ:', e);
  process.exitCode = 1;
} finally {
  await close();
  process.stdout.write('', () => process.exit());
}
