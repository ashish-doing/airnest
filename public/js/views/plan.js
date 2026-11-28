import { h } from '../dom.js';
import { t, getLang } from '../i18n.js';
import { state, persist, locationKey, placeLabel } from '../state.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { card, loadingCard, errorCard, errorMessage, field, toggleRow, pill } from './shared.js';

const COMMUTES = ['car', 'twowheeler', 'bus', 'metro', 'walk', 'cycle', 'wfh'];
const COOKING = ['lpg', 'png', 'induction', 'biomass'];

const planKey = () => JSON.stringify([locationKey(), state.profile, getLang()]);

function select(id, options, current, labelOf, onChange) {
  return h('select', { id, onChange: (e) => onChange(e.target.value) },
    options.map((o) => h('option', { value: o, selected: o === current || null }, labelOf(o))));
}

function profileForm(onChange) {
  const p = state.profile;
  const set = (key, value) => { p[key] = value; persist(); onChange(); };
  return card('profile',
    h('h2', {}, t('plan.household')),
    toggleRow(t('profile.kids'), p.kids, (v) => set('kids', v)),
    toggleRow(t('profile.elderly'), p.elderly, (v) => set('elderly', v)),
    toggleRow(t('profile.respiratory'), p.respiratory, (v) => set('respiratory', v)),
    toggleRow(t('profile.purifier'), p.purifier, (v) => set('purifier', v)),
    field(t('profile.commute'), (id) => select(id, COMMUTES, p.commute, (m) => t(`mode.${m}`), (v) => set('commute', v))),
    field(t('profile.km'), (id) => h('input', { id, type: 'number', min: 0, max: 100, step: 1, value: p.commuteKm, inputmode: 'numeric', onChange: (e) => set('commuteKm', Math.max(0, Math.min(100, Number(e.target.value) || 0))) })),
    field(t('profile.cooking'), (id) => select(id, COOKING, p.cooking, (c) => t(`cook.${c}`), (v) => set('cooking', v))),
    h('p', { class: 'fine' }, t('plan.private')));
}

function section(cls, title, items) {
  return card(`plan-section ${cls}`,
    h('h2', {}, title),
    h('ul', { class: 'plan-list' }, items.map((item) =>
      h('li', {},
        h('div', { class: 'plan-item-head' }, h('p', { class: 'plan-title' }, item.title), pill(t(`impact.${item.impact}`), `impact-${item.impact}`)),
        h('p', { class: 'plan-why' }, item.why)))));
}

function planView(result, ctx) {
  const { plan, source } = result;
  return [
    card('plan-head',
      h('div', { class: 'source-badge' }, icon('spark', 16), t(source === 'ai' ? 'plan.source.ai' : 'plan.source.rules')),
      h('h2', { class: 'plan-headline' }, plan.headline),
      h('p', { class: 'lede' }, plan.summary)),
    section('routine', t('plan.routine'), plan.routine),
    section('indoor', t('plan.indoor'), plan.indoor),
    section('alt', t('plan.alt'), plan.alternatives),
    card('plan-section tip',
      h('h2', {}, t('plan.tip')),
      h('p', {}, plan.communityTip || t('plan.tipDefault')),
      h('a', { class: 'btn primary', href: '#/community' }, icon('community', 18), t('plan.tipCta'))),
    h('p', { class: 'fine center' }, t('plan.disclaimer')),
  ];
}

export function renderPlan(root, ctx) {
  const out = h('div', { class: 'plan-out' });
  const button = h('button', { class: 'btn primary wide', type: 'button' }, t('plan.build'));

  async function generate() {
    button.disabled = true;
    out.replaceChildren(loadingCard(t('plan.loading')));
    try {
      const result = await api.plan(state.location, state.profile, getLang());
      state.plan = result;
      state.planKey = planKey();
      out.replaceChildren(...planView(result, ctx));
      button.textContent = t('plan.update');
    } catch (err) {
      out.replaceChildren(errorCard(errorMessage(err, 'plan.failed'), generate));
    } finally {
      button.disabled = false;
    }
  }
  button.addEventListener('click', generate);

  root.replaceChildren(
    h('div', { class: 'page-head' }, h('h1', {}, t('plan.title')), h('p', { class: 'place' }, icon('pin', 16), placeLabel())),
    h('div', { class: 'plan-layout' },
      h('div', { class: 'plan-side' }, profileForm(() => {}), button),
      out));

  if (state.plan && state.planKey === planKey()) {
    out.replaceChildren(...planView(state.plan, ctx));
    button.textContent = t('plan.update');
  } else {
    generate();
  }
}
