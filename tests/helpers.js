'use strict';
const { createApp } = require('../server/app');
const { buildAirSummary } = require('../server/services/airService');
const { createMemoryStore } = require('../server/store/memoryStore');
const { createPlanService } = require('../server/services/planService');

/** Deterministic Open-Meteo-shaped payload: IST, hourly 25-30 Nov, cleanest around midday. */
function fixtureRaw({ base = 120 } = {}) {
  const time = [];
  const pm2_5 = [];
  for (let d = 25; d <= 30; d += 1) {
    for (let h = 0; h < 24; h += 1) {
      time.push(`2026-11-${d}T${String(h).padStart(2, '0')}:00`);
      pm2_5.push(h <= 6 ? base + 80 : h >= 18 ? base + 60 : h >= 11 && h <= 15 ? base - 50 : base);
    }
  }
  const same = (f) => pm2_5.map(f);
  return {
    timezone: 'Asia/Kolkata', utc_offset_seconds: 19800,
    hourly: {
      time, pm2_5, pm10: same((v) => v * 1.6), nitrogen_dioxide: same(() => 40), sulphur_dioxide: same(() => 10),
      ozone: same(() => 60), carbon_monoxide: same(() => 900), us_aqi: same((v) => Math.round(v * 1.2)),
    },
  };
}
const NOW_MS = Date.UTC(2026, 10, 28, 8, 30); // 14:00 IST on 28 Nov 2026

const airSummary = (opts) => buildAirSummary(fixtureRaw(opts), { name: 'Delhi', lat: 28.61, lon: 77.21, nowMs: NOW_MS });

const VALID_PLAN = {
  headline: 'Air is unhealthy today', summary: 'Poor air quality in Delhi, take care outdoors.',
  routine: [{ title: 'Wear an N95 outside', why: 'It filters fine particles.', impact: 'high' }],
  indoor: [{ title: 'Run a purifier', why: 'Cuts indoor PM2.5.', impact: 'high' }],
  alternatives: [{ title: 'Take the metro', why: 'Fewer vehicles, cleaner air.', impact: 'medium' }],
};

async function startServer({ llmReply, llmEnabled = true, store = createMemoryStore(), air } = {}) {
  const calls = { llm: 0 };
  const llm = {
    enabled: llmEnabled,
    async complete() {
      calls.llm += 1;
      if (llmReply instanceof Error) throw llmReply;
      return { text: typeof llmReply === 'string' ? llmReply : JSON.stringify(llmReply || VALID_PLAN), model: 'test-model' };
    },
  };
  const fakeAir = air || { getAir: async ({ lat, lon, name }) => ({ ...airSummary(), location: { name, lat, lon, timezone: 'Asia/Kolkata' } }) };
  const geo = { search: async (q) => [{ name: q, admin1: 'Delhi', country: 'India', countryCode: 'IN', lat: 28.61, lon: 77.21 }] };
  const app = createApp({
    config: { env: 'test', sessionSecret: 'test-secret' }, store, llm, air: fakeAir, geo,
    planner: createPlanService({ llm }),
  });
  await store.init();
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  /** A tiny browser: keeps the member cookie between calls. */
  const client = () => {
    let cookie = '';
    return async (method, path, body, headers = {}) => {
      const res = await fetch(base + path, {
        method,
        headers: { 'content-type': 'application/json', 'x-requested-with': 'airnest', ...(cookie ? { cookie } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
      });
      const setCookie = res.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* not json */ }
      return { status: res.status, json, headers: res.headers };
    };
  };
  return { base, client, calls, close: () => new Promise((r) => server.close(r)) };
}

module.exports = { fixtureRaw, airSummary, startServer, VALID_PLAN, NOW_MS };
