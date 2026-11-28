# airnest

**A GenAI assistant that turns live air quality into a personal clean-air plan, and turns neighbours into a clean-air community.**
Built for PromptWars Virtual, Challenge 06: Urban Air Quality Assistant.

Live app: `https://YOUR-APP.onrender.com` (first load can take up to a minute on Render's free tier)

## Chosen vertical

**Families and communities in smoggy Indian cities** (Delhi NCR, Kanpur, Lucknow, Patna and others). The persona is a household with children or older adults, a daily commute and a kitchen, living in a housing society or ward.

## What it does

| Page | What you get |
|---|---|
| **Today** | India NAQI gauge, PM2.5/PM10 against WHO guidelines, a six-day PM2.5 trend (past and forecast), the best and worst hours to go out in the next 24 h, a pollutant breakdown, a cigarette-equivalent figure, and plain guidance for adults, children, and older/asthmatic people (outdoors, mask, windows). |
| **My plan** | Tell it about your household (children, older adults, asthma, commute, cooking fuel, purifier). It returns a personal plan: **today's low-emission routine**, **indoor air hacks**, and **greener alternatives**, each item with a clear "why it matters" explanation and an impact level. |
| **Community** | **Nests**: location-based groups for a society, ward, school or workplace. Members post structured **pollution reports** (waste burning, dust, jams...), **confirm** each other's reports (two confirmations = community verified), and organise **clean-air actions** (carpool groups, tree planting, dust-control drives) that neighbours RSVP to. A per-nest chart shows which sources the neighbourhood sees most. |
| **Ask** | A short chat grounded in the live air data and your household profile. |

Also: seven-language support (labels in English and Hindi, AI answers in English, Hindi, Bengali, Tamil, Telugu, Marathi and Gujarati), light and dark themes, a commute-footprint chart you can adjust, and city search or "use my location".

## Approach and logic

1. **Real data, server-side.** The server fetches hourly pollutant data from Open-Meteo's air-quality API (Copernicus CAMS model) for the chosen coordinates, so the client can never inject numbers. Results are cached for 10 minutes per ~1 km grid cell.
2. **Deterministic rules engine** (`server/lib/rules.js`). From the 24-hour PM averages it computes India's **NAQI** with CPCB breakpoints, then maps the band plus the household profile to guidance and a ranked list of actions. Children and sensitive people get one band of extra margin. This is the "logical decision making based on user context", and it is fully unit-tested.
3. **Groq LLM personalises, it does not decide.** The rules engine's actions and the verified numbers are sent to a Groq-hosted model (JSON mode). The model rewrites them in the user's language and explains the impact. Output is validated against a strict schema; if the model is slow, down, or returns anything malformed, the app silently falls back to the rules-engine plan (English and Hindi text built in), so it always works.
4. **Community without chat spam.** There is no free-text chat. Every post is a typed report or action with a fixed category, severity and short plain-text note. Links and handles are rejected, you must join a nest to post, there are per-member rate limits, a honeypot field catches bots, reports confirmed by other members become "verified", and reports older than 7 days fall off.

## Architecture

```
public/            static front end (vanilla ES modules, hand-drawn SVG charts)
server/
  app.js           Express app factory (helmet, CSP, rate limits, CSRF header, error handler)
  lib/             aqi.js (NAQI/US AQI/WHO), rules.js, impact.js, actions.js, schemas.js (zod), session.js
  services/        airService (Open-Meteo), geoService, llmService (Groq), planService
  routes/          air, plan/chat, community
  store/           memoryStore (default) and pgStore (Postgres) behind one interface
tests/             node:test suites
render.yaml        one-click Render blueprint
```

## Security

- API key only in an environment variable; never sent to the browser. `.env` is git-ignored.
- `helmet` with a strict **Content-Security-Policy** (no inline scripts or styles), no `X-Powered-By`.
- Every input is validated with **zod** (types, ranges, length caps, allow-listed enums). Request bodies are capped at 20 KB.
- Rate limiting per IP on the API, with tighter limits on AI and community-write endpoints.
- State-changing requests must carry a custom header (CSRF defence) and the anonymous member cookie is signed, `HttpOnly`, `SameSite=Lax` and `Secure` in production.
- LLM safety: user text is wrapped as data, the prompt forbids invented numbers, model output is schema-validated and always rendered as text (no `innerHTML` anywhere, enforced by a test).
- Errors never leak stack traces. `npm audit` is clean and runs in CI.

## Efficiency

TTL caches with in-flight de-duplication for air data, city search and generated plans; gzip; no front-end framework or chart library (the whole client is a few dozen KB); the repo is far below 10 MB.

## Testing

`npm test` runs 35 tests with the built-in Node runner: CPCB maths, air summarising, rules engine, plan fallback and caching, both stores (including Postgres via `pg-mem`), every API route including community anti-spam rules, locale parity, and static checks for unsafe DOM and inline scripts. CI runs them on every push.

## Accessibility

Semantic landmarks, skip link, full keyboard use (including the city search combobox), visible focus, labelled form controls, `aria-live` for chat and toasts, charts with text alternatives plus a data table, colour never the only signal (every status has words), AA-contrast text colours in light and dark themes, `prefers-reduced-motion` respected, and a mobile layout with a bottom navigation bar.

## Run locally

```bash
npm install
cp .env.example .env        # add GROQ_API_KEY (free at console.groq.com/keys)
node --env-file=.env server/index.js
# open http://localhost:3000
npm test
```

Without a key the app still works and uses the rules engine.

## Deploy on Render (free)

1. Push this repo to GitHub (public, single `main` branch).
2. Render dashboard: **New + > Blueprint**, pick the repo (it reads `render.yaml`). Or **New + > Web Service** with build command `npm ci --omit=dev` and start command `npm start`.
3. Set `GROQ_API_KEY`. Optionally set `DATABASE_URL` (a free Postgres such as Neon) so community data survives restarts. `SESSION_SECRET` is generated for you.
4. Open `https://<name>.onrender.com/api/health` to confirm `{"ok":true,"ai":true}`.

## Assumptions and limits

- Air data are **model estimates** (CAMS), not readings from a ground monitor, and can differ from CPCB stations. The UI says so.
- The headline NAQI uses PM2.5 and PM10 24-hour averages, the pollutants that dominate winter smog. Gas sub-indices are shown against WHO guidelines instead.
- "Cigarette equivalent" (22 µg/m³ of PM2.5 per day) is a rough rule of thumb. Commute CO₂ factors are rounded, commonly cited figures and are labelled as estimates.
- Guidance is general and not medical advice.
- Members are anonymous (a signed cookie, no sign-up). Without `DATABASE_URL` the community runs in demo mode and resets when the server restarts; the app says so on screen.
- Render's free tier sleeps when idle, so the first request after a quiet period is slow.
- Time zones are handled from the location itself. Labels are translated into English and Hindi; the other five languages are supported for AI answers.

## Licence

MIT
