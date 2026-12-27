import { WebSocketServer } from 'ws';
import Redis from 'ioredis';
import { pool } from '../db/index.js';

function createRedisClient(url) {
  const client = new Redis(url, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    retryStrategy(times) {
      return Math.min(times * 500, 5000);
    },
  });

  client.on('error', (err) => {
    console.error('[redis]', err.message);
  });

  return client;
}

const redisUrl = process.env.REDIS_URL?.trim();
const redisPub = redisUrl ? createRedisClient(redisUrl) : null;
const redisSub = redisUrl ? createRedisClient(redisUrl) : null;

// matchId -> Set<WebSocket>
const rooms = new Map();

function sendToSocket(ws, payload) {
  if (ws.readyState !== ws.OPEN) return;

  // Buffer live ball/commentary events while a reconnecting client is draining replay
  if (ws._replaying && (payload.type === 'ball' || payload.type === 'commentary')) {
    ws._pendingLive.push(payload);
    return;
  }

  ws.send(JSON.stringify(payload));
}

function broadcastLocal(matchId, payload) {
  const clients = rooms.get(matchId);
  if (!clients) return;
  for (const ws of clients) {
    sendToSocket(ws, payload);
  }
}

export function publishEvent(matchId, payload) {
  if (redisPub && redisPub.status === 'ready') {
    redisPub.publish(`match:${matchId}`, JSON.stringify(payload)).catch((err) => {
      console.error('[redisPub publish]', err.message);
      broadcastLocal(matchId, payload);
    });
  } else {
    broadcastLocal(matchId, payload);
  }
}

export function initWebSocketHub(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  if (redisSub) {
    redisSub.psubscribe('match:*').catch((err) => {
      console.error('[redisSub psubscribe]', err.message);
    });

    redisSub.on('pmessage', (_pattern, channel, message) => {
      const matchId = channel.replace('match:', '');
      try {
        broadcastLocal(matchId, JSON.parse(message));
      } catch (err) {
        console.error('[redisSub parse]', err.message);
      }
    });
  }

  wss.on('connection', async (ws, req) => {
    const url = new URL(req.url, 'http://localhost');
    const matchId = url.searchParams.get('matchId') || 'demo';
    const sinceParam = url.searchParams.get('since');
    const parsedSince = sinceParam !== null ? Number(sinceParam) : -1;
    const sinceSeq = Number.isFinite(parsedSince) ? parsedSince : -1;

    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    rooms.get(matchId).add(ws);

    ws._replaying = false;
    ws._pendingLive = [];

    // M3: Replay missed balls in order BEFORE switching to live stream
    if (sinceSeq >= 0) {
      ws._replaying = true;
      let lastReplayedSeq = sinceSeq;

      try {
        const { rows } = await pool.query(
          'SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC',
          [matchId, sinceSeq]
        );

        for (const ball of rows) {
          if (ws.readyState !== ws.OPEN) break;
          ws.send(JSON.stringify({ type: 'ball', ...ball }));
          lastReplayedSeq = ball.seq;
        }
      } catch (err) {
        console.error('[ws replay]', err.message);
      } finally {
        ws._replaying = false;
        const queued = ws._pendingLive;
        ws._pendingLive = [];

        // Flush buffered live events in order, skipping balls already replayed
        for (const msg of queued) {
          if (ws.readyState !== ws.OPEN) break;
          if (msg.type === 'ball' && msg.seq <= lastReplayedSeq) continue;
          ws.send(JSON.stringify(msg));
        }
      }
    }

    ws.on('close', () => {
      ws._replaying = false;
      ws._pendingLive = [];
      rooms.get(matchId)?.delete(ws);
    });
  });

  return wss;
}