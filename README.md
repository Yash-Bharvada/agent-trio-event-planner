# Agent Trio: AI Event Planner

A full-stack FastAPI + React/Three.js event planning application powered by a 3-agent orchestration pipeline (**Mastermind**, **Workhorse**, **Devil's Advocate**) using Google Gemini (`google-genai` SDK) to generate practical, deterministically validated event plans over Server-Sent Events (SSE).

## Architecture

```mermaid
flowchart TD
    Client["Multipage React + Three.js UI (static/)"] --> API["FastAPI + Security Headers + slowapi (10/min)"]
    API --> Cache{"In-Memory LRU Cache"}
    Cache -- Hit --> SSE["SSE Stream (final)"]
    Cache -- Miss --> MM["Mastermind Agent (JSON mode)"]
    MM --> WH["Workhorse Agent (asyncio.gather parallel: schedule, budget, checklist)"]
    WH --> VAL["Deterministic Python Validators (budget sum, % sum, overlaps, times, per-guest sanity)"]
    VAL --> DA["Devil's Advocate Agent (JSON mode)"]
    DA -- "verdict=revise or issues & round < 2" --> MM
    DA -- "approved or max 2 rounds reached" --> SSE
```

## Agent Roles

1. **Mastermind** (`prompts/mastermind.md`): Decomposes the event request into `schedule`, `budget`, and `checklist` tasks with tailored instructions and constraints. In revision rounds, re-assigns **only** the failing tasks with attached issues.
2. **Workhorse** (`prompts/workhorse.md`): Executes assigned tasks in parallel via `asyncio.gather`, returning strictly scoped JSON sections.
3. **Devil's Advocate** (`prompts/devils_advocate.md`): Audits the draft plan alongside deterministic Python validator findings (`backend/app/validators.py`) for overspending, clashing timings, missing essentials, and unrealistic assumptions. Caps revisions at 2 rounds (`approved` or `approved_with_warnings`).

## Environment Variables

Copy `.env.example` to `.env` and configure:

| Variable | Description | Default |
|---|---|---|
| `GEMINI_API_KEY` | Google Gemini API key (required when `MOCK_LLM=0`) | — |
| `GEMINI_MODEL` | Gemini model ID | `gemini-2.5-flash` |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins | `*` |
| `MOCK_LLM` | Set `1` for deterministic mock LLM in tests | `0` |
| `PORT` | HTTP port for Cloud Run / Uvicorn (`1`–`65535`) | `8080` |

## Run Locally

### Backend (+ built static UI)
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate  |  Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn backend.app.main:app --host 0.0.0.0 --port 8080
```

### Frontend Development
```bash
cd frontend
npm ci
npm run dev
```

## Run Tests & Quality Checks

### Backend
```bash
MOCK_LLM=1 pytest -v backend/tests
```

### Frontend
```bash
cd frontend
npm test
npm run typecheck
npm run lint
npm run build
```

## API Endpoints

- `GET /api/health` → `{"status": "ok"}`
- `POST /api/plan` → `text/event-stream` SSE emitting:
  - `{"type": "agent", "agent": "mastermind|workhorse|devils_advocate|system", "message": "...", "round": 1}`
  - `{"type": "final", "plan": { ... }, "status": "approved|approved_with_warnings", "rounds": 1}`
  - `{"type": "error", "message": "..."}`
- Static SPA bundle in `static/` is mounted after `/api` routes with SPA fallback (while `/api/*` unknown routes return `404` JSON).

## Deploy to Google Cloud Run

```bash
gcloud run deploy agent-trio \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY=<YOUR_KEY>,GEMINI_MODEL=gemini-2.5-flash
```
