'use strict';
const { TtlCache } = require('../lib/cache');
const { HttpError } = require('../lib/errors');

const BASE = 'https://geocoding-api.open-meteo.com/v1/search';

function createGeoService({ fetchFn = fetch } = {}) {
  const cache = new TtlCache({ ttlMs: 60 * 60 * 1000, max: 500 });

  async function search(q, lang = 'en') {
    const key = `${lang}:${q.toLowerCase()}`;
    return cache.getOrLoad(key, async () => {
      const url = `${BASE}?name=${encodeURIComponent(q)}&count=8&language=${lang}&format=json`;
      let res;
      try {
        res = await fetchFn(url, { signal: AbortSignal.timeout(6000), headers: { accept: 'application/json' } });
      } catch {
        throw new HttpError(502, 'geo_unavailable', 'City search is unavailable right now.');
      }
      if (!res.ok) throw new HttpError(502, 'geo_unavailable', 'City search is unavailable right now.');
      const data = await res.json();
      const results = (data.results || []).map((r) => ({
        name: r.name, admin1: r.admin1 || '', country: r.country || '', countryCode: r.country_code || '',
        lat: r.latitude, lon: r.longitude,
      }));
      // Keep Indian places first: this app is built for Indian households.
      return results.sort((a, b) => Number(b.countryCode === 'IN') - Number(a.countryCode === 'IN')).slice(0, 6);
    });
  }

  return { search };
}

module.exports = { createGeoService };
