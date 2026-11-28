'use strict';
const { createMemoryStore } = require('./memoryStore');
const { createPgStore } = require('./pgStore');

/** Postgres when DATABASE_URL is set (persistent), otherwise in-memory (demo mode). */
function createStore(databaseUrl) {
  if (!databaseUrl) return createMemoryStore();
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: databaseUrl, max: 5, ssl: /localhost|127\.0\.0\.1/.test(databaseUrl) ? false : { rejectUnauthorized: false } });
  return createPgStore(pool);
}

module.exports = { createStore };
