import { h } from '../dom.js';
import { t, formatDate } from '../i18n.js';
import { state, placeLabel } from '../state.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { hbarChart, responsive, niceMax, COLORS } from '../charts.js';
import { card, loadingCard, errorCard, errorMessage, field, honeypot, pill, toast } from './shared.js';

const KINDS = ['society', 'neighbourhood', 'school', 'workplace', 'ward'];
const CATEGORIES = ['waste_burning', 'construction_dust', 'traffic_jam', 'industrial_smoke', 'biomass_smoke', 'other'];
const ACTION_TYPES = ['carpool', 'tree_planting', 'dust_control', 'awareness', 'cleanup', 'purifier_share'];
const CATEGORY_COLOR = { waste_burning: COLORS.red, construction_dust: COLORS.yellow, traffic_jam: COLORS.blue, industrial_smoke: '#A50E0E', biomass_smoke: '#FA7B17', other: '#9AA0A6' };

export function renderCommunity(root, ctx, nestId) {
  return nestId ? renderNest(root, ctx, nestId) : renderList(root, ctx);
}

/** Runs a form submit with a disabled button and clear error toasts. */
function submitting(form, work) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    try {
      await work(new FormData(form));
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      button.disabled = false;
    }
  });
}

const select = (id, name, options, labelOf) => h('select', { id, name }, options.map((o) => h('option', { value: o }, labelOf(o))));

// ---------- list of nests ----------
async function renderList(root, ctx) {
  root.replaceChildren(loadingCard(t('common.loading')));
  const head = h('div', { class: 'page-head' }, h('h1', {}, t('community.title')), h('p', { class: 'lede' }, t('community.sub')));
  if (state.location.isGeo) {
    root.replaceChildren(head, card('state-card', icon('pin', 28), h('p', {}, t('community.needCity'))));
    return;
  }
  const city = state.location.name;
  let nests;
  let me;
  let health;
  try {
    [{ nests }, me, health] = await Promise.all([api.nests(city), api.me(), ctx.health()]);
  } catch (err) {
    root.replaceChildren(head, errorCard(errorMessage(err, 'community.failed'), () => renderList(root, ctx)));
    return;
  }

  const demo = health && health.store === 'memory' ? h('p', { class: 'notice' }, t('community.demo')) : null;
  root.replaceChildren(head, demo, meRow(me.handle, () => renderList(root, ctx)), createForm(city, ctx),
    h('h2', { class: 'section-title' }, t('community.in', { city })),
    nests.length
      ? h('div', { class: 'nest-grid' }, nests.map(nestCard))
      : card('state-card', icon('community', 28), h('p', {}, t('community.empty', { city }))));
}

function meRow(handle, refresh) {
  const form = h('form', { class: 'me-form', hidden: true },
    h('label', { class: 'sr-only', for: 'handle' }, t('me.label')),
    h('input', { id: 'handle', name: 'handle', type: 'text', minlength: 3, maxlength: 24, value: handle, required: true }),
    h('button', { class: 'btn primary', type: 'submit' }, t('me.save')));
  submitting(form, async (fd) => { await api.setHandle(fd.get('handle')); refresh(); });
  const toggle = h('button', { class: 'btn text', type: 'button', onClick: () => { form.hidden = !form.hidden; if (!form.hidden) form.querySelector('input').focus(); } }, t('me.change'));
  return h('div', { class: 'me-row' }, h('p', {}, t('me.as', { handle })), toggle, form);
}

function createForm(city, ctx) {
  const form = h('form', { class: 'stack', novalidate: false },
    field(t('nest.name'), (id) => h('input', { id, name: 'name', type: 'text', required: true, minlength: 3, maxlength: 50 })),
    field(t('nest.locality'), (id) => h('input', { id, name: 'locality', type: 'text', required: true, minlength: 2, maxlength: 60 })),
    field(t('nest.kind'), (id) => select(id, 'kind', KINDS, (k) => t(`kind.${k}`))),
    field(t('nest.desc'), (id) => h('textarea', { id, name: 'description', maxlength: 200, rows: 2 }), t('common.optional')),
    honeypot(),
    h('button', { class: 'btn primary', type: 'submit' }, icon('add', 18), t('nest.create')));
  submitting(form, async (fd) => {
    try {
      const { nest } = await api.createNest({
        name: fd.get('name'), city, locality: fd.get('locality'), kind: fd.get('kind'), description: fd.get('description') || '',
        lat: state.location.lat, lon: state.location.lon, website: fd.get('website') || '',
      });
      ctx.navigate(`#/community/${nest.id}`);
    } catch (err) {
      if (err.status === 409 && err.data.nestId) {
        toast(t('nest.exists'));
        ctx.navigate(`#/community/${err.data.nestId}`);
        return;
      }
      throw err;
    }
  });
  return h('details', { class: 'card form-card' }, h('summary', {}, icon('add', 18), t('nest.new', { city })), form);
}

function nestCard(n) {
  return h('a', { class: 'nest-card', href: `#/community/${n.id}` },
    h('div', { class: 'nest-card-head' }, h('h3', {}, n.name), n.joined ? pill(t('nest.joined'), 'good') : null),
    h('p', { class: 'muted' }, `${n.locality} · ${t(`kind.${n.kind}`)}`),
    h('div', { class: 'chips' }, pill(t('nest.members', { n: n.members })), pill(t('nest.reports', { n: n.openReports })), pill(t('nest.actions', { n: n.upcomingActions }))));
}

// ---------- one nest ----------
async function renderNest(root, ctx, id) {
  root.replaceChildren(loadingCard(t('common.loading')));
  let data;
  try {
    data = await api.nest(id);
  } catch (err) {
    root.replaceChildren(errorCard(errorMessage(err, 'community.failed'), () => renderNest(root, ctx, id)));
    return;
  }
  const { nest, reports, actions, stats } = data;
  const refresh = () => renderNest(root, ctx, id);
  const airChip = h('span');

  api.air({ lat: nest.lat, lon: nest.lon, name: nest.city }).then((air) => {
    airChip.replaceWith(pill(t('nest.air', { value: air.naqi.value, category: t(`band.${air.naqi.band.key}`) }), `tone-${air.naqi.band.key} air`));
  }).catch(() => {});

  const toggleMembership = async () => {
    try {
      await (nest.joined ? api.leave(id) : api.join(id));
      refresh();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const header = card('nest-head',
    h('a', { class: 'back', href: '#/community' }, icon('back', 18), t('nest.back')),
    h('div', { class: 'nest-title' },
      h('div', {}, h('h1', {}, nest.name), h('p', { class: 'muted' }, `${nest.locality}, ${nest.city} · ${t(`kind.${nest.kind}`)}`)),
      h('button', { class: `btn ${nest.joined ? '' : 'primary'}`, type: 'button', onClick: toggleMembership }, nest.joined ? t('nest.leave') : t('nest.join'))),
    nest.description ? h('p', { class: 'lede' }, nest.description) : null,
    h('div', { class: 'chips' }, pill(t('nest.members', { n: nest.members })), pill(t('nest.actions', { n: nest.upcomingActions })), airChip));

  root.replaceChildren(header, h('div', { class: 'nest-layout' },
    h('div', { class: 'stack-lg' }, reportsCard(nest, reports, refresh)),
    h('div', { class: 'stack-lg' }, statsCard(stats), actionsCard(nest, actions, refresh))));
}

function reportItem(report, nest, refresh) {
  const verified = report.confirmations >= 2;
  const confirm = async () => {
    try { await api.confirm(report.id); refresh(); } catch (err) { toast(errorMessage(err), 'error'); }
  };
  const canConfirm = nest.joined && !report.mine && !report.confirmedByMe;
  return h('li', { class: `report sev-${report.severity}` },
    h('div', { class: 'report-head' }, h('p', { class: 'report-title' }, t(`cat.${report.category}`)), pill(t(`sev.${report.severity}`), `sev-pill-${report.severity}`)),
    h('p', { class: 'muted' }, `${report.place} · ${report.author} · ${formatDate(report.createdAt)}`),
    report.note ? h('p', {}, report.note) : null,
    h('div', { class: 'report-foot' },
      verified ? pill(t('report.verified'), 'good') : null,
      h('span', { class: 'muted' }, t('report.confirmations', { n: report.confirmations })),
      report.mine ? pill(t('report.mine')) : null,
      canConfirm ? h('button', { class: 'btn small', type: 'button', onClick: confirm }, icon('thumb', 16), t('report.confirm')) : null,
      report.confirmedByMe ? pill(t('report.confirmed'), 'good') : null));
}

function reportForm(nest, refresh) {
  const form = h('form', { class: 'stack' },
    field(t('report.category'), (id) => select(id, 'category', CATEGORIES, (c) => t(`cat.${c}`))),
    field(t('report.severity'), (id) => h('select', { id, name: 'severity' }, [1, 2, 3].map((n) => h('option', { value: n, selected: n === 2 || null }, t(`sev.${n}`))))),
    field(t('report.place'), (id) => h('input', { id, name: 'place', type: 'text', required: true, minlength: 2, maxlength: 60 })),
    field(t('report.note'), (id) => h('input', { id, name: 'note', type: 'text', maxlength: 160 }), t('common.optional')),
    honeypot(),
    h('button', { class: 'btn primary', type: 'submit' }, t('report.submit')));
  submitting(form, async (fd) => {
    await api.report(nest.id, { category: fd.get('category'), severity: Number(fd.get('severity')), place: fd.get('place'), note: fd.get('note') || '', website: fd.get('website') || '' });
    toast(t('form.saved'));
    refresh();
  });
  return h('details', { class: 'form-card inline' }, h('summary', {}, icon('add', 18), t('reports.add')), form);
}

function reportsCard(nest, reports, refresh) {
  return card('',
    h('h2', {}, t('reports.title')), h('p', { class: 'sub' }, t('reports.sub')),
    nest.joined ? reportForm(nest, refresh) : h('p', { class: 'notice' }, t('joinFirst')),
    reports.length ? h('ul', { class: 'report-list' }, reports.map((r) => reportItem(r, nest, refresh))) : h('p', { class: 'empty' }, t('reports.empty')));
}

function statsCard(stats) {
  const rows = Object.entries(stats.byCategory).sort((a, b) => b[1] - a[1]);
  const box = h('div', { class: 'chart-box' });
  if (rows.length) {
    responsive(box, (width) => hbarChart({
      width, max: niceMax(Math.max(...rows.map((r) => r[1]), 3)), label: t('stats.aria'),
      rows: rows.map(([cat, n]) => ({ label: t(`cat.${cat}`), value: n, color: CATEGORY_COLOR[cat] || COLORS.blue, valueLabel: String(n) })),
    }));
  }
  return card('chart-card', h('h2', {}, t('stats.title')), h('p', { class: 'sub' }, t('stats.sub')),
    rows.length ? box : h('p', { class: 'empty' }, t('stats.empty')),
    stats.verified ? pill(t('stats.verified', { n: stats.verified }), 'good') : null);
}

function actionItem(action, nest, refresh) {
  const toggle = async () => {
    try { await api.rsvp(action.id); refresh(); } catch (err) { toast(errorMessage(err), 'error'); }
  };
  return h('li', { class: 'action' },
    h('div', { class: 'action-head' }, pill(t(`acttype.${action.type}`), 'blue'), h('p', { class: 'action-title' }, action.title)),
    h('p', { class: 'muted' }, h('span', { class: 'inline-icon' }, icon('event', 16)), `${formatDate(action.startsAt)} · ${action.place}`),
    h('div', { class: 'report-foot' },
      h('span', { class: 'muted' }, t('action.going', { n: action.rsvps })),
      nest.joined ? h('button', { class: `btn small ${action.joinedByMe ? '' : 'primary'}`, type: 'button', 'aria-pressed': String(action.joinedByMe), onClick: toggle }, action.joinedByMe ? t('action.rsvped') : t('action.rsvp')) : null));
}

function actionForm(nest, refresh) {
  const form = h('form', { class: 'stack' },
    field(t('action.type'), (id) => select(id, 'type', ACTION_TYPES, (a) => t(`acttype.${a}`))),
    field(t('action.title'), (id) => h('input', { id, name: 'title', type: 'text', required: true, minlength: 4, maxlength: 70 })),
    field(t('action.place'), (id) => h('input', { id, name: 'place', type: 'text', required: true, minlength: 2, maxlength: 60 })),
    field(t('action.when'), (id) => h('input', { id, name: 'when', type: 'datetime-local', required: true })),
    honeypot(),
    h('button', { class: 'btn primary', type: 'submit' }, t('action.submit')));
  submitting(form, async (fd) => {
    await api.action(nest.id, { type: fd.get('type'), title: fd.get('title'), place: fd.get('place'), startsAt: new Date(fd.get('when')).getTime(), website: fd.get('website') || '' });
    toast(t('form.saved'));
    refresh();
  });
  return h('details', { class: 'form-card inline' }, h('summary', {}, icon('add', 18), t('action.add')), form);
}

function actionsCard(nest, actions, refresh) {
  return card('',
    h('h2', {}, t('actions.title')), h('p', { class: 'sub' }, t('actions.sub')),
    nest.joined ? actionForm(nest, refresh) : null,
    actions.length ? h('ul', { class: 'action-list' }, actions.map((a) => actionItem(a, nest, refresh))) : h('p', { class: 'empty' }, t('actions.empty')));
}
