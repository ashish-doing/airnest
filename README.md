<div align="center">

<img src="docs/branding/airnest-banner.svg" alt="airnest" width="100%" />

<img src="https://readme-typing-svg.demolab.com?font=Syne&weight=800&size=24&duration=3000&pause=1000&color=4285F4&center=true&vCenter=true&width=1000&lines=airnest+%E2%80%94+Urban+Air+Quality+Assistant" /><br>
<img src="https://readme-typing-svg.demolab.com?font=Syne&weight=700&size=18&duration=3000&pause=1000&color=EA4335&center=true&vCenter=true&width=1000&lines=Live+AQI+%C2%B7+Personal+clean-air+plans+%C2%B7+Neighbourhood+action" /><br>
<img src="https://readme-typing-svg.demolab.com?font=Syne&weight=700&size=18&duration=3000&pause=1000&color=FBBC05&center=true&vCenter=true&width=1000&lines=Rules+decide.+Groq+explains.+It+still+works+if+the+AI+is+down." /><br>
<img src="https://readme-typing-svg.demolab.com?font=Syne&weight=700&size=18&duration=3000&pause=1000&color=34A853&center=true&vCenter=true&width=1000&lines=PromptWars+Virtual+%C2%B7+Challenge+6+%C2%B7+Nov+2026" />

<img src="https://img.shields.io/static/v1?label=%20&message=%20&color=4285F4" height="10" width="150"/>
<img src="https://img.shields.io/static/v1?label=%20&message=%20&color=EA4335" height="10" width="150"/>
<img src="https://img.shields.io/static/v1?label=%20&message=%20&color=FBBC05" height="10" width="150"/>
<img src="https://img.shields.io/static/v1?label=%20&message=%20&color=34A853" height="10" width="150"/>

</div>

<p align="center">
  <img src="https://img.shields.io/badge/Groq-GPT--OSS%20120B-F55036?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Node.js-20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" />
  <img src="https://img.shields.io/badge/Express-4-000000?style=for-the-badge&logo=express&logoColor=white" />
  <img src="https://img.shields.io/badge/Postgres-Neon-4285F4?style=for-the-badge&logo=postgresql&logoColor=white" />
  <img src="https://img.shields.io/badge/Open--Meteo-CAMS%20data-EA4335?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Deployed-Render-46E3B7?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Tests-35%20passing-34A853?style=for-the-badge" />
  <img src="https://img.shields.io/badge/License-MIT-FBBC05?style=for-the-badge" />
</p>

<p align="center">
  <strong>PromptWars Virtual — Challenge 6: Urban Air Quality Assistant</strong>
</p>

<p align="center">
<a href="https://airnest-7emj.onrender.com"><b>Live App</b></a> · <a href="https://youtu.be/M8uykZWGrr4"><b>Demo Video</b></a> · <a href="https://airnest-7emj.onrender.com/api/health">Health Check</a> · <a href="./ARCHITECTURE.md">Architecture</a> · <a href="#quick-start">Quick Start</a> · <a href="#evaluation-map">Evaluation Map</a> · <a href="./LICENSE">License</a>
</p>

---

> *Every winter, millions of families in Indian cities see an AQI number and have no idea what to do about it. airnest turns that number into a plan for their own household, explains why each step matters, and connects neighbours so the fixes happen at the level where they actually work: the street, the society, the ward.*

## What It Does

airnest is a GenAI assistant for **families and communities in smoggy Indian cities**. It answers three questions: *How bad is the air for us right now? What should we do today? What can we fix together?*

- **Today** — India NAQI gauge, PM2.5 and PM10 against WHO guidelines, a six-day PM2.5 trend (past and forecast), the cleanest hours to go outside, a typical-day smog rhythm, a pollutant breakdown, and plain guidance for adults, children, and older or asthmatic family members.
- **My plan** — describe your household (children, older adults, asthma, commute, cooking fuel, purifier) and get a personal plan: **today's low-emission routine**, **indoor air hacks**, and **greener alternatives**, each with a clear "why it matters" line.
- **Community** — **nests** for a society, ward, school or workplace. Neighbours post structured pollution reports, confirm each other's reports, and organise clean-air actions that others RSVP to. No free chat, so nothing turns into spam.
- **Ask** — a short chat grounded in the live air data and your household profile.

Every number on screen comes from real data fetched by the server. The AI only rewrites and explains a set of actions that deterministic rules have already chosen. Full data-flow diagrams for every feature are in **[ARCHITECTURE.md](./ARCHITECTURE.md)**.

---

## Live Demo

[![airnest Live App](https://img.shields.io/badge/%E2%96%B6%20Try%20Live%20App-Render-46E3B7?style=for-the-badge)](https://airnest-7emj.onrender.com)

[![airnest Demo](https://img.youtube.com/vi/M8uykZWGrr4/maxresdefault.jpg)](https://youtu.be/M8uykZWGrr4)

▶️ [Watch the demo on YouTube](https://youtu.be/M8uykZWGrr4)

> **Note:** the live app runs on Render's free tier, which sleeps after a quiet spell. If it has been idle, the first request can take 30–60 seconds to wake up. This is expected, not a bug. Later requests are fast.

---

## Features

| Feature | What It Does | Endpoint |
|---|---|---|
| 🌫️ **Live air dashboard** | NAQI gauge, six charts, group-wise guidance (outdoors, mask, windows), model-vs-station honesty note | `GET /api/air` |
| 🧭 **Best time to go out** | Cleanest and worst 3-hour windows in the next 24 hours, plus the typical hourly rhythm | `GET /api/air` |
| 🧑‍👩‍👧 **Personal plan** | Rules pick the actions; Groq personalises the wording in your language; schema-validated, with a rules fallback | `POST /api/plan` |
| 💬 **Grounded assistant** | Answers use live numbers and your profile; off-topic and prompt-injection attempts are declined | `POST /api/chat` |
| 🚗 **Commute footprint** | Adjustable CO₂-per-day chart by transport mode, with the monthly saving of switching to metro | `GET /api/impact` |
| 🏘️ **Community nests** | Join or start a nest; structured reports, peer confirmation ("community verified"), clean-air actions with RSVPs | `/api/community/*` |
| 🌐 **Two languages** | Labels and AI answers in English and Hindi | all AI routes |
| 🌗 **Light and dark themes** | Google-inspired four-colour palette, mobile bottom navigation, reduced-motion support | — |

---

## Screenshots

**Today**

| | |
|---|---|
| ![Today hero](docs/screenshots/01-today-hero.png) | ![Trend, best time and pollutants](docs/screenshots/02-today-charts.png) |
| *The headline view — India NAQI gauge, PM2.5/PM10 against WHO guidelines, cigarette-equivalent, and plain guidance for each family group* | *Six-day PM2.5 trend coloured by severity, the cleanest and worst hours to go out, and pollutants as multiples of the WHO limit* |
| ![Daily rhythm and commute](docs/screenshots/03-today-rhythm-commute.png) | ![Mobile view](docs/screenshots/04-mobile.png) |
| *A typical day of smog by hour, and the adjustable commute CO₂ footprint with the monthly saving from switching to metro* | *Phone layout with bottom navigation and the light theme* |

**Plan, assistant and community**

| | |
|---|---|
| ![AI plan](docs/screenshots/05-plan-ai.png) | ![Hindi plan](docs/screenshots/06-plan-hindi.png) |
| *A personalised plan written by AI for a household with children and a car commute, each step with its impact and why it matters* | *The same plan in Hindi: labels and AI content both switch language* |
| ![Community nest](docs/screenshots/07-community-nest.png) | ![Ask airnest](docs/screenshots/08-ask.png) |
| *A nest with a community-verified waste-burning report, a planned tree-planting action with RSVPs, and the source breakdown chart* | *The grounded assistant answering from live data, with suggested questions* |

---

## Architecture

```mermaid
flowchart LR
    A["Browser<br/>vanilla ES modules + SVG charts"] --> B["Express API<br/>helmet · rate limits · zod"]
    B --> C["Open-Meteo<br/>live air data (CAMS)"]
    B --> D["Rules engine<br/>NAQI · guidance · actions"]
    D --> E["Groq LLM<br/>explains and personalises"]
    E -->|"validated JSON, else rules fallback"| B
    B --> F[("Postgres (Neon)<br/>community nests")]
```

The deliberate split: **the rules engine decides, the LLM explains.** If Groq is slow, down, or returns anything that fails the schema, the user still gets a complete plan from the rules engine, in English or Hindi.

**[See ARCHITECTURE.md](./ARCHITECTURE.md)** for the full system diagram, per-feature sequence diagrams, the decision logic, the data model, and the security architecture.

---

## Evaluation Map

Where each judging area lives in the repository.

| Focus area | How airnest addresses it | Where to look |
|---|---|---|
| **Problem alignment** | Low-emission daily routines, indoor air hacks, sustainable alternatives and clear impact explanations, tailored to location and lifestyle; plus community action | `server/lib/rules.js`, `server/lib/actions.js`, `public/js/views/plan.js` |
| **Code quality** | Small single-purpose modules, dependency injection for every service, pure functions for the maths, consistent naming and comments | `server/`, `public/js/` |
| **Security** | Strict CSP, zod validation, rate limits, CSRF header, signed HttpOnly cookie, secrets in env only, safe DOM, LLM output validated | [Security table](./ARCHITECTURE.md#6-security-architecture) |
| **Efficiency** | TTL caches with de-duplication, gzip, no front-end framework or chart library, stateless app tier | [Performance section](./ARCHITECTURE.md#7-performance-and-scalability) |
| **Testing** | 35 offline tests including both stores, every API route and the full community lifecycle, run in CI | `tests/`, `.github/workflows/ci.yml` |
| **Accessibility** | Landmarks, skip link, keyboard combobox, `aria-live`, text alternatives and a data table for charts, AA contrast, reduced motion | [Front-end section](./ARCHITECTURE.md#8-front-end-architecture) |

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Backend | Node.js 20, Express 4 | API plus static file serving |
| AI | Groq chat completions (GPT-OSS 120B by default, GPT-OSS 20B automatic fallback) | Personal plans and the assistant, JSON mode |
| Air data | Open-Meteo Air Quality API (Copernicus CAMS), Open-Meteo Geocoding | Hourly pollutants with a six-day window, city search |
| Validation | zod | Every request and every model response |
| Security | helmet, express-rate-limit | CSP, headers, rate limiting |
| Database | Postgres on Neon, in-memory fallback | Community nests, reports, confirmations, actions |
| Frontend | Vanilla ES modules, hand-written SVG charts | No framework, no build step |
| Deployment | Render (free web service, `render.yaml` blueprint) | Live public app |
| Testing | `node:test`, `pg-mem` | 35 tests, no network needed |
| Built with | Claude (Anthropic) as the AI pair-programmer | Code and docs, reviewed and tested by the author |

---

## Quick Start

### 1. Clone and install

```bash
git clone https://github.com/ashish-doing/airnest.git
cd airnest
npm install
```

### 2. Configure

```bash
cp .env.example .env
```

Edit `.env` and set your key (free at [console.groq.com/keys](https://console.groq.com/keys)):

```env
GROQ_API_KEY=your_key_here
```

Without a key the app still runs and uses the rules engine for plans.

### 3. Run

```bash
node --env-file=.env server/index.js
```

Open **http://localhost:3000**

### 4. Run the tests

```bash
npm test
```

35 tests, all offline.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `GROQ_API_KEY` | For AI features | Groq API key; if absent, the rules engine is used |
| `GROQ_MODEL` | No | Primary model (default `openai/gpt-oss-120b`) |
| `GROQ_FALLBACK_MODEL` | No | Tried once if the primary fails (default `openai/gpt-oss-20b`) |
| `DATABASE_URL` | For persistent community | Postgres connection string (for example a free Neon database); without it the community store is in memory |
| `SESSION_SECRET` | Recommended | Signs the anonymous member cookie; generated automatically on Render |
| `PORT` | No | Listen port (default 3000) |
| `AIR_CACHE_TTL_MS` | No | Air data cache lifetime (default 10 minutes) |

---

## Deployment

Live on **Render** (free web service):

1. Push the repo to GitHub (public, single `main` branch).
2. In Render choose **New + > Blueprint** and select the repo. It reads [`render.yaml`](./render.yaml).
3. Set `GROQ_API_KEY`. Optionally set `DATABASE_URL` so community data survives restarts.
4. Check `https://<your-app>.onrender.com/api/health`. It reports `{"ok":true,"ai":true,"store":"postgres"}` when everything is connected.

---

## API Reference

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Service, AI and store status |
| `GET` | `/api/geocode?q=` | City search (Indian places first) |
| `GET` | `/api/air?lat&lon&name` | Air summary: NAQI, series, pollutants, guidance, cleaner window |
| `GET` | `/api/impact?km&mode` | Commute CO₂ footprint and metro saving |
| `POST` | `/api/plan` | Personal plan (AI with rules fallback) |
| `POST` | `/api/chat` | Grounded assistant answer |
| `GET` | `/api/community/nests` | List nests in a city |
| `POST` | `/api/community/nests` | Create a nest |
| `GET` | `/api/community/nests/:id` | Nest with reports, actions and stats |
| `POST` | `/api/community/nests/:id/join` · `leave` | Membership |
| `POST` | `/api/community/nests/:id/reports` | Post a structured pollution report |
| `POST` | `/api/community/reports/:id/confirm` | Confirm someone else's report |
| `POST` | `/api/community/nests/:id/actions` | Plan a clean-air action |
| `POST` | `/api/community/actions/:id/rsvp` | Join or leave an action |

State-changing calls require the `X-Requested-With: airnest` header.

---

## Project Structure

```
airnest/
├── server/
│   ├── index.js                  Entry point, wiring, graceful shutdown
│   ├── app.js                    Express app factory: helmet CSP, rate limits, CSRF, errors
│   ├── config.js
│   ├── lib/
│   │   ├── aqi.js                NAQI (CPCB), US AQI bands, WHO guideline values
│   │   ├── rules.js              Guidance by group and action selection
│   │   ├── actions.js            Action text catalogue (English and Hindi)
│   │   ├── impact.js             Commute CO2 model (estimates)
│   │   ├── prompts.js            LLM prompts with safety rules
│   │   ├── schemas.js            zod schemas for requests and model output
│   │   ├── session.js            Signed anonymous member cookie
│   │   ├── cache.js              TTL cache with in-flight de-duplication
│   │   └── errors.js
│   ├── services/                 airService · geoService · llmService (Groq) · planService
│   ├── routes/                   air · plan (plan and chat) · community
│   └── store/                    memoryStore · pgStore · index (one interface, two stores)
├── public/
│   ├── index.html
│   ├── css/styles.css            Design tokens, light and dark themes
│   └── js/
│       ├── main.js               Routing, search, language, theme
│       ├── charts.js             SVG gauge, line, bar and horizontal-bar charts
│       ├── i18n.js · locales/    English and Hindi labels
│       ├── api.js · state.js · dom.js · icons.js
│       └── views/                today · plan · community · ask · shared
├── tests/                        35 tests (node:test)
├── docs/
│   ├── branding/airnest-banner.svg
│   └── screenshots/
├── .github/workflows/ci.yml      Tests and npm audit on every push
├── render.yaml                   One-click Render blueprint
├── ARCHITECTURE.md
├── LICENSE
└── README.md
```

---

## Assumptions and Known Limits

- **Air data are model estimates** (Copernicus CAMS via Open-Meteo), not readings from a ground monitor, and can differ from CPCB stations. The app says so on screen.
- The headline **NAQI uses 24-hour PM2.5 and PM10**, the pollutants that dominate winter smog. Gases are shown against WHO guideline values instead.
- The **cigarette equivalent** (22 µg/m³ of PM2.5 per day) is a rough rule of thumb, and the **commute CO₂ factors** are rounded, commonly cited figures. Both are labelled as estimates.
- Guidance is **general and not medical advice**.
- Community members are **anonymous** (a signed cookie, no sign-up), so identity is per browser. Without `DATABASE_URL` the community runs in memory and resets on restart; the app says so.
- UI labels and AI answers are available in **English and Hindi**.
- On Render's free tier the first request after an idle period is slow.

---

## Author

**Ashish Kumar** — B.Tech ECE, IIIT Guwahati (Batch 2024)

[![GitHub](https://img.shields.io/badge/GitHub-ashish--doing-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/ashish-doing)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-ashish--kumar-0A66C2?style=flat-square&logo=linkedin&logoColor=white)](https://linkedin.com/in/ashish-kumar-014aaa3b9)
[![HuggingFace](https://img.shields.io/badge/HuggingFace-ashish--doing-FFD21E?style=flat-square&logo=huggingface&logoColor=black)](https://huggingface.co/ashish-doing)

---

## License

MIT — see [LICENSE](./LICENSE) for details.

---

<div align="center">

Built for **PromptWars Virtual — Challenge 6: Urban Air Quality Assistant**

*Powered by Groq · Open-Meteo · Express · Postgres · Render*

*Clean air starts with knowing what to do, and doing it together.*

</div>