'use strict';
const express = require('express');
const { wrap, HttpError } = require('../lib/errors');
const S = require('../lib/schemas');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const LIMITS = { nestPerDay: 2, reportPerHour: 5, actionPerDay: 3 };

const normalise = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const nestKey = (name, locality, city) => [name, locality, city].map(normalise).join('|');
const isBot = (req) => Boolean(req.body && typeof req.body.website === 'string' && req.body.website.length > 0);

/**
 * Community "nests": location-based groups (society, ward, school...) with structured,
 * verifiable posts only - pollution reports, confirmations and clean-air actions. No free-form chat.
 */
function communityRoutes({ store }) {
  const router = express.Router();

  router.use(wrap(async (req, res, next) => {
    req.member = await store.upsertMember(req.memberId);
    res.set('Cache-Control', 'no-store');
    next();
  }));

  const requireMember = async (nestId, memberId) => {
    if (!(await store.isMember(nestId, memberId))) throw new HttpError(403, 'join_first', 'Join this nest to take part.');
  };
  const requireNest = async (req) => {
    const id = S.idParam.parse(req.params.id);
    const nest = await store.getNest(id, req.memberId);
    if (!nest) throw new HttpError(404, 'not_found', 'This nest does not exist.');
    return nest;
  };

  router.get('/me', wrap(async (req, res) => res.json({ handle: req.member.handle })));

  router.post('/me/handle', wrap(async (req, res) => {
    const { handle } = S.handleInput.parse(req.body);
    res.json({ handle: (await store.setHandle(req.memberId, handle)).handle });
  }));

  router.get('/nests', wrap(async (req, res) => {
    const { city, q } = S.nestQuery.parse(req.query);
    res.json({ nests: await store.listNests({ city, q, memberId: req.memberId }) });
  }));

  router.post('/nests', wrap(async (req, res) => {
    if (isBot(req)) return res.status(201).json({ ok: true });
    const input = S.nestInput.parse(req.body);
    if ((await store.countSince(req.memberId, 'nest', Date.now() - DAY)) >= LIMITS.nestPerDay) {
      throw new HttpError(429, 'limit_reached', 'You can start up to 2 nests a day. Try again tomorrow.');
    }
    const key = nestKey(input.name, input.locality, input.city);
    const existing = await store.findNestByKey(key);
    if (existing) throw new HttpError(409, 'exists', 'A nest with this name already exists here. Join it instead.', { nestId: existing.id });
    const { website, ...data } = input;
    const nest = await store.createNest({ ...data, key, createdBy: req.memberId });
    await store.join(nest.id, req.memberId);
    res.status(201).json({ nest: await store.getNest(nest.id, req.memberId) });
  }));

  router.get('/nests/:id', wrap(async (req, res) => {
    const nest = await requireNest(req);
    const [reports, actions] = await Promise.all([
      store.listReports(nest.id, Date.now() - 7 * DAY, req.memberId),
      store.listActions(nest.id, Date.now() - DAY, req.memberId),
    ]);
    const byCategory = {};
    for (const r of reports) byCategory[r.category] = (byCategory[r.category] || 0) + 1;
    res.json({ nest, reports, actions, stats: { byCategory, verified: reports.filter((r) => r.confirmations >= 2).length } });
  }));

  router.post('/nests/:id/join', wrap(async (req, res) => {
    const nest = await requireNest(req);
    await store.join(nest.id, req.memberId);
    res.json({ nest: await store.getNest(nest.id, req.memberId) });
  }));

  router.post('/nests/:id/leave', wrap(async (req, res) => {
    const nest = await requireNest(req);
    await store.leave(nest.id, req.memberId);
    res.json({ nest: await store.getNest(nest.id, req.memberId) });
  }));

  router.post('/nests/:id/reports', wrap(async (req, res) => {
    if (isBot(req)) return res.status(201).json({ ok: true });
    const nest = await requireNest(req);
    await requireMember(nest.id, req.memberId);
    const { website, ...input } = S.reportInput.parse(req.body);
    if ((await store.countSince(req.memberId, 'report', Date.now() - HOUR)) >= LIMITS.reportPerHour) {
      throw new HttpError(429, 'limit_reached', 'You can post 5 reports an hour. Please wait a little.');
    }
    const report = await store.addReport({ ...input, nestId: nest.id, memberId: req.memberId });
    res.status(201).json({ id: report.id });
  }));

  router.post('/reports/:id/confirm', wrap(async (req, res) => {
    const report = await store.getReport(S.idParam.parse(req.params.id));
    if (!report) throw new HttpError(404, 'not_found', 'This report no longer exists.');
    await requireMember(report.nestId, req.memberId);
    if (report.memberId === req.memberId) throw new HttpError(400, 'own_report', 'You cannot confirm your own report.');
    if (!(await store.confirmReport(report.id, req.memberId))) throw new HttpError(409, 'already_confirmed', 'You already confirmed this report.');
    res.json({ ok: true });
  }));

  router.post('/nests/:id/actions', wrap(async (req, res) => {
    if (isBot(req)) return res.status(201).json({ ok: true });
    const nest = await requireNest(req);
    await requireMember(nest.id, req.memberId);
    const { website, ...input } = S.actionInput.parse(req.body);
    const now = Date.now();
    if (input.startsAt < now - HOUR || input.startsAt > now + 60 * DAY) {
      throw new HttpError(400, 'invalid_date', 'Pick a date within the next 60 days.');
    }
    if ((await store.countSince(req.memberId, 'action', now - DAY)) >= LIMITS.actionPerDay) {
      throw new HttpError(429, 'limit_reached', 'You can plan 3 actions a day.');
    }
    const action = await store.addAction({ ...input, nestId: nest.id, memberId: req.memberId });
    await store.toggleRsvp(action.id, req.memberId); // the organiser is the first to join
    res.status(201).json({ id: action.id });
  }));

  router.post('/actions/:id/rsvp', wrap(async (req, res) => {
    const action = await store.getAction(S.idParam.parse(req.params.id));
    if (!action) throw new HttpError(404, 'not_found', 'This action no longer exists.');
    await requireMember(action.nestId, req.memberId);
    res.json({ joined: await store.toggleRsvp(action.id, req.memberId) });
  }));

  return router;
}

module.exports = { communityRoutes, nestKey };
