const KEY = 'airnest:v1';

const DEFAULT_LOCATION = { name: 'Delhi', admin1: 'Delhi', country: 'India', lat: 28.6139, lon: 77.209 };
const DEFAULT_PROFILE = { kids: false, elderly: false, respiratory: false, commute: 'bus', commuteKm: 8, cooking: 'lpg', purifier: false };

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

const saved = read();

/** Single source of UI state. Only lang, theme, location and profile persist, and only in this browser. */
export const state = {
  lang: ['en', 'hi'].includes(saved.lang) ? saved.lang : 'en',
  theme: saved.theme || null,
  location: saved.location || DEFAULT_LOCATION,
  profile: { ...DEFAULT_PROFILE, ...(saved.profile || {}) },
  air: null,
  airKey: '',
  plan: null,
  planKey: '',
  chat: [],
  health: null,
};

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ lang: state.lang, theme: state.theme, location: state.location, profile: state.profile }));
  } catch {
    /* storage can be blocked (private mode); the app still works for this session */
  }
}

export const locationKey = (loc = state.location) => `${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}`;
export const placeLabel = (loc = state.location) => [loc.name, loc.admin1 && loc.admin1 !== loc.name ? loc.admin1 : ''].filter(Boolean).join(', ');
