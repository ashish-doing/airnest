import { h, $ } from './dom.js';
import { state, persist, locationKey } from './state.js';
import { api } from './api.js';
import { setLang, t, LANGUAGES, getLang } from './i18n.js';
import { icon } from './icons.js';
import { toast } from './views/shared.js';
import { renderToday } from './views/today.js';
import { renderPlan } from './views/plan.js';
import { renderCommunity } from './views/community.js';
import { renderAsk } from './views/ask.js';

const ROUTES = { today: renderToday, plan: renderPlan, community: renderCommunity, ask: renderAsk };
const NAV = [['today', 'today'], ['plan', 'plan'], ['community', 'community'], ['ask', 'ask']];
const AIR_TTL_MS = 10 * 60 * 1000;
const CITIES = [
  { name: 'Delhi', admin1: 'Delhi', lat: 28.6139, lon: 77.209 },
  { name: 'Kanpur', admin1: 'Uttar Pradesh', lat: 26.4499, lon: 80.3319 },
  { name: 'Lucknow', admin1: 'Uttar Pradesh', lat: 26.8467, lon: 80.9462 },
  { name: 'Mumbai', admin1: 'Maharashtra', lat: 19.076, lon: 72.8777 },
  { name: 'Kolkata', admin1: 'West Bengal', lat: 22.5726, lon: 88.3639 },
  { name: 'Bengaluru', admin1: 'Karnataka', lat: 12.9716, lon: 77.5946 },
  { name: 'Chennai', admin1: 'Tamil Nadu', lat: 13.0827, lon: 80.2707 },
  { name: 'Hyderabad', admin1: 'Telangana', lat: 17.385, lon: 78.4867 },
  { name: 'Patna', admin1: 'Bihar', lat: 25.5941, lon: 85.1376 },
  { name: 'Ahmedabad', admin1: 'Gujarat', lat: 23.0225, lon: 72.5714 },
].map((c) => ({ ...c, country: 'India' }));

const root = $('#main');

const toRad = (d) => (d * Math.PI) / 180;
function distanceKm(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
/** Name a GPS fix after the nearest listed city within 50 km, so nests and chat have a real place. */
function nearestCity(point) {
  const best = CITIES.map((c) => ({ c, d: distanceKm(point, c) })).sort((a, b) => a.d - b.d)[0];
  return best && best.d <= 50 ? best.c : null;
}

// ---------- data shared by views ----------
let pendingAir = null;
async function loadAir() {
  const key = locationKey();
  if (state.air && state.airKey === key && Date.now() - state.airAt < AIR_TTL_MS) return state.air;
  if (pendingAir && pendingAir.key === key) return pendingAir.promise;
  const promise = api.air(state.location).then((air) => {
    Object.assign(state, { air, airKey: key, airAt: Date.now() });
    return air;
  }).finally(() => { pendingAir = null; });
  pendingAir = { key, promise };
  return promise;
}
const healthPromise = api.health().catch(() => null);
const ctx = { loadAir, health: () => healthPromise, navigate: (hash) => { window.location.hash = hash; } };

// ---------- routing ----------
function parseHash() {
  const [name, arg] = window.location.hash.replace(/^#\/?/, '').split('/');
  return { name: ROUTES[name] ? name : 'today', arg };
}

function markNav(active) {
  document.querySelectorAll('[data-nav]').forEach((link) => {
    if (link.dataset.nav === active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

async function route() {
  const { name, arg } = parseHash();
  markNav(name);
  const view = h('div', { class: 'view' });
  root.replaceChildren(view);
  window.scrollTo(0, 0);
  await ROUTES[name](view, ctx, arg);
}

// ---------- chrome (static text that depends on language) ----------
function buildNav() {
  const nav = $('#nav');
  nav.replaceChildren(...NAV.map(([key, iconName]) => h('a', { href: `#/${key}`, 'data-nav': key }, icon(iconName, 22), h('span', {}, t(`nav.${key}`)))));
  nav.setAttribute('aria-label', t('nav.label'));
}

function applyChrome() {
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder)));
  document.querySelectorAll('[data-i18n-label]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nLabel)));
  buildNav();
  buildChips();
  applyTheme();
  const active = parseHash().name;
  markNav(active);
}

function applyTheme() {
  const dark = (state.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const button = $('#theme');
  button.replaceChildren(icon(dark ? 'sun' : 'moon', 22));
  button.setAttribute('aria-label', t(dark ? 'theme.toLight' : 'theme.toDark'));
}

// ---------- location search ----------
const input = $('#q');
const list = $('#suggestions');
let results = [];
let active = -1;
let timer;

function closeList() {
  list.hidden = true;
  list.replaceChildren();
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute('aria-activedescendant');
  active = -1;
}

function paintList(message) {
  list.replaceChildren();
  if (message) list.append(h('li', { class: 'none', role: 'presentation' }, message));
  results.forEach((r, i) => list.append(h('li', {
    role: 'option', id: `opt-${i}`, 'aria-selected': String(i === active),
    onMouseDown: (e) => { e.preventDefault(); choose(r); },
  }, h('strong', {}, r.name), h('span', { class: 'muted' }, ` ${[r.admin1, r.country].filter(Boolean).join(', ')}`))));
  list.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  if (active >= 0) input.setAttribute('aria-activedescendant', `opt-${active}`);
}

function setLocation(loc) {
  state.location = loc;
  state.chat = [];
  persist();
  input.value = '';
  closeList();
  buildChips();
  route();
}
const choose = (r) => setLocation({ name: r.name, admin1: r.admin1, country: r.country, lat: r.lat, lon: r.lon });

async function lookup(text) {
  try {
    const data = await api.geocode(text, getLang());
    results = data.results;
    active = results.length ? 0 : -1;
    paintList(results.length ? '' : t('search.none'));
  } catch {
    results = [];
    paintList(t('search.failed'));
  }
}

input.addEventListener('input', () => {
  clearTimeout(timer);
  const text = input.value.trim();
  if (text.length < 2) { closeList(); return; }
  timer = setTimeout(() => lookup(text), 260);
});
input.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeList(); return; }
  if (list.hidden || !results.length) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % results.length; paintList(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + results.length) % results.length; paintList(); }
  else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(results[active]); }
});
input.addEventListener('blur', () => setTimeout(closeList, 120));

$('#locate').addEventListener('click', () => {
  const button = $('#locate');
  if (!navigator.geolocation) { toast(t('search.denied'), 'error'); return; }
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      const point = { lat: Number(pos.coords.latitude.toFixed(3)), lon: Number(pos.coords.longitude.toFixed(3)) };
      const city = nearestCity(point);
      setLocation(city ? { name: city.name, admin1: city.admin1, country: city.country, ...point } : { name: t('search.here'), admin1: '', country: '', ...point, isGeo: true });
    },
    () => { button.disabled = false; button.removeAttribute('aria-busy'); toast(t('search.denied'), 'error'); },
    { timeout: 10000, maximumAge: 600000 },
  );
});

function buildChips() {
  $('#chips').replaceChildren(...CITIES.map((c) => h('button', {
    class: 'chip-btn', type: 'button', 'aria-pressed': String(state.location.name === c.name && !state.location.isGeo),
    onClick: () => setLocation(c),
  }, c.name)));
}

// ---------- language and theme ----------
const langSelect = $('#lang');
langSelect.replaceChildren(...LANGUAGES.map((l) => h('option', { value: l.code, lang: l.code }, l.label)));
langSelect.value = state.lang;
langSelect.addEventListener('change', () => {
  state.lang = langSelect.value;
  setLang(state.lang);
  persist();
  applyChrome();
  route();
});
$('#theme').addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme === 'dark';
  state.theme = dark ? 'light' : 'dark';
  persist();
  applyTheme();
});

// ---------- start ----------
setLang(state.lang);
applyChrome();
window.addEventListener('hashchange', route);
route();
