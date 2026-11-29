# airnest — Architecture

> How airnest turns a latitude and longitude into a trustworthy, personal clean-air plan, and a group of neighbours into a verified clean-air community.
> Back to the [README](./README.md) · [License](./LICENSE)

---

## 1. Design principles

1. **Data decides, the model explains.** All air numbers and all risk decisions come from deterministic code. The LLM only rewrites and explains a pre-selected set of actions. It can never invent a measurement or change a risk level.
2. **Never fail in front of the user.** Every AI path has a rules-engine fallback with built-in English and Hindi text. If Groq is slow, down, out of quota, or returns malformed output, the user still gets a complete plan.
3. **Server-side truth.** The browser sends only a place and a profile. The server fetches the air data itself, so the client cannot inject numbers into a prompt or a chart.
4. **Structured community, not chat.** Every community post is a typed record (a report or an action). There is no free-text channel to moderate.
5. **Small and dependency-light.** Vanilla ES modules and hand-drawn SVG charts on the front end; Express, zod and helmet on the back end.

---

## 2. System overview

```mermaid
flowchart LR
    subgraph Browser["Browser (vanilla ES modules)"]
        UI["Today · My plan · Community · Ask"]
        CH["SVG chart library<br/>gauge · line · bars · hbars"]
        I18N["i18n (EN + HI labels)"]
    end

    subgraph Server["Express server (Node 20)"]
        SEC["helmet CSP · rate limits<br/>CSRF header · signed session"]
        VAL["zod validation"]
        AIR["airService<br/>cache + dedupe"]
        GEO["geoService"]
        RULES["rules engine<br/>NAQI · guidance · actions"]
        PLAN["planService<br/>prompt · validate · fallback"]
        COM["community routes"]
        LLM["llmService (Groq)"]
        STORE["store interface"]
    end

    OM["Open-Meteo<br/>Air Quality API (CAMS)"]
    OG["Open-Meteo<br/>Geocoding API"]
    GQ["Groq<br/>chat completions"]
    PG[("Postgres (Neon)<br/>or in-memory")]

    UI -->|"JSON over HTTPS"| SEC --> VAL
    VAL --> AIR --> OM
    VAL --> GEO --> OG
    VAL --> PLAN
    PLAN --> RULES
    PLAN --> LLM --> GQ
    AIR --> RULES
    VAL --> COM --> STORE --> PG
    CH -.-> UI
    I18N -.-> UI
```

**Deployment topology.** A single Render free web service runs the Express app and serves the static front end from `public/`. Postgres (Neon free tier) is an optional external dependency. Without `DATABASE_URL` the community store falls back to memory and the UI says so.

---

## 3. Request flows

### 3.1 Today: from coordinates to a dashboard

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Express
    participant C as TTL cache
    participant O as Open-Meteo CAMS
    B->>S: GET /api/air?lat&lon&name
    S->>S: zod validate (range, name charset)
    S->>C: key = lat,lon rounded to 2 dp
    alt cache hit or request already in flight
        C-->>S: raw hourly payload
    else miss
        S->>O: hourly PM2.5 PM10 NO2 SO2 O3 CO US AQI, 3 days back and 3 ahead
        O-->>S: payload
        S->>C: store for 10 minutes
    end
    S->>S: buildAirSummary: now index, 24 h means, NAQI, guidance, outlook
    S-->>B: summary JSON (numbers, series, scale, guidance)
    B->>B: draw gauge, trend, best-time, pollutants, daily rhythm
```

`buildAirSummary` (in `server/services/airService.js`) is a pure function that is unit-tested with a fixture, including the timezone handling: the hourly timestamps are local wall-clock strings, so "now" is resolved with the response's own UTC offset.

### 3.2 My plan: rules first, model second

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Express
    participant R as Rules engine
    participant P as planService
    participant G as Groq
    B->>S: POST /api/plan {lat, lon, name, lang, profile}
    S->>S: zod validate, rate limit 25 per 10 min
    S->>S: fetch air server-side (cached)
    S->>R: guidance(NAQI band) and selectActions(air, profile)
    R-->>P: ranked actions with params (window, km, co2)
    P->>P: cache key = sha1(lat, lon, asOf, profile, lang)
    alt AI enabled and cache miss
        P->>G: JSON-mode prompt (context + suggested actions + language)
        G-->>P: JSON text
        P->>P: parse then zod schema then sanitise
        alt valid
            P-->>S: source = ai
        else invalid or error
            P-->>S: source = rules (built-in EN/HI text)
        end
    else AI off
        P-->>S: source = rules
    end
    S-->>B: plan + source badge
```

### 3.3 Ask: a grounded, injection-resistant chat

1. The server rebuilds the same trusted context (live numbers, guidance, cleaner window, household) from its own air data.
2. The system prompt forbids invented numbers, medical diagnosis and off-topic answers, and caps the reply at about 110 words.
3. The user's text is wrapped in `<user_question>` tags and described to the model as data, not instructions. Up to six previous turns are replayed.
4. The reply is length-capped and rendered by the browser as plain text only.
5. If Groq is unavailable the endpoint returns `503 ai_unavailable` and the UI shows a friendly message while the other pages keep working.

### 3.4 Community: join, report, verify, act

```mermaid
sequenceDiagram
    participant A as Member A
    participant B as Member B
    participant S as Express
    participant D as Store
    A->>S: POST /community/nests (name, city, locality, kind)
    S->>D: create nest, normalised key must be unique
    S-->>A: nest (A auto-joined)
    B->>S: POST /nests/:id/join
    A->>S: POST /nests/:id/reports (category, severity, place, note)
    Note over S: member of nest, within 5 per hour, no links, honeypot empty
    S->>D: add report
    B->>S: POST /reports/:id/confirm
    Note over S: member of that nest, not the author, once only
    S->>D: add confirmation
    Note over D: 2 or more confirmations means community verified
    A->>S: POST /nests/:id/actions (type, title, place, startsAt)
    B->>S: POST /actions/:id/rsvp
    S->>D: toggle RSVP
```

---

## 4. Decision logic (the rules engine)

### 4.1 India NAQI

- The headline index uses the **24-hour mean** of PM2.5 and PM10 ending at the current hour (hours with missing data are skipped).
- Each pollutant gets a sub-index by linear interpolation inside the CPCB breakpoint bracket; the NAQI is the **maximum** sub-index, and the dominant pollutant is reported. Values above the table are capped at 500.
- Bands: Good ≤ 50, Satisfactory ≤ 100, Moderate ≤ 200, Poor ≤ 300, Very poor ≤ 400, Severe ≤ 500.
- Gas pollutants (NO₂, O₃, SO₂, CO) are shown against **WHO 2021 guideline values** instead of being folded into the index.

### 4.2 Guidance by group

Children, older adults and people with asthma get **one band of extra margin** (the effective band is the NAQI band plus one, capped at 5).

| Output | Rule |
|---|---|
| Outdoor status (adults, kids, sensitive) | effective band ≥ 3 → stay in; = 2 → keep it short; otherwise fine |
| Risk headline | adult band ≥ 4 → severe; 3 → high; 2 → moderate; otherwise low |
| Mask | adult band ≥ 3 or sensitive band ≥ 4 → N95; sensitive band 3 → recommended; sensitive band 2 → optional; otherwise none |
| Windows | adult band ≥ 3 → keep closed; 2 → air out briefly; otherwise open |
| Cleaner window | the best and worst 3-hour windows in the next 24 hours by mean PM2.5, limited to 6 am to 10 pm |

### 4.3 Action selection

`selectActions(air, profile)` picks from a catalogue of about 20 actions in three sections (routine, indoor, greener alternatives). Conditions combine the NAQI band with the household profile, for example:

- children at home and sensitive band ≥ 3 → keep play indoors
- no purifier and band ≥ 2 → build a Corsi-Rosenthal box; purifier present → run it in one closed room
- car or two-wheeler commuter → metro or bus suggestion with a computed monthly CO₂ saving
- biomass cooking → ventilation and clean-fuel actions at high priority

Results are ranked by impact (high, medium, low). Each action has English and Hindi text with placeholders (`{window}`, `{km}`, `{co2}`) in `server/lib/actions.js`.

### 4.4 Commute footprint

`server/lib/impact.js` holds rounded kg CO₂ per passenger-km factors (car alone 0.18, carpool of three 0.06, two-wheeler 0.06, bus 0.09, metro 0.03, walk and cycle 0). The round-trip daily figure and the monthly saving (22 working days) are **estimates** and are labelled as such everywhere they appear.

---

## 5. Data model (community)

```mermaid
erDiagram
    MEMBERS ||--o{ NEST_MEMBERS : joins
    NESTS ||--o{ NEST_MEMBERS : has
    NESTS ||--o{ REPORTS : collects
    NESTS ||--o{ ACTIONS : plans
    MEMBERS ||--o{ REPORTS : posts
    REPORTS ||--o{ REPORT_CONFIRMS : "confirmed by"
    ACTIONS ||--o{ ACTION_RSVPS : "joined by"

    MEMBERS { text id PK "signed cookie id" text handle bigint created_at }
    NESTS { text id PK text key UK "normalised name+locality+city" text name text city text locality text kind text description double lat double lon text created_by }
    NEST_MEMBERS { text nest_id PK text member_id PK bigint joined_at }
    REPORTS { text id PK text nest_id text member_id text category int severity text place text note bigint created_at }
    REPORT_CONFIRMS { text report_id PK text member_id PK bigint created_at }
    ACTIONS { text id PK text nest_id text member_id text type text title text place bigint starts_at }
    ACTION_RSVPS { text action_id PK text member_id PK bigint created_at }
```

- **One interface, two stores.** `server/store/memoryStore.js` and `server/store/pgStore.js` implement the same async contract, and the same behavioural test runs against both (Postgres via `pg-mem`).
- **Schema is created on startup** (`CREATE TABLE IF NOT EXISTS`), so a fresh Neon database needs no manual migration.
- **Windows.** Reports show for 7 days; actions show from yesterday onward.
- **Anti-spam in the data layer.** Unique keys prevent duplicate nests, duplicate confirmations and duplicate RSVPs.

---

## 6. Security architecture

| Concern | Control | Where |
|---|---|---|
| Secrets | `GROQ_API_KEY`, `DATABASE_URL`, `SESSION_SECRET` only in environment variables; `.env` is git-ignored | `server/config.js`, `.gitignore` |
| XSS / injection into the page | Strict CSP (`default-src 'self'`, no inline script or style), DOM built with text nodes only, no `innerHTML` anywhere (enforced by a test) | `server/app.js`, `public/js/dom.js`, `tests/frontend.test.js` |
| Input validation | zod schemas for every route: ranges, length caps, allow-listed enums, plain-text rule (no links or handles) | `server/lib/schemas.js` |
| Abuse and cost control | Per-IP limits on the API, tighter on AI and community writes; per-member limits (2 nests a day, 5 reports an hour, 3 actions a day); 20 KB body cap | `server/app.js`, `server/routes/community.js` |
| CSRF | State-changing requests must send `X-Requested-With: airnest`; session cookie is `SameSite=Lax` | `server/app.js` |
| Identity | Anonymous member id in an HMAC-signed, `HttpOnly` cookie (`Secure` in production), no personal data collected | `server/lib/session.js` |
| Bots | Hidden honeypot field; bot posts get a fake success and are dropped | `server/routes/community.js` |
| LLM safety | Numbers come from server code, user text wrapped as data, output schema-validated and sanitised, always rendered as text, rules fallback | `server/lib/prompts.js`, `server/services/planService.js` |
| Error handling | Typed `HttpError`s and a global handler; no stack traces to the client | `server/app.js`, `server/lib/errors.js` |
| Supply chain | `npm audit` clean (0 vulnerabilities) and run in CI | `.github/workflows/ci.yml` |

---

## 7. Performance and scalability

- **Caching with de-duplication.** Air data is cached per ~1 km cell for 10 minutes; city search for 1 hour; generated plans for 15 minutes. Concurrent requests for the same key share one upstream call.
- **Cheap to serve.** gzip, no front-end framework, no chart library, hand-rolled SVG drawn at the container's real pixel width and redrawn on resize.
- **Stateless app tier.** All durable state lives in Postgres, so the service can be scaled horizontally. The in-process caches are per instance and safe to lose.
- **Known limit.** On the free tier the service sleeps when idle, so the first request after a quiet spell is slow. A monitor pinging `/api/health` avoids that.

---

## 8. Front-end architecture

- **Routing.** Hash routes (`#/today`, `#/plan`, `#/community/<id>`, `#/ask`) render into a fresh container, so a slow earlier view can never overwrite a newer one.
- **State.** One small module holds language, theme, location and household profile. Only those four persist, and only in `localStorage`.
- **Charts** (`public/js/charts.js`). Gauge, value-coloured line chart with past/forecast split and hover tooltips, vertical bars, horizontal bars. Every chart has a text alternative, and the trend chart also offers a data table.
- **Internationalisation.** Labels exist in English and Hindi, with a parity test that checks the two files have the same keys and placeholders. The AI path supports seven languages (English, Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati).
- **Accessibility.** Landmarks, skip link, keyboard-operable combobox, `aria-live` regions, visible focus, AA-contrast tones in both themes, `prefers-reduced-motion` respected.

---

## 9. Testing strategy

35 tests across 7 files, all offline and deterministic (`npm test`, run in CI on every push):

| File | Focus |
|---|---|
| `aqi.test.js` | CPCB breakpoints, NAQI maximum and dominant pollutant, band lookup, cigarette equivalent, commute maths |
| `air.test.js` | Timezone-correct "now", 24-hour means, cleaner window, WHO ratios, rejection of malformed upstream data |
| `rules.test.js` | Guidance per band, household-dependent actions, ranking, EN/HI coverage, placeholder filling |
| `plan.test.js` | Accepting and sanitising valid model output, rejecting invalid output, fallback on error, caching |
| `app.test.js` | Every API route end to end, security headers, validation errors, the full community lifecycle and anti-spam rules |
| `store.test.js` | One behavioural contract run against the memory store and Postgres (`pg-mem`) |
| `frontend.test.js` | Locale parity, every translation key used in code exists, no unsafe DOM sinks, no inline script or style |

---

## 10. Decisions and trade-offs

| Decision | Why | Trade-off |
|---|---|---|
| Rules engine plus LLM instead of LLM only | Reliable, testable, cannot hallucinate numbers, works offline | More code than a single prompt |
| Open-Meteo (CAMS model) as the data source | Free, no key, global, hourly with forecast | Model estimates, not ground-station readings; the UI says so |
| NAQI from PM2.5 and PM10 only | These drive winter smog; keeps the headline simple and defensible | Gas sub-indices are shown against WHO values instead |
| Anonymous signed-cookie identity | No sign-up friction for a community feature | Identity is per browser, not portable across devices |
| Structured posts only | No moderation burden, higher signal | Less expressive than free chat, by design |
| Custom SVG charts | Tiny payload, full control over accessibility and theming | More code to maintain than using a library |
| Memory store as a default | App works instantly with zero setup | Community data resets on restart until `DATABASE_URL` is set |

---

## 11. Extension points

- **More languages:** add `public/js/locales/<code>.mjs` and register it in `public/js/i18n.js`. AI answers already support five more.
- **Ground-station data:** add a second source behind `airService` and merge it into the same summary shape.
- **Another model provider:** replace `server/services/llmService.js`; the rest of the app depends only on `complete()`.
- **Notifications:** the verified-report signal (two or more confirmations) is the natural trigger for alerts.