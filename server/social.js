// Oyuncular arası etkileşim: selam, dostluk, ittifak, koruma, ihanet, düşmanlık, barış, düello, ticaret.
// Her işlem sunucuda mesafe, durum ve envanter açısından doğrulanır.
import { SOCIAL_RANGE, ITEMS, repTitle } from '../shared/constants.js';

const REQ_TTL = 60_000;
const DUEL_ROUND_MS = 7000;
const BEATS = { guard: 'strike', strike: 'feint', feint: 'guard' };   // anahtar, değeri yener
const MOVE_NAMES = { strike: 'Saldırı', guard: 'Savunma', feint: 'Aldatma' };
const REQ_TEXT = {
  friend: (n) => `${n} seninle dostluk kurmak istiyor.`,
  ally: (n) => `${n} seninle ittifak kurmak istiyor. Müttefikler birbirini korur—ve birbirine ihanet edebilir.`,
  duel: (n) => `${n} seni düelloya davet ediyor.`,
  reconcile: (n) => `${n} aranızdaki düşmanlığı sona erdirmek istiyor.`,
};

function feeling(r) {
  if (r.status === 'enemy' || r.hostility >= 6) return 'Sana kin besliyor';
  if (r.status === 'ally') return 'Müttefikin';
  if (r.trust >= 3) return 'Sana güveniyor';
  if (r.affinity >= 3) return 'Sana sıcak bakıyor';
  if (r.hostility >= 2) return 'Sana mesafeli';
  return 'Seni pek tanımıyor';
}

export const socialMethods = {
  rel(a, b) { return this.db.getRelation(a.id, b.id); },
  saveRel(r) { this.db.saveRelation(r); },

  social(p, m) {
    const a = String(m.a || '');
    if (a === 'accept' || a === 'decline') return this.answerRequest(p, m, a === 'accept');
    const q = this.playerByEid(m.target);
    if (!q || q === p) return;
    if (this.dist(p, q) > SOCIAL_RANGE) return this.notice(p, `${q.c.name} çok uzakta.`);
    const now = Date.now();
    const rp = this.rel(p, q), rq = this.rel(q, p);
    switch (a) {
      case 'bow': {
        const k = `bow:${q.id}`;
        if ((p.cooldowns.get(k) || 0) > now) return this.notice(p, 'Az önce eğildin.');
        p.cooldowns.set(k, now + 30_000);
        rp.affinity += 1; rq.affinity += 1; this.saveRel(rp); this.saveRel(rq);
        p.emote = 'bow'; p.emoteUntil = now + 1200;
        this.notice(q, `${p.c.name} sana saygıyla eğildi.`);
        return this.notice(p, `${q.c.name} önünde eğildin.`);
      }
      case 'friend':
        if (rp.status === 'friend' || rp.status === 'ally') return this.notice(p, 'Zaten dostsunuz.');
        return this.makeRequest(p, q, 'friend');
      case 'ally':
        if (rp.status !== 'friend') return this.notice(p, 'İttifak için önce dost olmalısınız.');
        return this.makeRequest(p, q, 'ally');
      case 'reconcile':
        if (rp.status !== 'enemy' && rq.status !== 'enemy' && rq.hostility < 3) return this.notice(p, 'Aranızda bitirilecek bir düşmanlık yok.');
        return this.makeRequest(p, q, 'reconcile');
      case 'duel':
        if (p.duel || q.duel) return this.notice(p, 'Biriniz zaten düelloda.');
        if (this.dist(p, q) > 5) return this.notice(p, 'Düello için daha yakın olmalısın.');
        return this.makeRequest(p, q, 'duel');
      case 'protect':
        if (rp.status !== 'ally') return this.notice(p, 'Yalnızca müttefiklerini koruyabilirsin.');
        p.guarding = q.id; p.guardUntil = now + 5 * 60_000;
        this.notice(q, `${p.c.name} seni koruma altına aldı. Yakınındayken düellolarda aldığın darbeler hafifler.`);
        return this.notice(p, `${q.c.name} için nöbet tutuyorsun (5 dk).`);
      case 'enemy':
        rp.status = 'enemy'; rp.hostility += 4; rp.trust = Math.min(rp.trust, 0); this.saveRel(rp);
        this.notice(q, `${p.c.name} sana düşmanlık ilan etti.`, 'warn');
        return this.notice(p, `${q.c.name} artık düşmanın.`);
      case 'betray': {
        if (rp.status !== 'friend' && rp.status !== 'ally') return this.notice(p, 'İhanet etmek için önce güvenini kazanmış olmalısın.');
        const wasAlly = rp.status === 'ally';
        rp.status = 'none'; rp.trust -= 5; this.saveRel(rp);
        rq.status = 'enemy'; rq.hostility += wasAlly ? 8 : 6; rq.trust -= 8; this.saveRel(rq);
        const c = p.c;
        c.flags.betrayedPlayer = (c.flags.betrayedPlayer || 0) + 1;
        c.traits.honor = (c.traits.honor || 0) - 3; c.traits.ambition = (c.traits.ambition || 0) + 1;
        c.reputation -= 5;
        if (q.guarding === p.id) q.guarding = null;
        if (p.guarding === q.id) p.guarding = null;
        this.db.saveCharacter(this.syncPos(p));
        const date = this.gameDate();
        this.db.addChronicle(date, 'betrayal', `${date}: ${c.name}, ${wasAlly ? 'müttefiki' : 'dostu'} ${q.c.name} adlı savaşçıya ihanet etti.`, c.id, q.id);
        this.notice(q, `${c.name} sana ihanet etti. Bu yara kolay kapanmayacak.`, 'warn');
        this.notice(p, `${q.c.name} adlı dostuna ihanet ettin. Bazı şeyler geri alınamaz.`, 'warn');
        this.broadcast({ t: 'notice', kind: 'world', text: `Köyde fısıltılar dolaşıyor: ${c.name} bir dostuna ihanet etti.` }, p);
        this.invalidateMeta(p);
        return;
      }
      default:
    }
  },

  makeRequest(p, q, kind) {
    const key = `${kind}:${p.id}:${q.id}`;
    if (this.requests.has(key)) return this.notice(p, 'Teklifin zaten bekliyor.');
    // karşı taraf da aynı teklifi yapmışsa doğrudan kabul et
    const rev = `${kind}:${q.id}:${p.id}`;
    if (this.requests.has(rev) && kind !== 'duel') { this.requests.delete(rev); return this.completeRequest(kind, q, p); }
    this.requests.set(key, Date.now() + REQ_TTL);
    this.send(q, { t: 'request', kind, from: p.eid, name: p.c.name, text: REQ_TEXT[kind](p.c.name) });
    this.notice(p, `Teklifin ${q.c.name} adlı oyuncuya iletildi.`);
  },

  answerRequest(p, m, accept) {
    const kind = String(m.kind || ''), from = this.playerByEid(m.from);
    if (!REQ_TEXT[kind] || !from) return;
    const key = `${kind}:${from.id}:${p.id}`;
    if (!this.requests.has(key)) return this.notice(p, 'Bu teklifin süresi dolmuş.');
    this.requests.delete(key);
    if (!accept) { this.notice(from, `${p.c.name} teklifini geri çevirdi.`); return; }
    if (this.dist(p, from) > SOCIAL_RANGE) return this.notice(p, `${from.c.name} çok uzaklaşmış.`);
    this.completeRequest(kind, from, p);
  },

  completeRequest(kind, a, b) {
    const ra = this.rel(a, b), rb = this.rel(b, a);
    if (kind === 'duel') {
      if (a.duel || b.duel) return this.notice(b, 'Biriniz zaten düelloda.');
      return this.startDuel(a, b);
    }
    if (kind === 'friend') { ra.status = rb.status = 'friend'; ra.trust += 2; rb.trust += 2; ra.affinity += 1; rb.affinity += 1; }
    if (kind === 'ally') {
      ra.status = rb.status = 'ally'; ra.trust += 2; rb.trust += 2;
      const date = this.gameDate();
      this.db.addChronicle(date, 'alliance', `${date}: ${a.c.name} ve ${b.c.name} birbirlerine ittifak yemini etti.`, a.id, b.id);
    }
    if (kind === 'reconcile') {
      ra.status = rb.status = 'none'; ra.hostility = rb.hostility = 0; ra.trust = Math.max(ra.trust, 0); rb.trust = Math.max(rb.trust, 0);
      const date = this.gameDate();
      this.db.addChronicle(date, 'legacy', `${date}: ${a.c.name} ve ${b.c.name}, aralarındaki düşmanlığı kılıçla değil sözle sona erdirdi.`, a.id, b.id);
    }
    this.saveRel(ra); this.saveRel(rb);
    const label = { friend: 'artık dostsunuz', ally: 'artık müttefiksiniz', reconcile: 'düşmanlığınız sona erdi' }[kind];
    this.notice(a, `${b.c.name} ile ${label}.`); this.notice(b, `${a.c.name} ile ${label}.`);
  },

  inspect(p, m) {
    const q = this.playerByEid(m.target);
    if (!q) return;
    const rp = q === p ? null : this.rel(p, q), rq = q === p ? null : this.rel(q, p);
    this.send(p, {
      t: 'inspect', eid: q.eid, name: q.c.name, status: q.c.status, clan: q.c.clan, rep: repTitle(q.c.reputation), gen: q.c.generation,
      self: q === p, mine: rp?.status || 'none', feeling: rq ? feeling(rq) : '', inDuel: !!q.duel,
      guarded: p.guarding === q.id && p.guardUntil > Date.now(),
    });
  },

  // ───────────── düello ─────────────
  startDuel(a, b) {
    const d = { id: this.nextId++, a, b, hp: { [a.id]: 100, [b.id]: 100 }, round: 0, moves: {}, deadline: 0, pauseUntil: 0 };
    a.duel = b.duel = d; a.dialog = b.dialog = null;
    a.input = b.input = { dx: 0, dy: 0, at: 0 };
    this.duels.add(d);
    const info = { t: 'duel_start', id: d.id, a: { eid: a.eid, name: a.c.name }, b: { eid: b.eid, name: b.c.name } };
    this.send(a, info); this.send(b, info);
    this.nextRound(d);
  },
  nextRound(d) {
    d.round++; d.moves = {}; d.deadline = Date.now() + DUEL_ROUND_MS;
    const msg = { t: 'duel_round', round: d.round, ms: DUEL_ROUND_MS, hp: { [d.a.eid]: d.hp[d.a.id], [d.b.eid]: d.hp[d.b.id] } };
    this.send(d.a, msg); this.send(d.b, msg);
  },
  duelMove(p, m) {
    const d = p.duel;
    if (!d || d.pauseUntil || !MOVE_NAMES[m.move] || d.moves[p.id]) return;
    d.moves[p.id] = m.move;
    const other = d.a === p ? d.b : d.a;
    this.send(other, { t: 'duel_ready', eid: p.eid });
    if (d.moves[d.a.id] && d.moves[d.b.id]) this.resolveRound(d);
  },
  power(p) { return 12 + Math.max(0, Math.min(15, p.c.traits.discipline || 0)) + (p.c.status !== 'child' ? 3 : 0); },
  guardFactor(target) {
    const now = Date.now();
    for (const g of this.players.values()) if (g !== target && g.guarding === target.id && g.guardUntil > now && !g.dead && this.dist(g, target) <= 4) return 0.75;
    return 1;
  },
  resolveRound(d) {
    const { a, b } = d, ma = d.moves[a.id] || 'guard', mb = d.moves[b.id] || 'guard';
    const dmg = (att, tgt, mul = 1) => Math.round((this.power(att) + Math.random() * 6) * mul * this.guardFactor(tgt));
    let text;
    if (ma === mb) {
      if (ma === 'strike') { const x = dmg(b, a, 0.5), y = dmg(a, b, 0.5); d.hp[a.id] -= x; d.hp[b.id] -= y; text = 'Kılıçlar çarpışıyor! İkiniz de yara alıyorsunuz.'; }
      else text = ma === 'guard' ? 'İkiniz de savunmada bekliyorsunuz. Rüzgâr esiyor.' : 'İki aldatma birbirini boşa çıkarıyor.';
    } else if (BEATS[ma] === mb) { const x = dmg(a, b); d.hp[b.id] -= x; text = `${a.c.name} üstün geliyor (${MOVE_NAMES[ma]} › ${MOVE_NAMES[mb]}).`; a.emote = 'strike'; a.emoteUntil = Date.now() + 600; }
    else { const x = dmg(b, a); d.hp[a.id] -= x; text = `${b.c.name} üstün geliyor (${MOVE_NAMES[mb]} › ${MOVE_NAMES[ma]}).`; b.emote = 'strike'; b.emoteUntil = Date.now() + 600; }
    const msg = { t: 'duel_result', round: d.round, moves: { [a.eid]: ma, [b.eid]: mb }, hp: { [a.eid]: Math.max(0, d.hp[a.id]), [b.eid]: Math.max(0, d.hp[b.id]) }, text };
    this.send(a, msg); this.send(b, msg);
    const ha = d.hp[a.id], hb = d.hp[b.id];
    if (ha <= 0 || hb <= 0 || d.round >= 9) {
      const winner = ha === hb ? null : ha > hb ? a : b;
      return this.endDuel(d, winner, winner ? `${winner.c.name} düelloyu kazandı.` : 'Düello berabere bitti.');
    }
    d.pauseUntil = Date.now() + 1800;
  },
  endDuel(d, winner, text) {
    if (!this.duels.has(d)) return;
    this.duels.delete(d);
    const { a, b } = d;
    a.duel = b.duel = null;
    if (winner) {
      const loser = winner === a ? b : a;
      const before = repTitle(winner.c.reputation);
      winner.c.flags.duelsWon = (winner.c.flags.duelsWon || 0) + 1;
      if ((winner.c.flags.duelsWon % 3) === 1) winner.c.reputation += 1;  // itibar artışı sınırlı: farm yapılmasın
      this.db.saveCharacter(this.syncPos(winner));
      if (winner.c.clan && loser.c.clan && winner.c.clan !== loser.c.clan) {
        this.clanInfluence[winner.c.clan] = (this.clanInfluence[winner.c.clan] || 0) + 1;
        this.db.setWorld('clanInfluence', this.clanInfluence);
      }
      const rw = this.rel(winner, loser), rl = this.rel(loser, winner);
      if (rw.status === 'enemy' || rl.status === 'enemy') {
        const date = this.gameDate();
        this.db.addChronicle(date, 'duel_feud', `${date}: ${winner.c.name} ile ${loser.c.name} arasındaki kan davası bir düelloyla sürdü. Bu kez ${winner.c.name} kazandı.`, winner.id, loser.id);
      } else { rw.affinity += 1; rl.affinity += 1; this.saveRel(rw); this.saveRel(rl); }   // dostça düello saygı doğurur
      if (before !== repTitle(winner.c.reputation)) this.invalidateMeta(winner);
    }
    const msg = { t: 'duel_end', winner: winner ? winner.eid : null, text };
    this.send(a, msg); this.send(b, msg);
  },

  // ───────────── ticaret ─────────────
  tradeOffer(p, m) {
    const q = this.playerByEid(m.target);
    if (!q || q === p) return;
    if (this.dist(p, q) > SOCIAL_RANGE) return this.notice(p, `${q.c.name} çok uzakta.`);
    const norm = (x) => ({ item: ITEMS[x?.item] ? x.item : null, qty: Number.isInteger(x?.qty) && x.qty >= 0 && x.qty <= 999 ? x.qty : -1 });
    const give = norm(m.give), ask = norm(m.ask);
    if (give.qty < 0 || ask.qty < 0 || (give.qty > 0 && !give.item) || (ask.qty > 0 && !ask.item) || (give.qty === 0 && ask.qty === 0)) return this.notice(p, 'Geçersiz ticaret teklifi.');
    if (give.qty > 0 && (p.c.inventory[give.item] || 0) < give.qty) return this.notice(p, 'Bu kadarına sahip değilsin.');
    const id = this.nextId++;
    this.trades.set(id, { id, from: p.id, to: q.id, give, ask, expires: Date.now() + REQ_TTL });
    this.send(q, { t: 'trade_offer', id, from: p.eid, name: p.c.name, give, ask });
    this.notice(p, `Ticaret teklifin ${q.c.name} adlı oyuncuya iletildi.`);
  },
  tradeAnswer(p, m) {
    const tr = this.trades.get(m.id);
    if (!tr || tr.to !== p.id) return this.notice(p, 'Bu teklifin süresi dolmuş.');
    this.trades.delete(tr.id);
    const from = this.players.get(tr.from);
    if (!from || from.dead) return this.notice(p, 'Teklif sahibi artık burada değil.');
    if (!m.accept) return this.notice(from, `${p.c.name} ticaret teklifini reddetti.`);
    if (this.dist(p, from) > SOCIAL_RANGE) return this.notice(p, `${from.c.name} çok uzaklaşmış.`);
    const fi = from.c.inventory, ti = p.c.inventory;
    if (tr.give.qty > 0 && (fi[tr.give.item] || 0) < tr.give.qty) return this.notice(p, 'Karşı tarafın eşyası artık yetmiyor.');
    if (tr.ask.qty > 0 && (ti[tr.ask.item] || 0) < tr.ask.qty) return this.notice(p, 'İstenen eşya sende yok.');
    if (tr.give.qty > 0) { fi[tr.give.item] -= tr.give.qty; ti[tr.give.item] = (ti[tr.give.item] || 0) + tr.give.qty; }
    if (tr.ask.qty > 0) { ti[tr.ask.item] -= tr.ask.qty; fi[tr.ask.item] = (fi[tr.ask.item] || 0) + tr.ask.qty; }
    const ra = this.rel(from, p), rb = this.rel(p, from);
    ra.trust += 1; rb.trust += 1;
    this.db.tx(() => { this.db.saveCharacter(this.syncPos(from)); this.db.saveCharacter(this.syncPos(p)); this.saveRel(ra); this.saveRel(rb); });
    this.send(from, { t: 'inv', inventory: fi }); this.send(p, { t: 'inv', inventory: ti });
    this.notice(from, `${p.c.name} ile ticaret tamamlandı.`); this.notice(p, `${from.c.name} ile ticaret tamamlandı.`);
  },
};
