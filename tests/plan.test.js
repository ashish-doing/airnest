'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseModelPlan, rulesPlan, createPlanService } = require('../server/services/planService');
const { selectActions } = require('../server/lib/rules');
const { airSummary, VALID_PLAN } = require('./helpers');

const profile = { kids: true, elderly: false, respiratory: false, commute: 'car', commuteKm: 12, cooking: 'lpg', purifier: false };

test('valid model output is accepted and sanitised', () => {
  const plan = parseModelPlan(JSON.stringify({ ...VALID_PLAN, headline: 'Air\u0000 is   bad' }));
  assert.equal(plan.headline, 'Air is bad');
  assert.equal(plan.routine[0].impact, 'high');
});

test('malformed, off-schema or empty model output is rejected', () => {
  assert.equal(parseModelPlan('not json'), null);
  assert.equal(parseModelPlan(JSON.stringify({ headline: 'x' })), null);
  assert.equal(parseModelPlan(JSON.stringify({ ...VALID_PLAN, routine: [] })), null);
});

test('unknown impact values are coerced instead of failing the whole plan', () => {
  const plan = parseModelPlan(JSON.stringify({ ...VALID_PLAN, routine: [{ title: 'Stay in', why: 'Safer.', impact: 'huge' }] }));
  assert.equal(plan.routine[0].impact, 'medium');
});

test('rules plan is complete and personalised without any LLM', () => {
  const air = airSummary();
  const plan = rulesPlan(air, selectActions(air, profile), 'en');
  assert.ok(plan.routine.length && plan.indoor.length && plan.alternatives.length);
  assert.ok(plan.alternatives.some((a) => a.id === 'metro_bus'));
  const hindi = rulesPlan(air, selectActions(air, profile), 'hi');
  assert.notEqual(hindi.headline, plan.headline);
});

test('planner falls back to rules when the LLM throws or is disabled, and caches results', async () => {
  const air = airSummary();
  let calls = 0;
  const failing = { enabled: true, complete: async () => { calls += 1; throw new Error('boom'); } };
  const r1 = await createPlanService({ llm: failing }).buildPlan({ air, profile, lang: 'en' });
  assert.equal(r1.source, 'rules');
  const off = await createPlanService({ llm: { enabled: false } }).buildPlan({ air, profile, lang: 'en' });
  assert.equal(off.source, 'rules');

  const ok = { enabled: true, complete: async () => { calls += 1; return { text: JSON.stringify(VALID_PLAN), model: 'm' }; } };
  const svc = createPlanService({ llm: ok });
  calls = 0;
  const a = await svc.buildPlan({ air, profile, lang: 'en' });
  await svc.buildPlan({ air, profile, lang: 'en' });
  assert.equal(a.source, 'ai');
  assert.equal(calls, 1, 'second identical request is served from cache');
});
