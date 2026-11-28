'use strict';
/**
 * Commute footprint model. Factors are rounded, commonly cited operational CO2 figures
 * per passenger-km for Indian city travel. They are ESTIMATES and are labelled as such in the UI.
 */
const KG_CO2_PER_KM = Object.freeze({
  car: 0.18, // petrol car, one occupant
  carpool: 0.06, // same car shared by three
  twowheeler: 0.06,
  bus: 0.09,
  metro: 0.03,
  walk: 0,
  cycle: 0,
  wfh: 0,
});

const WORKING_DAYS_PER_MONTH = 22;

/** Round-trip daily CO2 (kg) for every mode over a one-way distance. */
function commuteFootprint(km) {
  const distance = Math.max(0, Number(km) || 0);
  return Object.entries(KG_CO2_PER_KM)
    .filter(([mode]) => mode !== 'wfh')
    .map(([mode, factor]) => ({ mode, kgPerDay: Math.round(distance * 2 * factor * 100) / 100 }))
    .sort((a, b) => b.kgPerDay - a.kgPerDay);
}

/** Monthly CO2 saved (kg) by switching from one mode to another on working days. */
function monthlySavings(from, to, km) {
  const distance = Math.max(0, Number(km) || 0);
  const diff = (KG_CO2_PER_KM[from] ?? 0) - (KG_CO2_PER_KM[to] ?? 0);
  return Math.max(0, Math.round(diff * distance * 2 * WORKING_DAYS_PER_MONTH));
}

module.exports = { KG_CO2_PER_KM, commuteFootprint, monthlySavings, WORKING_DAYS_PER_MONTH };
