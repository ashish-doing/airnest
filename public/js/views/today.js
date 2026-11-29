import { h } from '../dom.js';
import { t, formatTime, formatHour, formatDay, formatDayTime } from '../i18n.js';
import { state, persist, placeLabel } from '../state.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { gaugeChart, lineChart, barChart, hbarChart, responsive, niceMax, PM25_STOPS, colorForPm25, ratioColor, COLORS } from '../charts.js';
import { card, loadingCard, errorCard, errorMessage, pill } from './shared.js';

const STATUS_TONE = { ok: 'ok', limit: 'warn', avoid: 'bad' };
const MASK_TONE = { none: 'ok', optional: 'warn', recommended: 'warn', n95: 'bad' };
const WINDOW_TONE = { open: 'ok', brief: 'warn', closed: 'bad' };

export async function renderToday(root, ctx) {
  root.replaceChildren(loadingCard(t('today.loading')));
  let air;
  try {
    air = await ctx.loadAir();
  } catch (err) {
    root.replaceChildren(errorCard(errorMessage(err, 'today.failed'), () => renderToday(root, ctx)));
    return;
  }
  root.replaceChildren(hero(air), statTiles(air), guidance(air), h('div', { class: 'grid' }, trendCard(air), nextCard(air), pollutantCard(air), commuteCard(), rhythmCard(air)), about());
}

// ---------- hero ----------
function hero(air) {
  const band = air.naqi.band;
  const gaugeBox = h('div', { class: 'gauge-box' });
  responsive(gaugeBox, (width) => gaugeChart({
    width, value: air.naqi.value, max: 500, bands: air.naqiScale,
    label: `${t('today.scale')}: ${air.naqi.value}, ${t(`band.${band.key}`)}`,
    caption: t(`band.${band.key}`), captionColor: band.color, captionClass: `tone-${band.key}`,
  }));
  const risk = air.guidance.risk;
  return card('hero',
    h('div', { class: 'hero-gauge' }, gaugeBox, h('p', { class: 'scale-note' }, t('today.scale'))),
    h('div', { class: 'hero-copy' },
      h('p', { class: 'place' }, icon('pin', 16), placeLabel(state.location)),
      h('h1', {}, t(`risk.${risk}`)),
      h('p', { class: 'lede' }, t(`risk.${risk}.sub`)),
      h('div', { class: 'chips' },
        pill(t('today.updated', { time: formatTime(air.asOf) })),
        pill(t('today.model')),
        pill(t('today.dominant', { pollutant: air.naqi.dominant === 'pm25' ? 'PM2.5' : 'PM10' })))));
}

// ---------- stat tiles ----------
function tile(accent, label, value, unit, hint) {
  return h('div', { class: `tile ${accent}` }, h('p', { class: 'tile-label' }, label), h('p', { class: 'tile-value' }, String(value), h('span', { class: 'tile-unit' }, ` ${unit}`)), h('p', { class: 'tile-hint' }, hint));
}

function statTiles(air) {
  const ratio = (value, who) => Math.round((value / who) * 10) / 10;
  const unit = t('unit.ugm3');
  return h('div', { class: 'tiles' },
    tile('blue', t('tile.pm25'), air.avg24.pm25, unit, t('tile.who', { x: ratio(air.avg24.pm25, 15) })),
    tile('red', t('tile.pm10'), air.avg24.pm10, unit, t('tile.who', { x: ratio(air.avg24.pm10, 45) })),
    tile('yellow', t('tile.us'), air.usAqi ? air.usAqi.value : '–', '', air.usAqi ? t(`usband.${air.usAqi.band.key}`) : ''),
    tile('green', t('tile.cig'), air.cigarettes, t('tile.cigUnit'), t('tile.cigHint')));
}

// ---------- guidance ----------
function guideTile(label, text, tone) {
  return h('li', { class: `guide-tile ${tone}` }, h('span', { class: 'dot', 'aria-hidden': 'true' }), h('div', {}, h('p', { class: 'guide-label' }, label), h('p', { class: 'guide-text' }, text)));
}

function guidance(air) {
  const g = air.guidance;
  return card('guidance',
    h('h2', {}, t('guide.title')),
    h('ul', { class: 'guide-grid' },
      guideTile(t('guide.adults'), t(`status.${g.adults}`), STATUS_TONE[g.adults]),
      guideTile(t('guide.kids'), t(`status.${g.kids}`), STATUS_TONE[g.kids]),
      guideTile(t('guide.sensitive'), t(`status.${g.sensitive}`), STATUS_TONE[g.sensitive]),
      guideTile(t('guide.mask'), t(`mask.${g.mask}`), MASK_TONE[g.mask]),
      guideTile(t('guide.windows'), t(`windows.${g.windows}`), WINDOW_TONE[g.windows])));
}

// ---------- charts ----------
const chartCard = (title, sub, ...rest) => card('chart-card', h('h2', {}, title), h('p', { class: 'sub' }, sub), ...rest);

function dailyTable(series) {
  const days = new Map();
  series.time.forEach((iso, i) => {
    const v = series.pm25[i];
    if (!Number.isFinite(v)) return;
    const key = iso.slice(0, 10);
    days.set(key, [...(days.get(key) || []), v]);
  });
  const rows = [...days.entries()].map(([key, vals]) => {
    const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    return h('tr', {}, h('th', { scope: 'row' }, formatDay(`${key}T12:00`)), h('td', {}, Math.round(Math.min(...vals))), h('td', {}, avg), h('td', {}, Math.round(Math.max(...vals))));
  });
  return h('details', { class: 'data-table' },
    h('summary', {}, t('chart.table.show')),
    h('table', {}, h('thead', {}, h('tr', {}, ['day', 'min', 'avg', 'max'].map((k) => h('th', { scope: 'col' }, t(`chart.table.${k}`))))), h('tbody', {}, rows)));
}

function trendCard(air) {
  const { series } = air;
  const finite = series.pm25.filter(Number.isFinite);
  const box = h('div', { class: 'chart-box' });
  const dayStarts = series.time
    .map((iso, index) => ({ iso, index }))
    .filter(({ iso, index }) => index === 0 || iso.slice(11, 13) === '00')
    .map(({ iso, index }) => ({ index, text: formatDay(iso) }));
  responsive(box, (width) => lineChart({
    width, values: series.pm25, nowIndex: series.nowIndex, dayStarts, stops: PM25_STOPS, unit: t('unit.ugm3'),
    ref: { value: 15, label: t('chart.trend.who') },
    formatTip: (i) => `${formatDayTime(series.time[i])}: ${series.pm25[i]} ${t('unit.ugm3')}`,
    label: t('chart.trend.aria', { min: Math.round(Math.min(...finite)), max: Math.round(Math.max(...finite)) }),
    words: { now: t('chart.trend.now'), past: t('chart.trend.past'), forecast: t('chart.trend.forecast') },
  }));
  const el = chartCard(t('chart.trend.title'), t('chart.trend.sub'), box, dailyTable(series));
  el.classList.add('span-2');
  return el;
}

function nextCard(air) {
  const { series, outlook } = air;
  const slice = series.time.slice(series.nowIndex, series.nowIndex + 24);
  const items = slice.map((iso, i) => {
    const value = series.pm25[series.nowIndex + i];
    return { value: Number.isFinite(value) ? value : 0, color: colorForPm25(value), tip: `${formatTime(iso)}: ${value} ${t('unit.ugm3')}`, tick: i % 3 === 0 ? formatHour(iso) : '' };
  });
  const fromIndex = outlook.best ? series.time.indexOf(outlook.best.start) - series.nowIndex : -1;
  const window = (w) => `${formatTime(w.start)}–${formatTime(w.end)}`;
  const box = h('div', { class: 'chart-box' });
  responsive(box, (width) => barChart({
    width, items, unit: t('unit.ugm3'), label: t('chart.next.aria'), highlightLabel: '',
    highlight: fromIndex >= 0 ? { from: fromIndex, to: fromIndex + 2 } : null,
  }));
  return chartCard(t('chart.next.title'), t('chart.next.sub'), box,
    outlook.best && h('div', { class: 'chips' },
      pill(t('chart.next.best', { window: window(outlook.best) }), 'good'),
      pill(t('chart.next.worst', { window: window(outlook.worst) }), 'bad')));
}

function pollutantCard(air) {
  const maxRatio = Math.max(...air.pollutants.map((p) => p.ratio));
  const box = h('div', { class: 'chart-box' });
  responsive(box, (width) => hbarChart({
    width, max: niceMax(Math.max(2, maxRatio * 1.05)), marker: { value: 1, label: t('chart.poll.guideline') }, label: t('chart.poll.aria'),
    rows: air.pollutants.map((p) => ({
      label: p.label, value: p.ratio, color: ratioColor(p.ratio), valueLabel: `${p.ratio}×`,
      tip: `${p.label}: ${p.value} ${t('unit.ugm3')} (WHO ${p.who})`,
    })),
  }));
  return chartCard(t('chart.poll.title'), t('chart.poll.sub'), box);
}

/** Average PM2.5 for each hour of the day across the six days of data: shows the daily rhythm of smog. */
function rhythmCard(air) {
  const sums = Array.from({ length: 24 }, () => []);
  air.series.time.forEach((iso, i) => {
    const v = air.series.pm25[i];
    if (Number.isFinite(v)) sums[Number(iso.slice(11, 13))].push(v);
  });
  const items = sums.map((vals, hour) => {
    const avg = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
    const iso = `2026-01-01T${String(hour).padStart(2, '0')}:00`;
    return { value: avg, color: colorForPm25(avg), tip: `${formatTime(iso)}: ${avg} ${t('unit.ugm3')}`, tick: hour % 3 === 0 ? formatHour(iso) : '' };
  });
  const box = h('div', { class: 'chart-box' });
  responsive(box, (width) => barChart({ width, items, unit: t('unit.ugm3'), label: t('chart.rhythm.aria'), highlightLabel: '', highlight: null }));
  const el = chartCard(t('chart.rhythm.title'), t('chart.rhythm.sub'), box);
  el.classList.add('span-2');
  return el;
}

function commuteChart(width, data) {
  const mine = state.profile.commute;
  const car = data.footprint.find((r) => r.mode === 'car').kgPerDay || 1;
  const tone = (r) => (r.mode === mine ? COLORS.blue : r.kgPerDay / car <= 0.2 ? COLORS.green : r.kgPerDay / car <= 0.55 ? COLORS.yellow : COLORS.red);
  return hbarChart({
    width, max: niceMax(Math.max(...data.footprint.map((r) => r.kgPerDay), 0.5)), label: t('chart.commute.aria'),
    rows: data.footprint.map((r) => ({
      label: r.mode === mine ? `${t(`mode.${r.mode}`)} · ${t('chart.commute.you')}` : t(`mode.${r.mode}`),
      strong: r.mode === mine, value: r.kgPerDay, color: tone(r), valueLabel: `${r.kgPerDay} kg`,
    })),
  });
}

function commuteCard() {
  const box = h('div', { class: 'chart-box' });
  const note = h('p', { class: 'save-note' });
  const kmLabel = h('span', { class: 'km-label' });
  let data = null;
  let timer;
  const chart = responsive(box, (width) => (data ? commuteChart(width, data) : h('div')));

  const load = async () => {
    kmLabel.textContent = t('chart.commute.km', { km: state.profile.commuteKm });
    try {
      data = await api.impact(state.profile.commuteKm, state.profile.commute);
      note.textContent = data.saving && data.saving.kgPerMonth > 0 ? t('chart.commute.save', { co2: data.saving.kgPerMonth }) : '';
      chart.redraw();
    } catch {
      note.textContent = '';
    }
  };
  const slider = h('input', {
    type: 'range', min: 1, max: 40, value: state.profile.commuteKm, 'aria-label': t('profile.km'),
    onInput: (e) => {
      state.profile.commuteKm = Number(e.target.value);
      persist();
      kmLabel.textContent = t('chart.commute.km', { km: state.profile.commuteKm });
      clearTimeout(timer);
      timer = setTimeout(load, 220);
    },
  });
  load();
  const el = chartCard(t('chart.commute.title'), t('chart.commute.sub'), h('div', { class: 'slider-row' }, kmLabel, slider), box, note);
  el.classList.add('span-md');
  return el;
}

function about() {
  return h('details', { class: 'about' }, h('summary', {}, t('about.title')), h('p', {}, t('about.1')), h('p', {}, t('about.2')), h('p', {}, t('about.3')));
}
