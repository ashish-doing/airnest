'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, VALID_PLAN } = require('./helpers');

const profile = { kids: true, commute: 'car', commuteKm: 10, cooking: 'lpg' };
const loc = { lat: 28.61, lon: 77.21, name: 'Delhi' };

test('health, security headers and no fingerprinting', async (t) => {
  const s = await startServer();
  t.after(s.close);
  const res = await fetch(`${s.base}/api/health`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('air endpoint validates input and returns analytics', async (t) => {
  const s = await startServer();
  t.after(s.close);
  const call = s.client();
  assert.equal((await call('GET', '/api/air?lat=999&lon=0')).status, 400);
  assert.equal((await call('GET', '/api/air?lat=28.6&lon=77.2&name=<script>')).status, 400);
  const ok = await call('GET', '/api/air?lat=28.6&lon=77.2&name=Delhi');
  assert.equal(ok.status, 200);
  assert.ok(ok.json.naqi.value > 0 && ok.json.series.time.length === 144);
  assert.equal((await call('GET', '/api/geocode?q=a')).status, 400);
  assert.equal((await call('GET', '/api/geocode?q=Kanpur')).json.results[0].name, 'Kanpur');
});

test('plan uses the LLM when valid and falls back to rules when it misbehaves', async (t) => {
  const good = await startServer();
  t.after(good.close);
  const r = await good.client()('POST', '/api/plan', { ...loc, lang: 'en', profile });
  assert.equal(r.status, 200);
  assert.equal(r.json.source, 'ai');
  assert.equal(r.json.plan.headline, VALID_PLAN.headline);

  const bad = await startServer({ llmReply: 'I am not JSON' });
  t.after(bad.close);
  const f = await bad.client()('POST', '/api/plan', { ...loc, lang: 'hi', profile });
  assert.equal(f.json.source, 'rules');
  assert.ok(f.json.plan.routine.length > 0);
});

test('plan rejects bad profiles and blocks cross-site style requests', async (t) => {
  const s = await startServer();
  t.after(s.close);
  const call = s.client();
  assert.equal((await call('POST', '/api/plan', { ...loc, profile: { commute: 'rocket' } })).status, 400);
  assert.equal((await call('POST', '/api/plan', { ...loc, profile }, { 'x-requested-with': '' })).status, 403);
});

test('chat is grounded, validated, and degrades cleanly without a key', async (t) => {
  const s = await startServer({ llmReply: 'Keep the windows shut until noon.' });
  t.after(s.close);
  const call = s.client();
  const ok = await call('POST', '/api/chat', { ...loc, profile, question: 'Can my child play outside?' });
  assert.equal(ok.json.answer, 'Keep the windows shut until noon.');
  assert.equal((await call('POST', '/api/chat', { ...loc, profile, question: 'x' })).status, 400);
  assert.equal((await call('POST', '/api/chat', { ...loc, profile, question: 'visit http://spam.example now' })).status, 400);

  const off = await startServer({ llmEnabled: false });
  t.after(off.close);
  assert.equal((await off.client()('POST', '/api/chat', { ...loc, profile, question: 'Is it safe to jog?' })).status, 503);
});

test('malformed and oversized bodies get clean errors', async (t) => {
  const s = await startServer();
  t.after(s.close);
  const headers = { 'content-type': 'application/json', 'x-requested-with': 'airnest' };
  assert.equal((await fetch(`${s.base}/api/plan`, { method: 'POST', headers, body: '{bad' })).status, 400);
  const big = await fetch(`${s.base}/api/plan`, { method: 'POST', headers, body: JSON.stringify({ pad: 'x'.repeat(30000) }) });
  assert.equal(big.status, 413);
});

test('community: join-first, structured posts, verification and anti-spam', async (t) => {
  const s = await startServer();
  t.after(s.close);
  const asha = s.client();
  const ravi = s.client();
  const nestBody = { name: 'Green Park RWA', city: 'Delhi', locality: 'Green Park', kind: 'society', description: 'Clean air drives', lat: 28.5, lon: 77.2 };

  const made = await asha('POST', '/api/community/nests', nestBody);
  assert.equal(made.status, 201);
  const id = made.json.nest.id;
  assert.equal(made.json.nest.joined, true);
  assert.equal((await ravi('POST', '/api/community/nests', nestBody)).status, 409, 'duplicate nests are redirected to the original');

  const report = { category: 'waste_burning', severity: 2, place: 'Behind block C', note: 'Garbage burning' };
  assert.equal((await ravi('POST', `/api/community/nests/${id}/reports`, report)).json.error, 'join_first');
  assert.equal((await ravi('POST', `/api/community/nests/${id}/join`)).status, 200);

  assert.equal((await ravi('POST', `/api/community/nests/${id}/reports`, { ...report, note: 'see www.spam.com' })).status, 400, 'links are rejected');
  assert.equal((await ravi('POST', `/api/community/nests/${id}/reports`, { ...report, category: 'chit_chat' })).status, 400, 'only structured categories');
  const bot = await ravi('POST', `/api/community/nests/${id}/reports`, { ...report, website: 'http://bot' });
  assert.equal(bot.status, 201);

  assert.equal((await ravi('POST', `/api/community/nests/${id}/reports`, report)).status, 201);
  const detail = await asha('GET', `/api/community/nests/${id}`);
  assert.equal(detail.json.reports.length, 1, 'honeypot post was silently dropped');
  const reportId = detail.json.reports[0].id;
  assert.equal(detail.json.stats.byCategory.waste_burning, 1);

  assert.equal((await ravi('POST', `/api/community/reports/${reportId}/confirm`)).json.error, 'own_report');
  assert.equal((await asha('POST', `/api/community/reports/${reportId}/confirm`)).status, 200);
  assert.equal((await asha('POST', `/api/community/reports/${reportId}/confirm`)).status, 409);

  const when = Date.now() + 3 * 24 * 3600 * 1000;
  const act = await asha('POST', `/api/community/nests/${id}/actions`, { type: 'tree_planting', title: 'Plant 20 saplings', place: 'Park', startsAt: when });
  assert.equal(act.status, 201);
  assert.equal((await asha('POST', `/api/community/nests/${id}/actions`, { type: 'tree_planting', title: 'Too far ahead', place: 'Park', startsAt: Date.now() + 90 * 24 * 3600 * 1000 })).status, 400);
  const actionId = (await asha('GET', `/api/community/nests/${id}`)).json.actions[0].id;
  assert.equal((await ravi('POST', `/api/community/actions/${actionId}/rsvp`)).json.joined, true);
  assert.equal((await asha('GET', `/api/community/nests/${id}`)).json.actions[0].rsvps, 2);
});

test('community: handle validation, per-member limits and unknown ids', async (t) => {
  const s = await startServer();
  t.after(s.close);
  const me = s.client();
  assert.equal((await me('POST', '/api/community/me/handle', { handle: 'x' })).status, 400);
  assert.equal((await me('POST', '/api/community/me/handle', { handle: 'Asha K' })).json.handle, 'Asha K');
  for (const n of ['One Nest', 'Two Nest']) {
    assert.equal((await me('POST', '/api/community/nests', { name: n, city: 'Delhi', locality: n, kind: 'ward', lat: 1, lon: 1 })).status, 201);
  }
  assert.equal((await me('POST', '/api/community/nests', { name: 'Three Nest', city: 'Delhi', locality: 'Three', kind: 'ward', lat: 1, lon: 1 })).status, 429);
  assert.equal((await me('GET', '/api/community/nests/not-a-uuid')).status, 400);
  assert.equal((await me('GET', '/api/community/nests/00000000-0000-4000-8000-000000000000')).status, 404);
  assert.equal((await me('GET', '/api/nope')).status, 404);
});

test('impact endpoint returns the commute model and a metro saving for private vehicles', async (t) => {
  const s = await startServer();
  t.after(s.close);
  const call = s.client();
  const car = await call('GET', '/api/impact?km=10&mode=car');
  assert.equal(car.status, 200);
  assert.equal(car.json.footprint[0].mode, 'car');
  assert.equal(car.json.saving.kgPerMonth, 66);
  assert.equal((await call('GET', '/api/impact?km=10&mode=metro')).json.saving, null);
  assert.equal((await call('GET', '/api/impact?km=500')).status, 400);
});
