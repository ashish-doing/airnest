'use strict';
const express = require('express');
const { wrap } = require('../lib/errors');
const { locationQuery, geocodeQuery, impactQuery } = require('../lib/schemas');
const { commuteFootprint, monthlySavings, KG_CO2_PER_KM } = require('../lib/impact');

function airRoutes({ air, geo }) {
  const router = express.Router();

  router.get('/geocode', wrap(async (req, res) => {
    const { q, lang } = geocodeQuery.parse(req.query);
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ results: await geo.search(q, lang) });
  }));

  router.get('/air', wrap(async (req, res) => {
    const { lat, lon, name } = locationQuery.parse(req.query);
    res.set('Cache-Control', 'private, max-age=60');
    res.json(await air.getAir({ lat, lon, name }));
  }));

  // Commute footprint for the "your choices" chart. Estimates only; the model lives in lib/impact.
  router.get('/impact', wrap(async (req, res) => {
    const { km, mode } = impactQuery.parse(req.query);
    const kgPerMonth = monthlySavings(mode, 'metro', km);
    res.set('Cache-Control', 'public, max-age=3600');
    res.json({ km, footprint: commuteFootprint(km), saving: KG_CO2_PER_KM[mode] > KG_CO2_PER_KM.metro ? { to: 'metro', kgPerMonth } : null });
  }));

  return router;
}

module.exports = { airRoutes };
