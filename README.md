# Krikbuzz Live

## Real-world cricket scores
This version connects to CricketData's `currentMatches` API. It shows the provider's current match list, match status, innings scores, overs, venue and match type. The list refreshes every 60 seconds and the backend caches provider responses to reduce API usage.

**Important:** CricketData's current-matches endpoint supplies scorecard/status data, not a guaranteed ball-by-ball delivery stream. The existing ball feed, predictions, Ask Match, chat and leaderboard are retained from the original app and are still backed by the local demo match; they are not automatically populated from the selected CricketData match. Do not present them as live provider data.

## Setup

### 1. Backend
```bash
cd backend
npm install
```
Copy `backend/.env.example` to `backend/.env` and fill in:
- `MONGODB_URI`
- `JWT_SECRET` (use a long random value)
- `ADMIN_EMAIL`
- `CRICKETDATA_API_KEY` (your private CricketData API key)

Keep `.env` private. Never upload it to GitHub or share it publicly.

Start backend:
```bash
npm run dev
```
Backend: `http://localhost:7000`

### 2. Frontend
Open another terminal:
```bash
cd frontend
npm install
```
Copy `frontend/.env.example` to `frontend/.env` if your backend is not at `http://localhost:7000`, then update `VITE_API_URL`.

Start frontend:
```bash
npm run dev
```
Open `http://localhost:5173`.

## API routes
- `GET /api/health`
- `GET /api/cricket/matches` — CricketData current matches (cached)
- Existing authentication, demo chat, prediction, leaderboard and demo ball routes remain available.

## Notes
- Provider data availability and update frequency depend on your CricketData plan and API limits.
- This project does not fabricate real ball-by-ball commentary. Add a supported delivery endpoint/plan before enabling true ball-by-ball updates.
- The automatic demo simulator is disabled by default. To enable it for local testing only, set `ENABLE_DEMO_SIMULATOR=true` and remove the CricketData key.
