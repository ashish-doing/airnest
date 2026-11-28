import en from './locales/en.mjs';
import hi from './locales/hi.mjs';

// App labels exist in English and Hindi. The other languages are fully supported for AI answers
// and fall back to English labels. To add a language, add locales/<code>.mjs and register it here.
const DICTS = { en, hi };

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'te', label: 'తెలుగు' },
  { code: 'mr', label: 'मराठी' },
  { code: 'gu', label: 'ગુજરાતી' },
];

const LOCALES = { en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN', ta: 'ta-IN', te: 'te-IN', mr: 'mr-IN', gu: 'gu-IN' };
let current = 'en';

export function setLang(code) {
  current = LANGUAGES.some((l) => l.code === code) ? code : 'en';
  document.documentElement.lang = current;
}
export const getLang = () => current;

export function t(key, params) {
  const text = (DICTS[current] && DICTS[current][key]) ?? en[key] ?? key;
  return params ? text.replace(/\{(\w+)\}/g, (_, name) => (params[name] ?? '')) : text;
}

// The API returns local wall-clock times without an offset ("2026-11-28T14:00"); format them as-is in UTC to avoid shifts.
const fmt = (iso, options) => new Intl.DateTimeFormat(LOCALES[current], { timeZone: 'UTC', ...options }).format(new Date(`${iso}:00Z`));
export const formatTime = (iso) => fmt(iso, { hour: 'numeric', minute: '2-digit' });
export const formatHour = (iso) => fmt(iso, { hour: 'numeric' });
export const formatDay = (iso) => fmt(iso, { weekday: 'short', day: 'numeric' });
export const formatDayTime = (iso) => fmt(iso, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const formatDate = (ms) => new Intl.DateTimeFormat(LOCALES[current], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
