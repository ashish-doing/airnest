'use strict';
/**
 * Deterministic decision engine. Turns an air-quality reading plus a household profile
 * into structured guidance and a ranked list of actions. The LLM only personalises the wording;
 * this module is the source of truth, and the fallback when the LLM is unavailable.
 */
const { monthlySavings } = require('./impact');

const clampBand = (n) => Math.max(0, Math.min(5, n));
const IMPACT_RANK = { high: 0, medium: 1, low: 2 };

/** 'ok' | 'limit' | 'avoid' for outdoor activity at a given effective band. */
function outdoorStatus(band) {
  if (band >= 3) return 'avoid';
  if (band === 2) return 'limit';
  return 'ok';
}

/** Group guidance for a NAQI band (0-5). Children and sensitive people get one band of extra margin. */
function guidanceFor(naqiBandIndex) {
  const adults = clampBand(naqiBandIndex);
  const sensitive = clampBand(naqiBandIndex + 1);
  const risk = adults >= 4 ? 'severe' : adults === 3 ? 'high' : adults === 2 ? 'moderate' : 'low';
  return {
    risk,
    adults: outdoorStatus(adults),
    kids: outdoorStatus(sensitive),
    sensitive: outdoorStatus(sensitive),
    mask: sensitive >= 4 ? 'n95' : adults >= 3 ? 'n95' : sensitive >= 3 ? 'recommended' : sensitive === 2 ? 'optional' : 'none',
    windows: adults >= 3 ? 'closed' : adults === 2 ? 'brief' : 'open',
  };
}

const fmtHour = (iso) => {
  const hour = Number(iso.slice(11, 13));
  return `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;
};

/**
 * Pick actions for this air + profile. Returns [{ id, section, impact, params }]
 * sorted by impact. `section` is routine | indoor | alt.
 */
function selectActions(air, profile) {
  const b = air.naqi.band.index;
  const sensitiveHousehold = profile.elderly || profile.respiratory;
  const kidsBand = clampBand(b + 1);
  const sensitiveBand = clampBand(b + 1);
  const out = [];
  const add = (id, section, impact, params = {}) => out.push({ id, section, impact, params });
  const best = air.outlook && air.outlook.best;
  const km = profile.commuteKm;

  // Routine
  if (b >= 3 || (sensitiveHousehold && sensitiveBand >= 4)) add('n95_mask', 'routine', 'high');
  if (b >= 2 && best) add('time_outings', 'routine', 'medium', { window: `${fmtHour(best.start)}–${fmtHour(best.end)}` });
  if (b >= 3) add('indoor_workout', 'routine', 'high');
  if (profile.kids && kidsBand >= 3) add('kids_indoors', 'routine', 'high');
  if (sensitiveHousehold && sensitiveBand >= 2) add('care_for_sensitive', 'routine', 'high');
  if (profile.commute === 'car' && b >= 2) add('smooth_commute', 'routine', 'medium');
  if (b >= 1) add('no_burning', 'routine', 'high');

  // Indoor
  if (profile.purifier && b >= 2) add('run_purifier', 'indoor', 'high');
  if (!profile.purifier && b >= 2) add('diy_purifier', 'indoor', 'high');
  if (b >= 2) add('seal_ventilate', 'indoor', 'medium', best ? { window: `${fmtHour(best.start)}–${fmtHour(best.end)}` } : {});
  if (b >= 1) add('damp_mop', 'indoor', 'medium');
  if ((profile.cooking === 'lpg' || profile.cooking === 'png') && b >= 2) add('kitchen_ventilation', 'indoor', 'medium');
  if (profile.cooking === 'biomass') add('biomass_cooking', 'indoor', 'high');
  if (b >= 3) add('no_smoke_sources', 'indoor', 'medium');
  if (b >= 2) add('plants_myth', 'indoor', 'low');

  // Sustainable alternatives
  if (profile.commute === 'car' || profile.commute === 'twowheeler') {
    add('metro_bus', 'alt', 'high', { km, co2: monthlySavings(profile.commute, 'metro', km) });
  }
  if (profile.commute === 'car') add('carpool', 'alt', 'medium', { km, co2: monthlySavings('car', 'carpool', km) });
  if (profile.commute === 'car' || profile.commute === 'twowheeler') add('vehicle_care', 'alt', 'medium');
  if (profile.cooking === 'biomass') add('clean_cooking', 'alt', 'high');
  else if (profile.cooking === 'lpg') add('clean_cooking', 'alt', 'low');
  add('community_action', 'alt', 'medium');

  return out.sort((a, c) => IMPACT_RANK[a.impact] - IMPACT_RANK[c.impact]);
}

module.exports = { guidanceFor, selectActions, outdoorStatus };
