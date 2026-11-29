'use strict';
const crypto = require('crypto');
const { TtlCache } = require('../lib/cache');
const { HttpError } = require('../lib/errors');
const { selectActions } = require('../lib/rules');
const { renderAction, renderHeadline } = require('../lib/actions');
const { planMessages, chatMessages } = require('../lib/prompts');
const { planOutput } = require('../lib/schemas');

const MAX_PER_SECTION = 4;
const clean = (s) => String(s).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();

/** Compact, trusted context for the model: numbers come from our own pipeline, never from the client. */
function buildContext(air, profile) {
  return {
    location: air.location.name,
    asOf: air.asOf,
    naqi: { value: air.naqi.value, category: air.naqi.band.key, dominantPollutant: air.naqi.dominant },
    usAqi: air.usAqi ? air.usAqi.value : null,
    pm25Avg24h: air.avg24.pm25,
    pm10Avg24h: air.avg24.pm10,
    cigaretteEquivalent: air.cigarettes,
    guidance: air.guidance,
    cleanerWindow: air.outlook.best ? `${air.outlook.best.start.slice(11, 16)}-${air.outlook.best.end.slice(11, 16)}` : null,
    household: profile,
  };
}

function rulesPlan(air, actions, lang) {
  const rendered = actions.map((a) => ({ section: a.section, ...renderAction(a, lang) }));
  const bySection = (section) => rendered.filter((a) => a.section === section).slice(0, MAX_PER_SECTION).map(({ id, impact, title, why }) => ({ id, impact, title, why }));
  return {
    ...renderHeadline(air.guidance.risk, lang),
    routine: bySection('routine'),
    indoor: bySection('indoor'),
    alternatives: bySection('alt'),
  };
}

function parseModelPlan(text) {
  let json;
  try {
    const body = text.replace(/\x60{3}(?:json)?/gi, ""); json = JSON.parse(body.slice(body.indexOf("{"), body.lastIndexOf("}") + 1));
  } catch {
    return null;
  }
  const parsed = planOutput.safeParse(json);
  if (!parsed.success) return null;
  const p = parsed.data;
  const items = (list) => list.slice(0, MAX_PER_SECTION).map((i) => ({ title: clean(i.title), why: clean(i.why), impact: i.impact }));
  return {
    headline: clean(p.headline), summary: clean(p.summary),
    routine: items(p.routine), indoor: items(p.indoor), alternatives: items(p.alternatives),
    ...(p.communityTip ? { communityTip: clean(p.communityTip) } : {}),
  };
}

function createPlanService({ llm, ttlMs = 15 * 60 * 1000 }) {
  const cache = new TtlCache({ ttlMs, max: 300 });

  async function buildPlan({ air, profile, lang }) {
    const actions = selectActions(air, profile);
    const key = crypto.createHash('sha1').update(JSON.stringify([air.location.lat, air.location.lon, air.asOf, profile, lang])).digest('hex');
    return cache.getOrLoad(key, async () => {
      const fallback = { source: 'rules', plan: rulesPlan(air, actions, lang) };
      if (!llm.enabled) return fallback;
      try {
        const slim = actions.map((a) => ({ section: a.section, impact: a.impact, ...renderAction(a, 'en') }));
        const { text, model } = await llm.complete({ messages: planMessages({ context: buildContext(air, profile), actions: slim, lang }), json: true, maxTokens: 4000 });
        const plan = parseModelPlan(text);
        if (!plan) { console.error("[plan] AI reply was not valid for the schema, using rules plan"); return fallback; }
        return { source: 'ai', model, plan };
      } catch {
        return fallback;
      }
    });
  }

  async function answer({ air, profile, lang, question, history }) {
    if (!llm.enabled) throw new HttpError(503, 'ai_unavailable', 'The AI assistant is not configured on this server.');
    try {
      const { text } = await llm.complete({ messages: chatMessages({ context: buildContext(air, profile), history, question, lang }), maxTokens: 1500, temperature: 0.4 });
      return clean(text).slice(0, 1200);
    } catch {
      throw new HttpError(503, 'ai_unavailable', 'The AI assistant is busy. Please try again shortly.');
    }
  }

  return { buildPlan, answer };
}

module.exports = { createPlanService, parseModelPlan, rulesPlan, buildContext };
