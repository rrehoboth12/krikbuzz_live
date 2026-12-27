import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';

const BASE = process.env.API_BASE || 'http://localhost:4000';
const WS_BASE = BASE.replace(/^http/, 'ws');

test('health & matches contract', async () => {
  const h = await fetch(`${BASE}/api/health`);
  assert.equal(h.status, 200);
  assert.deepEqual(await h.json(), { status: 'ok' });

  const m = await fetch(`${BASE}/api/matches`);
  assert.equal(m.status, 200);
  const body = await m.json();
  assert.ok(Array.isArray(body.matches));
});

test('fan cannot call admin simulate endpoint', async () => {
  const email = `fan_${Date.now()}@test.local`;
  const signup = await fetch(`${BASE}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Password123!', name: 'Test Fan' }),
  });
  assert.equal(signup.status, 201);
  const { token } = await signup.json();

  const sim = await fetch(`${BASE}/api/matches/demo/simulate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(sim.status, 403);

  const chat = await fetch(`${BASE}/api/matches/demo/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ text: 'you idiot bowler' }),
  });
  assert.equal(chat.status, 422);
});

test('ws reconnect replays balls in strictly increasing seq order', async () => {
  const res = await fetch(`${BASE}/api/matches/demo/balls?since=-1`);
  const { balls } = await res.json();
  const since = balls.length > 2 ? balls[balls.length - 3].seq : -1;

  const received = [];
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${since}`);
    const timer = setTimeout(() => {
      ws.close();
      resolve();
    }, 1200);

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') received.push(msg.seq);
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  for (let i = 1; i < received.length; i++) {
    assert.ok(received[i] > received[i - 1], `Out-of-order seq: ${received}`);
  }
});