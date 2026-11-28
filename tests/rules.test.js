'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { guidanceFor, selectActions } = require('../server/lib/rules');
const { renderAction, CATALOGUE } = require('../server/lib/actions');
const { airSummary } = require('./helpers');

const profile = (over = {}) => ({ kids: false, elderly: false, respiratory: false, commute: 'bus', commuteKm: 10, cooking: 'lpg', purifier: false, ...over });
const fakeAir = (band) => ({ ...airSummary(), naqi: { value: 100, dominant: 'pm25', band: { index: band } } });

test('guidance scales with the AQI band and protects children first', () => {
  assert.deepEqual([guidanceFor(0).risk, guidanceFor(0).windows, guidanceFor(0).mask], ['low', 'open', 'none']);
  const mod = guidanceFor(2);
  assert.equal(mod.adults, 'limit');
  assert.equal(mod.kids, 'avoid', 'kids get an extra band of margin');
  const severe = guidanceFor(5);
  assert.deepEqual([severe.risk, severe.mask, severe.windows, severe.adults], ['severe', 'n95', 'closed', 'avoid']);
});

test('household context changes the actions', () => {
  const ids = (air, p) => selectActions(air, p).map((a) => a.id);
  const withKids = ids(fakeAir(3), profile({ kids: true }));
  assert.ok(withKids.includes('kids_indoors'));
  assert.ok(!ids(fakeAir(3), profile()).includes('kids_indoors'));
  assert.ok(ids(fakeAir(3), profile({ purifier: true })).includes('run_purifier'));
  assert.ok(ids(fakeAir(3), profile()).includes('diy_purifier'));
  assert.ok(ids(fakeAir(3), profile({ commute: 'car' })).includes('metro_bus'));
  assert.ok(!ids(fakeAir(3), profile({ commute: 'metro' })).includes('metro_bus'));
  assert.ok(ids(fakeAir(2), profile({ cooking: 'biomass' })).includes('biomass_cooking'));
});

test('clean air triggers almost nothing urgent', () => {
  const urgent = selectActions(fakeAir(0), profile()).filter((a) => a.impact === 'high');
  assert.equal(urgent.length, 0);
});

test('actions are ranked high impact first and every id has en + hi text', () => {
  const ranked = selectActions(fakeAir(4), profile({ commute: 'car', kids: true, elderly: true }));
  const order = { high: 0, medium: 1, low: 2 };
  for (let i = 1; i < ranked.length; i += 1) assert.ok(order[ranked[i - 1].impact] <= order[ranked[i].impact]);
  for (const [id, entry] of Object.entries(CATALOGUE)) {
    assert.ok(entry.en && entry.hi, `${id} needs en and hi`);
  }
});

test('placeholders are filled and a missing language falls back to English', () => {
  const r = renderAction({ id: 'metro_bus', impact: 'high', params: { km: 12, co2: 150 } }, 'ta');
  assert.match(r.why, /12 km/);
  assert.match(r.why, /150 kg/);
});
