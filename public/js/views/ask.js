import { h } from '../dom.js';
import { t, getLang } from '../i18n.js';
import { state, placeLabel } from '../state.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { card, errorMessage } from './shared.js';

const SUGGESTIONS = ['ask.s1', 'ask.s2', 'ask.s3', 'ask.s4'];

export function renderAsk(root) {
  const log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite', 'aria-label': t('ask.title') });
  const bubble = (role, text, cls = '') =>
    h('div', { class: `bubble ${role} ${cls}`.trim() }, h('p', { class: 'who' }, role === 'user' ? t('ask.you') : t('ask.bot')), h('p', { class: 'msg' }, text));
  const scroll = () => { log.scrollTop = log.scrollHeight; };

  const input = h('input', { id: 'ask-input', type: 'text', maxlength: 400, autocomplete: 'off', placeholder: t('ask.placeholder'), 'aria-label': t('ask.label') });
  const sendBtn = h('button', { class: 'btn primary icon-btn', type: 'submit', 'aria-label': t('ask.send') }, icon('send', 20));

  async function send(text) {
    const question = text.trim();
    if (question.length < 2) return;
    input.value = '';
    log.append(bubble('user', question));
    const pending = bubble('bot', t('ask.thinking'), 'pending');
    log.append(pending);
    scroll();
    sendBtn.disabled = true;
    try {
      const { answer } = await api.chat(state.location, state.profile, getLang(), question, state.chat.slice(-6));
      state.chat.push({ role: 'user', content: question }, { role: 'assistant', content: answer });
      pending.replaceWith(bubble('bot', answer));
    } catch (err) {
      const message = err.status === 503 || err.status === 0 ? t('ask.error') : errorMessage(err);
      pending.replaceWith(bubble('bot', message, 'error'));
    } finally {
      sendBtn.disabled = false;
      scroll();
      input.focus();
    }
  }

  log.append(bubble('bot', t('ask.welcome', { city: state.location.name })));
  for (let i = 0; i < state.chat.length; i += 1) log.append(bubble(state.chat[i].role === 'user' ? 'user' : 'bot', state.chat[i].content));

  root.replaceChildren(
    h('div', { class: 'page-head' }, h('h1', {}, t('ask.title')), h('p', { class: 'lede' }, t('ask.sub', { city: placeLabel() }))),
    card('chat',
      log,
      h('div', { class: 'chips suggestions' }, SUGGESTIONS.map((key) => h('button', { class: 'chip-btn', type: 'button', onClick: () => send(t(key)) }, t(key)))),
      h('form', { class: 'chat-form', onSubmit: (e) => { e.preventDefault(); send(input.value); } }, input, sendBtn)));
}
