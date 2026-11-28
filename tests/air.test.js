'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { airSummary, fixtureRaw, NOW_MS } = require('./helpers');
const { buildAirSummary } = require('../server/services/airService');

test('summary resolves "now" in the location\'s own timezone', () => {
  const a = airSummary();
  assert.equal(a.asOf, '2026-11-28T14:00');
  assert.equal(a.series.time[a.series.nowIndex], '2026-11-28T14:00');
});

test('24h average, NAQI and guidance are consistent', () => {
  const a = airSummary({ base: 120 });
  assert.ok(a.avg24.pm25 > 100 && a.avg24.pm25 < 220);
  assert.ok(a.naqi.value >= 301, 'very poor or worse');
  assert.equal(a.guidance.risk, 'severe');
  assert.ok(a.cigarettes > 4);
});

test('cleanest window falls in the midday low and inside waking hours', () => {
  const { best, worst } = airSummary().outlook;
  const hour = (iso) => Number(iso.slice(11, 13));
  assert.ok(hour(best.start) >= 6 && hour(best.start) <= 22);
  assert.ok(best.avgPm25 < worst.avgPm25);
});

test('pollutant ratios compare against WHO guidelines', () => {
  const pm25 = airSummary().pollutants.find((p) => p.id === 'pm25');
  assert.equal(pm25.who, 15);
  assert.equal(pm25.ratio, Math.round((pm25.value / 15) * 100) / 100);
});

test('malformed upstream data raises instead of inventing numbers', () => {
  assert.throws(() => buildAirSummary({ hourly: {} }, { name: 'x', lat: 1, lon: 1, nowMs: NOW_MS }));
  const empty = fixtureRaw();
  empty.hourly.pm2_5 = empty.hourly.pm2_5.map(() => null);
  empty.hourly.pm10 = empty.hourly.pm10.map(() => null);
  assert.throws(() => buildAirSummary(empty, { name: 'x', lat: 1, lon: 1, nowMs: NOW_MS }));
});
