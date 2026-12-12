// Hikâye motoru: diyalog açar, seçimi doğrular ve uygular, bölüm geçişlerini ve kaderi yönetir.
// Doğrulama: istemci yalnızca sunucunun kendisine o an sunduğu seçeneklerden birinin kimliğini gönderebilir.
import { SCENES, CHAPTER_INTROS, add, addBond } from './content.js';
import { AMBIENT } from './ambient.js';
import { resolveFate } from './endings.js';
import { CHAPTERS } from '../../shared/constants.js';

const fmt = (s, c) => String(s ?? '').replaceAll('{name}', c.name);
const val = (v, c, ctx) => (typeof v === 'function' ? v(c, ctx) : v);

export const START_STEP = 'c1_intro';

export function objectiveFor(c) {
  if (!c.alive) return null;
  if (c.chapter >= 8) return { text: 'Kendi yolundasın. Dünya açık; bir efendin yok.', npcs: [] };
  const s = SCENES[c.step];
  if (!s) return null;
  const npcs = s.targets ? s.targets(c) : Object.keys(s.talk);
  return { text: fmt(val(s.objective, c), c), npcs };
}

export function chapterCard(n) {
  return { n, title: CHAPTERS[n]?.title, ages: CHAPTERS[n]?.ages, intro: CHAPTER_INTROS[n] || '' };
}

function buildNode(c, scene, nodeId, npc, ctx) {
  const n = scene.nodes[nodeId];
  const choices = n.choices.filter(ch => !ch.when || ch.when(c, ctx));
  return { kind: 'scene', sceneId: c.step, nodeId, npc, text: fmt(val(n.text, c, ctx), c), choices };
}

export function openDialog(c, npc, ctx) {
  if (!c.alive) return null;
  const scene = c.chapter <= 7 ? SCENES[c.step] : null;
  if (scene && scene.talk[npc]) return buildNode(c, scene, scene.talk[npc], npc, ctx);
  const amb = AMBIENT[npc];
  if (!amb) return null;
  const r = amb(c, ctx);
  return { kind: 'ambient', npc, text: fmt(r.text, c), choices: r.choices };
}

export function publicNode(d) {
  return { npc: d.npc, text: d.text, choices: d.choices.map(ch => ({ id: ch.id, text: ch.textOut ?? ch.text })) };
}

export function applyFx(c, fx, ctx) {
  if (!fx) return;
  if (fx.t) add(c, fx.t);
  if (fx.set) Object.assign(c.flags, fx.set);
  if (fx.inc) for (const [k, v] of Object.entries(fx.inc)) c.flags[k] = (c.flags[k] || 0) + v;
  if (fx.bond) for (const [k, v] of Object.entries(fx.bond)) addBond(c, k, v);
  if (fx.mem) for (const [k, v] of Object.entries(fx.mem)) c.memory[k] = { ...(c.memory[k] || {}), ...v };
  if (fx.item) for (const [k, v] of Object.entries(fx.item)) c.inventory[k] = Math.max(0, (c.inventory[k] || 0) + v);
  if (fx.rep) c.reputation += fx.rep;
  if (fx.status) { c.status = fx.status; ctx.events.push({ type: 'meta' }); }
  if ('clan' in fx) { c.clan = fx.clan; ctx.events.push({ type: 'meta' }); }
  if (fx.chron) ctx.events.push({ type: 'chronicle', kind: fx.chron.kind, text: fmt(fx.chron.text, c) });
}

// Döner: { reply, node?, chapter?, ending?, close }
export function choose(c, dlg, choiceId, ctx) {
  const ch = dlg.choices.find(x => x.id === choiceId);
  if (!ch) return { error: 'Geçersiz seçim.' };
  if (ch.id === 'close' && !ch.fx && !ch.fn && !ch.next) return { close: true };
  // Seçenek sunulduktan sonra koşul değişmiş olabilir (ör. eşya ticaretle gitti) — yeniden doğrula
  if (ch.when && !ch.when(c, ctx)) return { error: 'Bu seçenek artık geçerli değil.' };
  if (ch.fx?.item) for (const [k, v] of Object.entries(ch.fx.item)) if (v < 0 && (c.inventory[k] || 0) < -v) return { error: 'Yeterli eşyan yok.' };

  applyFx(c, ch.fx, ctx);
  let reply = ch.reply;
  if (ch.fn) { const r = ch.fn(c, ctx); if (typeof r === 'string') reply = r; }
  reply = fmt(val(reply, c, ctx), c);

  if (ch.final) {
    const { ending, conditions } = resolveFate(c, ch.id, ctx);
    c.flags.fate = conditions; c.flags.finalChoice = ch.id;
    return { reply, ending };
  }
  const out = { reply, close: true };
  if (dlg.kind === 'scene') {
    const scene = SCENES[dlg.sceneId];
    if (ch.then) { out.node = buildNode(c, scene, ch.then, dlg.npc, ctx); out.close = false; }
    const next = val(ch.next, c, ctx);
    if (next && SCENES[next]) {
      const prevChapter = c.chapter;
      c.step = next;
      if (SCENES[next].chapter > prevChapter) { c.chapter = SCENES[next].chapter; out.chapter = chapterCard(c.chapter); }
    }
  }
  return out;
}
