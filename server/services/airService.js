'use strict';
const { TtlCache } = require('../lib/cache');
const { HttpError } = require('../lib/errors');
const { POLLUTANTS, NAQI_BANDS, computeNaqi, naqiBand, usBand, mean, round, cigaretteEquivalent } = require('../lib/aqi');
const { guidanceFor } = require('../lib/rules');

const BASE = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const HOURLY = 'pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,us_aqi';
const DAYLIGHT = { from: 6, to: 22 }; // "go outside" windows only make sense in waking hours

const hourOf = (iso) => Number(iso.slice(11, 13));

/** Most recent non-null value at or before index `from` (looking back at most `lookBack` hours). */
function latest(values, from, lookBack = 3) {
  for (let i = from; i >= Math.max(0, from - lookBack); i -= 1) {
    if (Number.isFinite(values[i])) return values[i];
  }
  return null;
}

/** Best and worst 3-hour windows in the next 24 hours, by mean PM2.5, inside waking hours. */
function findOutlook(time, pm25, nowIndex) {
  const windows = [];
  for (let i = nowIndex; i + 2 < Math.min(time.length, nowIndex + 24); i += 1) {
    const hours = [hourOf(time[i]), hourOf(time[i + 2])];
    if (hours[0] < DAYLIGHT.from || hours[1] > DAYLIGHT.to || hours[1] < hours[0]) continue;
    const avg = mean(pm25.slice(i, i + 3));
    if (avg !== null) windows.push({ start: time[i], end: time[i + 3] || time[i + 2], avgPm25: round(avg, 1) });
  }
  if (!windows.length) return { best: null, worst: null };
  const sorted = [...windows].sort((a, b) => a.avgPm25 - b.avgPm25);
  return { best: sorted[0], worst: sorted[sorted.length - 1] };
}

/** Turn a raw Open-Meteo payload into everything the UI and rules engine need. Pure and testable. */
function buildAirSummary(raw, { name, lat, lon, nowMs = Date.now() }) {
  const h = raw && raw.hourly;
  if (!h || !Array.isArray(h.time) || !Array.isArray(h.pm2_5)) throw new Error('Unexpected air-quality payload');

  const offsetMs = (raw.utc_offset_seconds || 0) * 1000;
  const nowLocal = `${new Date(nowMs + offsetMs).toISOString().slice(0, 13)}:00`;
  let nowIndex = h.time.length - 1;
  while (nowIndex > 0 && h.time[nowIndex] > nowLocal) nowIndex -= 1;

  const last24 = (arr) => arr.slice(Math.max(0, nowIndex - 23), nowIndex + 1);
  const avg24 = { pm25: mean(last24(h.pm2_5)), pm10: mean(last24(h.pm10 || [])) };
  const now = {
    pm25: latest(h.pm2_5, nowIndex), pm10: latest(h.pm10 || [], nowIndex), no2: latest(h.nitrogen_dioxide || [], nowIndex),
    so2: latest(h.sulphur_dioxide || [], nowIndex), o3: latest(h.ozone || [], nowIndex), co: latest(h.carbon_monoxide || [], nowIndex),
    usAqi: latest(h.us_aqi || [], nowIndex),
  };
  const naqi = computeNaqi({ pm25: avg24.pm25 ?? now.pm25, pm10: avg24.pm10 ?? now.pm10 });
  if (!naqi) throw new Error('No usable PM readings');

  const pollutants = POLLUTANTS.map((p) => {
    const value = p.basis === '24h' ? avg24[p.id] ?? now[p.id] : now[p.id];
    return value === null ? null : { id: p.id, label: p.label, basis: p.basis, who: p.who, value: round(value, 1), ratio: round(value / p.who, 2) };
  }).filter(Boolean);

  const series = {
    time: h.time,
    pm25: h.pm2_5.map((v) => round(v, 1)),
    pm10: (h.pm10 || []).map((v) => round(v, 1)),
    usAqi: (h.us_aqi || []).map((v) => round(v)),
    nowIndex,
  };

  return {
    location: { name, lat, lon, timezone: raw.timezone || null },
    asOf: h.time[nowIndex],
    now: Object.fromEntries(Object.entries(now).map(([k, v]) => [k, round(v, k === 'usAqi' ? 0 : 1)])),
    avg24: { pm25: round(avg24.pm25, 1), pm10: round(avg24.pm10, 1) },
    naqi: { value: naqi.value, dominant: naqi.dominant, band: naqi.band },
    naqiScale: NAQI_BANDS.map(({ key, max, color }) => ({ key, max, color })),
    usAqi: now.usAqi === null ? null : { value: round(now.usAqi), band: usBand(now.usAqi) },
    pollutants,
    cigarettes: cigaretteEquivalent(avg24.pm25),
    outlook: findOutlook(h.time, h.pm2_5, nowIndex),
    series,
    guidance: guidanceFor(naqi.band.index),
    source: { name: 'Open-Meteo (Copernicus CAMS)', kind: 'model' },
  };
}

function createAirService({ fetchFn = fetch, ttlMs = 10 * 60 * 1000 } = {}) {
  const cache = new TtlCache({ ttlMs, max: 300 });

  async function getAir({ lat, lon, name }) {
    const rLat = Number(lat.toFixed(2));
    const rLon = Number(lon.toFixed(2));
    const raw = await cache.getOrLoad(`${rLat},${rLon}`, async () => {
      const url = `${BASE}?latitude=${rLat}&longitude=${rLon}&hourly=${HOURLY}&past_days=3&forecast_days=3&timezone=auto`;
      let res;
      try {
        res = await fetchFn(url, { signal: AbortSignal.timeout(9000), headers: { accept: 'application/json' } });
      } catch {
        throw new HttpError(502, 'air_unavailable', 'The air-quality service did not respond. Please try again in a moment.');
      }
      if (!res.ok) throw new HttpError(502, 'air_unavailable', 'The air-quality service is unavailable right now.');
      return res.json();
    });
    try {
      return buildAirSummary(raw, { name, lat: rLat, lon: rLon });
    } catch {
      throw new HttpError(502, 'air_no_data', 'No air-quality data is available for this location yet.');
    }
  }

  return { getAir };
}

module.exports = { createAirService, buildAirSummary, findOutlook, naqiBand };
