// İstemci uygulaması: giriş/menü, oyun döngüsü (tahmin + ara değerleme), arayüz panelleri.
import { Net } from './net.js';
import { Renderer, roman } from './render.js';
import { Input, isTyping } from './input.js';
import { buildWorld, moveWithCollision, zoneAt } from '/shared/map.js';
import { SPEED, INTERACT_RANGE, ITEMS, CLANS, STATUS_NAMES, CHAPTERS, ROMAN, gameTime, timeLabel } from '/shared/constants.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (text, onClick, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', onClick); return b; };
const dirIndex = (dx, dy) => (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) & 7;

const world = buildWorld();
// Bazı tarayıcılar (gizli mod, kapalı çerezler) localStorage erişiminde hata fırlatır; oyun yine açılmalı.
const store = {
  get() { try { return localStorage.getItem('kk_token'); } catch { return null; } },
  set(v) { try { localStorage.setItem('kk_token', v); } catch { /* yalnızca bu oturum */ } },
  del() { try { localStorage.removeItem('kk_token'); } catch { /* yok say */ } },
};
const S = {
  token: store.get(), me: null, self: { x: 16, y: 25, dir: 2 }, serverSelf: null,
  ents: new Map(), metas: new Map(), graves: [], kawamura: null, epoch: Date.now(), msPerHour: 60000, offset: 0,
  objective: null, targets: new Set(), npcPos: new Map(), bubbles: new Map(), roster: [],
  dialog: null, replyEnding: false, chapterQueue: [], ending: null, duel: null,
  moveTarget: null, pendingInteract: null, inputSeq: 0, lastSent: { dx: 0, dy: 0, at: 0 },
  inGame: false, lastList: [], hoverEid: null, chatFilter: 'all', ctxAt: [0, 0],
};
let renderer = null, input = null, net = null, last = performance.now();

// ───────────────────────── HTTP ─────────────────────────
async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, { method, headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: `Bearer ${S.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch {
    return { ok: false, status: 0, data: { error: 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.' } };
  }
  let data = {}; try { data = await res.json(); } catch { /* boş */ }
  return { ok: res.ok, status: res.status, data };
}

// ───────────────────────── kiraz çiçekleri ─────────────────────────
const FLOWER = '<svg viewBox="-12 -12 24 24" aria-hidden="true">' +
  [0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-5.6" rx="3.9" ry="5.8" transform="rotate(${a})"/>`).join('') +
  '<circle r="2.2" class="core"/></svg>';
function renderBlossoms(container, endings, highlight = null) {
  container.replaceChildren();
  const got = new Map(endings.map(e => [e.id, e]));
  for (let i = 1; i <= 8; i++) {
    const e = got.get(i);
    const b = el('span', `blossom ${e ? (e.survived ? 'vivid' : 'pale') : 'locked'}${highlight === i ? ' fresh' : ''}`);
    b.innerHTML = FLOWER;
    b.title = e ? (e.title || 'Yaşanmış bir kader') : 'Henüz yaşanmamış bir kader';
    container.append(b);
  }
}

function spawnPetals() {
  const host = $('petals');
  for (let i = 0; i < 22; i++) {
    const p = el('span', 'petal');
    p.style.left = `${Math.random() * 100}%`;
    p.style.animationDuration = `${9 + Math.random() * 10}s`;
    p.style.animationDelay = `${-Math.random() * 15}s`;
    p.style.transform = `scale(${0.6 + Math.random() * 0.8})`;
    host.append(p);
  }
}

// ───────────────────────── ekranlar ─────────────────────────
function show(screen) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('active', s.id === screen); }

async function loadAccount() {
  show('title');
  $('authForm').hidden = !!S.token; $('accountBox').hidden = !S.token;
  if (!S.token) { renderBlossoms($('blossoms'), []); return; }
  const r = await api('/api/me');
  if (!r.ok) { S.token = null; store.del(); return loadAccount(); }
  const d = r.data;
  renderBlossoms($('blossoms'), d.endings);
  $('welcomeText').textContent = `Hoş geldin, ${d.username}.`;
  const ld = $('lastDead'); ld.replaceChildren();
  if (d.lastDead) {
    ld.append(el('div', 'grave-line', `Son hayatın: ${d.lastDead.name} (${d.lastDead.generation}. hayat) — “${d.lastDead.title}”`));
    ld.append(el('div', 'epitaph', d.lastDead.epitaph));
  }
  $('charCreate').hidden = !!d.character;
  $('playBtn').hidden = !d.character;
  if (d.character) {
    const c = d.character;
    $('playBtn').textContent = `Dünyaya gir — ${c.name}${c.generation > 1 ? ' ' + roman(c.generation) : ''} · ${c.chapter <= 7 ? `Bölüm ${ROMAN[c.chapter]}` : 'Ronin'}`;
  } else {
    $('genNote').textContent = d.nextGeneration > 1 ? `Bu senin ${d.nextGeneration}. hayatın olacak. Eski hayatlarının izleri dünyada kalır.` : '';
  }
}

let authMode = 'login', authBusy = false;
function setAuthMode(mode, keepError = false) {
  authMode = mode;
  const reg = mode === 'register';
  $('tabLogin').classList.toggle('active', !reg); $('tabLogin').setAttribute('aria-selected', String(!reg));
  $('tabRegister').classList.toggle('active', reg); $('tabRegister').setAttribute('aria-selected', String(reg));
  $('authSubmit').textContent = reg ? 'Hesap oluştur' : 'Giriş yap';
  $('password').autocomplete = reg ? 'new-password' : 'current-password';
  $('authHint').hidden = !reg;
  if (!keepError) $('authError').textContent = '';
}

async function doAuth(mode = authMode) {
  if (authBusy) return;
  const username = $('username').value.normalize('NFC').trim(), password = $('password').value;
  $('authError').textContent = '';
  if (mode === 'register') {
    if (!/^[\p{L}\p{N}_.-]{3,20}$/u.test(username)) { $('authError').textContent = 'Kullanıcı adı 3–20 karakter olmalı: harf (Türkçe dahil), rakam, _ . - kullanabilirsin. Boşluk ve @ olmaz.'; return; }
    if (password.length < 6) { $('authError').textContent = 'Şifre en az 6 karakter olmalı.'; return; }
  }
  authBusy = true; $('authSubmit').disabled = true;
  let r;
  try { r = await api(`/api/${mode}`, { method: 'POST', body: { username, password } }); }
  finally { authBusy = false; $('authSubmit').disabled = false; }
  if (!r.ok) {
    $('authError').textContent = r.data.error || (r.status >= 500 ? 'Sunucu hatası. Biraz sonra tekrar dene.' : 'Bir hata oldu.');
    if (mode === 'login' && r.status === 401 && /hesap yok/.test(r.data.error || '')) setAuthMode('register', true);
    return;
  }
  S.token = r.data.token; store.set(S.token);
  $('password').value = '';
  await loadAccount();
}

async function createCharacter() {
  $('accountError').textContent = '';
  const r = await api('/api/character', { method: 'POST', body: { name: $('charName').value } });
  if (!r.ok) { $('accountError').textContent = r.data.error || 'Karakter oluşturulamadı.'; return; }
  $('charName').value = '';
  await loadAccount();
  enterGame();
}

function enterGame() {
  show('game');
  if (!renderer) {
    renderer = new Renderer($('view'), world, $('minimap'));
    input = new Input($('view'), { onTap, onWheel: (dy) => { renderer.userZoom = Math.max(0.6, Math.min(1.8, renderer.userZoom * (dy > 0 ? 0.9 : 1.1))); } });
    window.addEventListener('resize', () => renderer.resize());
    requestAnimationFrame(frame);
    setInterval(updateClock, 500);
  }
  S.ents.clear(); S.metas.clear(); S.ending = null; S.chapterQueue = []; S.dialog = null;
  $('chatLog').replaceChildren(); hideDialog(); $('duel').hidden = true;
  net?.close();
  net = new Net(S.token, { onMessage, onStatus });
  net.connect();
}

function leaveToTitle() {
  S.inGame = false; net?.close(); net = null;
  loadAccount();
}

// ───────────────────────── ağ mesajları ─────────────────────────
function onStatus(st, code) {
  $('connStatus').hidden = st !== 'reconnecting';
  if (st === 'closed') {
    if (code === 4100) return;            // karakter öldü: son ekranı akışı yönetir
    if (code === 4001) toast('Bu karaktere başka bir cihazdan bağlanıldı.', 'warn');
    if (code === 4003) { S.token = null; store.del(); }
    if (code !== 4100) leaveToTitle();
  }
}

function onMessage(m) {
  switch (m.t) {
    case 'welcome':
      S.me = m.you; S.epoch = m.epoch; S.msPerHour = m.msPerHour; S.offset = m.serverNow - Date.now();
      S.graves = m.graves; S.kawamura = m.kawamura; S.inGame = true;
      S.self = { x: m.you.x, y: m.you.y, dir: 2 }; S.serverSelf = null;
      renderer.cam.x = m.you.x; renderer.cam.y = m.you.y;
      updateHud(); break;
    case 'you': Object.assign(S.me, { ...m.you, x: undefined, y: undefined }); updateHud(); if (!$('sidePanel').hidden && S.panel === 'inventory') openPanel('inventory'); break;
    case 's': onSnapshot(m); break;
    case 'chat': addChat(m); if (m.ch === 'local' && m.eid) S.bubbles.set(m.eid, { text: m.text, at: performance.now() }); break;
    case 'notice': toast(m.text, m.kind); addSystem(m.text, m.kind); break;
    case 'dlg': openDialog(m.node); break;
    case 'dlg_reply': showReply(m); break;
    case 'dlg_end': hideDialog(); flushQueue(); break;
    case 'objective': setObjective(m.objective); break;
    case 'chapter': S.chapterQueue.push(m.card); if (!S.dialog) flushQueue(); break;
    case 'ending': S.ending = m; if (!S.replyEnding) showEnding(); break;
    case 'grave': S.graves.push(m.grave); break;
    case 'world': S.kawamura = m.kawamura; break;
    case 'roster': S.roster = m.list; $('onlineCount').textContent = m.list.length; if (S.panel === 'roster' && !$('sidePanel').hidden) openPanel('roster'); break;
    case 'request': showRequest(m); break;
    case 'trade_offer': showTradeOffer(m); break;
    case 'inspect': showContextMenu(m); break;
    case 'inv': S.me.inventory = m.inventory; if (S.panel === 'inventory' && !$('sidePanel').hidden) openPanel('inventory'); break;
    case 'duel_start': case 'duel_round': case 'duel_ready': case 'duel_result': case 'duel_end': onDuel(m); break;
    case 'error': toast(m.text, 'warn'); break;
    default:
  }
}

function onSnapshot(m) {
  const now = performance.now();
  for (const meta of m.m || []) S.metas.set(meta.eid, meta);
  for (const [eid, x, y, dir, moving, act] of m.e) {
    let e = S.ents.get(eid);
    if (!e) { e = { eid, buf: [] }; S.ents.set(eid, e); }
    e.meta = S.metas.get(eid);
    e.buf.push({ t: now, x, y, dir, moving, act });
    if (e.buf.length > 30) e.buf.splice(0, e.buf.length - 30);
    if (S.me && eid === S.me.eid) S.serverSelf = { x, y, act };
  }
  for (const g of m.g || []) S.ents.delete(g);
}

// ───────────────────────── oyun döngüsü ─────────────────────────
function frame() {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S.inGame && S.me && renderer) {
    const p = S.self;
    let [dx, dy] = input.vector();
    if (input.manual) { S.moveTarget = null; S.pendingInteract = null; }
    else if (S.moveTarget) {
      const tx = S.moveTarget.x - p.x, ty = S.moveTarget.y - p.y, d = Math.hypot(tx, ty);
      if (d < 0.15 || now - S.moveTarget.t0 > 15000) S.moveTarget = null;
      else {
        dx = tx / d; dy = ty / d;
        if (S.moveTarget.lx !== undefined && Math.hypot(p.x - S.moveTarget.lx, p.y - S.moveTarget.ly) < SPEED * dt * 0.1) { if (++S.moveTarget.stuck > 20) S.moveTarget = null; }
        else if (S.moveTarget) S.moveTarget.stuck = 0;
        if (S.moveTarget) { S.moveTarget.lx = p.x; S.moveTarget.ly = p.y; }
      }
    }
    if (S.duel) dx = dy = 0;
    const moving = !!(dx || dy);
    if (moving) { [p.x, p.y] = moveWithCollision(world, p.x, p.y, dx * SPEED * dt, dy * SPEED * dt); p.dir = dirIndex(dx, dy); }
    // uzlaştırma: sunucu otoritedir; küçük farkları yumuşakça, büyükleri hemen düzelt
    if (S.serverSelf) {
      const ex = S.serverSelf.x - p.x, ey = S.serverSelf.y - p.y, err = Math.hypot(ex, ey);
      if (err > 4) { p.x = S.serverSelf.x; p.y = S.serverSelf.y; }
      else if (!moving) { p.x += ex * Math.min(1, dt * 8); p.y += ey * Math.min(1, dt * 8); }
      else if (err > 1.2) { p.x += ex * dt * 3; p.y += ey * dt * 3; }
    }
    const q = (v) => Math.round(v * 100) / 100;
    if (q(dx) !== S.lastSent.dx || q(dy) !== S.lastSent.dy || (moving && now - S.lastSent.at > 150)) {
      net?.send({ t: 'in', dx: q(dx), dy: q(dy), s: ++S.inputSeq });
      S.lastSent = { dx: q(dx), dy: q(dy), at: now };
    }
    // ara değerleme (diğer varlıklar ~110 ms geriden, akıcı)
    const rt = now - 110, list = [];
    for (const e of S.ents.values()) {
      if (e.eid === S.me.eid) { list.push({ eid: e.eid, meta: e.meta, x: p.x, y: p.y, dir: p.dir, moving, act: S.serverSelf?.act }); continue; }
      const b = e.buf; if (!b.length) continue;
      let s0 = b[0], s1 = b[0];
      for (let i = b.length - 1; i >= 0; i--) if (b[i].t <= rt) { s0 = b[i]; s1 = b[i + 1] || b[i]; break; }
      const k = s1.t === s0.t ? 1 : Math.max(0, Math.min(1, (rt - s0.t) / (s1.t - s0.t)));
      const x = s0.x + (s1.x - s0.x) * k, y = s0.y + (s1.y - s0.y) * k;
      list.push({ eid: e.eid, meta: e.meta, x, y, dir: s1.dir, moving: s1.moving, act: s1.act });
      if (e.meta?.key) S.npcPos.set(e.meta.key, { x, y });
    }
    if (!S.ents.has(S.me.eid)) list.push({ eid: S.me.eid, meta: { kind: 'player', name: S.me.name, status: S.me.status, clan: S.me.clan }, x: p.x, y: p.y, dir: p.dir, moving });
    S.lastList = list;
    // bekleyen konuşma: NPC'ye yürüyüp menzile girince konuş
    if (S.pendingInteract) {
      const e = list.find(x => x.eid === S.pendingInteract);
      if (e && Math.hypot(e.x - p.x, e.y - p.y) <= INTERACT_RANGE - 0.4) { net.send({ t: 'interact', id: e.eid }); S.pendingInteract = null; S.moveTarget = null; }
    }
    const f = Math.min(1, dt * 7);
    renderer.cam.x += (p.x - renderer.cam.x) * f; renderer.cam.y += (p.y - renderer.cam.y) * f;
    S.hoverEid = input.mouse ? renderer.hitTest(input.mouse[0], input.mouse[1], list)?.eid || null : null;
    $('view').style.cursor = S.hoverEid ? 'pointer' : 'default';
    renderer.draw({ now, dt, time: gameTime(Date.now() + S.offset, S.epoch, S.msPerHour), ents: list, me: { eid: S.me.eid, x: p.x, y: p.y },
      graves: S.graves, kawamura: S.kawamura, targets: S.targets, bubbles: S.bubbles, hoverEid: S.hoverEid, npcPos: S.npcPos });
    updateInteractButton(list, p);
  }
  requestAnimationFrame(frame);
}

function nearestNpc(list, p) {
  let best = null, bd = INTERACT_RANGE;
  for (const e of list) if (e.meta && e.meta.kind !== 'player') { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d <= bd) { bd = d; best = e; } }
  return best;
}
function updateInteractButton(list, p) {
  const n = nearestNpc(list, p), b = $('interactBtn');
  const want = n ? `${n.meta.kind === 'object' ? 'Kullan' : 'Konuş'}: ${n.meta.name}` : '';
  if (b.dataset.label !== want) { b.dataset.label = want; b.textContent = want; b.classList.toggle('visible', !!n && !S.dialog); }
  b.classList.toggle('visible', !!n && !S.dialog);
}
function interactNearest() { const n = nearestNpc(S.lastList, S.self); if (n) net.send({ t: 'interact', id: n.eid }); }

function onTap(sx, sy) {
  if (!S.inGame) return;
  hideContextMenu();
  const hit = renderer.hitTest(sx, sy, S.lastList);
  const p = S.self;
  if (hit) {
    if (hit.eid === S.me.eid) return openPanel('inventory');
    if (hit.meta?.kind === 'player') { S.ctxAt = [sx, sy]; return net.send({ t: 'inspect', target: hit.eid }); }
    if (Math.hypot(hit.x - p.x, hit.y - p.y) <= INTERACT_RANGE - 0.2) return net.send({ t: 'interact', id: hit.eid });
    S.moveTarget = { x: hit.x, y: hit.y + 0.6, t0: performance.now(), stuck: 0 }; S.pendingInteract = hit.eid;
    return;
  }
  const [wx, wy] = renderer.toWorld(sx, sy);
  const g = S.graves.find(gr => Math.hypot(gr.x - wx, gr.y - wy) < 0.7);
  if (g) return toast(`${g.name} (${g.generation}. hayat) — “${g.title}”. ${g.epitaph} · ${g.game_date}`, 'grave');
  S.moveTarget = { x: wx, y: wy, t0: performance.now(), stuck: 0 }; S.pendingInteract = null;
}

// ───────────────────────── HUD ─────────────────────────
function updateHud() {
  const me = S.me; if (!me) return;
  $('meName').textContent = me.name + (me.generation > 1 ? ` ${roman(me.generation)}` : '');
  $('meStatus').textContent = `${STATUS_NAMES[me.status] || me.status} · ${me.clan ? CLANS[me.clan]?.name || me.clan : 'Efendisiz'} · ${me.rep}`;
  $('meChapter').textContent = me.chapter <= 7 ? `Bölüm ${ROMAN[me.chapter]} — ${me.chapterTitle} (${me.ages} yaş)` : 'Kılıcın Ötesinde · açık dünya';
  $('chatChannel').querySelector('[value=clan]').disabled = !me.clan;
}
function updateClock() {
  if (!S.inGame) return;
  const t = gameTime(Date.now() + S.offset, S.epoch, S.msPerHour);
  const z = zoneAt(S.self.x, S.self.y);
  $('clock').textContent = `${timeLabel(t)}${z ? ` · ${z.name}` : ''}`;
}
function setObjective(o) {
  S.objective = o; S.targets = new Set(o?.npcs || []);
  $('objective').hidden = !o;
  if (o) $('objective').textContent = `◆ ${o.text}`;
}

const toastBox = () => $('toasts');
function toast(text, kind = 'info') {
  const t = el('div', `toast ${kind}`, text);
  toastBox().append(t);
  while (toastBox().children.length > 4) toastBox().firstChild.remove();
  setTimeout(() => t.classList.add('out'), kind === 'grave' ? 7000 : 4500);
  setTimeout(() => t.remove(), kind === 'grave' ? 7600 : 5100);
}

// ───────────────────────── diyalog ─────────────────────────
function npcName(key) { for (const m of S.metas.values()) if (m.key === key) return m.name; return key; }
function openDialog(node) {
  S.dialog = node; S.replyEnding = false;
  $('dialog').hidden = false; $('dlgName').textContent = npcName(node.npc);
  $('dlgText').textContent = node.text;
  const box = $('dlgChoices'); box.replaceChildren();
  node.choices.forEach((c, i) => box.append(btn(`${i + 1}. ${c.text}`, () => chooseOption(c.id), 'choice')));
}
function chooseOption(id) {
  for (const b of $('dlgChoices').children) b.disabled = true;
  net.send({ t: 'choose', id });
}
function showReply(m) {
  S.replyEnding = !!m.ending;
  $('dlgText').textContent = m.reply;
  const box = $('dlgChoices'); box.replaceChildren();
  box.append(btn('Devam ▸', () => {
    if (m.ending) { hideDialog(); if (S.ending) showEnding(); else S.replyEnding = false; }
    else if (m.next) openDialog(m.next);
    else { hideDialog(); flushQueue(); }
  }, 'choice primary'));
}
function hideDialog() { S.dialog = null; $('dialog').hidden = true; }
function flushQueue() {
  const card = S.chapterQueue.shift(); if (!card) return;
  $('ccRoman').textContent = `Bölüm ${ROMAN[card.n]}`; $('ccTitle').textContent = card.title;
  $('ccAges').textContent = `Yaş: ${card.ages}`; $('ccIntro').textContent = card.intro;
  $('chapterCard').hidden = false;
}

// ───────────────────────── son ekranı ─────────────────────────
function showEnding() {
  const e = S.ending; if (!e) return;
  S.replyEnding = false;
  show('ending');
  const box = $('endingBox');
  box.classList.toggle('survived', e.survived);
  renderBlossoms($('endingBlossoms'), e.endings.map(id => ({ id, survived: id === 8, title: id === e.id ? e.title : '' })), e.id);
  $('endingStatus').textContent = `${e.name} · ${e.status}`;
  $('endingTitle').textContent = e.title;
  $('endingText').textContent = e.text;
  $('endingLine').textContent = e.line;
  $('endingQuote').textContent = e.quote || '';
  $('endingQuote').hidden = !e.quote;
  $('endingBtn').textContent = e.survived ? 'Açık dünyada yaşamaya devam et' : 'Yeni bir hayat başlat';
}
function endingContinue() {
  const e = S.ending; S.ending = null;
  if (e?.survived) { show('game'); flushQueue(); }
  else leaveToTitle();
}

// ───────────────────────── sohbet ─────────────────────────
const CH_LABEL = { local: 'Yerel', whisper: 'Özel', clan: 'Klan', system: 'Dünya' };
function addLine(cls, parts) {
  const log = $('chatLog');
  const line = el('div', `line ${cls}`);
  for (const [c, t] of parts) line.append(el('span', c, t));
  const atBottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 30;
  log.append(line);
  while (log.children.length > 150) log.firstChild.remove();
  if (atBottom) log.scrollTop = log.scrollHeight;
}
function addChat(m) {
  const who = m.ch === 'whisper' ? (m.from === S.me?.name ? `→ ${m.to}` : `${m.from} →`) : m.from;
  addLine(m.ch, [['tag', `[${CH_LABEL[m.ch]}${m.ch === 'clan' ? ' · ' + m.clan : ''}] `], ['who', `${who}: `], ['txt', m.text]]);
}
function addSystem(text, kind) { addLine(kind === 'world' ? 'system' : 'info', [['txt', text]]); }
function sendChat(ev) {
  ev.preventDefault();
  const inp = $('chatInput'); let text = inp.value.trim(); if (!text) return;
  let ch = $('chatChannel').value, to = $('whisperTo').value.trim();
  let mm;
  if ((mm = text.match(/^\/(f|w)\s+(\S+)\s+(.+)/i))) { ch = 'whisper'; to = mm[2]; text = mm[3]; }
  else if ((mm = text.match(/^\/k\s+(.+)/i))) { ch = 'clan'; text = mm[1]; }
  else if ((mm = text.match(/^\/y\s+(.+)/i))) { ch = 'local'; text = mm[1]; }
  if (ch === 'whisper' && !to) { toast('Kime fısıldayacağını yaz.', 'warn'); return; }
  net.send({ t: 'chat', ch, to, text });
  inp.value = '';
}
function whisperTo(name) {
  $('chatChannel').value = 'whisper'; $('whisperTo').hidden = false; $('whisperTo').value = name;
  $('chat').classList.add('open'); $('chatInput').focus();
}

// ───────────────────────── oyuncu menüsü ─────────────────────────
function hideContextMenu() { $('ctxMenu').hidden = true; }
function showContextMenu(m) {
  const box = $('ctxMenu'); box.replaceChildren();
  box.append(el('div', 'ctx-name', m.name + (m.gen > 1 ? ` ${roman(m.gen)}` : '')));
  box.append(el('div', 'ctx-sub', `${STATUS_NAMES[m.status]} · ${m.clan || 'Efendisiz'} · ${m.rep}`));
  if (m.self) { box.append(btn('Eşyalarım', () => { hideContextMenu(); openPanel('inventory'); })); }
  else {
    const rel = { none: '', friend: 'Dostun', ally: 'Müttefikin', enemy: 'Düşmanın' }[m.mine];
    box.append(el('div', 'ctx-feel', [rel, m.feeling].filter(Boolean).join(' · ')));
    const act = (label, a, cls = '', confirmText = null) => box.append(btn(label, () => {
      if (confirmText && !confirm(confirmText)) return;
      net.send({ t: 'social', a, target: m.eid }); hideContextMenu();
    }, cls));
    act('Selamla (eğil)', 'bow');
    box.append(btn('Fısılda', () => { hideContextMenu(); whisperTo(m.name); }));
    if (m.mine === 'none' || m.mine === 'enemy') act('Dostluk teklif et', 'friend');
    if (m.mine === 'friend') act('İttifak teklif et', 'ally');
    if (m.mine === 'ally') act(m.guarded ? 'Korumaya devam et' : 'Koru', 'protect');
    if (!m.inDuel) act('Düello teklif et', 'duel');
    box.append(btn('Ticaret', () => { hideContextMenu(); openTrade(m); }));
    if (m.mine === 'enemy' || m.feeling === 'Sana kin besliyor') act('Barış teklif et', 'reconcile');
    if (m.mine !== 'enemy') act('Düşman ilan et', 'enemy', 'danger', `${m.name} adlı oyuncuya düşmanlık ilan etmek istediğine emin misin?`);
    if (m.mine === 'friend' || m.mine === 'ally') act('İhanet et', 'betray', 'danger', `${m.name} sana güveniyor. İhanet geri alınamaz; köyde anlatılır ve kaderini etkiler. Emin misin?`);
  }
  box.hidden = false;
  const [x, y] = S.ctxAt;
  const r = box.getBoundingClientRect();
  box.style.left = `${Math.max(8, Math.min(window.innerWidth - r.width - 8, x + 10))}px`;
  box.style.top = `${Math.max(8, Math.min(window.innerHeight - r.height - 8, y - 20))}px`;
}

function card(text, buttons, ttl = 60000) {
  const c = el('div', 'req panel');
  c.append(el('div', 'req-text', text));
  const row = el('div', 'row');
  for (const [label, fn, cls] of buttons) row.append(btn(label, () => { fn(); c.remove(); }, cls));
  c.append(row);
  $('requests').append(c);
  setTimeout(() => c.remove(), ttl);
}
function showRequest(m) {
  card(m.text, [
    ['Kabul et', () => net.send({ t: 'social', a: 'accept', kind: m.kind, from: m.from }), 'primary'],
    ['Reddet', () => net.send({ t: 'social', a: 'decline', kind: m.kind, from: m.from })],
  ]);
}
const itemText = (x) => (x.qty > 0 ? `${x.qty} ${ITEMS[x.item]?.name}` : 'hiçbir şey');
function showTradeOffer(m) {
  card(`${m.name} sana ${itemText(m.give)} veriyor; karşılığında ${itemText(m.ask)} istiyor.`, [
    ['Kabul et', () => net.send({ t: 'trade_answer', id: m.id, accept: true }), 'primary'],
    ['Reddet', () => net.send({ t: 'trade_answer', id: m.id, accept: false })],
  ]);
}

// ───────────────────────── yan paneller ─────────────────────────
function openSide(title, build, key) {
  S.panel = key;
  const c = $('sideContent'); c.replaceChildren(el('h3', '', title));
  build(c);
  $('sidePanel').hidden = false;
}
function itemSelect() { const s = el('select'); for (const [k, v] of Object.entries(ITEMS)) { const o = el('option', '', v.name); o.value = k; s.append(o); } return s; }
function openTrade(m) {
  openSide(`Ticaret — ${m.name}`, (c) => {
    const gi = itemSelect(), gq = el('input'), ai = itemSelect(), aq = el('input');
    for (const q of [gq, aq]) { q.type = 'number'; q.min = 0; q.max = 999; q.value = 0; }
    gq.value = 1;
    c.append(el('label', '', 'Vereceğin'), gi, gq, el('label', '', 'İstediğin'), ai, aq);
    c.append(el('p', 'hint', 'Hediye vermek için "istediğin" miktarını 0 bırak. Teklif 60 saniye geçerlidir.'));
    c.append(btn('Teklif gönder', () => {
      net.send({ t: 'trade_offer', target: m.eid, give: { item: gi.value, qty: parseInt(gq.value, 10) || 0 }, ask: { item: ai.value, qty: parseInt(aq.value, 10) || 0 } });
      $('sidePanel').hidden = true;
    }, 'primary'));
  }, 'trade');
}
async function openPanel(kind) {
  if (kind === 'inventory') return openSide('Eşyalar', (c) => {
    const inv = S.me?.inventory || {};
    const list = el('div', 'items');
    for (const [k, v] of Object.entries(ITEMS)) if (inv[k]) { const r = el('div', 'item'); r.append(el('b', '', `${v.name} ×${inv[k]}`), el('span', '', v.desc)); list.append(r); }
    if (!list.children.length) list.append(el('p', 'hint', 'Hiçbir şeyin yok.'));
    c.append(list, el('p', 'hint', 'Eşyalar ticaret yapılabilir. Bazı kişiler bazı eşyalara değer verir.'));
  }, 'inventory');
  if (kind === 'roster') {
    const st = (await api('/api/status')).data;
    return openSide(`Dünyadakiler (${S.roster.length})`, (c) => {
      const list = el('div', 'roster');
      for (const r of S.roster) {
        const row = el('div', 'roster-row');
        row.append(el('b', '', r.name), el('span', '', `${STATUS_NAMES[r.status]}${r.clan ? ' · ' + r.clan : ''}${r.away ? ' · bağlantı bekleniyor' : ''}`));
        if (r.eid !== S.me.eid) row.append(btn('Fısılda', () => whisperTo(r.name), 'small'));
        list.append(row);
      }
      c.append(list, el('h4', '', 'Klanlar'));
      for (const [k, v] of Object.entries(st.clans || {})) {
        const row = el('div', 'clan-row'); row.append(el('b', '', CLANS[k]?.name || k), el('span', '', `${v.online} çevrim içi · nüfuz ${v.influence}`), el('p', 'hint', CLANS[k]?.desc || ''));
        list.append(row); c.append(row);
      }
    }, 'roster');
  }
  if (kind === 'legends') return openLegends($('sideContent'), true);
  if (kind === 'help') return openSide('Nasıl oynanır', (c) => {
    for (const [h, p] of HELP) { c.append(el('h4', '', h), el('p', '', p)); }
  }, 'help');
}
const HELP = [
  ['Hareket', 'Masaüstü: WASD / ok tuşları ya da yere tıkla. Mobil: ekranda parmağını sürükle (sanal çubuk) ya da gitmek istediğin yere dokun.'],
  ['Konuşmak', 'Bir kişiye tıkla/dokun ya da yakınındayken E tuşuna bas. Seçenekleri 1–6 tuşlarıyla seçebilirsin. Altın ◆ işareti hikâyede kimi araman gerektiğini gösterir; mini haritada da görünür.'],
  ['Diğer oyuncular', 'Bir oyuncuya tıkla: selamla, fısılda, dostluk ve ittifak kur, koru, düello yap, ticaret yap, barış teklif et, düşman ilan et—ya da ihanet et. Her şey kalıcıdır ve köyde anlatılır.'],
  ['Sohbet', 'Enter ile yaz. /f isim mesaj → özel mesaj · /k mesaj → klan · /y mesaj → yerel (yakındakiler duyar).'],
  ['Kader', 'İçinde altı değer taşırsın. Onları hiçbir zaman sayı olarak göremezsin; insanların sana nasıl davrandığına bak. Sekiz kaderin yedisi ölümle biter. Öldüğünde yeni bir hayata başlarsın; eski hayatının mezarı ve hikâyesi dünyada kalır.'],
  ['Antrenman', 'Dojonun avlusundaki saman kukla bedenini güçlendirir. Her yaş döneminde sınırlı sayıda çalışabilirsin.'],
];

async function openLegends(container, side) {
  const r = await api('/api/legends');
  const build = (c) => {
    const g = r.data.graves || [];
    c.append(el('h4', '', `Mezarlık (${g.length})`));
    if (!g.length) c.append(el('p', 'hint', 'Henüz kimse toprağa verilmedi.'));
    for (const x of g.slice().reverse()) { const row = el('div', 'tale grave'); row.append(el('b', '', `${x.name} (${x.generation}. hayat) — “${x.title}”`), el('span', '', `${x.epitaph} · ${x.game_date}`)); c.append(row); }
    c.append(el('h4', '', 'Kronik'));
    for (const t of r.data.chronicle || []) c.append(el('div', `tale ${t.kind}`, t.text));
  };
  if (side) openSide('Köyün hikâyeleri', build, 'legends');
  else { container.replaceChildren(el('h3', '', 'Köyün hikâyeleri')); build(container); }
}

// ───────────────────────── düello ─────────────────────────
function onDuel(m) {
  const box = $('duel');
  if (m.t === 'duel_start') {
    S.duel = { a: m.a, b: m.b };
    box.hidden = false; $('duelLog').replaceChildren();
    $('duelA').textContent = m.a.name; $('duelB').textContent = m.b.name;
    hideDialog(); hideContextMenu(); S.moveTarget = null;
  } else if (m.t === 'duel_round') {
    setHp(m.hp); $('duelRound').textContent = `${m.round}. tur`; $('duelWait').textContent = 'Hamleni seç.';
    for (const b of document.querySelectorAll('#duelMoves button')) b.disabled = false;
    const bar = $('duelTimer'); bar.style.transition = 'none'; bar.style.width = '100%';
    requestAnimationFrame(() => { bar.style.transition = `width ${m.ms}ms linear`; bar.style.width = '0%'; });
  } else if (m.t === 'duel_ready') {
    $('duelWait').textContent = 'Rakibin hamlesini yaptı.';
  } else if (m.t === 'duel_result') {
    setHp(m.hp); $('duelLog').prepend(el('div', '', `${m.round}. tur: ${m.text}`));
    for (const b of document.querySelectorAll('#duelMoves button')) b.disabled = true;
  } else if (m.t === 'duel_end') {
    $('duelWait').textContent = m.text;
    for (const b of document.querySelectorAll('#duelMoves button')) b.disabled = true;
    S.duel = null;
    setTimeout(() => { if (!S.duel) box.hidden = true; }, 3500);
  }
}
function setHp(hp) {
  if (!S.duel) return;
  $('duelHpA').style.width = `${Math.max(0, hp[S.duel.a.eid])}%`;
  $('duelHpB').style.width = `${Math.max(0, hp[S.duel.b.eid])}%`;
}

// ───────────────────────── olay bağlama ─────────────────────────
function bind() {
  $('authForm').addEventListener('submit', (e) => { e.preventDefault(); doAuth(); });
  $('tabLogin').addEventListener('click', () => setAuthMode('login'));
  $('tabRegister').addEventListener('click', () => setAuthMode('register'));
  $('createBtn').addEventListener('click', createCharacter);
  $('charName').addEventListener('keydown', (e) => { if (e.key === 'Enter') createCharacter(); });
  $('playBtn').addEventListener('click', enterGame);
  $('logoutBtn').addEventListener('click', async () => { await api('/api/logout', { method: 'POST' }); S.token = null; store.del(); loadAccount(); });
  $('legendsBtn').addEventListener('click', () => { $('modal').hidden = false; openLegends($('modalContent'), false); });
  $('modalClose').addEventListener('click', () => { $('modal').hidden = true; });
  $('endingBtn').addEventListener('click', endingContinue);
  $('ccBtn').addEventListener('click', () => { $('chapterCard').hidden = true; flushQueue(); });
  $('dlgClose').addEventListener('click', () => { if (S.replyEnding) return; hideDialog(); net?.send({ t: 'dlg_close' }); flushQueue(); });
  $('sideClose').addEventListener('click', () => { $('sidePanel').hidden = true; });
  for (const b of document.querySelectorAll('[data-panel]')) b.addEventListener('click', () => openPanel(b.dataset.panel));
  $('chatForm').addEventListener('submit', sendChat);
  $('chatChannel').addEventListener('change', () => { $('whisperTo').hidden = $('chatChannel').value !== 'whisper'; });
  $('chatToggle').addEventListener('click', () => $('chat').classList.toggle('open'));
  for (const b of document.querySelectorAll('#chatTabs button')) b.addEventListener('click', () => {
    S.chatFilter = b.dataset.f; $('chatLog').dataset.filter = b.dataset.f;
    for (const x of document.querySelectorAll('#chatTabs button')) x.classList.toggle('on', x === b);
  });
  $('interactBtn').addEventListener('click', interactNearest);
  for (const b of document.querySelectorAll('#duelMoves button')) b.addEventListener('click', () => {
    net.send({ t: 'duel_move', move: b.dataset.move });
    for (const x of document.querySelectorAll('#duelMoves button')) x.disabled = true;
    $('duelWait').textContent = `${b.textContent} seçtin. Rakip bekleniyor…`;
  });
  $('duelYield').addEventListener('click', () => net.send({ t: 'duel_yield' }));
  window.addEventListener('keydown', (e) => {
    if (!S.inGame || !$('game').classList.contains('active')) return;
    if (e.key === 'Escape') { hideContextMenu(); $('sidePanel').hidden = true; if (isTyping(e)) e.target.blur(); return; }
    if (isTyping(e)) return;
    if (e.key === 'Enter') { e.preventDefault(); if (!$('chapterCard').hidden) { $('ccBtn').click(); return; } $('chat').classList.add('open'); $('chatInput').focus(); return; }
    if (!$('dialog').hidden) {
      const n = parseInt(e.key, 10);
      const bs = [...$('dlgChoices').children];
      if (n >= 1 && n <= bs.length) { bs[n - 1].click(); return; }
      if (e.key === ' ' && bs.length === 1) { e.preventDefault(); bs[0].click(); return; }
    }
    if (e.key.toLowerCase() === 'e') interactNearest();
  });
}

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
bind();
spawnPetals();
loadAccount();
