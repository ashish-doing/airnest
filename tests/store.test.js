'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryStore } = require('../server/store/memoryStore');
const { createPgStore } = require('../server/store/pgStore');

const DAY = 24 * 60 * 60 * 1000;

async function pgMemStore() {
  const { newDb } = require('pg-mem');
  const { Pool } = newDb().adapters.createPg();
  return createPgStore(new Pool());
}

// The same behavioural contract must hold for every store implementation.
for (const [label, make] of [['memory', async () => createMemoryStore()], ['postgres (pg-mem)', pgMemStore]]) {
  test(`${label} store: nests, membership, reports, confirmations, actions`, async () => {
    const store = await make();
    await store.init();
    await store.upsertMember('u1');
    await store.upsertMember('u2');
    await store.setHandle('u1', 'Asha');

    const nest = await store.createNest({ key: 'k1', name: 'Green Park RWA', city: 'Delhi', locality: 'Green Park', kind: 'society', description: '', lat: 28.5, lon: 77.2, createdBy: 'u1' });
    assert.equal((await store.findNestByKey('k1')).id, nest.id);
    await store.join(nest.id, 'u1');
    await store.join(nest.id, 'u1'); // idempotent
    await store.join(nest.id, 'u2');
    assert.equal((await store.getNest(nest.id, 'u1')).members, 2);
    assert.equal(await store.isMember(nest.id, 'u2'), true);
    assert.equal((await store.listNests({ city: 'delhi', memberId: 'u1' }))[0].joined, true);
    assert.equal((await store.listNests({ city: 'Mumbai', memberId: 'u1' })).length, 0);

    const report = await store.addReport({ nestId: nest.id, memberId: 'u1', category: 'waste_burning', severity: 2, place: 'Park gate', note: 'Smoke' });
    assert.equal(await store.confirmReport(report.id, 'u2'), true);
    assert.equal(await store.confirmReport(report.id, 'u2'), false, 'one confirmation per member');
    const [listed] = await store.listReports(nest.id, Date.now() - DAY, 'u2');
    assert.equal(listed.confirmations, 1);
    assert.equal(listed.confirmedByMe, true);
    assert.equal(listed.author, 'Asha');

    const action = await store.addAction({ nestId: nest.id, memberId: 'u1', type: 'tree_planting', title: 'Plant saplings', place: 'Park', startsAt: Date.now() + DAY });
    assert.equal(await store.toggleRsvp(action.id, 'u2'), true);
    assert.equal(await store.toggleRsvp(action.id, 'u2'), false);
    assert.equal((await store.listActions(nest.id, Date.now(), 'u1')).length, 1);
    assert.equal(await store.countSince('u1', 'report', Date.now() - DAY), 1);
    assert.equal(await store.countSince('u1', 'nest', Date.now() - DAY), 1);

    await store.leave(nest.id, 'u2');
    assert.equal(await store.isMember(nest.id, 'u2'), false);
    await store.close();
  });
}
