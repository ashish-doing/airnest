// Dependency-free SVG charts. Every chart is drawn at the real pixel width of its container
// (so text stays readable on phones), re-drawn on resize, and carries an accessible description.
import { h, svg } from './dom.js';

export const COLORS = { blue: '#4285F4', red: '#EA4335', yellow: '#FBBC04', green: '#34A853' };

// CPCB PM2.5 bands (24 h) used to colour the trend line by how bad the air is.
export const PM25_STOPS = [
  { upTo: 30, color: '#34A853' }, { upTo: 60, color: '#9AC93C' }, { upTo: 90, color: '#FBBC04' },
  { upTo: 120, color: '#FA7B17' }, { upTo: 250, color: '#EA4335' }, { upTo: Infinity, color: '#A50E0E' },
];
export const colorForPm25 = (v) => (PM25_STOPS.find((s) => v <= s.upTo) || PM25_STOPS[PM25_STOPS.length - 1]).color;
export const ratioColor = (r) => (r <= 1 ? '#34A853' : r <= 2 ? '#FBBC04' : r <= 4 ? '#FA7B17' : r <= 8 ? '#EA4335' : '#A50E0E');

// ---------- helpers ----------
let uid = 0;
const nextId = (p) => `${p}${(uid += 1)}`;

export function niceMax(v) {
  if (!(v > 0)) return 10;
  const mag = 10 ** Math.floor(Math.log10(v));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].map((m) => m * mag).find((c) => c >= v)) || v;
}

let tipEl;
function tooltip() {
  if (!tipEl) {
    tipEl = h('div', { class: 'tooltip', role: 'presentation' });
    document.body.append(tipEl);
  }
  return tipEl;
}
function showTip(text, x, y) {
  const el = tooltip();
  el.textContent = text;
  el.classList.add('show');
  const w = el.offsetWidth;
  el.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2))}px`;
  el.style.top = `${Math.max(8, y - el.offsetHeight - 14)}px`;
}
const hideTip = () => tooltip().classList.remove('show');

/** Draw `draw(width)` into `container` now and whenever its width changes. Returns { redraw }. */
export function responsive(container, draw) {
  let lastWidth = 0;
  const render = () => {
    const width = Math.floor(container.clientWidth);
    if (width < 120 || width === lastWidth) return;
    lastWidth = width;
    container.replaceChildren(draw(width));
  };
  const redraw = () => {
    lastWidth = 0;
    render();
  };
  if (typeof ResizeObserver === 'undefined') {
    container.replaceChildren(draw(Math.max(320, container.clientWidth || 320)));
    return { redraw: () => container.replaceChildren(draw(Math.max(320, container.clientWidth || 320))) };
  }
  let frame = 0;
  const observer = new ResizeObserver(() => {
    if (!container.isConnected) return observer.disconnect();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  });
  observer.observe(container);
  return { redraw };
}

const root = (width, height, label) => svg('svg', { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': label, class: 'chart' });

// ---------- gauge ----------
const polar = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
const arcPath = (cx, cy, r, a0, a1) => {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

/** Semicircle gauge split into the real category bands, with a marker at `value`. */
export function gaugeChart({ width, value, max, bands, label, caption, captionColor, captionClass = '' }) {
  const size = Math.min(width, 340);
  const height = size * 0.66;
  const cx = size / 2;
  const cy = size * 0.55;
  const r = size * 0.4;
  const stroke = Math.max(12, size * 0.055);
  const gap = 1.6;
  const el = root(size, height, label);
  let prev = 0;
  for (const band of bands) {
    const a0 = 180 + (prev / max) * 180 + gap / 2;
    const a1 = 180 + (Math.min(band.max, max) / max) * 180 - gap / 2;
    el.append(svg('path', { d: arcPath(cx, cy, r, a0, a1), fill: 'none', stroke: band.color, 'stroke-width': stroke, opacity: value <= band.max && value > prev ? 1 : 0.38 }));
    prev = band.max;
  }
  const angle = 180 + (Math.min(value, max) / max) * 180;
  const [mx, my] = polar(cx, cy, r, angle);
  el.append(svg('circle', { cx: mx, cy: my, r: stroke * 0.8, fill: '#fff', stroke: captionColor, 'stroke-width': 3 }));
  el.append(svg('text', { x: cx, y: cy - r * 0.05, 'text-anchor': 'middle', class: 'gauge-value', 'font-size': size * 0.2 }, String(value)));
  el.append(svg('text', { x: cx, y: cy + size * 0.095, 'text-anchor': 'middle', class: `gauge-caption ${captionClass}`, 'font-size': size * 0.058 }, caption));
  el.append(svg('text', { x: cx - r, y: cy + stroke * 1.9, 'text-anchor': 'middle', class: 'ax' }, '0'));
  el.append(svg('text', { x: cx + r, y: cy + stroke * 1.9, 'text-anchor': 'middle', class: 'ax' }, String(max)));
  return el;
}

// ---------- line chart ----------
/**
 * Single-series line over time with a gradient that follows `stops`, a past/forecast split,
 * a reference line and hover tooltips.
 */
export function lineChart({ width, height = 270, values, nowIndex, dayStarts, stops, ref, unit, formatTip, label, words }) {
  const m = { l: 40, r: 14, t: 22, b: 30 };
  const iw = width - m.l - m.r;
  const ih = height - m.t - m.b;
  const finite = values.filter((v) => Number.isFinite(v));
  const yMax = niceMax(Math.max(...finite, ref ? ref.value * 1.4 : 0));
  const x = (i) => m.l + (i / (values.length - 1)) * iw;
  const y = (v) => m.t + ih - (v / yMax) * ih;
  const el = root(width, height, label);
  const gid = nextId('lg');

  // gradient by value: stops are placed at the y position of each threshold
  const defs = svg('defs');
  const grad = svg('linearGradient', { id: gid, gradientUnits: 'userSpaceOnUse', x1: 0, y1: m.t, x2: 0, y2: m.t + ih });
  const ordered = [...stops].reverse();
  const offsetFor = (v) => Math.min(1, Math.max(0, (y(Math.min(v, yMax)) - m.t) / ih));
  for (let i = 0; i < ordered.length; i += 1) {
    const stop = ordered[i];
    const lower = stops[stops.indexOf(stop) - 1];
    const top = Number.isFinite(stop.upTo) ? offsetFor(stop.upTo) : 0;
    const bottom = lower ? offsetFor(lower.upTo) : 1;
    grad.append(svg('stop', { offset: top, 'stop-color': stop.color }), svg('stop', { offset: bottom, 'stop-color': stop.color }));
  }
  defs.append(grad);
  el.append(defs);

  // grid + y labels
  for (let i = 0; i <= 4; i += 1) {
    const v = (yMax / 4) * i;
    el.append(svg('line', { x1: m.l, x2: width - m.r, y1: y(v), y2: y(v), class: 'grid' }));
    el.append(svg('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'ax' }, String(Math.round(v))));
  }
  el.append(svg('text', { x: m.l - 8, y: m.t - 9, 'text-anchor': 'end', class: 'ax unit' }, unit));

  // day separators and labels
  dayStarts.forEach(({ index, text }, i) => {
    const next = dayStarts[i + 1] ? dayStarts[i + 1].index : values.length - 1;
    if (index > 0) el.append(svg('line', { x1: x(index), x2: x(index), y1: m.t, y2: m.t + ih, class: 'day-line' }));
    el.append(svg('text', { x: (x(index) + x(next)) / 2, y: height - 8, 'text-anchor': 'middle', class: 'ax' }, text));
  });

  // forecast shading
  el.append(svg('rect', { x: x(nowIndex), y: m.t, width: Math.max(0, width - m.r - x(nowIndex)), height: ih, class: 'forecast-bg' }));

  // line (breaks on gaps)
  let d = '';
  let pen = false;
  values.forEach((v, i) => {
    if (!Number.isFinite(v)) { pen = false; return; }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
    pen = true;
  });
  const area = `${d}L${x(values.length - 1).toFixed(1)} ${y(0)}L${x(0).toFixed(1)} ${y(0)}Z`;
  el.append(svg('path', { d: area, fill: `url(#${gid})`, opacity: 0.13 }));
  el.append(svg('path', { d, fill: 'none', stroke: `url(#${gid})`, 'stroke-width': 2.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));

  if (ref) {
    el.append(svg('line', { x1: m.l, x2: width - m.r, y1: y(ref.value), y2: y(ref.value), class: 'ref-line' }));
    el.append(svg('text', { x: m.l + 6, y: y(ref.value) - 6, class: 'ref-text' }, ref.label));
  }

  // now marker
  el.append(svg('line', { x1: x(nowIndex), x2: x(nowIndex), y1: m.t - 4, y2: m.t + ih, class: 'now-line' }));
  el.append(svg('circle', { cx: x(nowIndex), cy: y(values[nowIndex]), r: 5.5, fill: '#fff', stroke: colorForStops(stops, values[nowIndex]), 'stroke-width': 3 }));
  el.append(svg('text', { x: x(nowIndex), y: m.t - 9, 'text-anchor': 'middle', class: 'ax strong' }, words.now));
  if (x(nowIndex) - m.l > 70) el.append(svg('text', { x: x(nowIndex) - 8, y: m.t + 12, 'text-anchor': 'end', class: 'ax faint' }, words.past));
  if (width - m.r - x(nowIndex) > 80) el.append(svg('text', { x: x(nowIndex) + 8, y: m.t + 12, class: 'ax faint' }, words.forecast));

  // hover
  const cursor = svg('line', { class: 'cursor', y1: m.t, y2: m.t + ih, visibility: 'hidden' });
  const dot = svg('circle', { r: 4.5, class: 'cursor-dot', visibility: 'hidden' });
  const hit = svg('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent' });
  const move = (event) => {
    const box = el.getBoundingClientRect();
    const i = Math.max(0, Math.min(values.length - 1, Math.round(((event.clientX - box.left - m.l) / iw) * (values.length - 1))));
    if (!Number.isFinite(values[i])) return;
    cursor.setAttribute('x1', x(i)); cursor.setAttribute('x2', x(i));
    dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(values[i]));
    dot.setAttribute('fill', colorForStops(stops, values[i]));
    cursor.setAttribute('visibility', 'visible'); dot.setAttribute('visibility', 'visible');
    showTip(formatTip(i), event.clientX, event.clientY);
  };
  const leave = () => { cursor.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); hideTip(); };
  hit.addEventListener('pointermove', move);
  hit.addEventListener('pointerleave', leave);
  hit.addEventListener('pointerdown', move);
  el.append(cursor, dot, hit);
  return el;
}

const colorForStops = (stops, v) => (stops.find((s) => v <= s.upTo) || stops[stops.length - 1]).color;

// ---------- vertical bars ----------
/** Bars with sparse x labels and an optional highlighted window of indexes. */
export function barChart({ width, height = 230, items, highlight, label, unit, highlightLabel }) {
  const m = { l: 36, r: 8, t: 26, b: 28 };
  const iw = width - m.l - m.r;
  const ih = height - m.t - m.b;
  const yMax = niceMax(Math.max(...items.map((i) => i.value)));
  const step = iw / items.length;
  const bw = Math.max(3, step * 0.68);
  const y = (v) => m.t + ih - (v / yMax) * ih;
  const el = root(width, height, label);

  for (let i = 0; i <= 3; i += 1) {
    const v = (yMax / 3) * i;
    el.append(svg('line', { x1: m.l, x2: width - m.r, y1: y(v), y2: y(v), class: 'grid' }));
    el.append(svg('text', { x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'ax' }, String(Math.round(v))));
  }
  el.append(svg('text', { x: m.l - 6, y: m.t - 12, 'text-anchor': 'end', class: 'ax unit' }, unit));

  if (highlight) {
    const x0 = m.l + highlight.from * step;
    el.append(svg('rect', { x: x0, y: m.t - 2, width: (highlight.to - highlight.from + 1) * step, height: ih + 2, rx: 6, class: 'highlight' }));
    el.append(svg('text', { x: x0 + ((highlight.to - highlight.from + 1) * step) / 2, y: m.t - 9, 'text-anchor': 'middle', class: 'ax good' }, highlightLabel));
  }
  items.forEach((item, i) => {
    const bx = m.l + i * step + (step - bw) / 2;
    const bar = svg('rect', { x: bx, y: y(item.value), width: bw, height: Math.max(1, m.t + ih - y(item.value)), rx: Math.min(4, bw / 2), fill: item.color });
    const hover = (event) => showTip(item.tip, event.clientX, event.clientY);
    bar.addEventListener('pointermove', hover);
    bar.addEventListener('pointerdown', hover);
    bar.addEventListener('pointerleave', hideTip);
    el.append(bar);
    if (item.tick) el.append(svg('text', { x: bx + bw / 2, y: height - 8, 'text-anchor': 'middle', class: 'ax' }, item.tick));
  });
  return el;
}

// ---------- horizontal bars ----------
/** Labelled horizontal bars with optional reference marker (e.g. 1x the WHO guideline). */
export function hbarChart({ width, rows, max, marker, label, rowHeight = 38 }) {
  const labelW = Math.min(132, Math.max(84, width * 0.3));
  const valueW = 74;
  const top = marker ? 22 : 4;
  const height = top + rows.length * rowHeight + 4;
  const bx = labelW + 8;
  const bw = Math.max(40, width - bx - valueW);
  const scale = (v) => (Math.min(v, max) / max) * bw;
  const el = root(width, height, label);

  rows.forEach((row, i) => {
    const cy = top + i * rowHeight + rowHeight / 2;
    el.append(svg('text', { x: labelW, y: cy + 4.5, 'text-anchor': 'end', class: `ax label${row.strong ? ' strong' : ''}` }, row.label));
    el.append(svg('rect', { x: bx, y: cy - 8, width: bw, height: 16, rx: 8, class: 'track' }));
    const bar = svg('rect', { x: bx, y: cy - 8, width: Math.max(8, scale(row.value)), height: 16, rx: 8, fill: row.color });
    if (row.tip) {
      const show = (event) => showTip(row.tip, event.clientX, event.clientY);
      bar.addEventListener('pointermove', show);
      bar.addEventListener('pointerdown', show);
      bar.addEventListener('pointerleave', hideTip);
    }
    el.append(bar);
    el.append(svg('text', { x: bx + bw + 10, y: cy + 4.5, class: `ax value${row.strong ? ' strong' : ''}` }, row.valueLabel));
  });
  if (marker) {
    const mx = bx + scale(marker.value);
    el.append(svg('line', { x1: mx, x2: mx, y1: top - 6, y2: height - 2, class: 'ref-line' }));
    el.append(svg('text', { x: mx, y: 11, 'text-anchor': 'middle', class: 'ref-text' }, marker.label));
  }
  return el;
}
