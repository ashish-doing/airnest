'use strict';
const express = require('express');
const { wrap } = require('../lib/errors');
const { planBody, chatBody } = require('../lib/schemas');

function planRoutes({ air, planner }) {
  const router = express.Router();

  router.post('/plan', wrap(async (req, res) => {
    const { lat, lon, name, lang, profile } = planBody.parse(req.body);
    const summary = await air.getAir({ lat, lon, name }); // air data is always fetched server-side
    const result = await planner.buildPlan({ air: summary, profile, lang });
    res.set('Cache-Control', 'no-store');
    res.json({ ...result, naqi: summary.naqi, asOf: summary.asOf });
  }));

  router.post('/chat', wrap(async (req, res) => {
    const { lat, lon, name, lang, profile, question, history } = chatBody.parse(req.body);
    const summary = await air.getAir({ lat, lon, name });
    const answer = await planner.answer({ air: summary, profile, lang, question, history });
    res.set('Cache-Control', 'no-store');
    res.json({ answer });
  }));

  return router;
}

module.exports = { planRoutes };
