import { pool } from '../db/index.js';
import { publishEvent } from '../ws/hub.js';
import { generateCommentary } from './ai.js';
import { scorePrediction } from './cricketEngine.js';

const BATTERS = ['V. Kohli', 'R. Sharma', 'S. Gill', 'S. Yadav', 'H. Pandya'];
const BOWLERS = ['J. Bumrah', 'P. Cummins', 'M. Starc', 'R. Khan', 'T. Boult'];

let simInterval = null;

export async function generateNextBall(matchId = 'demo') {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: matchRows } = await client.query(
      'SELECT * FROM matches WHERE id = $1 FOR UPDATE',
      [matchId]
    );
    if (!matchRows.length) return null;

    const match = matchRows[0];
    const nextSeq = match.last_seq + 1;

    const { rows: prevBalls } = await client.query(
      'SELECT * FROM balls WHERE match_id = $1 AND innings = $2 ORDER BY seq ASC',
      [matchId, match.current_innings]
    );

    const legalBallsSoFar = prevBalls.filter((b) => b.is_legal).length;
    const wicketsSoFar = prevBalls.filter((b) => b.is_wicket).length;

    // Loop match cleanly after 20 overs or 10 wickets
    if (legalBallsSoFar >= 120 || wicketsSoFar >= 10) {
      await client.query('DELETE FROM balls WHERE match_id = $1', [matchId]);
      await client.query('DELETE FROM predictions WHERE match_id = $1', [matchId]);
      await client.query('UPDATE matches SET last_seq = 0, current_innings = 1 WHERE id = $1', [matchId]);
      await client.query('COMMIT');
      publishEvent(matchId, { type: 'match_reset', matchId });
      return null;
    }

    const overNum = Math.floor(legalBallsSoFar / 6);
    const ballInOver = (legalBallsSoFar % 6) + 1;

    const roll = Math.random();
    const isLegal = roll > 0.08;
    const isWicket = isLegal && roll < 0.14;
    const runs = isWicket ? 0 : isLegal ? [0, 1, 1, 2, 4, 6][Math.floor(Math.random() * 6)] : 0;
    const extras = isLegal ? 0 : 1;

    const batter = BATTERS[wicketsSoFar % BATTERS.length];
    const bowler = BOWLERS[overNum % BOWLERS.length];

    const { rows: [ball] } = await client.query(
      `INSERT INTO balls
       (match_id, seq, innings, over_num, ball_in_over, batter, bowler, runs, extras, is_legal, is_wicket, wicket_type)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING *`,
      [matchId, nextSeq, match.current_innings, overNum, ballInOver, batter, bowler, runs, extras, isLegal, isWicket, isWicket ? 'caught' : null]
    );

    await client.query('UPDATE matches SET last_seq = $1, updated_at = NOW() WHERE id = $2', [nextSeq, matchId]);

    // If over just completed, score predictions for this over
    if (isLegal && ballInOver === 6) {
      const overBalls = [...prevBalls, ball].filter((b) => b.over_num === overNum);
      const overRuns = overBalls.reduce((s, b) => s + b.runs + b.extras, 0);

      const { rows: preds } = await client.query(
        'SELECT * FROM predictions WHERE match_id = $1 AND innings = $2 AND over_num = $3 AND points_awarded IS NULL',
        [matchId, match.current_innings, overNum]
      );
      for (const p of preds) {
        const pts = scorePrediction(p.bucket, overRuns);
        await client.query('UPDATE predictions SET points_awarded = $1 WHERE id = $2', [pts, p.id]);
      }
    }

    await client.query('COMMIT');

    // Broadcast live ball IMMEDIATELY (never blocked by AI)
    publishEvent(matchId, { type: 'ball', ...ball });

    // M6(a): Fire-and-forget AI commentary update
    generateCommentary(ball)
      .then(async (commentary) => {
        await pool.query('UPDATE balls SET commentary = $1 WHERE id = $2', [commentary, ball.id]);
        publishEvent(matchId, { type: 'commentary', matchId, seq: ball.seq, commentary });
      })
      .catch(() => {});

    return ball;
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Simulator error:', err);
  } finally {
    client.release();
  }
}

export function startDemoSimulator() {
  if (simInterval) return;
  simInterval = setInterval(() => {
    generateNextBall('demo');
  }, 3000);
}