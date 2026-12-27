import crypto from 'crypto';
import http from 'http';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { OAuth2Client } from 'google-auth-library';
import { pool } from './db/index.js';
import { signToken, requireAuth, requireAdmin } from './middleware/auth.js';
import { initWebSocketHub, publishEvent } from './ws/hub.js';
import { startDemoSimulator, generateNextBall } from './services/simulator.js';
import { startLiveMatchSync } from './services/liveSync.js';
import { moderateChatMessage, askMatchAI } from './services/ai.js';
import { computeScoreboard } from './services/cricketEngine.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const googleClient = process.env.GOOGLE_CLIENT_ID
  ? new OAuth2Client(process.env.GOOGLE_CLIENT_ID)
  : null;

// In-memory rate limit map (userId -> timestamps[]) for 5 msgs / 10s
const chatBuckets = new Map();

// Health check
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

// Google OAuth
app.post('/api/auth/google', async (req, res) => {
  const { credential } = req.body;
  if (!credential) return res.status(400).json({ error: 'Missing Google credential' });
  if (!googleClient) {
    return res.status(503).json({ error: 'GOOGLE_CLIENT_ID is not configured on server' });
  }

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    const email = payload?.email?.toLowerCase();
    const name = payload?.name || email?.split('@')[0] || 'Fan';

    if (!email || !payload?.email_verified) {
      return res.status(401).json({ error: 'Unverified Google account' });
    }

    let { rows } = await pool.query(
      'SELECT id, email, name, role FROM users WHERE email = $1',
      [email]
    );

    let user = rows[0];
    if (!user) {
      const randomHash = await bcrypt.hash(crypto.randomUUID(), 10);
      const inserted = await pool.query(
        `INSERT INTO users (email, password_hash, name, role)
         VALUES ($1, $2, $3, 'fan')
         RETURNING id, email, name, role`,
        [email, randomHash, name]
      );
      user = inserted.rows[0];
    }

    res.json({ token: signToken(user), user });
  } catch {
    res.status(401).json({ error: 'Invalid Google credential' });
  }
});

// Auth
app.post('/api/auth/signup', async (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password || !name) return res.status(400).json({ error: 'Missing fields' });
  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows: [user] } = await pool.query(
      'INSERT INTO users (email, password_hash, name, role) VALUES ($1,$2,$3,$4) RETURNING id, email, name, role',
      [email, hash, name, 'fan']
    );
    res.status(201).json({ token: signToken(user), user });
  } catch {
    res.status(409).json({ error: 'Email already exists' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const { rows: [user] } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const safeUser = { id: user.id, email: user.email, name: user.name, role: user.role };
  res.json({ token: signToken(safeUser), user: safeUser });
});

// Matches & Balls
app.get('/api/matches', async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM matches
     ORDER BY CASE WHEN status = 'live' THEN 0 ELSE 1 END, id DESC
     LIMIT 100`
  );
  res.json({ matches: rows });
});

app.get('/api/matches/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();

    const params = [];
    const clauses = [];

    if (q) {
      params.push(`%${q}%`);
      clauses.push(
        `(title ILIKE $${params.length} OR team_a ILIKE $${params.length} OR team_b ILIKE $${params.length})`
      );
    }
    if (status) {
      params.push(status);
      clauses.push(`status = $${params.length}`);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT id, title, team_a, team_b, status, current_innings, last_seq
       FROM matches
       ${where}
       ORDER BY CASE WHEN status = 'live' THEN 0 ELSE 1 END, id DESC
       LIMIT 50`,
      params
    );

    res.json({ matches: rows });
  } catch (err) {
    console.error('Match search error:', err);
    res.status(500).json({ error: 'Failed to search matches' });
  }
});

app.get('/api/matches/:id/replay', async (req, res) => {
  try {
    const { rows: [match] } = await pool.query(
      'SELECT * FROM matches WHERE id = $1',
      [req.params.id]
    );
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const { rows: balls } = await pool.query(
      `SELECT seq, innings, over_num, ball_in_over, batter, bowler,
              runs, extras, is_wicket, is_legal, commentary
       FROM balls
       WHERE match_id = $1
       ORDER BY seq ASC`,
      [req.params.id]
    );

    res.json({ match, balls });
  } catch (err) {
    console.error('Replay fetch error:', err);
    res.status(500).json({ error: 'Failed to load replay' });
  }
});

app.get('/api/matches/:id/balls', async (req, res) => {
  const since = Number(req.query.since ?? -1);
  const { rows } = await pool.query(
    'SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC',
    [req.params.id, since]
  );
  res.json({ balls: rows });
});

// Predictions
app.post('/api/matches/:id/predictions', requireAuth, async (req, res) => {
  const { innings, over, bucket } = req.body;
  if (!['0-5', '6-10', '11+'].includes(bucket)) {
    return res.status(400).json({ error: 'Bucket must be 0-5, 6-10, or 11+' });
  }

  const { rows: existing } = await pool.query(
    'SELECT 1 FROM balls WHERE match_id = $1 AND innings = $2 AND over_num = $3 LIMIT 1',
    [req.params.id, innings, over]
  );
  if (existing.length > 0) {
    return res.status(409).json({ error: 'Over has already started; predictions are locked' });
  }

  try {
    const { rows: [pred] } = await pool.query(
      `INSERT INTO predictions (match_id, user_id, innings, over_num, bucket)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.params.id, req.user.id, innings, over, bucket]
    );
    res.status(201).json({ prediction: pred });
  } catch {
    res.status(409).json({ error: 'You already predicted this over' });
  }
});

// Leaderboard
app.get('/api/matches/:id/leaderboard', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, COALESCE(SUM(p.points_awarded), 0)::INT AS points
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1
     GROUP BY u.id, u.name
     ORDER BY points DESC
     LIMIT 50`,
    [req.params.id]
  );
  res.json({ leaderboard: rows });
});

// Fan Chat (5 msgs / 10s + AI moderation HTTP 422)
app.post('/api/matches/:id/chat', requireAuth, async (req, res) => {
  const { text } = req.body;
  if (!text?.trim()) return res.status(400).json({ error: 'Empty message' });

  const now = Date.now();
  const timestamps = (chatBuckets.get(req.user.id) || []).filter((t) => now - t < 10000);
  if (timestamps.length >= 5) {
    return res.status(429).json({ error: 'Rate limit: max 5 messages per 10 seconds' });
  }

  const mod = await moderateChatMessage(text);
  if (!mod.allowed) {
    return res.status(422).json({ error: mod.reason || 'Message rejected by moderation' });
  }

  timestamps.push(now);
  chatBuckets.set(req.user.id, timestamps);

  const { rows: [msg] } = await pool.query(
    `INSERT INTO chat_messages (match_id, user_id, user_name, text)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [req.params.id, req.user.id, req.user.name, text.trim()]
  );

  publishEvent(req.params.id, { type: 'chat', ...msg });
  res.status(201).json({ message: msg });
});

// Ask the Match (Grounded SQL aggregates -> LLM)
app.post('/api/matches/:id/ask', async (req, res) => {
  const { question } = req.body;
  if (!question?.trim()) return res.status(400).json({ error: 'Missing question' });

  try {
    const { rows: balls } = await pool.query(
      'SELECT * FROM balls WHERE match_id = $1 ORDER BY seq ASC',
      [req.params.id]
    );

    const batting = {};
    const bowling = {};
    for (const b of balls) {
      batting[b.batter] = (batting[b.batter] || 0) + Number(b.runs || 0);
      bowling[b.bowler] = (bowling[b.bowler] || 0) + (b.is_wicket ? 1 : 0);
    }

    const structuredStats = {
      summary: computeScoreboard(balls, 1),
      battingRuns: batting,
      bowlingWickets: bowling,
      totalBallsRecorded: balls.length,
    };

    const answer = await askMatchAI(question, structuredStats);
    res.json({ answer });
  } catch (err) {
    console.error('AskMatch error:', err?.message || err);
    res.status(502).json({ error: 'AI service unavailable. Please try again.' });
  }
});

// Admin simulate trigger
app.post('/api/matches/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
  const ball = await generateNextBall(req.params.id);
  res.json({ ball });
});

const server = http.createServer(app);
initWebSocketHub(server);

const PORT = process.env.PORT || 4000;
server.listen(PORT, async () => {
  await pool.query(
    `INSERT INTO matches (id, title, team_a, team_b, status)
     VALUES ('demo', 'IND vs AUS Live T20', 'IND', 'AUS', 'live')
     ON CONFLICT (id) DO NOTHING`
  );

  if (process.env.USE_LIVE_API === 'true') {
    startLiveMatchSync('demo', 20000);
  } else {
    startDemoSimulator();
  }

  console.log(`Krikbuzz Live running on http://localhost:${PORT}`);
});
