'use strict';
const crypto = require('crypto');

const DAY = 24 * 60 * 60 * 1000;

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, handle TEXT NOT NULL, created_at BIGINT NOT NULL)',
  `CREATE TABLE IF NOT EXISTS nests (id TEXT PRIMARY KEY, key TEXT UNIQUE NOT NULL, name TEXT NOT NULL, city TEXT NOT NULL,
    locality TEXT NOT NULL, kind TEXT NOT NULL, description TEXT NOT NULL, lat DOUBLE PRECISION, lon DOUBLE PRECISION,
    created_by TEXT NOT NULL, created_at BIGINT NOT NULL)`,
  'CREATE TABLE IF NOT EXISTS nest_members (nest_id TEXT NOT NULL, member_id TEXT NOT NULL, joined_at BIGINT NOT NULL, PRIMARY KEY (nest_id, member_id))',
  `CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, nest_id TEXT NOT NULL, member_id TEXT NOT NULL, category TEXT NOT NULL,
    severity INTEGER NOT NULL, place TEXT NOT NULL, note TEXT NOT NULL, created_at BIGINT NOT NULL)`,
  'CREATE TABLE IF NOT EXISTS report_confirms (report_id TEXT NOT NULL, member_id TEXT NOT NULL, created_at BIGINT NOT NULL, PRIMARY KEY (report_id, member_id))',
  `CREATE TABLE IF NOT EXISTS actions (id TEXT PRIMARY KEY, nest_id TEXT NOT NULL, member_id TEXT NOT NULL, type TEXT NOT NULL,
    title TEXT NOT NULL, place TEXT NOT NULL, starts_at BIGINT NOT NULL, created_at BIGINT NOT NULL)`,
  'CREATE TABLE IF NOT EXISTS action_rsvps (action_id TEXT NOT NULL, member_id TEXT NOT NULL, created_at BIGINT NOT NULL, PRIMARY KEY (action_id, member_id))',
  'CREATE INDEX IF NOT EXISTS idx_nests_city ON nests (city)',
  'CREATE INDEX IF NOT EXISTS idx_reports_nest ON reports (nest_id, created_at)',
  'CREATE INDEX IF NOT EXISTS idx_actions_nest ON actions (nest_id, starts_at)',
];

const placeholders = (n, from = 1) => Array.from({ length: n }, (_, i) => `$${from + i}`).join(',');

/** Postgres store. `pool` is any object with `query(text, params)` (pg.Pool or pg-mem adapter). */
function createPgStore(pool) {
  const q = async (text, params = []) => (await pool.query(text, params)).rows;
  const one = async (text, params) => (await q(text, params))[0] || null;
  const counts = async (table, col, ids, extra = '') => {
    if (!ids.length) return new Map();
    const rows = await q(`SELECT ${col} AS k, COUNT(*) AS c FROM ${table} WHERE ${col} IN (${placeholders(ids.length)}) ${extra} GROUP BY ${col}`, ids);
    return new Map(rows.map((r) => [r.k, Number(r.c)]));
  };

  async function hydrateNests(rows, memberId) {
    const ids = rows.map((r) => r.id);
    const [members, openReports] = await Promise.all([
      counts('nest_members', 'nest_id', ids),
      counts('reports', 'nest_id', ids, `AND created_at > ${Date.now() - 7 * DAY}`),
    ]);
    const upcoming = await counts('actions', 'nest_id', ids, `AND starts_at >= ${Date.now()}`);
    const joinedRows = memberId && ids.length
      ? await q(`SELECT nest_id FROM nest_members WHERE member_id = $1 AND nest_id IN (${placeholders(ids.length, 2)})`, [memberId, ...ids])
      : [];
    const joined = new Set(joinedRows.map((r) => r.nest_id));
    return rows.map((n) => ({
      id: n.id, name: n.name, city: n.city, locality: n.locality, kind: n.kind, description: n.description,
      lat: n.lat, lon: n.lon, createdAt: Number(n.created_at),
      members: members.get(n.id) || 0, joined: joined.has(n.id),
      openReports: openReports.get(n.id) || 0, upcomingActions: upcoming.get(n.id) || 0,
    }));
  }

  return {
    kind: 'postgres',
    async init() {
      for (const statement of SCHEMA) await pool.query(statement);
    },
    async close() {
      if (pool.end) await pool.end();
    },

    async upsertMember(id) {
      const existing = await one('SELECT id, handle FROM members WHERE id = $1', [id]);
      if (existing) return existing;
      const handle = `Neighbour ${id.slice(0, 4)}`;
      await q('INSERT INTO members (id, handle, created_at) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING', [id, handle, Date.now()]);
      return { id, handle };
    },
    async setHandle(id, handle) {
      await q('INSERT INTO members (id, handle, created_at) VALUES ($1,$2,$3) ON CONFLICT (id) DO UPDATE SET handle = $2', [id, handle, Date.now()]);
      return { id, handle };
    },

    async createNest(d) {
      const id = crypto.randomUUID();
      await q(
        'INSERT INTO nests (id, key, name, city, locality, kind, description, lat, lon, created_by, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
        [id, d.key, d.name, d.city, d.locality, d.kind, d.description, d.lat, d.lon, d.createdBy, Date.now()],
      );
      return this.getNest(id, d.createdBy);
    },
    async findNestByKey(key) {
      const row = await one('SELECT * FROM nests WHERE key = $1', [key]);
      return row ? (await hydrateNests([row], null))[0] : null;
    },
    async getNest(id, memberId) {
      const row = await one('SELECT * FROM nests WHERE id = $1', [id]);
      return row ? (await hydrateNests([row], memberId))[0] : null;
    },
    async listNests({ city, q: search, limit = 30, memberId }) {
      const where = [];
      const params = [];
      if (city) { params.push(city.toLowerCase()); where.push(`lower(city) = $${params.length}`); }
      if (search) { params.push(`%${search.toLowerCase()}%`); where.push(`lower(name) LIKE $${params.length}`); }
      const rows = await q(`SELECT * FROM nests ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT ${Number(limit) || 30}`, params);
      const nests = await hydrateNests(rows, memberId);
      return nests.sort((a, b) => b.members - a.members || b.createdAt - a.createdAt);
    },
    async join(nestId, memberId) {
      await q('INSERT INTO nest_members (nest_id, member_id, joined_at) VALUES ($1,$2,$3) ON CONFLICT (nest_id, member_id) DO NOTHING', [nestId, memberId, Date.now()]);
    },
    async leave(nestId, memberId) {
      await q('DELETE FROM nest_members WHERE nest_id = $1 AND member_id = $2', [nestId, memberId]);
    },
    async isMember(nestId, memberId) {
      return Boolean(await one('SELECT 1 AS x FROM nest_members WHERE nest_id = $1 AND member_id = $2', [nestId, memberId]));
    },

    async addReport(d) {
      const id = crypto.randomUUID();
      const createdAt = Date.now();
      await q('INSERT INTO reports (id, nest_id, member_id, category, severity, place, note, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [id, d.nestId, d.memberId, d.category, d.severity, d.place, d.note, createdAt]);
      return { id, createdAt, ...d };
    },
    async getReport(id) {
      const r = await one('SELECT * FROM reports WHERE id = $1', [id]);
      return r ? { id: r.id, nestId: r.nest_id, memberId: r.member_id } : null;
    },
    async listReports(nestId, sinceTs, memberId) {
      const rows = await q('SELECT r.*, m.handle FROM reports r LEFT JOIN members m ON m.id = r.member_id WHERE r.nest_id = $1 AND r.created_at >= $2 ORDER BY r.created_at DESC', [nestId, sinceTs]);
      const ids = rows.map((r) => r.id);
      const confirmCounts = await counts('report_confirms', 'report_id', ids);
      const mineRows = memberId && ids.length ? await q(`SELECT report_id FROM report_confirms WHERE member_id = $1 AND report_id IN (${placeholders(ids.length, 2)})`, [memberId, ...ids]) : [];
      const mine = new Set(mineRows.map((r) => r.report_id));
      return rows.map((r) => ({
        id: r.id, nestId: r.nest_id, category: r.category, severity: r.severity, place: r.place, note: r.note, createdAt: Number(r.created_at),
        author: r.handle || 'Neighbour', mine: r.member_id === memberId, confirmations: confirmCounts.get(r.id) || 0, confirmedByMe: mine.has(r.id),
      }));
    },
    async confirmReport(reportId, memberId) {
      const exists = await one('SELECT 1 AS x FROM report_confirms WHERE report_id = $1 AND member_id = $2', [reportId, memberId]);
      if (exists) return false;
      await q('INSERT INTO report_confirms (report_id, member_id, created_at) VALUES ($1,$2,$3) ON CONFLICT (report_id, member_id) DO NOTHING', [reportId, memberId, Date.now()]);
      return true;
    },

    async addAction(d) {
      const id = crypto.randomUUID();
      const createdAt = Date.now();
      await q('INSERT INTO actions (id, nest_id, member_id, type, title, place, starts_at, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [id, d.nestId, d.memberId, d.type, d.title, d.place, d.startsAt, createdAt]);
      return { id, createdAt, ...d };
    },
    async getAction(id) {
      const a = await one('SELECT * FROM actions WHERE id = $1', [id]);
      return a ? { id: a.id, nestId: a.nest_id, memberId: a.member_id } : null;
    },
    async listActions(nestId, sinceTs, memberId) {
      const rows = await q('SELECT a.*, m.handle FROM actions a LEFT JOIN members m ON m.id = a.member_id WHERE a.nest_id = $1 AND a.starts_at >= $2 ORDER BY a.starts_at ASC', [nestId, sinceTs]);
      const ids = rows.map((r) => r.id);
      const rsvpCounts = await counts('action_rsvps', 'action_id', ids);
      const mineRows = memberId && ids.length ? await q(`SELECT action_id FROM action_rsvps WHERE member_id = $1 AND action_id IN (${placeholders(ids.length, 2)})`, [memberId, ...ids]) : [];
      const mine = new Set(mineRows.map((r) => r.action_id));
      return rows.map((a) => ({
        id: a.id, nestId: a.nest_id, type: a.type, title: a.title, place: a.place, startsAt: Number(a.starts_at), createdAt: Number(a.created_at),
        author: a.handle || 'Neighbour', rsvps: rsvpCounts.get(a.id) || 0, joinedByMe: mine.has(a.id),
      }));
    },
    async toggleRsvp(actionId, memberId) {
      const removed = await q('DELETE FROM action_rsvps WHERE action_id = $1 AND member_id = $2 RETURNING action_id', [actionId, memberId]);
      if (removed.length > 0) return false;
      await q('INSERT INTO action_rsvps (action_id, member_id, created_at) VALUES ($1,$2,$3) ON CONFLICT (action_id, member_id) DO NOTHING', [actionId, memberId, Date.now()]);
      return true;
    },

    async countSince(memberId, kind, sinceTs) {
      const table = { nest: ['nests', 'created_by'], report: ['reports', 'member_id'], action: ['actions', 'member_id'] }[kind];
      const row = await one(`SELECT COUNT(*) AS c FROM ${table[0]} WHERE ${table[1]} = $1 AND created_at >= $2`, [memberId, sinceTs]);
      return Number(row.c);
    },
  };
}

module.exports = { createPgStore };
