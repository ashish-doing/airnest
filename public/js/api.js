export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data || {};
  }
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'airnest' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('offline', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.message || 'Request failed', res.status, data);
  return data;
}

const q = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
const place = (loc) => ({ lat: loc.lat, lon: loc.lon, name: loc.name });

export const api = {
  health: () => request('GET', '/api/health'),
  geocode: (text, lang) => request('GET', `/api/geocode?${q({ q: text, lang: lang === 'hi' ? 'hi' : 'en' })}`),
  air: (loc) => request('GET', `/api/air?${q(place(loc))}`),
  impact: (km, mode) => request('GET', `/api/impact?${q({ km, mode })}`),
  plan: (loc, profile, lang) => request('POST', '/api/plan', { ...place(loc), profile, lang }),
  chat: (loc, profile, lang, question, history) => request('POST', '/api/chat', { ...place(loc), profile, lang, question, history }),
  me: () => request('GET', '/api/community/me'),
  setHandle: (handle) => request('POST', '/api/community/me/handle', { handle }),
  nests: (city, search) => request('GET', `/api/community/nests?${q({ city, q: search })}`),
  nest: (id) => request('GET', `/api/community/nests/${id}`),
  createNest: (body) => request('POST', '/api/community/nests', body),
  join: (id) => request('POST', `/api/community/nests/${id}/join`),
  leave: (id) => request('POST', `/api/community/nests/${id}/leave`),
  report: (id, body) => request('POST', `/api/community/nests/${id}/reports`, body),
  confirm: (id) => request('POST', `/api/community/reports/${id}/confirm`),
  action: (id, body) => request('POST', `/api/community/nests/${id}/actions`, body),
  rsvp: (id) => request('POST', `/api/community/actions/${id}/rsvp`),
};
