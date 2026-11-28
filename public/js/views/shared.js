import { h } from '../dom.js';
import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { ApiError } from '../api.js';

export const card = (cls, ...kids) => h('section', { class: `card ${cls || ''}`.trim() }, ...kids);

/** Loading state. After a few seconds it explains that a free server may be waking up. */
export function loadingCard(message) {
  const wake = h('p', { class: 'fine', hidden: true }, t('common.wake'));
  const node = card('state-card', h('div', { class: 'spinner', role: 'status', 'aria-label': message }), h('p', {}, message), wake);
  setTimeout(() => { if (node.isConnected) wake.hidden = false; }, 6000);
  return node;
}

export function errorMessage(err, fallbackKey) {
  if (err instanceof ApiError && err.status === 0) return t('common.offline');
  if (err instanceof ApiError && err.message && err.status < 500 && err.status !== 429 && err.status !== 0) return err.message;
  return err && err.status === 429 ? err.message : t(fallbackKey || 'common.error');
}

export function errorCard(message, onRetry) {
  return card('state-card', icon('warn', 28), h('p', {}, message), onRetry && h('button', { class: 'btn', type: 'button', onClick: onRetry }, t('common.retry')));
}

export function toast(message, kind = 'info') {
  const host = document.getElementById('toasts');
  if (!host) return;
  const node = h('div', { class: `toast ${kind}` }, message);
  host.append(node);
  setTimeout(() => node.remove(), 4200);
}

/** Label + control wrapper with a real <label for>. */
let fieldId = 0;
export function field(labelText, makeControl, hint) {
  fieldId += 1;
  const id = `f${fieldId}`;
  const control = makeControl(id);
  return h('div', { class: 'field' }, h('label', { for: id }, labelText, hint ? h('span', { class: 'hint' }, ` (${hint})`) : null), control);
}

export const honeypot = () => h('div', { class: 'hp', 'aria-hidden': 'true' }, h('label', {}, 'Website', h('input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off' })));

export const pill = (text, cls = '') => h('span', { class: `pill ${cls}`.trim() }, text);

export function toggleRow(labelText, checked, onChange) {
  fieldId += 1;
  const id = `f${fieldId}`;
  return h('div', { class: 'check' },
    h('input', { type: 'checkbox', id, checked: checked || null, onChange: (e) => onChange(e.target.checked) }),
    h('label', { for: id }, labelText));
}
