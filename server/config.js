'use strict';
const crypto = require('crypto');

const positive = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

module.exports = Object.freeze({
  env: process.env.NODE_ENV || 'development',
  port: positive(process.env.PORT, 3000),
  groqKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
  groqFallbackModel: process.env.GROQ_FALLBACK_MODEL || 'llama-3.1-8b-instant',
  databaseUrl: process.env.DATABASE_URL || '',
  // A random fallback keeps local dev working; set SESSION_SECRET in production so cookies survive restarts.
  sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  airCacheTtlMs: positive(process.env.AIR_CACHE_TTL_MS, 10 * 60 * 1000),
});
