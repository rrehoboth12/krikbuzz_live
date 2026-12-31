# Krikbuzz Live

A mobile-first, real-time cricket match centre featuring live WebSocket commentary, a 2,263-match historical Cricsheet replay archive, over-bucket predictions, leaderboards, moderated fan chat, grounded AI Q&A, and a side-by-side broadcast comparison stage.
Live link here:https://krikbuzz-live-one-murex.vercel.app/

## Features

- **Live Match Centre (`demo`)**: Sub-second ball-by-ball updates over WebSockets (`/ws`) with sequence replay and optional Redis pub/sub support.
- **Historical Archive & Replay**: Search and replay **2,263 completed matches** (**665,021 deliveries**) imported from Cricsheet JSON packs (IPL, Men's & Women's World Cups, T20 World Cups, WPL, and recent match packs) with **Play / Pause**, `1x` / `2x` / `5x` speed, and an interactive ball scrubber.
- **Broadcast Compare Stage**: Side-by-side **Original / Reference Feed** (local MP4/WebM file, direct video URL, or YouTube embed) paired with the **Simulation** (`VirtualGround` + live scoreboard). Includes **Side-by-Side**, **PiP**, and **Sim Focus** layouts, ball-to-video sync, audio routing, and an **ON AIR (OBS Ready)** broadcast mode.
- **Interactive Fan Features**:
  - Over-bucket predictions (`0-5`, `6-10`, `11+` runs) locked once the over begins
  - Live match leaderboard
  - Rate-limited fan chat (5 messages / 10s) with AI moderation (`HTTP 422` on rejected messages)
  - Grounded **Ask the Match AI** Q&A powered by SQL-aggregated match statistics
- **Authentication**: Email/password signup & login plus Google OAuth (`/api/auth/google`), with admin-only ball simulation controls.

## Tech Stack

- **Backend**: Node.js (v24+), Express, `ws` WebSocket hub, PostgreSQL, Redis (optional pub/sub), `bcryptjs`, `google-auth-library`
- **Frontend**: React, Vite, Tailwind CSS
- **Data**: PostgreSQL archive seeded from Cricsheet JSON packs + optional live CricketData sync

## Project Structure

```text
krikbuzz-live/
├── backend/
│   ├── src/
│   │   ├── server.js          # Express API, auth, replay/search routes, WS startup
│   │   ├── db/index.js        # PostgreSQL pool
│   │   ├── middleware/auth.js # JWT auth & admin guards
│   │   ├── ws/hub.js          # WebSocket hub (/ws)
│   │   └── services/          # simulator, liveSync, ai, cricketEngine
│   └── ...
├── frontend/
│   ├── src/
│   │   ├── App.jsx            # Live / Replay / Compare shell
│   │   ├── api.js             # API helper & stored user
│   │   ├── hooks/
│   │   │   └── useMatchSocket.js
│   │   └── components/
│   │       ├── MatchHistory.jsx
│   │       ├── BroadcastCompare.jsx
│   │       ├── Scoreboard.jsx
│   │       ├── VirtualGround.jsx
│   │       ├── BallFeed.jsx
│   │       ├── Predictions.jsx
│   │       ├── Leaderboard.jsx
│   │       ├── FanChat.jsx
│   │       ├── AskMatch.jsx
│   │       └── AuthModal.jsx
│   └── ...
└── README.md

## Database Notes

PostgreSQL stores **2,264 matches** (**2,263** completed historical + **1** live `demo` match) with indexes for fast search and replay loading:

- `idx_balls_match_seq`
- `idx_matches_status`
- `idx_matches_title_lower`

## Environment Variables (`backend/.env`)

```env
PORT=4000
DATABASE_URL=postgresql://user:password@localhost:5432/krikbuzz
JWT_SECRET=your_jwt_secret
GOOGLE_CLIENT_ID=your_google_oauth_client_id
USE_LIVE_API=false
## Running Locally

### 1. Start the Backend

```powershell
Set-Location backend
npm install
node src/server.js

### 2. Start the Frontend

```powershell
Set-Location backend
npm install
node src/server.js

## Key API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server health check |
| `POST` | `/api/auth/signup` | Register a fan account |
| `POST` | `/api/auth/login` | Login with email/password |
| `POST` | `/api/auth/google` | Login/signup with Google OAuth |
| `GET` | `/api/matches` | List matches (`live` first, up to 100) |
| `GET` | `/api/matches/search?q=&status=` | Search archive by team, title, or status |
| `GET` | `/api/matches/:id/replay` | Load match metadata and full ordered ball array |
| `GET` | `/api/matches/:id/balls?since=` | Fetch deliveries after a sequence number |
| `POST` | `/api/matches/:id/predictions` | Submit an over-bucket prediction (auth required) |
| `GET` | `/api/matches/:id/leaderboard` | Match prediction leaderboard |
| `POST` | `/api/matches/:id/chat` | Send moderated fan chat message (auth required) |
| `POST` | `/api/matches/:id/ask` | Grounded AI Q&A on match statistics |
| `POST` | `/api/matches/:id/simulate` | Generate next ball (admin only) |

## Quick Smoke Tests (PowerShell)

```powershell
# Search IPL archive (Cricsheet uses full event name)
Invoke-RestMethod "http://localhost:4000/api/matches/search?q=Indian%20Premier%20League&status=completed" |
  Select-Object -ExpandProperty matches |
  Select-Object -First 5 id, title

# Verify full replay payload
$first = (Invoke-RestMethod "http://localhost:4000/api/matches/search?status=completed").matches[0]
$replay = Invoke-RestMethod "http://localhost:4000/api/matches/$($first.id)/replay"
[PSCustomObject]@{ id = $replay.match.id; title = $replay.match.title; balls =$replay.balls.Count }
