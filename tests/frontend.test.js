'use strict';
// Static checks for the browser code: locale parity, every t('key') exists, no unsafe DOM sinks.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const JS = path.join(__dirname, '..', 'public', 'js');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const sources = walk(JS).filter((f) => f.endsWith('.js'));
const load = async (name) => (await import(pathToFileURL(path.join(JS, 'locales', name)).href)).default;

test('Hindi has exactly the same keys as English', async () => {
  const [en, hi] = [await load('en.mjs'), await load('hi.mjs')];
  assert.deepEqual(Object.keys(hi).sort(), Object.keys(en).sort());
  for (const [k, v] of Object.entries(hi)) {
    assert.deepEqual((v.match(/\{\w+\}/g) || []).sort(), (en[k].match(/\{\w+\}/g) || []).sort(), `placeholders differ for ${k}`);
  }
});

test('every translation key used in code exists, including dynamic families', async () => {
  const en = await load('en.mjs');
  const used = new Set();
  for (const file of sources) {
    const code = fs.readFileSync(file, 'utf8');
    for (const m of code.matchAll(/\bt\(\s*'([^']+)'/g)) used.add(m[1]);
    for (const m of code.matchAll(/'((?:nav|search|common|today|guide|chart|plan|nest|report|reports|action|actions|ask|me|stats|community|about|tile|footer|lang|theme|profile|form|impact)\.[\w.]+)'/g)) used.add(m[1]);
  }
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  for (const m of html.matchAll(/data-i18n(?:-placeholder|-label)?="([^"]+)"/g)) used.add(m[1]);
  const families = {
    band: ['good', 'satisfactory', 'moderate', 'poor', 'very_poor', 'severe'],
    usband: ['good', 'moderate', 'usg', 'unhealthy', 'very_unhealthy', 'hazardous'],
    status: ['ok', 'limit', 'avoid'], mask: ['none', 'optional', 'recommended', 'n95'], windows: ['open', 'brief', 'closed'],
    risk: ['low', 'moderate', 'high', 'severe'], mode: ['car', 'carpool', 'twowheeler', 'bus', 'metro', 'walk', 'cycle', 'wfh'],
    cook: ['lpg', 'png', 'induction', 'biomass'], impact: ['high', 'medium', 'low'], kind: ['society', 'neighbourhood', 'school', 'workplace', 'ward'],
    cat: ['waste_burning', 'construction_dust', 'traffic_jam', 'industrial_smoke', 'biomass_smoke', 'other'], sev: ['1', '2', '3'],
    acttype: ['carpool', 'tree_planting', 'dust_control', 'awareness', 'cleanup', 'purifier_share'],
  };
  for (const [family, keys] of Object.entries(families)) for (const k of keys) used.add(`${family}.${k}`);
  const missing = [...used].filter((k) => !(k in en) && !/\.$/.test(k) && !/^(chart\.table)\.$/.test(k));
  assert.deepEqual(missing, []);
});

test('browser code never writes untrusted data through HTML sinks', () => {
  for (const file of sources) {
    const code = fs.readFileSync(file, 'utf8');
    assert.ok(!/\.innerHTML\s*=|insertAdjacentHTML|document\.write|\beval\(|new Function\(/.test(code), `unsafe sink in ${file}`);
  }
});

test('the page ships without inline scripts or styles (strict CSP)', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), 'inline script found');
  assert.ok(!/\sstyle=/.test(html), 'inline style attribute found');
});
