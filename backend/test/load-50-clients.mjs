import assert from 'node:assert/strict';
import { WebSocket } from 'ws';

const WS_BASE = process.env.WS_BASE || 'ws://localhost:4000';
const MATCH_ID = process.env.MATCH_ID || 'demo';
const CLIENT_COUNT = 50;
const OBSERVE_MS = 9000; // Covers ~2-3 simulator ticks at 3s intervals

function createClient(id, since = -1) {
  return new Promise((resolve, reject) => {
    const state = {
      id,
      since,
      seqs: [],
      firstBallAt: null,
      connectedAt: Date.now(),
      ws: null,
      closed: false,
    };

    const ws = new WebSocket(`${WS_BASE}/ws?matchId=${MATCH_ID}&since=${since}`);
    state.ws = ws;

    const timeout = setTimeout(() => {
      reject(new Error(`Client ${id} timed out connecting`));
    }, 5000);

    ws.on('open', () => {
      clearTimeout(timeout);
      resolve(state);
    });

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type !== 'ball') return;
      if (state.firstBallAt === null) {
        state.firstBallAt = Date.now();
      }
      state.seqs.push(msg.seq);
    });

    ws.on('close', () => {
      state.closed = true;
    });

    ws.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

async function run() {
  console.log(`Connecting ${CLIENT_COUNT} clients to ${WS_BASE}/ws?matchId=${MATCH_ID}...`);
  const clients = await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, i) => createClient(i, -1))
  );

  // Let clients observe live deliveries
  await new Promise((r) => setTimeout(r, OBSERVE_MS / 2));

  // Drop half of the clients to simulate mobile network loss
  const half = CLIENT_COUNT / 2;
  const droppedLastSeqs = [];
  for (let i = 0; i < half; i++) {
    const c = clients[i];
    const lastSeq = c.seqs.length ? c.seqs[c.seqs.length - 1] : -1;
    droppedLastSeqs.push({ id: c.id, lastSeq });
    c.ws.terminate();
  }
  console.log(`Dropped ${half} clients; waiting for missed balls...`);

  await new Promise((r) => setTimeout(r, OBSERVE_MS / 2));

  // Reconnect dropped clients with their last observed seq
  const reconnected = await Promise.all(
    droppedLastSeqs.map(({ id, lastSeq }) => createClient(id, lastSeq))
  );

  // Brief window to drain replay + next live ball
  await new Promise((r) => setTimeout(r, 3500));

  // Validate ordering & duplicates on all clients
  const allClients = [...clients.slice(half), ...reconnected];
  for (const c of allClients) {
    for (let i = 1; i < c.seqs.length; i++) {
      assert.ok(
        c.seqs[i] > c.seqs[i - 1],
        `Client ${c.id} saw non-increasing seq: ${c.seqs.slice(i - 1, i + 2)}`
      );
    }
    c.ws.close();
  }

  const reconnectCounts = reconnected.map((c) => c.seqs.length);
  const avgReplay =
    reconnectCounts.reduce((a, b) => a + b, 0) / reconnectCounts.length;

  console.log({
    connectedClients: CLIENT_COUNT,
    reconnectedClients: reconnected.length,
    avgMessagesAfterReconnect: Number(avgReplay.toFixed(2)),
    sampleLiveSeqs: clients[half].seqs.slice(-5),
    sampleReconnectedSeqs: reconnected[0].seqs.slice(-5),
  });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});