'use strict';
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const { ZodError } = require('zod');
const { HttpError } = require('./lib/errors');
const { sessionMiddleware } = require('./lib/session');
const { airRoutes } = require('./routes/air');
const { planRoutes } = require('./routes/plan');
const { communityRoutes } = require('./routes/community');

const limiter = (windowMs, limit, message) =>
  rateLimit({ windowMs, limit, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'rate_limited', message } });

/** Builds the Express app. All collaborators are injected so tests can run without any network. */
function createApp({ config, store, air, geo, planner, llm }) {
  const app = express();
  const isProd = config.env === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Render terminates TLS in front of the app
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ['https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        ...(isProd ? { upgradeInsecureRequests: [] } : {}),
      },
    },
    crossOriginEmbedderPolicy: false,
  }));
  app.use(compression());
  app.use(express.json({ limit: '20kb' }));

  // ---- API ----
  app.get('/api/health', (req, res) => res.json({ ok: true, ai: llm.enabled, store: store.kind }));
  app.use('/api', limiter(60 * 1000, 120, 'Too many requests. Please slow down.'));
  app.use('/api', (req, res, next) => {
    // State-changing calls must carry a custom header: browsers cannot add it cross-site without CORS approval.
    if (req.method !== 'GET' && req.get('x-requested-with') !== 'airnest') {
      return next(new HttpError(403, 'forbidden', 'Request blocked.'));
    }
    return next();
  });
  app.use('/api', sessionMiddleware({ secret: config.sessionSecret, secure: isProd }));
  app.use('/api', airRoutes({ air, geo }));
  app.use('/api/plan', limiter(10 * 60 * 1000, 25, 'Plan limit reached. Please wait a few minutes.'));
  app.use('/api/chat', limiter(10 * 60 * 1000, 30, 'Question limit reached. Please wait a few minutes.'));
  app.use('/api', planRoutes({ air, planner }));
  app.use('/api/community', limiter(10 * 60 * 1000, 80, 'Too many community actions. Please wait a little.'));
  app.use('/api/community', communityRoutes({ store }));
  app.use('/api', (req, res) => res.status(404).json({ error: 'not_found', message: 'Unknown endpoint.' }));

  // ---- Static front end ----
  app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: isProd ? '1h' : 0 }));

  // ---- Errors: never leak stack traces ----
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ZodError) {
      const issue = err.issues[0];
      return res.status(400).json({ error: 'invalid_input', message: `${issue.path.join('.') || 'input'}: ${issue.message}` });
    }
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, message: err.message, ...err.extra });
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'too_large', message: 'Request is too large.' });
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json', message: 'Invalid JSON.' });
    if (!isProd || process.env.LOG_ERRORS) console.error(err);
    return res.status(500).json({ error: 'server_error', message: 'Something went wrong. Please try again.' });
  });

  return app;
}

module.exports = { createApp };
