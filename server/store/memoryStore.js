'use strict';
const crypto = require('crypto');

const DAY = 24 * 60 * 60 * 1000;

/** In-memory store. Same async interface as the Postgres store; data is lost on restart. */
function createMemoryStore() {
  const members = new Map();
  const nests = new Map();
  const nestMembers = new Map(); // nestId -> Set(memberId)
  const reports = new Map();
  const confirms = new Map(); // reportId -> Set(memberId)
  const actions = new Map();
  const rsvps = new Map(); // actionId -> Set(memberId)
  const set = (map, key) => {
    if (!map.has(key)) map.set(key, new Set());
    return map.get(key);
  };
  const handleOf = (id) => (members.get(id) || {}).handle || 'Neighbour';

  const nestView = (n, memberId) => ({
    id: n.id, name: n.name, city: n.city, locality: n.locality, kind: n.kind, description: n.description,
    lat: n.lat, lon: n.lon, createdAt: n.createdAt,
    members: set(nestMembers, n.id).size,
    joined: set(nestMembers, n.id).has(memberId),
    openReports: [...reports.values()].filter((r) => r.nestId === n.id && r.createdAt > Date.now() - 7 * DAY).length,
    upcomingActions: [...actions.values()].filter((a) => a.nestId === n.id && a.startsAt >= Date.now()).length,
  });

  return {
    kind: 'memory',
    async init() {},
    async close() {},

    async upsertMember(id) {
      if (!members.has(id)) members.set(id, { id, handle: `Neighbour ${id.slice(0, 4)}`, createdAt: Date.now() });
      return { ...members.get(id) };
    },
    async setHandle(id, handle) {
      const m = members.get(id) || { id, createdAt: Date.now() };
      members.set(id, { ...m, handle });
      return { ...members.get(id) };
    },

    async createNest(data) {
      const nest = { id: crypto.randomUUID(), createdAt: Date.now(), ...data };
      nests.set(nest.id, nest);
      return nestView(nest, data.createdBy);
    },
    async findNestByKey(key) {
      const n = [...nests.values()].find((x) => x.key === key);
      return n ? nestView(n, null) : null;
    },
    async getNest(id, memberId) {
      const n = nests.get(id);
      return n ? nestView(n, memberId) : null;
    },
    async listNests({ city, q, limit = 30, memberId }) {
      const norm = (s) => s.toLowerCase();
      return [...nests.values()]
        .filter((n) => (!city || norm(n.city) === norm(city)) && (!q || norm(`${n.name} ${n.locality}`).includes(norm(q))))
        .map((n) => nestView(n, memberId))
        .sort((a, b) => b.members - a.members || b.createdAt - a.createdAt)
        .slice(0, limit);
    },
    async join(nestId, memberId) {
      set(nestMembers, nestId).add(memberId);
    },
    async leave(nestId, memberId) {
      set(nestMembers, nestId).delete(memberId);
    },
    async isMember(nestId, memberId) {
      return set(nestMembers, nestId).has(memberId);
    },

    async addReport(data) {
      const r = { id: crypto.randomUUID(), createdAt: Date.now(), ...data };
      reports.set(r.id, r);
      return r;
    },
    async getReport(id) {
      return reports.get(id) || null;
    },
    async listReports(nestId, sinceTs, memberId) {
      return [...reports.values()]
        .filter((r) => r.nestId === nestId && r.createdAt >= sinceTs)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((r) => ({
          id: r.id, nestId: r.nestId, category: r.category, severity: r.severity, place: r.place, note: r.note, createdAt: r.createdAt,
          author: handleOf(r.memberId), mine: r.memberId === memberId,
          confirmations: set(confirms, r.id).size, confirmedByMe: set(confirms, r.id).has(memberId),
        }));
    },
    async confirmReport(reportId, memberId) {
      const s = set(confirms, reportId);
      if (s.has(memberId)) return false;
      s.add(memberId);
      return true;
    },

    async addAction(data) {
      const a = { id: crypto.randomUUID(), createdAt: Date.now(), ...data };
      actions.set(a.id, a);
      return a;
    },
    async getAction(id) {
      return actions.get(id) || null;
    },
    async listActions(nestId, sinceTs, memberId) {
      return [...actions.values()]
        .filter((a) => a.nestId === nestId && a.startsAt >= sinceTs)
        .sort((a, b) => a.startsAt - b.startsAt)
        .map((a) => ({
          id: a.id, nestId: a.nestId, type: a.type, title: a.title, place: a.place, startsAt: a.startsAt, createdAt: a.createdAt,
          author: handleOf(a.memberId), rsvps: set(rsvps, a.id).size, joinedByMe: set(rsvps, a.id).has(memberId),
        }));
    },
    async toggleRsvp(actionId, memberId) {
      const s = set(rsvps, actionId);
      if (s.has(memberId)) {
        s.delete(memberId);
        return false;
      }
      s.add(memberId);
      return true;
    },

    async countSince(memberId, kind, sinceTs) {
      const source = { nest: nests, report: reports, action: actions }[kind];
      const owner = (x) => (kind === 'nest' ? x.createdBy : x.memberId);
      return [...source.values()].filter((x) => owner(x) === memberId && x.createdAt >= sinceTs).length;
    },
  };
}

module.exports = { createMemoryStore };
