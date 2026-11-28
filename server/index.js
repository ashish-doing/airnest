'use strict';
const config = require('./config');
const { createApp } = require('./app');
const { createStore } = require('./store');
const { createAirService } = require('./services/airService');
const { createGeoService } = require('./services/geoService');
const { createLlm } = require('./services/llmService');
const { createPlanService } = require('./services/planService');

async function main() {
  const store = createStore(config.databaseUrl);
  await store.init();
  const llm = createLlm({ apiKey: config.groqKey, model: config.groqModel, fallbackModel: config.groqFallbackModel });
  const app = createApp({
    config, store, llm,
    air: createAirService({ ttlMs: config.airCacheTtlMs }),
    geo: createGeoService(),
    planner: createPlanService({ llm }),
  });
  const server = app.listen(config.port, () => {
    console.log(`airnest listening on :${config.port} | store=${store.kind} | ai=${llm.enabled ? config.groqModel : 'off (rules engine only)'}`);
  });
  const shutdown = () => server.close(async () => { await store.close(); process.exit(0); });
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
