'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const aqi = require('../server/lib/aqi');
const { commuteFootprint, monthlySavings } = require('../server/lib/impact');

test('CPCB sub-index hits the published breakpoints', () => {
  const pm25 = aqi.NAQI_BREAKPOINTS.pm25;
  assert.equal(aqi.subIndex(30, pm25), 50);
  assert.equal(aqi.subIndex(60, pm25), 100);
  assert.equal(aqi.subIndex(90, pm25), 200);
  assert.equal(aqi.subIndex(120, pm25), 300);
  assert.equal(aqi.subIndex(250, pm25), 400);
  assert.equal(aqi.subIndex(900, pm25), 500, 'caps at 500');
  assert.equal(aqi.subIndex(-1, pm25), null);
});

test('NAQI takes the worst pollutant and names it', () => {
  const r = aqi.computeNaqi({ pm25: 180, pm10: 120 });
  assert.equal(r.dominant, 'pm25');
  assert.equal(r.band.key, 'very_poor');
  assert.equal(aqi.computeNaqi({ pm25: null, pm10: null }), null);
});

test('band lookup covers both scales', () => {
  assert.equal(aqi.naqiBand(45).key, 'good');
  assert.equal(aqi.naqiBand(450).key, 'severe');
  assert.equal(aqi.usBand(151).key, 'unhealthy');
  assert.equal(aqi.usBand(999).key, 'hazardous');
});

test('cigarette equivalent uses 22 ug/m3 per cigarette', () => {
  assert.equal(aqi.cigaretteEquivalent(44), 2);
  assert.equal(aqi.cigaretteEquivalent(null), null);
});

test('commute footprint ranks car above metro and walking at zero', () => {
  const rows = commuteFootprint(10);
  const kg = Object.fromEntries(rows.map((r) => [r.mode, r.kgPerDay]));
  assert.ok(kg.car > kg.bus && kg.bus > kg.metro && kg.metro > 0);
  assert.equal(kg.walk, 0);
  assert.equal(monthlySavings('car', 'metro', 10), Math.round((0.18 - 0.03) * 10 * 2 * 22));
  assert.equal(monthlySavings('metro', 'car', 10), 0, 'never negative');
});
