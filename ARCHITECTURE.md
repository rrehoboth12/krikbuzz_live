# Krikbuzz Live — Architecture

## System Overview

Krikbuzz Live is a real-time cricket match centre split into a Node.js API/WebSocket backend, a React + Vite frontend, and a PostgreSQL archive layer (with optional Redis pub/sub and live CricketData sync). It supports three operational modes in a single shell:

- **Live Mode (`demo`)**: Sub-second WebSocket streaming over `/ws` with sequence replay.
- **Replay Mode**: Client-driven or speed-controlled playback (`1x`, `2x`, `5x`) over **2,263 completed Cricsheet matches** (**665,021 deliveries**) stored in PostgreSQL.
- **Broadcast Compare Mode**: Side-by-side, PiP, or Sim Focus staging pairing an external reference feed (local file, URL, or YouTube embed) with `VirtualGround`, scoreboard telemetry, and ball-to-video sync.

## High-Level Data Flow

```text
                +-----------------------------------+
                |       React + Vite Frontend       |
                |            (port 5173)            |
                |  App.jsx | MatchHistory | Compare |
                +---------+------------+------------+
                          |            |
         REST (apiFetch)  |            |  WebSocket (/ws + seq replay)
                          v            v
                +---------+------------+------------+
                |       Node.js + Express API       |
                |            (port 4000)            |
                |  auth | matches | replay | chat   |
                +----+-----------------+-------+----+
                     |                 |       |
       SQL + Indexes |   Pub/Sub       |       | Optional Sync
                     v                 v       v
              +------+------+   +------+--+  +-+--------------+
              | PostgreSQL  |   |  Redis  |  | CricketData /  |
              | 2,264 rows  |   | (opt.)  |  | Cricsheet JSON |
              +-------------+   +---------+  +----------------+

## Backend Architecture (`backend/src`)

- **`server.js`**: Express HTTP API, JWT/Google OAuth endpoints, match search/replay routes, moderation/prediction/chat/AI endpoints, and WebSocket server bootstrap.
- **`db/index.js`**: PostgreSQL connection pool (`pg`).
- **`middleware/auth.js`**: JWT verification and admin guards (e.g., `/api/matches/:id/simulate`).
- **`ws/hub.js`**: WebSocket hub on `/ws` managing client subscriptions, sequence-based catch-up replay, and fan-out broadcasts.
- **`services/`**:
  - **`simulator.js` & `cricketEngine.js`**: Ball generation, legal/extra/wicket accounting, and over-bucket resolution.
  - **`liveSync.js`**: Optional external live-score ingestion (`USE_LIVE_API`).
  - **`ai.js`**: Grounded match Q&A and chat moderation (`HTTP 422` on rejected messages).

## Database & Indexing Strategy

PostgreSQL holds **2,264 matches** (**2,263** completed historical + **1** live `demo` match) and **665,021** ball-by-ball records. Key indexes keep search and full-match replay queries fast:

- **`idx_balls_match_seq`**: Ordered retrieval of deliveries per match for `/api/matches/:id/replay` and `/api/matches/:id/balls?since=`.
- **`idx_matches_status`**: Filtering live vs. completed matches.
- **`idx_matches_title_lower`**: Case-insensitive title/team search for `/api/matches/search`.

## Frontend Architecture (`frontend/src`)

- **`App.jsx`**: Owns `mode` (`live` | `replay`), `replayState` (`match`, `balls`, `cursor`, `playing`, `speed`), active tab routing (`feed`, `compare`, `predict`, `chat`, `ask`), and innings-aware `stats` derivation so multi-innings Cricsheet replays render accurate scores and overs.
- **`hooks/useMatchSocket.js`**: Manages `/ws` connection lifecycle, reconnects, sequence replay, and live `balls` / `chat` state.
- **`components/MatchHistory.jsx`**: Archive search, status filtering, replay selection, and playback transport controls.
- **`components/BroadcastCompare.jsx`**: Layout switcher (**Side-by-Side**, **PiP**, **Sim Focus**), reference video source handling, ball-to-timestamp sync, audio routing, and **ON AIR (OBS Ready)** framing.
- **Match Centre Widgets**: `Scoreboard.jsx`, `VirtualGround.jsx`, `BallFeed.jsx`, `Predictions.jsx`, `Leaderboard.jsx`, `FanChat.jsx`, `AskMatch.jsx`, and `AuthModal.jsx`.

## Key Design Trade-offs

- **Client-paced replay timer**: Keeps historical scrubbing (`cursor`, `speed`, `playing`) responsive without mutating shared `demo` WebSocket state for connected live viewers.
- **Innings-scoped aggregation in `App.jsx`**: Computes `runs`, `wickets`, and `overs` from the latest innings present in `activeBalls` so early deliveries in multi-innings replays do not mask prior innings context.
- **SQL-grounded AI responses**: Constrains `/api/matches/:id/ask` to aggregated match facts rather than ungrounded generation.
