# Krikbuzz Live — Architecture Documentation

> **Note:** This document reflects only what is currently implemented in the repository (`frontend/`, `backend/`, and SQL migrations under `backend/src/db/`). Demo/simulated functionality is explicitly distinguished from live external integrations.

---

## 1. Project Overview

**Krikbuzz Live** is a real-time, mobile-first cricket match centre with AI-powered features, built as a monorepo with npm workspaces (`frontend` and `backend`).

### Main Technical Capabilities
- **Live Scoreboard & Ball-by-Ball Feed:** Automated T20 demo match simulator (`demo`) persisting every delivery to PostgreSQL with monotonic sequence numbers (`sequence_number`) and broadcasting updates via WebSockets (`/ws`).
- **Centralized Cricket Scoring Engine:** Single authoritative scoring module (`backend/src/services/cricketScoring.ts`) calculating runs, wickets, overs, legal balls, run rate, extras, batters, and bowlers.
- **Reconnection & Missed-Ball Replay:** WebSocket clients supply `lastSeq` on reconnect to receive missed committed deliveries in strict ascending order before resuming live broadcasts.
- **Authentication & RBAC:** Supabase Auth + server-verified Bearer JWTs (`supabase.auth.getUser(token)`) with two roles (`fan` and `admin`) enforced in Express middleware and PostgreSQL Row Level Security (RLS).
- **Predictions & Live Leaderboard:** Per-over prediction submissions with server-side over-start locking, automatic scoring on over completion, duplicate prevention via PostgreSQL unique indexes, and WebSocket leaderboard broadcasts.
- **Moderated Fan Chat:** Authenticated real-time chat with PostgreSQL-backed rolling rate limiting (5 messages / 10 seconds per user) and AI abuse moderation with local deterministic fallback during Gemini rate limits.
- **AI Cricket Intelligence ("Ask the Match"):** Strictly database-grounded match Q&A combining deterministic PostgreSQL answers (`database-engine`) for factual questions and Google Gemini (`gemini-2.5-flash`) for complex analytical questions, plus template-based ball commentary (`template-engine`) and 3-highlight innings summaries.
- **PWA, Offline Scorecard & Push Notifications:** Web App Manifest, Service Worker, IndexedDB offline scorecard caching (`frontend/src/lib/offlineScorecard.ts`), Web Push wicket notifications via VAPID keys (`web-push`), and browser Speech Recognition / TTS for Voice Ask the Match.

---

## 2. System Architecture Diagram

```mermaid
flowchart TB
  subgraph Client["Frontend (Vercel) — React 19 + Vite 6 + TypeScript"]
    UI["Match Centre / Predictions / Leaderboard / Chat / Ask the Match"]
    AuthCtx["AuthContext (Supabase JS Client)"]
    RT["WebSocket Client (lastSeq Replay)"]
    IDB["IndexedDB Offline Scorecard & SW / Web Push"]
  end

  subgraph Backend["Backend API (Render) — Node.js + Express 4 + TypeScript"]
    App["Express App (CORS, Helmet, Zod, Error Handler)"]
    AuthMW["Auth & RBAC Middleware (requireAuth / requireRole)"]
    Routes["REST Routes (/api/v1/*, /api/chat/*, /api/ai/*, /api/push/*)"]
    WS["WebSocket Hub (/ws)"]
    Sim["Ball Simulator (3s interval, match: demo)"]
    Score["Cricket Scoring Engine (Single Source of Truth)"]
    Pred["Prediction Scoring & Over-Start Locker"]
    AI["AI Cricket Service (template-engine + database-engine + Gemini)"]
    Mod["AI Moderation Service (Gemini + local fallback)"]
    Push["Web Push Service (VAPID)"]
  end

  subgraph Data["Supabase Managed Platform"]
    PG[("PostgreSQL (pg Pool + RLS)")]
    SBAuth["Supabase Auth (Users & JWT Verification)"]
    SBRest["Supabase REST API"]
  end

  subgraph External["External Services"]
    Gemini["Google Gemini API (gemini-2.5-flash)"]
    WebPush["Browser Push Services"]
  end

  UI -->|"HTTPS REST (JSON + Bearer JWT)"| App
  UI -->|"Auth / Session Refresh"| AuthCtx
  AuthCtx -->|"HTTPS"| SBAuth
  UI <-->|"WSS (/ws?match=...&lastSeq=...)"| WS
  UI --> IDB

  App --> AuthMW --> Routes
  Routes --> PG
  Routes --> SBRest
  AuthMW -->|"auth.getUser(token)"| SBAuth

  Sim -->|"SELECT ... FOR UPDATE + Commit"| PG
  Sim --> Score
  Sim --> Pred
  Sim -->|"Post-commit broadcast"| WS
  Sim -->|"Template commentary"| AI
  Sim -->|"Wicket events"| Push

  Routes --> AI
  Routes --> Mod
  AI -->|"Complex questions / Innings summaries"| Gemini
  Mod -->|"Abuse classification"| Gemini
  Push -->|"VAPID Web Push"| WebPush
  WebPush --> IDB
```

### Primary Data Flow
1. **Live delivery commit-before-broadcast:** `BallSimulator` acquires a `FOR UPDATE` row lock on `matches`, calculates `nextSeq = Math.max(last_sequence, MAX(balls.sequence_number)) + 1`, persists the ball and updated `state_json` scoreboard in PostgreSQL, locks/scores relevant predictions, and only **after** commit broadcasts WebSocket events (`ball:new`, `score:update`, `match:update`, `match:status`).
2. **Post-commit non-blocking work:** Template commentary (`ball_commentary`), innings summaries (`innings_summaries`), and wicket push notifications (`pushService`) execute asynchronously after commit so they never block the live scoreboard.
3. **Chat publish pipeline:** `JWT Auth` → `Zod Validation` → `Match Lookup` → `PostgreSQL Rolling 10s Rate Limit` → `AI Moderation (ALLOW/BLOCK)` → `PostgreSQL Persist` → `WebSocket Broadcast (chat:message)`.

---

## 3. Technology Stack

| Layer | Technologies & Libraries |
| --- | --- |
| **Frontend** | React 19, Vite 6, TypeScript 5.7, Tailwind CSS v4 (`@tailwindcss/vite`), React Router DOM v7, Recharts, Lucide React, Sonner |
| **Backend** | Node.js, Express 4, TypeScript 5.7 (`module: Node16`), `ws` (WebSocket server), `zod` (validation), `helmet`, `cors`, `dotenv`, `tsx` |
| **Database & Access** | Supabase PostgreSQL accessed via `pg` (connection pool, no ORM) and `@supabase/supabase-js` |
| **Authentication** | Supabase Auth (email/password), server-verified Bearer JWTs (`supabase.auth.getUser(token)`), PostgreSQL RLS |
| **AI & Moderation** | Google Gen AI SDK (`@google/genai`) targeting `gemini-2.5-flash` (plus REST call for moderation), deterministic `database-engine` Q&A, deterministic `template-engine` commentary, local regex fallback for moderation |
| **Push & Offline** | `web-push` (VAPID), Service Worker, Web App Manifest, browser IndexedDB (`offlineScorecard.ts`), Web Speech API (recognition & TTS) |
| **Hosting & Deployment** | Frontend on **Vercel** (`https://krikbuzz-live-gw14.vercel.app`); Backend on **Render** (`render.yaml`, `krikbuzz-live-api`); Database & Auth on **Supabase** |

---

## 4. Database Design / Data Model

The active schema combines the base blueprint (`schema.sql`) with non-destructive migrations (`supabase_phase3_rls_and_auth.sql` through `supabase_phase9_push.sql`). Note that Supabase Auth manages `auth.users`, linked 1:1 with `public.profiles`.

```mermaid
erDiagram
  PROFILES {
    uuid id PK
    text username UK
    text display_name
    text avatar_url
    text role "fan | admin"
    int points
    timestamptz created_at
    timestamptz updated_at
  }

  MATCHES {
    uuid id PK
    text slug UK
    text title
    text format "T20 | ODI | TEST"
    text team_home
    text team_away
    text venue
    text status "scheduled | live | innings_break | completed"
    bool is_demo
    bigint last_sequence
    jsonb state_json
    timestamptz created_at
    timestamptz updated_at
  }

  BALLS {
    uuid id PK
    uuid match_id FK
    bigint sequence_number "UK(match_id, sequence_number)"
    smallint innings
    smallint over_number
    smallint ball_number
    text batter_name
    text bowler_name
    smallint runs_batter
    smallint runs_extras
    text extra_type "wide | no_ball | bye | leg_bye | penalty"
    bool is_legal
    bool is_wicket
    text wicket_type
    text commentary
    timestamptz created_at
  }

  PREDICTIONS {
    uuid id PK
    uuid match_id FK
    uuid user_id FK
    text prompt_key
    text choice
    smallint innings
    smallint over_number "UK(match_id, user_id, innings, over_number)"
    smallint predicted_runs
    bool predicted_wicket
    smallint actual_runs
    smallint actual_wickets
    text status "pending | locked | scored"
    text outcome "pending | won | lost | void"
    bool is_correct
    int points_awarded
    timestamptz locked_at
    timestamptz scored_at
  }

  CHAT_MESSAGES {
    uuid id PK
    uuid match_id FK
    uuid user_id FK
    text display_name
    text body
    text moderation_status "approved | blocked"
    timestamptz created_at
  }

  CHAT_RATE_LIMITS {
    bigserial id PK
    uuid user_id FK
    timestamptz created_at
  }

  BALL_COMMENTARY {
    uuid id PK
    uuid match_id FK
    uuid ball_id FK "UK"
    bigint sequence_number "UK(match_id, sequence_number)"
    text commentary_text
    text model_name
    timestamptz created_at
  }

  INNINGS_SUMMARIES {
    uuid id PK
    uuid match_id FK
    smallint innings "UK(match_id, innings)"
    jsonb highlights
    text model_name
    timestamptz created_at
  }

  MATCH_QA_HISTORY {
    uuid id PK
    uuid match_id FK
    uuid user_id FK
    text question
    text answer
    bool refused
    timestamptz created_at
  }

  PUSH_SUBSCRIPTIONS {
    uuid id PK
    uuid user_id FK
    text match_slug
    text endpoint UK
    text p256dh
    text auth
    timestamptz updated_at
  }

  WICKET_NOTIFICATION_LOG {
    uuid id PK
    uuid match_id FK
    bigint sequence_number "UK(match_id, sequence_number)"
    timestamptz created_at
  }

  MATCHES ||--o{ BALLS : has
  MATCHES ||--o{ PREDICTIONS : receives
  MATCHES ||--o{ CHAT_MESSAGES : hosts
  MATCHES ||--o{ BALL_COMMENTARY : contains
  MATCHES ||--o{ INNINGS_SUMMARIES : summarizes
  MATCHES ||--o{ MATCH_QA_HISTORY : logs
  MATCHES ||--o{ WICKET_NOTIFICATION_LOG : deduplicates
  BALLS ||--|| BALL_COMMENTARY : describes
  PROFILES ||--o{ PREDICTIONS : submits
  PROFILES ||--o{ CHAT_MESSAGES : posts
  PROFILES ||--o{ CHAT_RATE_LIMITS : rate_limits
  PROFILES ||--o{ MATCH_QA_HISTORY : asks
  PROFILES ||--o{ PUSH_SUBSCRIPTIONS : subscribes
```

### Key Constraints & Security (RLS)
- **`balls`:** Unique index `idx_balls_match_sequence_unique` on `(match_id, sequence_number)` and replay index `idx_balls_match_replay`. The legacy `(match_id, innings, over_number, ball_number)` unique constraint was dropped because wides and no-balls legitimately share the same ball slot.
- **`predictions`:** Unique partial index `idx_predictions_unique_user_over` on `(match_id, user_id, innings, over_number) WHERE over_number IS NOT NULL`. RLS permits fans only to `SELECT` their own rows and `INSERT` pending rows; locking/scoring are server-only.
- **`chat_rate_limits`:** Managed exclusively by the backend PostgreSQL pool (RLS enabled, no direct client policies) for multi-instance safe rolling 10-second windows.
- **`ball_commentary` / `innings_summaries`:** Public `SELECT`, unique constraints prevent duplicate commentary per ball and duplicate summaries per innings.
- **`wicket_notification_log` / `push_subscriptions`:** Managed exclusively by the backend; unique `(match_id, sequence_number)` prevents duplicate wicket pushes.

---

## 5. API Architecture

Routes are mounted in `backend/src/app.ts` under `/api/v1`, `/api/chat`, `/api/ai`, and `/api/push`.

### Health & Authentication (`/api/v1`)
| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public | Service uptime, PostgreSQL check, Supabase REST check |
| `POST` | `/api/v1/auth/signup` | Public | Creates confirmed Supabase Auth user + `fan` profile, returns session |
| `POST` | `/api/v1/auth/login` | Public | Verifies credentials via Supabase Auth first (with PG fallback for 404 distinction) |
| `GET` | `/api/v1/auth/me` | `requireAuth` | Returns verified user and authoritative server-resolved profile/role |

### Matches, Predictions & Leaderboard (`/api/v1`)
| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/matches` | Public | List matches |
| `GET` | `/api/v1/matches/:slug` | Public | Match details & latest scoreboard |
| `GET` | `/api/v1/matches/:slug/balls` | Public | Ball history; supports `?afterSeq=` for replay |
| `GET` | `/api/v1/matches/:slug/chat` | Public | Approved chat history for a match |
| `GET` | `/api/v1/matches/:slug/predictions/state` | `optionalAuth` | Upcoming/locked/scored over prediction state |
| `POST` | `/api/v1/matches/:slug/predictions/over` | `fan \| admin` | Submit per-over prediction (rate-limited, locked server-side) |
| `GET` | `/api/v1/matches/:slug/predictions/me` | `fan \| admin` | Current user's predictions for a match |
| `POST` | `/api/v1/matches/:slug/predictions` | `fan \| admin` | Legacy prompt-based prediction submission |
| `POST` | `/api/v1/matches/:slug/chat` | `fan \| admin` | Alternate match-scoped chat send endpoint |
| `GET` | `/api/v1/leaderboard` | `optionalAuth` | Overall or match-scoped (`?match=`) prediction leaderboard |

### Fan Chat, AI & Web Push
| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/chat/messages?matchId=...` | `fan \| admin` | Chronological approved messages with cursor pagination (`before`) |
| `POST` | `/api/chat/messages` | `fan \| admin` | Rate-limited (5/10s), AI-moderated (`201` allow / `422` block), persists & broadcasts |
| `POST` | `/api/ai/ask` | `optionalAuth` | Ask the Match (rate-limited 10/min; DB-grounded deterministic + Gemini) |
| `GET` | `/api/ai/commentary/:matchId` | Public | Ball commentary feed (`?limit=`) |
| `GET` | `/api/ai/summary/:matchId/:innings` | Public | Fetch stored 3-highlight innings summary |
| `POST` | `/api/ai/summary/:matchId/:innings` | Public | Idempotent generation of 3-highlight innings summary |
| `GET` | `/api/push/vapid-public-key` | Public | Returns public VAPID key for browser push subscription |
| `POST` | `/api/push/subscribe` | `optionalAuth` | Save/update Web Push subscription |
| `POST` | `/api/push/unsubscribe` | Public | Remove Web Push subscription |

### Admin Endpoints (`/api/v1/admin` — `requireAuth` + `requireRole('admin')`)
| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/simulator/status` | Inspect simulator running state |
| `POST` | `/simulator/start` / `/stop` / `/tick` / `/reset` | Control demo match ball simulator |
| `PATCH` | `/matches/:slug` | Update match status, title, or venue |
| `POST` | `/matches/:slug/predictions/settle` | Manually settle prompt-based predictions |
| `DELETE` | `/chat/:messageId` | Delete a chat message and broadcast `chat:deleted` |

---

## 6. Real-Time Architecture

- **WebSocket Server:** Attached to the same HTTP server via `ws` at `WS_PATH` (`/ws`).
- **Connection Parameters:** `wss://<host>/ws?match=<slug>&lastSeq=<n>&token=<optional_jwt>`. Invalid JWTs are rejected with close code `4001`.
- **Event Types (`WsEnvelope`):** `connected`, `auth:ok`, `auth:error`, `match:update`, `ball:new`, `score:update`, `match:status`, `replay:complete`, `chat:message`, `chat:deleted`, `prediction:locked`, `prediction:scored`, `leaderboard:update`, `commentary:new`, `innings:summary`, `simulator:status`.
- **Ball Simulation (`BallSimulator`):** Automatically runs for match slug `demo` (`SIMULATOR_AUTO_START=true`, `SIMULATOR_INTERVAL_MS=3000`). Generates realistic deliveries (0, 1, 2, 3, 4, 6, wickets, wides, no-balls, byes, leg-byes) and advances overs/innings using `cricketScoring.ts`.

### Reconnection & Missed-Ball Replay Flow

```mermaid
sequenceDiagram
  participant Client as WebSocket Client
  participant Hub as WsHub (/ws)
  participant DB as PostgreSQL

  Client->>Hub: Connect (?match=demo&lastSeq=42)
  Hub-->>Client: connected { matchId, lastSeq: 42 }
  Hub->>DB: listBallsAfterSequence('demo', 42)
  DB-->>Hub: Committed balls (seq 43..45) + latest scoreboard
  loop For each missed delivery
    Hub-->>Client: ball:new (seq 43, 44, 45)
  end
  Hub-->>Client: score:update (latestScoreboard)
  Hub-->>Client: replay:complete
  Note over Client,Hub: Live broadcasts resume seamlessly without gaps or duplicates
```

---

## 7. AI Architecture

1. **Ball-by-Ball Commentary (`backend/src/services/aiCricket.ts`):**
   - Uses **deterministic, strictly factual templates** (`model_name: "template-engine"`) for all simulated deliveries (distinct templates for dots, singles, doubles, triples, fours, sixes, wides, no-balls, byes, leg-byes, and wickets).
   - Consumes **0 Gemini API requests/day** so simulator ticks never exhaust free-tier quota.
2. **Ask the Match (`POST /api/ai/ask`):**
   - **Step 1 — Future/External Refusal:** Questions asking to predict future scores or outcomes return `refused: true` (`model: "database-engine"`) immediately.
   - **Step 2 — Deterministic DB Resolver:** Factual questions (current score, CRR/RRR, currently batting, batter stats, top wicket-taker, boundaries, overs remaining, target/runs needed, top scorer, previous over, extras) are answered directly from PostgreSQL context (`model: "database-engine"`) with **0 Gemini quota used**.
   - **Step 3 — Gemini Analysis:** Open-ended/analytical questions query `gemini-2.5-flash` via `@google/genai` with strict JSON schema output and grounding instructions prohibiting invented statistics.
   - **Quota Protection:** Protected by `askRateLimit` (10 req/min/user-or-IP), in-flight promise deduplication (`inFlightAskRequests`), 60-second TTL cache keyed by `matchId:lastSequence:question`, 10s request timeout, no immediate retries on HTTP `429`, and a 5-minute cooldown (`QUOTA_COOLDOWN_MS`).
3. **Innings Summaries (`generateInningsHighlights`):**
   - Triggered once per completed innings (enforced via `UNIQUE(match_id, innings)` in `innings_summaries`) to produce 3 grounded highlights using Gemini when quota is available.
4. **Fan Chat Moderation (`backend/src/services/aiModeration.ts`):**
   - Calls Gemini REST (`generateContent`) to classify messages as `ALLOW` or `BLOCK` (`422 MESSAGE_BLOCKED`).
   - Falls back to a deterministic local regex filter (`classifyLocally`) during Gemini `429` cooldown, `5xx`, timeout, or network failure so Fan Chat remains operational while still blocking clear abuse/threats/spam.

---

## 8. Deployment Architecture

```mermaid
flowchart LR
  User["Browser / Mobile PWA"] -->|"HTTPS"| Vercel["Vercel (Frontend Static Build)"]
  User -->|"HTTPS REST + WSS /ws"| Render["Render Web Service (krikbuzz-live-api)"]
  Vercel -.->|"CORS Allowed Origin"| Render
  Render -->|"SSL PG Pool + REST"| Supabase["Supabase (PostgreSQL + Auth)"]
  Render -->|"HTTPS"| Gemini["Google Gemini API"]
```

- **Frontend (Vercel):** Hosts the Vite static bundle from `frontend/` (`https://krikbuzz-live-gw14.vercel.app`). `CORS` on the backend explicitly allows this origin, `http://localhost:5173`, and `https://krikbuzz-live(-[a-z0-9-]+)?.vercel.app` preview deployments with `credentials: true`.
- **Backend (Render):** Defined in `render.yaml` (`plan: free`, `healthCheckPath: /api/v1/health`, build: `npm install --include=dev && npm run build --workspace=backend`, start: `npm run start --workspace=backend`).
- **Database & Auth (Supabase):** Managed PostgreSQL accessed with `DATABASE_URL` (`DATABASE_SSL=true`, pool `max: 10`, `connectionTimeoutMillis: 10000`) plus Supabase REST/Auth APIs.

### Environment Variable Responsibilities (Names Only)
- **Backend (`backend/.env` / Render env vars):**
  - Server & CORS: `NODE_ENV`, `PORT`, `CORS_ORIGIN`, `WS_PATH`
  - Database & Supabase: `DATABASE_URL`, `DATABASE_SSL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` *(backend-only)*
  - Simulator: `SIMULATOR_INTERVAL_MS`, `SIMULATOR_AUTO_START`
  - AI & Moderation: `GEMINI_API_KEY`, `AI_MODERATION_PROVIDER`, `AI_MODERATION_MODEL`, `AI_MODERATION_TIMEOUT_MS`, `AI_API_KEY` *(optional fallback/OpenAI)*
  - Web Push: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- **Frontend (`frontend/.env` / Vercel env vars):**
  - Public API/WS URLs & Supabase browser keys (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, API/WS base URLs) — **never** service-role keys or Gemini keys.

---

## 9. Architecture Trade-offs

| Decision | Benefit | Trade-off / Alternative |
| --- | --- | --- |
| **PostgreSQL (`pg`) without an ORM** | Full control over `FOR UPDATE` row locks, transactions, partial unique indexes, and zero ORM overhead | More manual SQL in `repository.ts` compared to Prisma/Drizzle |
| **Single-instance Node + `ws` on Render** | Simple deployment, low cost (free tier), shared HTTP/WS port, commit-before-broadcast simplicity | Horizontal scaling would require Redis Pub/Sub for WebSockets and shared caching (rate limit/TTL caches are currently in-memory except `chat_rate_limits`) |
| **Hybrid AI (`database-engine` + `template-engine` + Gemini)** | Eliminates simulator quota drain, fast deterministic factual answers, graceful degradation during 429s | Less stylistic variety in ball commentary compared to per-ball LLM generation |
| **Supabase Auth + RLS** | No custom password hashing/JWT signing bugs, unified session management, defense-in-depth at the DB level | Couples auth layer to Supabase availability and requires keeping `auth.users` and `public.profiles` in sync |
| **Direct `signInWithPassword` before PG lookup** | Login stays resilient even during transient PostgreSQL pool timeouts | Adds one extra best-effort PG query only on failed logins to differentiate `404` vs `401` |

---

## 10. Limitations and Future Improvements

### Implemented vs. Demo Functionality
- **Production-ready / Real:** Supabase Auth + JWT verification, RBAC (`fan`/`admin`), PostgreSQL persistence & RLS, `ws` real-time hub with `lastSeq` replay, centralized cricket scoring engine, over predictions & leaderboard, rate-limited Fan Chat with moderation fallback, Ask the Match (DB-grounded + Gemini), PWA/IndexedDB offline scorecard, and Web Push wicket notifications.
- **Demo / Simulated:** Live match `demo` is driven by the built-in `BallSimulator` generating synthetic deliveries every 3 seconds rather than an external live cricket feed provider.

### Realistic Future Improvements
1. **External Live Cricket Feed Adapter:** Replace or supplement `BallSimulator` with a real match data provider (while keeping `demo` for sandbox/testing).
2. **Redis Integration:** Move `askRateLimit`, `askResponseCache`, `inFlightAskRequests`, and WebSocket pub/sub to Redis to support multi-instance horizontal scaling.
3. **Structured Observability:** Add centralized error tracking and metrics (WS client count, Gemini 429 rate, DB pool saturation, simulator tick latency).
4. **Admin UI & Audit Logs:** Expose simulator controls, match status management, and chat moderation actions through a dedicated admin dashboard UI backed by `/api/v1/admin/*`.
5. **Automated CI Pipeline:** Run `npm run typecheck`, `npm run build`, unit tests, and API contract tests automatically on pull requests before Render/Vercel deploys.
