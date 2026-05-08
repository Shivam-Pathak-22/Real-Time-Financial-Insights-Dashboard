# Real-Time Financial Insights Dashboard

A full-stack MVP that streams simulated market data, lets users track portfolios, and produces grounded GenAI insights (summaries, predictions, risk assessment) over a natural-language interface.

> **Educational use only — all market data is simulated. No real trading.**

---

## 1. What this delivers

| Area | Implementation |
|---|---|
| Frontend | React 18 + Vite + TypeScript, Recharts for live charts, Tailwind-free CSS modules for portability |
| Backend | Node.js + Express + TypeScript, native `ws` for WebSockets |
| DB | SQLite (zero-config) with a Postgres-portable schema (see [`backend/src/db.ts`](backend/src/db.ts)) |
| Time-series | In-process ring buffer per symbol (see [`backend/src/market/simulator.ts`](backend/src/market/simulator.ts)). Swappable for InfluxDB/TimescaleDB. |
| Auth | JWT (access tokens) + Google OAuth stub endpoint (mockable without secrets) |
| AI | OpenAI GPT-4 with deterministic mock fallback when `OPENAI_API_KEY` is absent |
| Real-time | WebSocket broadcast of tick data + alert push |
| Agents | Lightweight in-process agents: ingestion (simulator), insight, risk, alert |

## 2. Architecture

```
 ┌──────────────┐   WS ticks    ┌────────────────────┐
 │  React SPA   │◀──────────────│  Express + ws      │
 │ (Vite)       │   REST/JSON   │  Node.js TS        │
 └─────┬────────┘──────────────▶│                    │
       │ JWT                    │  ┌──────────────┐  │
       │                        │  │ Market Sim   │──┼──▶ ring buffer (TS)
       │                        │  │ Insight Agt  │──┼──▶ OpenAI / mock
       │                        │  │ Risk Agent   │  │
       │                        │  │ Alert Engine │──┼──▶ WS push
       │                        │  └──────────────┘  │
       │                        │         │           │
       │                        │         ▼           │
       │                        │      SQLite        │
       │                        │  (users, portfolio, │
       │                        │   alerts, history)  │
       └────────────────────────┴────────────────────┘
```

Why these choices:

- **SQLite over Postgres for the MVP**: zero setup for a reviewer; schema uses standard SQL types so migration to Postgres is dropping in `pg` and changing the connection string. Trade-off documented.
- **In-process market simulator** vs. real provider: the brief allows simulated data and explicitly disclaims real trading. Provider integration would be a single adapter swap behind `MarketSource`.
- **Native `ws` over Socket.IO**: smaller surface, no client lib lock-in, sufficient for tick fan-out.
- **Mock LLM fallback**: keeps the project runnable and demoable without leaking spend or requiring keys at review time.

## 3. Assumptions

1. Reviewer wants to *run* this locally with one command per side, no Docker required.
2. "Real-time" means sub-second tick updates; 500ms is plenty for a UI demo.
3. OAuth: I implemented a Google OAuth *endpoint contract* with a mock-issue path; wiring real client IDs is a 5-line change.
4. Portfolios store quantity + average cost; PnL is computed live from the simulator's mid price.
5. Alerts are price-threshold rules (`>` / `<`); the engine is generic enough to add indicator-based rules later.
6. Forecasting: a simple EWMA + volatility band is used as the baseline "predictive model"; the LLM is asked to *interpret*, not invent, numbers — this is the "grounded" requirement.

## 4. Run it

### Backend
```powershell
cd backend
npm install
copy .env.example .env   # edit if you want OpenAI / OAuth
npm run dev              # http://localhost:4000
```

### Frontend
```powershell
cd frontend
npm install
npm run dev              # http://localhost:5173
```

Login with **demo@demo.io / demo123** (auto-seeded on first run) or register a new user.

## 5. Trade-offs and what I'd do next

- **TimescaleDB** for real time-series queries; current ring buffer is fine for a demo but won't survive restart.
- **Redis pub/sub** to fan out ticks across multiple Node workers (today: single process).
- **Background worker** (BullMQ) for AI calls so request latency stays low under load.
- **Vector store** for news/sentiment grounding — currently sentiment is stubbed to deterministic values.
- **Rate limiting + request signing** on the AI endpoint to control cost.
- **E2E tests** with Playwright; today only critical paths are smoke-testable.
- **Forecasting**: replace EWMA with Prophet or a small LSTM served from a Python sidecar.

## 6. Repo layout

```
backend/   Node.js + Express + ws + SQLite + OpenAI
frontend/  React + Vite + Recharts
```

See each subfolder's README/source for details.
