'use strict';
/**
 * Air-quality maths: India's National AQI (CPCB), US AQI bands, WHO 2021 guideline values.
 * Pure functions only, so everything here is unit-testable.
 */

// India NAQI categories (index 0-500).
const NAQI_BANDS = [
  { index: 0, key: 'good', max: 50, color: '#34A853' },
  { index: 1, key: 'satisfactory', max: 100, color: '#9AC93C' },
  { index: 2, key: 'moderate', max: 200, color: '#FBBC04' },
  { index: 3, key: 'poor', max: 300, color: '#FA7B17' },
  { index: 4, key: 'very_poor', max: 400, color: '#EA4335' },
  { index: 5, key: 'severe', max: 500, color: '#A50E0E' },
];

// US EPA AQI categories.
const US_BANDS = [
  { index: 0, key: 'good', max: 50, color: '#34A853' },
  { index: 1, key: 'moderate', max: 100, color: '#FBBC04' },
  { index: 2, key: 'usg', max: 150, color: '#FA7B17' },
  { index: 3, key: 'unhealthy', max: 200, color: '#EA4335' },
  { index: 4, key: 'very_unhealthy', max: 300, color: '#8E24AA' },
  { index: 5, key: 'hazardous', max: Infinity, color: '#7B1E3A' },
];

// CPCB breakpoints: [concLow, concHigh, indexLow, indexHigh], 24-hour averages in µg/m³.
const NAQI_BREAKPOINTS = {
  pm25: [[0, 30, 0, 50], [31, 60, 51, 100], [61, 90, 101, 200], [91, 120, 201, 300], [121, 250, 301, 400], [251, 380, 401, 500]],
  pm10: [[0, 50, 0, 50], [51, 100, 51, 100], [101, 250, 101, 200], [251, 350, 201, 300], [351, 430, 301, 400], [431, 510, 401, 500]],
};

// WHO 2021 air-quality guideline values (24-hour; O3 = peak-season 8-hour), µg/m³.
const POLLUTANTS = [
  { id: 'pm25', label: 'PM2.5', who: 15, basis: '24h' },
  { id: 'pm10', label: 'PM10', who: 45, basis: '24h' },
  { id: 'no2', label: 'NO₂', who: 25, basis: 'now' },
  { id: 'o3', label: 'O₃', who: 100, basis: 'now' },
  { id: 'so2', label: 'SO₂', who: 40, basis: 'now' },
  { id: 'co', label: 'CO', who: 4000, basis: 'now' },
];

// Berkeley Earth rule of thumb: 22 µg/m³ of PM2.5 over 24 h is roughly one cigarette a day.
const PM25_PER_CIGARETTE = 22;

const bandFor = (bands, value) => bands.find((b) => value <= b.max) || bands[bands.length - 1];
const naqiBand = (value) => bandFor(NAQI_BANDS, value);
const usBand = (value) => bandFor(US_BANDS, value);

/** Linear interpolation inside the matching CPCB bracket; values above the table are capped at 500. */
function subIndex(value, table) {
  if (!Number.isFinite(value) || value < 0) return null;
  const last = table[table.length - 1];
  if (value >= last[1]) return last[3];
  const [cLow, cHigh, iLow, iHigh] = table.find((row) => value <= row[1]);
  const v = Math.max(value, cLow);
  return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (v - cLow) + iLow);
}

/** Headline NAQI from the 24-hour mean of PM2.5 and PM10 (the pollutants that drive winter smog). */
function computeNaqi({ pm25, pm10 }) {
  const subs = {
    pm25: subIndex(pm25, NAQI_BREAKPOINTS.pm25),
    pm10: subIndex(pm10, NAQI_BREAKPOINTS.pm10),
  };
  const entries = Object.entries(subs).filter(([, v]) => v !== null);
  if (!entries.length) return null;
  const [dominant, value] = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
  return { value, dominant, band: naqiBand(value), subIndices: subs };
}

const mean = (values) => {
  const valid = values.filter((v) => Number.isFinite(v));
  return valid.length ? valid.reduce((s, v) => s + v, 0) / valid.length : null;
};

const round = (v, digits = 0) => {
  if (!Number.isFinite(v)) return null;
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

const cigaretteEquivalent = (pm25Avg24h) => (Number.isFinite(pm25Avg24h) ? round(pm25Avg24h / PM25_PER_CIGARETTE, 1) : null);

module.exports = {
  NAQI_BANDS, US_BANDS, NAQI_BREAKPOINTS, POLLUTANTS, PM25_PER_CIGARETTE,
  naqiBand, usBand, subIndex, computeNaqi, mean, round, cigaretteEquivalent,
};
