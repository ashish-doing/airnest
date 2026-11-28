'use strict';
const { z } = require('zod');

const LANGS = ['en', 'hi', 'bn', 'ta', 'te', 'mr', 'gu'];
const LANGUAGE_NAMES = {
  en: 'English', hi: 'Hindi (Devanagari script)', bn: 'Bengali', ta: 'Tamil', te: 'Telugu', mr: 'Marathi', gu: 'Gujarati',
};

/** Free text that must stay plain: no links, no control characters, bounded length. */
const URL_LIKE = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|in|org|net|io|co|me|xyz|link)\b|@\w{3,})/i;
const plainText = (min, max) =>
  z
    .string()
    .transform((s) => s.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(min, `Must be at least ${min} characters`).max(max, `Must be at most ${max} characters`))
    .refine((s) => !URL_LIKE.test(s), 'Links and handles are not allowed');
const optionalPlainText = (max) => z.preprocess((v) => (v == null ? '' : v), plainText(0, max));

const lat = z.coerce.number().min(-90).max(90);
const lon = z.coerce.number().min(-180).max(180);
const placeName = z.string().trim().min(1).max(80).regex(/^[\p{L}\p{M}\p{N} .,'’()-]+$/u, 'Invalid place name');
const lang = z.enum(LANGS).default('en');

const profile = z
  .object({
    kids: z.boolean().default(false),
    elderly: z.boolean().default(false),
    respiratory: z.boolean().default(false),
    commute: z.enum(['car', 'twowheeler', 'bus', 'metro', 'walk', 'cycle', 'wfh']).default('bus'),
    commuteKm: z.coerce.number().min(0).max(100).default(8),
    cooking: z.enum(['lpg', 'png', 'induction', 'biomass']).default('lpg'),
    purifier: z.boolean().default(false),
  })
  .prefault({});

const locationQuery = z.object({ lat, lon, name: placeName.default('your area') });

const planBody = z.object({ lat, lon, name: placeName.default('your area'), lang, profile });

const chatBody = z.object({
  lat, lon, name: placeName.default('your area'), lang, profile,
  question: plainText(2, 400).refine((s) => !/^\s*$/.test(s)),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(1200) }))
    .max(6)
    .default([]),
});

const impactQuery = z.object({
  km: z.coerce.number().min(0).max(100).default(8),
  mode: z.enum(['car', 'twowheeler', 'bus', 'metro', 'walk', 'cycle', 'wfh']).default('bus'),
});

const geocodeQuery = z.object({
  q: z.string().trim().min(2).max(60).regex(/^[\p{L}\p{M}\p{N} .,'’()-]+$/u, 'Invalid search'),
  lang: z.enum(['en', 'hi']).default('en'),
});

// ---- LLM output ----
const planItem = z.object({
  title: z.string().min(3).max(220),
  why: z.string().min(3).max(380),
  impact: z.enum(['high', 'medium', 'low']).catch('medium'),
});
const planOutput = z.object({
  headline: z.string().min(3).max(140),
  summary: z.string().min(3).max(420),
  routine: z.array(planItem).min(1).max(6),
  indoor: z.array(planItem).min(1).max(6),
  alternatives: z.array(planItem).min(1).max(6),
  communityTip: z.string().max(260).optional(),
});

// ---- Community ----
const NEST_KINDS = ['society', 'neighbourhood', 'school', 'workplace', 'ward'];
const REPORT_CATEGORIES = ['waste_burning', 'construction_dust', 'traffic_jam', 'industrial_smoke', 'biomass_smoke', 'other'];
const ACTION_TYPES = ['carpool', 'tree_planting', 'dust_control', 'awareness', 'cleanup', 'purifier_share'];

const honeypot = z.string().max(0).optional(); // bots fill every field; humans never see this one

const nestInput = z.object({
  name: plainText(3, 50),
  city: plainText(2, 60),
  locality: plainText(2, 60),
  kind: z.enum(NEST_KINDS),
  description: optionalPlainText(200),
  lat,
  lon,
  website: honeypot,
});
const reportInput = z.object({
  category: z.enum(REPORT_CATEGORIES),
  severity: z.coerce.number().int().min(1).max(3),
  place: plainText(2, 60),
  note: optionalPlainText(160),
  website: honeypot,
});
const actionInput = z.object({
  type: z.enum(ACTION_TYPES),
  title: plainText(4, 70),
  place: plainText(2, 60),
  startsAt: z.coerce.number().int(),
  website: honeypot,
});
const handleInput = z.object({
  handle: plainText(3, 24).refine((s) => /^[\p{L}\p{N} _.-]+$/u.test(s), 'Use letters, numbers, spaces, . _ -'),
});
const nestQuery = z.object({
  city: z.string().trim().max(60).optional(),
  q: z.string().trim().max(50).optional(),
});
const idParam = z.string().uuid();

module.exports = {
  LANGS, LANGUAGE_NAMES, NEST_KINDS, REPORT_CATEGORIES, ACTION_TYPES,
  locationQuery, planBody, chatBody, geocodeQuery, impactQuery, planOutput,
  nestInput, reportInput, actionInput, handleInput, nestQuery, idParam, plainText,
};
