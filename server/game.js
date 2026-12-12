// Sunucu otoriteli canlı dünya. İstemci yalnızca NİYET gönderir (yön, konuş, seç); sonucu her zaman sunucu hesaplar.
import { WebSocket } from 'ws';
import { buildWorld, moveWithCollision, GRAVE_SLOTS, SPAWN } from '../shared/map.js';
import { TICK_HZ, SNAP_HZ, SPEED, VIEW_RADIUS, INTERACT_RANGE, CHAT_RANGE, SEASONS, gameTime, repTitle, CHAPTERS } from '../shared/constants.js';
import { hashToken, nameKey, TokenBucket } from './auth.js';
import { createNpcs, tickNpc, dirIndex } from './npcs.js';
import { openDialog, choose, publicNode, objectiveFor, chapterCard } from './story/engine.js';
import { ENDINGS, SURVIVAL_QUOTE } from './story/endings.js';
import { socialMethods } from './social.js';

const GRACE_MS = 15_000;
const r2 = (v) => Math.round(v * 100) / 100;
const CTRL_RE = /[\u0000-\u001f\u007f​-‏‪-‮]/g;

export class Game {
  constructor({ db, config }) {
    this.db = db; this.cfg = config;
    this.map = buildWorld();
    let epoch = db.getWorld('epoch');
    if (!epoch) { epoch = Date.now(); db.setWorld('epoch', epoch); }
    this.epoch = epoch;
    this.players = new Map();               // karakter id → oyuncu
    this.npcs = createNpcs();
    this.npcByEid = new Map(this.npcs.map(n => [n.eid, n]));
    this.graves = db.listGraves();
    this.duels = new Set();
    this.trades = new Map();
    this.requests = new Map();              // `${tür}:${kimden}:${kime}` → bitiş zamanı
    this.clanInfluence = db.getWorld('clanInfluence', { Kageyama: 0, Kurogane: 0, Asagiri: 0 });
    this.world = { kawamura: db.getWorld('kawamura', null) };
    this.nextId = 1;
    this.timers = [];
  }

  // ───────────── yaşam döngüsü ─────────────
  start() {
    this.timers.push(setInterval(() => this.tick(), 1000 / TICK_HZ));
    this.timers.push(setInterval(() => this.snapshot(), 1000 / SNAP_HZ));
    this.timers.push(setInterval(() => this.saveAll(false), 10_000));
    this.timers.push(setInterval(() => this.heartbeat(), 15_000));
    this.timers.push(setInterval(() => this.db.purgeSessions(), 3600_000));
  }
  stop() { this.timers.forEach(clearInterval); this.saveAll(true); }

  time() { return gameTime(Date.now(), this.epoch, this.cfg.msPerGameHour); }
  gameDate() { const t = this.time(); return `${t.year}, ${SEASONS[t.season]}`; }

  // ───────────── bağlantı ─────────────
  handleSocket(ws) {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    const timer = setTimeout(() => ws.close(4000, 'auth timeout'), 10_000);
    ws.once('message', (raw) => {
      clearTimeout(timer);
      let m; try { m = JSON.parse(String(raw)); } catch { return ws.close(4002, 'bad auth'); }
      if (m?.t !== 'auth' || typeof m.token !== 'string' || m.token.length > 200) return ws.close(4002, 'bad auth');
      const sess = this.db.getSession(hashToken(m.token));
      if (!sess) { this.sendWs(ws, { t: 'error', code: 'auth', text: 'Oturum geçersiz. Yeniden giriş yap.' }); return ws.close(4003, 'auth'); }
      const c = this.db.livingCharacter(sess.account_id);
      if (!c) { this.sendWs(ws, { t: 'error', code: 'no_character', text: 'Yaşayan bir karakterin yok.' }); return ws.close(4004, 'no character'); }
      this.attach(ws, c);
    });
  }

  attach(ws, c) {
    let p = this.players.get(c.id);
    if (p) {
      if (p.ws && p.ws !== ws && p.ws.readyState === WebSocket.OPEN) {
        this.sendWs(p.ws, { t: 'error', code: 'replaced', text: 'Bu karaktere başka bir cihazdan bağlanıldı.' });
        p.ws.close(4001, 'replaced');
      }
      p.ws = ws; p.disconnectedAt = null; p.known.clear();
      this.invalidateMeta(p);
    } else {
      if (this.players.size >= this.cfg.maxPlayers) { this.sendWs(ws, { t: 'error', code: 'full', text: 'Dünya şu an dolu.' }); return ws.close(4005, 'full'); }
      p = {
        id: c.id, eid: `p${c.id}`, c, ws, x: c.x, y: c.y, dir: 2, moving: false,
        input: { dx: 0, dy: 0, at: 0 }, seq: 0, known: new Set(),
        bucket: new TokenBucket(80, 45), chatBucket: new TokenBucket(6, 1), violations: 0,
        dialog: null, duel: null, emote: null, emoteUntil: 0, guarding: null, guardUntil: 0,
        cooldowns: new Map(), disconnectedAt: null, dead: false, posDirty: false,
      };
      this.players.set(c.id, p);
      this.broadcast({ t: 'notice', kind: 'world', text: `${c.name} dünyaya adım attı.` }, p);
    }
    ws.on('message', (d) => this.onRaw(p, ws, d));
    ws.on('close', () => this.onClose(p, ws));
    this.sendWelcome(p);
    this.broadcastRoster();
  }

  sendWelcome(p) {
    const c = p.c;
    this.send(p, {
      t: 'welcome', serverNow: Date.now(), epoch: this.epoch, msPerHour: this.cfg.msPerGameHour,
      you: this.selfInfo(p), graves: this.graves, kawamura: this.world.kawamura, clanInfluence: this.clanInfluence,
    });
    if ((c.flags.cardShown || 0) < c.chapter) {
      c.flags.cardShown = c.chapter;
      this.send(p, { t: 'chapter', card: chapterCard(c.chapter), first: c.chapter === 1 });
      this.db.saveCharacter(this.syncPos(p));
    }
    this.send(p, { t: 'objective', objective: objectiveFor(c) });
    if (p.dialog) this.send(p, { t: 'dlg', node: publicNode(p.dialog) });
  }

  selfInfo(p) {
    const c = p.c;
    return { eid: p.eid, id: c.id, name: c.name, status: c.status, clan: c.clan, chapter: c.chapter, chapterTitle: CHAPTERS[c.chapter]?.title,
      ages: CHAPTERS[c.chapter]?.ages, generation: c.generation, x: r2(p.x), y: r2(p.y), inventory: c.inventory, rep: repTitle(c.reputation), alive: c.alive };
  }

  onClose(p, ws) {
    if (p.ws !== ws) return; // eski (yer değiştirilmiş) soket
    p.ws = null; p.disconnectedAt = Date.now();
    p.input = { dx: 0, dy: 0, at: 0 };
    if (p.duel) this.endDuel(p.duel, p.duel.a === p ? p.duel.b : p.duel.a, `${p.c.name} bağlantısı koptuğu için düellodan çekildi.`);
    this.invalidateMeta(p);
  }

  removePlayer(p) {
    this.players.delete(p.id);
    if (!p.dead) this.db.saveCharacter(this.syncPos(p));
    for (const [id, tr] of this.trades) if (tr.from === p.id || tr.to === p.id) this.trades.delete(id);
    this.broadcastRoster();
    if (!p.dead) this.broadcast({ t: 'notice', kind: 'world', text: `${p.c.name} dünyadan ayrıldı.` });
  }

  heartbeat() {
    for (const p of this.players.values()) {
      const ws = p.ws; if (!ws) continue;
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false; try { ws.ping(); } catch { /* yok say */ }
    }
  }

  // ───────────── mesajlaşma ─────────────
  sendWs(ws, msg) { if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); }
  send(p, msg) { this.sendWs(p.ws, msg); }
  broadcast(msg, except = null) { const s = JSON.stringify(msg); for (const p of this.players.values()) if (p !== except && p.ws?.readyState === WebSocket.OPEN) p.ws.send(s); }
  notice(p, text, kind = 'info') { this.send(p, { t: 'notice', kind, text }); }
  broadcastRoster() {
    const list = [...this.players.values()].filter(p => !p.dead).map(p => ({ eid: p.eid, name: p.c.name, status: p.c.status, clan: p.c.clan, away: !p.ws }));
    this.broadcast({ t: 'roster', list });
  }
  invalidateMeta(p) { for (const q of this.players.values()) q.known.delete(p.eid); this.broadcastRoster(); }

  onRaw(p, ws, data) {
    if (p.ws !== ws || p.dead) return;
    if (!p.bucket.take()) { if (++p.violations > 300) ws.close(4008, 'flood'); return; }
    let m; try { m = JSON.parse(String(data)); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    const h = this.handlers[m.t];
    if (!h) return;
    try { h.call(this, p, m); } catch (e) { console.error('handler hata', m.t, e); }
  }

  playerByEid(eid) {
    if (typeof eid !== 'string' || !eid.startsWith('p')) return null;
    const p = this.players.get(Number(eid.slice(1)));
    return p && !p.dead ? p : null;
  }
  dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  syncPos(p) { p.c.x = r2(p.x); p.c.y = r2(p.y); return p.c; }

  handlers = {
    in(p, m) {
      let dx = Number(m.dx), dy = Number(m.dy);
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }   // hız hilesine karşı: vektör en fazla birim uzunlukta
      p.input = { dx, dy, at: Date.now() };
      p.seq = Number.isInteger(m.s) ? m.s : p.seq;
    },
    ping(p, m) { this.send(p, { t: 'pong', c: m.c, st: Date.now() }); },
    chat(p, m) { this.chat(p, m); },
    interact(p, m) { this.interact(p, m); },
    choose(p, m) { this.chooseDialog(p, m); },
    dlg_close(p) { p.dialog = null; },
    social(p, m) { this.social(p, m); },
    inspect(p, m) { this.inspect(p, m); },
    duel_move(p, m) { this.duelMove(p, m); },
    duel_yield(p) { if (p.duel) this.endDuel(p.duel, p.duel.a === p ? p.duel.b : p.duel.a, `${p.c.name} teslim oldu.`); },
    trade_offer(p, m) { this.tradeOffer(p, m); },
    trade_answer(p, m) { this.tradeAnswer(p, m); },
  };

  chat(p, m) {
    if (typeof m.text !== 'string') return;
    const text = m.text.replace(CTRL_RE, '').trim().slice(0, 200);
    if (!text) return;
    if (!p.chatBucket.take()) return this.notice(p, 'Çok hızlı yazıyorsun. Biraz yavaşla.');
    const base = { t: 'chat', from: p.c.name, eid: p.eid, text, ts: Date.now() };
    if (m.ch === 'whisper') {
      const key = nameKey(String(m.to || '').slice(0, 20));
      const q = [...this.players.values()].find(x => !x.dead && nameKey(x.c.name) === key);
      if (!q) return this.notice(p, 'Bu isimde çevrim içi biri yok.');
      const msg = { ...base, ch: 'whisper', to: q.c.name };
      this.send(q, msg); if (q !== p) this.send(p, msg);
    } else if (m.ch === 'clan') {
      if (!p.c.clan) return this.notice(p, 'Bir klanın yok. Roninler klan sohbetine katılamaz.');
      const msg = { ...base, ch: 'clan', clan: p.c.clan };
      for (const q of this.players.values()) if (!q.dead && q.c.clan === p.c.clan) this.send(q, msg);
    } else {
      const msg = { ...base, ch: 'local' };
      for (const q of this.players.values()) if (!q.dead && this.dist(p, q) <= CHAT_RANGE) this.send(q, msg);
    }
  }

  // ───────────── hikâye ─────────────
  storyCtx(p) {
    const c = p.c;
    const mine = this.db.relationsOf(c.id), toMe = this.db.relationsTo(c.id);
    const nameOf = (id) => this.players.get(id)?.c.name || this.db.characterById(id)?.name;
    const friends = mine.filter(r => r.status === 'friend' || r.status === 'ally').map(r => nameOf(r.b)).filter(Boolean).slice(0, 4);
    const helpersReal = toMe.filter(r => (r.status === 'friend' || r.status === 'ally') && r.trust >= 3).length;
    const sworn = toMe.filter(r => r.hostility >= 6 || r.status === 'enemy');
    return {
      world: this.world, events: [], friends, helpersReal,
      enemies: sworn.map(r => nameOf(r.a)).filter(Boolean).slice(0, 4), swornEnemies: sworn.length,
      tales: this.db.listTales(5), trainingCooldownMs: this.cfg.trainingCooldownMs,
    };
  }

  interact(p, m) {
    if (p.duel) return this.notice(p, 'Düellodayken konuşamazsın.');
    const n = this.npcByEid.get(m.id);
    if (!n) return;
    if (this.dist(p, n) > INTERACT_RANGE) return this.notice(p, `${n.name} çok uzakta.`);
    const d = openDialog(p.c, n.key, this.storyCtx(p));
    if (!d) return;
    p.dialog = d;
    n.talkUntil = Date.now() + 8000; n.dir = dirIndex(p.x - n.x, p.y - n.y);
    this.send(p, { t: 'dlg', node: publicNode(d) });
  }

  chooseDialog(p, m) {
    if (!p.dialog || typeof m.id !== 'string') return;
    const c = p.c, ctx = this.storyCtx(p);
    const prev = { status: c.status, clan: c.clan, chapter: c.chapter, rep: repTitle(c.reputation) };
    const r = choose(c, p.dialog, m.id, ctx);
    if (r.error) return this.notice(p, r.error);
    if (r.close && !r.reply) { p.dialog = null; return this.send(p, { t: 'dlg_end' }); }
    p.dialog = r.node || null;
    this.processEvents(p, ctx.events);
    this.db.saveCharacter(this.syncPos(p));
    this.send(p, { t: 'dlg_reply', reply: r.reply, next: r.node ? publicNode(r.node) : null, ending: !!r.ending });
    if (r.ending) return this.applyEnding(p, r.ending);
    if (r.chapter) { c.flags.cardShown = c.chapter; this.send(p, { t: 'chapter', card: r.chapter }); }
    this.send(p, { t: 'objective', objective: objectiveFor(c) });
    if (prev.status !== c.status || prev.clan !== c.clan || prev.chapter !== c.chapter || prev.rep !== repTitle(c.reputation)) this.invalidateMeta(p);
    this.send(p, { t: 'you', you: this.selfInfo(p) });
  }

  processEvents(p, events) {
    const date = this.gameDate();
    for (const e of events) {
      if (e.type === 'chronicle') this.db.addChronicle(date, e.kind, e.text.replaceAll('{date}', date), p.c.id);
      else if (e.type === 'village') {
        this.world.kawamura = { state: e.state, by: p.c.name, byId: p.c.id, until: Date.now() + this.cfg.villageRebuildMs };
        this.db.setWorld('kawamura', this.world.kawamura);
        this.broadcast({ t: 'world', kawamura: this.world.kawamura });
        if (e.state === 'burned') this.broadcast({ t: 'notice', kind: 'world', text: 'Güneyden kara bir duman yükseliyor: Kawamura yanıyor.' });
      }
    }
  }

  applyEnding(p, id) {
    const E = ENDINGS[id], c = p.c, date = this.gameDate();
    c.ending = id;
    const endings = this.db.addAccountEnding(c.accountId, id);
    const payload = { t: 'ending', id, title: E.title, status: E.status, text: E.text, line: E.line, survived: E.survived, endings, name: c.name };
    if (E.survived) {
      c.status = 'ronin'; c.clan = null; c.chapter = 8; c.step = 'epilogue';
      this.db.saveCharacter(this.syncPos(p)); this.db.setCharacterEnding(c.id, id);
      this.db.addChronicle(date, 'ending', `${date}: ${c.name}, Kageyama kalesi yanarken kılıcını kınına koydu ve kendi yolunu seçti. Hâlâ yaşadığı, efendisiz bir ronin olarak dolaştığı söylenir.`, c.id);
      this.send(p, { ...payload, quote: SURVIVAL_QUOTE });
      this.broadcast({ t: 'notice', kind: 'world', text: `Bir söylenti dolaşıyor: ${c.name} kaderini yendi.` });
      this.invalidateMeta(p);
      this.send(p, { t: 'objective', objective: objectiveFor(c) });
      this.send(p, { t: 'you', you: this.selfInfo(p) });
      return;
    }
    const idx = this.graves.length;
    const [gx, gy] = idx < GRAVE_SLOTS.length ? GRAVE_SLOTS[idx] : [4 + ((idx * 37) % 70) / 10, 51 + ((idx * 53) % 70) / 10];
    const grave = { name: c.name, generation: c.generation, x: gx, y: gy, ending: id, title: E.title, epitaph: E.line, game_date: date };
    this.db.tx(() => {
      this.db.saveCharacter(this.syncPos(p));
      this.db.killCharacter(c.id, id, E.line);
      grave.id = this.db.addGrave({ characterId: c.id, ...grave, gameDate: date });
      this.db.addChronicle(date, 'ending', `${date}: ${c.name} (${c.generation}. hayat) hayatını kaybetti. Köyde ona “${E.title}” diyorlar. ${E.line}`, c.id);
    });
    c.alive = false; p.dead = true;
    this.graves.push(grave);
    this.broadcast({ t: 'grave', grave });
    this.broadcast({ t: 'notice', kind: 'world', text: `${c.name} hayatını kaybetti — “${E.title}”. Mezarlıkta yeni bir taş var.` }, p);
    this.send(p, payload);
    this.players.delete(p.id);
    this.broadcastRoster();
    setTimeout(() => p.ws?.close(4100, 'ended'), 800);
  }

  // ───────────── simülasyon ─────────────
  tick() {
    const now = Date.now(), dt = 1 / TICK_HZ;
    const t = this.time();
    for (const p of this.players.values()) {
      if (p.disconnectedAt && now - p.disconnectedAt > GRACE_MS) { this.removePlayer(p); continue; }
      if (p.duel || p.dead) { p.moving = false; continue; }
      let { dx, dy, at } = p.input;
      if (now - at > 600) dx = dy = 0;      // paket kaybında sonsuza dek yürümesin
      if (dx || dy) {
        const [nx, ny] = moveWithCollision(this.map, p.x, p.y, dx * SPEED * dt, dy * SPEED * dt);
        p.moving = nx !== p.x || ny !== p.y;
        if (p.moving) { p.dir = dirIndex(dx, dy); p.x = nx; p.y = ny; p.posDirty = true; }
      } else p.moving = false;
    }
    for (const n of this.npcs) tickNpc(n, this.map, dt, t.hour, now);
    for (const d of this.duels) {
      if (d.pauseUntil && now >= d.pauseUntil) { d.pauseUntil = 0; this.nextRound(d); }
      else if (!d.pauseUntil && now >= d.deadline) this.resolveRound(d);
    }
    for (const [k, exp] of this.requests) if (now > exp) this.requests.delete(k);
    for (const [k, tr] of this.trades) if (now > tr.expires) this.trades.delete(k);
    const kw = this.world.kawamura;
    if (kw && now > kw.until) { this.world.kawamura = null; this.db.setWorld('kawamura', null); this.broadcast({ t: 'world', kawamura: null }); }
  }

  entityAction(e, now) {
    if (e.emoteUntil > now) return e.emote;
    if (e.duel) return 'duel';
    if (e.ws === null && e.c) return 'away';
    return 0;
  }

  snapshot() {
    const now = Date.now(), R2 = VIEW_RADIUS * VIEW_RADIUS;
    const ents = [...this.players.values()].filter(p => !p.dead);
    const all = ents.concat(this.npcs);
    for (const p of ents) {
      if (!p.ws || p.ws.readyState !== WebSocket.OPEN) continue;
      const e = [], m = [], seen = new Set();
      for (const o of all) {
        const dx = o.x - p.x, dy = o.y - p.y;
        if (dx * dx + dy * dy > R2) continue;
        seen.add(o.eid);
        e.push([o.eid, r2(o.x), r2(o.y), o.dir, o.moving ? 1 : 0, this.entityAction(o, now)]);
        if (!p.known.has(o.eid)) m.push(this.metaOf(o));
      }
      const g = [];
      for (const id of p.known) if (!seen.has(id)) g.push(id);
      p.known = seen;
      const msg = { t: 's', ack: p.seq, e };
      if (m.length) msg.m = m;
      if (g.length) msg.g = g;
      p.ws.send(JSON.stringify(msg));
    }
  }

  metaOf(o) {
    if (o.c) return { eid: o.eid, kind: 'player', name: o.c.name, status: o.c.status, clan: o.c.clan, rep: repTitle(o.c.reputation), gen: o.c.generation };
    return { eid: o.eid, kind: o.object ? 'object' : 'npc', key: o.key, name: o.name, title: o.title, color: o.color };
  }

  saveAll(full) {
    for (const p of this.players.values()) {
      if (p.dead) continue;
      if (full) this.db.saveCharacter(this.syncPos(p));
      else if (p.posDirty) { p.posDirty = false; this.db.savePosition(p.id, r2(p.x), r2(p.y)); }
    }
  }

  stats() {
    const clans = {};
    for (const k of Object.keys(this.clanInfluence)) clans[k] = { influence: this.clanInfluence[k], online: 0 };
    let online = 0;
    for (const p of this.players.values()) { if (p.dead) continue; online++; if (p.c.clan && clans[p.c.clan]) clans[p.c.clan].online++; }
    return { online, clans, kawamura: this.world.kawamura, time: this.time(), graves: this.graves.length };
  }
}

Object.assign(Game.prototype, socialMethods);
export { SPAWN };
