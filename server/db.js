import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { foldKey } from './auth.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT NOT NULL,
  endings TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS characters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  generation INTEGER NOT NULL DEFAULT 1,
  alive INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'child',
  clan TEXT,
  chapter INTEGER NOT NULL DEFAULT 1,
  step TEXT NOT NULL DEFAULT 'c1_intro',
  traits TEXT NOT NULL,
  flags TEXT NOT NULL DEFAULT '{}',
  memory TEXT NOT NULL DEFAULT '{}',
  inventory TEXT NOT NULL DEFAULT '{}',
  reputation INTEGER NOT NULL DEFAULT 0,
  x REAL NOT NULL, y REAL NOT NULL,
  ending INTEGER,
  epitaph TEXT,
  born_year INTEGER,
  created_at INTEGER NOT NULL,
  died_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_living_name ON characters(name_key) WHERE alive = 1;
CREATE INDEX IF NOT EXISTS ix_char_account ON characters(account_id);
CREATE TABLE IF NOT EXISTS relations (
  a INTEGER NOT NULL, b INTEGER NOT NULL,
  affinity INTEGER NOT NULL DEFAULT 0,
  trust INTEGER NOT NULL DEFAULT 0,
  hostility INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'none',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (a, b)
);
CREATE TABLE IF NOT EXISTS chronicle (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  game_date TEXT NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  character_id INTEGER,
  other_id INTEGER
);
CREATE TABLE IF NOT EXISTS graves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  character_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  generation INTEGER NOT NULL,
  x REAL NOT NULL, y REAL NOT NULL,
  ending INTEGER NOT NULL,
  title TEXT NOT NULL,
  epitaph TEXT NOT NULL,
  game_date TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS world_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

const JSON_FIELDS = ['traits', 'flags', 'memory', 'inventory'];

export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  db.exec(SCHEMA);
  // Göç: büyük/küçük harf ve Türkçe karakter duyarsız kullanıcı adı anahtarı.
  // Her satır ayrı ele alınır; tek bir sorunlu kayıt sunucuyu asla çökertmemeli.
  try {
    const cols = db.prepare('PRAGMA table_info(accounts)').all().map(c => c.name);
    if (!cols.includes('username_key')) db.exec('ALTER TABLE accounts ADD COLUMN username_key TEXT');
    const up = db.prepare('UPDATE accounts SET username_key = ? WHERE id = ?');
    for (const a of db.prepare('SELECT id, username FROM accounts WHERE username_key IS NULL').all()) {
      try { up.run(foldKey(a.username), a.id); } catch (e) { console.warn(`[göç] hesap #${a.id}:`, e.message); }
    }
    if (!db.prepare("SELECT 1 FROM world_state WHERE key = 'mig_namekey_v2'").get()) {
      const upc = db.prepare('UPDATE characters SET name_key = ? WHERE id = ?');
      for (const c of db.prepare('SELECT id, name FROM characters WHERE alive = 1').all()) {
        try { upc.run(foldKey(c.name), c.id); } catch (e) { console.warn(`[göç] karakter #${c.id}:`, e.message); }
      }
      db.prepare("INSERT OR REPLACE INTO world_state (key, value) VALUES ('mig_namekey_v2', '1')").run();
    }
  } catch (e) { console.error('[göç] başarısız:', e); }
  try { db.exec('CREATE UNIQUE INDEX IF NOT EXISTS uq_username_key ON accounts(username_key)'); }
  catch (e) { console.warn('[göç] uq_username_key oluşturulamadı:', e.message); }

  const q = (sql) => db.prepare(sql);
  const st = {
    insAccount: q('INSERT INTO accounts (username, username_key, pass_hash, created_at) VALUES (?, ?, ?, ?)'),
    accByName: q('SELECT * FROM accounts WHERE username_key = ?'),
    accById: q('SELECT * FROM accounts WHERE id = ?'),
    setEndings: q('UPDATE accounts SET endings = ? WHERE id = ?'),
    insSession: q('INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)'),
    getSession: q('SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?'),
    delSession: q('DELETE FROM sessions WHERE token_hash = ?'),
    purgeSessions: q('DELETE FROM sessions WHERE expires_at <= ?'),
    living: q('SELECT * FROM characters WHERE account_id = ? AND alive = 1 LIMIT 1'),
    lastDead: q('SELECT * FROM characters WHERE account_id = ? AND alive = 0 ORDER BY died_at DESC LIMIT 1'),
    maxGen: q('SELECT COALESCE(MAX(generation), 0) AS g FROM characters WHERE account_id = ?'),
    charById: q('SELECT * FROM characters WHERE id = ?'),
    livingByKey: q('SELECT id FROM characters WHERE name_key = ? AND alive = 1'),
    insChar: q(`INSERT INTO characters (account_id, name, name_key, generation, status, clan, traits, flags, memory, inventory, x, y, born_year, created_at)
                VALUES (?, ?, ?, ?, 'child', 'Kageyama', ?, '{}', '{}', ?, ?, ?, ?, ?)`),
    saveChar: q(`UPDATE characters SET status=?, clan=?, chapter=?, step=?, traits=?, flags=?, memory=?, inventory=?, reputation=?, x=?, y=? WHERE id=?`),
    savePos: q('UPDATE characters SET x=?, y=? WHERE id=?'),
    kill: q('UPDATE characters SET alive=0, ending=?, epitaph=?, died_at=? WHERE id=?'),
    setEnding: q('UPDATE characters SET ending=? WHERE id=?'),
    getRel: q('SELECT * FROM relations WHERE a=? AND b=?'),
    relsOf: q('SELECT * FROM relations WHERE a=?'),
    relsTo: q('SELECT * FROM relations WHERE b=?'),
    upRel: q(`INSERT INTO relations (a,b,affinity,trust,hostility,status,updated_at) VALUES (?,?,?,?,?,?,?)
              ON CONFLICT(a,b) DO UPDATE SET affinity=excluded.affinity, trust=excluded.trust, hostility=excluded.hostility, status=excluded.status, updated_at=excluded.updated_at`),
    insChron: q('INSERT INTO chronicle (ts, game_date, kind, text, character_id, other_id) VALUES (?,?,?,?,?,?)'),
    listChron: q('SELECT id, ts, game_date, kind, text FROM chronicle ORDER BY id DESC LIMIT ?'),
    listChronKinds: q(`SELECT id, ts, game_date, kind, text FROM chronicle WHERE kind IN ('ending','betrayal','village','legacy','duel_feud') ORDER BY id DESC LIMIT ?`),
    insGrave: q('INSERT INTO graves (character_id, name, generation, x, y, ending, title, epitaph, game_date, ts) VALUES (?,?,?,?,?,?,?,?,?,?)'),
    listGraves: q('SELECT id, name, generation, x, y, ending, title, epitaph, game_date FROM graves ORDER BY id'),
    getWorld: q('SELECT value FROM world_state WHERE key=?'),
    setWorld: q('INSERT INTO world_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'),
    namesByIds: null,
  };

  const parseChar = (row) => {
    if (!row) return null;
    const c = { ...row };
    for (const f of JSON_FIELDS) c[f] = JSON.parse(row[f] || '{}');
    c.accountId = row.account_id; delete c.account_id;
    c.alive = !!row.alive;
    return c;
  };

  return {
    raw: db,
    tx(fn) {
      db.exec('BEGIN');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    createAccount(username, passHash) {
      const r = st.insAccount.run(username, foldKey(username), passHash, Date.now());
      return Number(r.lastInsertRowid);
    },
    accountByName: (u) => st.accByName.get(foldKey(u)),
    accountById: (id) => st.accById.get(id),
    accountEndings: (id) => JSON.parse(st.accById.get(id)?.endings || '[]'),
    addAccountEnding(id, ending) {
      const list = JSON.parse(st.accById.get(id)?.endings || '[]');
      if (!list.includes(ending)) { list.push(ending); st.setEndings.run(JSON.stringify(list), id); }
      return list;
    },
    createSession: (hash, accountId, expiresAt) => st.insSession.run(hash, accountId, expiresAt),
    getSession: (hash) => st.getSession.get(hash, Date.now()),
    deleteSession: (hash) => st.delSession.run(hash),
    purgeSessions: () => st.purgeSessions.run(Date.now()),
    livingCharacter: (accountId) => parseChar(st.living.get(accountId)),
    lastDeadCharacter: (accountId) => parseChar(st.lastDead.get(accountId)),
    nextGeneration: (accountId) => Number(st.maxGen.get(accountId).g) + 1,
    characterById: (id) => parseChar(st.charById.get(id)),
    livingNameTaken: (key) => !!st.livingByKey.get(key),
    createCharacter({ accountId, name, nameKey, generation, traits, inventory, x, y, bornYear }) {
      const r = st.insChar.run(accountId, name, nameKey, generation, JSON.stringify(traits), JSON.stringify(inventory), x, y, bornYear, Date.now());
      return parseChar(st.charById.get(Number(r.lastInsertRowid)));
    },
    saveCharacter(c) {
      st.saveChar.run(c.status, c.clan ?? null, c.chapter, c.step, JSON.stringify(c.traits), JSON.stringify(c.flags),
        JSON.stringify(c.memory), JSON.stringify(c.inventory), c.reputation, c.x, c.y, c.id);
    },
    savePosition: (id, x, y) => st.savePos.run(x, y, id),
    killCharacter: (id, ending, epitaph) => st.kill.run(ending, epitaph, Date.now(), id),
    setCharacterEnding: (id, ending) => st.setEnding.run(ending, id),
    getRelation(a, b) {
      return st.getRel.get(a, b) || { a, b, affinity: 0, trust: 0, hostility: 0, status: 'none' };
    },
    relationsOf: (a) => st.relsOf.all(a),
    relationsTo: (b) => st.relsTo.all(b),
    saveRelation(r) {
      const cl = (v) => Math.max(-20, Math.min(20, v | 0));
      st.upRel.run(r.a, r.b, cl(r.affinity), cl(r.trust), cl(r.hostility), r.status, Date.now());
    },
    addChronicle: (gameDate, kind, text, cid = null, oid = null) => st.insChron.run(Date.now(), gameDate, kind, text, cid, oid),
    listChronicle: (limit = 50) => st.listChron.all(limit),
    listTales: (limit = 6) => st.listChronKinds.all(limit),
    addGrave: (g) => {
      const r = st.insGrave.run(g.characterId, g.name, g.generation, g.x, g.y, g.ending, g.title, g.epitaph, g.gameDate, Date.now());
      return Number(r.lastInsertRowid);
    },
    listGraves: () => st.listGraves.all(),
    getWorld(key, fallback = null) { const r = st.getWorld.get(key); return r ? JSON.parse(r.value) : fallback; },
    setWorld: (key, value) => st.setWorld.run(key, JSON.stringify(value)),
    close: () => db.close(),
  };
}
