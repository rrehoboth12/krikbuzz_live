import { pool } from '../db/index.js';
import { publishEvent } from '../ws/hub.js';

const lastStateByMatch = new Map();

function parseOvers(oversValue) {
  const num = Number(oversValue || 0);
  const overNum = Math.floor(num);
  const ballInOver = Math.min(6, Math.max(0, Math.round((num - overNum) * 10)));
  const legalBalls = overNum * 6 + ballInOver;
  return { overNum, ballInOver, legalBalls };
}

async function pickLiveMatchId(apiKey) {
  const url = `https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(apiKey)}&offset=0`;
  const res = await fetch(url);
  const json = await res.json();
  const matches = Array.isArray(json?.data) ? json.data : [];

  // Prefer a live match that already has a score array
  const withScore = matches.find(
    (m) => Array.isArray(m.score) && m.score.length > 0
  );
  const chosen = withScore || matches[0];

  if (chosen) {
    console.log(`Auto-selected match: ${chosen.name} (${chosen.id})`);
    return chosen.id;
  }

  return null;
}

export function startLiveMatchSync(matchId = 'demo', intervalMs = 20000) {
  const apiKey = process.env.CRICAPI_KEY;
  if (!apiKey) {
    console.warn('USE_LIVE_API=true, but CRICAPI_KEY is missing.');
    return null;
  }

  let externalId = process.env.LIVE_MATCH_ID || null;

  console.log(
    externalId
      ? `Live sync started: ${externalId} -> match "${matchId}" (every ${intervalMs / 1000}s)`
      : `Live sync started (auto-pick mode) -> match "${matchId}" (every ${intervalMs / 1000}s)`
  );

  const syncOnce = async () => {
    try {
      // Auto-select a live match on first run if LIVE_MATCH_ID is not set
      if (!externalId) {
        externalId = await pickLiveMatchId(apiKey);
        if (!externalId) {
          console.warn('No live matches found right now from currentMatches.');
          return;
        }
      }

      const url = `https://api.cricapi.com/v1/match_info?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(externalId)}`;
      const res = await fetch(url);
      const json = await res.json();
      const info = json?.data;

      if (!info) {
        console.warn('No match data returned:', json?.status || 'unknown');
        return;
      }

      // Sync team names & match title into the matches table
      const teamA = info.teamInfo?.[0]?.shortname || info.teams?.[0] || 'TEAM A';
      const teamB = info.teamInfo?.[1]?.shortname || info.teams?.[1] || 'TEAM B';
      const title = info.name || `${teamA} vs ${teamB}`;
      const inningsCount = Array.isArray(info.score) ? info.score.length : 0;

      if (inningsCount === 0) return;

      await pool.query(
        `UPDATE matches
         SET team_a = $1, team_b = $2, title = $3, current_innings = $4
         WHERE id = $5`,
        [teamA, teamB, title, inningsCount, matchId]
      );

      const latest = info.score[inningsCount - 1]; // { r, w, o, inning }
      const totalRuns = Number(latest.r ?? 0);
      const totalWickets = Number(latest.w ?? 0);
      const { overNum, ballInOver, legalBalls } = parseOvers(latest.o);

      const prev = lastStateByMatch.get(matchId);
      const snapshotKey = `${inningsCount}:${totalRuns}:${totalWickets}:${legalBalls}`;
      if (prev?.snapshotKey === snapshotKey) return;

      // Baseline on first poll or new innings (avoids inserting stale totals as a single ball)
      if (!prev || prev.innings !== inningsCount) {
        lastStateByMatch.set(matchId, {
          snapshotKey,
          innings: inningsCount,
          runs: totalRuns,
          wickets: totalWickets,
          legalBalls,
        });
        console.log(`Baseline synced: ${title} — ${totalRuns}/${totalWickets} (${latest.o} ov)`);
        return;
      }

      const deltaRuns = Math.max(0, totalRuns - prev.runs);
      const deltaWickets = Math.max(0, totalWickets - prev.wickets);
      const deltaLegal = Math.max(0, legalBalls - prev.legalBalls);

      lastStateByMatch.set(matchId, {
        snapshotKey,
        innings: inningsCount,
        runs: totalRuns,
        wickets: totalWickets,
        legalBalls,
      });

      const { rows: seqRows } = await pool.query(
        `SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq FROM balls WHERE match_id = $1`,
        [matchId]
      );
      const nextSeq = Number(seqRows[0].next_seq);

      const commentary = `${latest.inning || title} · ${totalRuns}/${totalWickets} (${latest.o} ov) · ${info.status || ''}`.trim();

      const { rows } = await pool.query(
        `INSERT INTO balls (
           match_id, seq, innings, over_num, ball_in_over,
           batter, bowler, runs, extras, is_wicket, is_legal, commentary
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         RETURNING *`,
        [
          matchId,
          nextSeq,
          inningsCount,
          overNum,
          ballInOver,
          'Live Striker',
          'Live Bowler',
          deltaRuns,
          0,
          deltaWickets > 0,
          deltaLegal > 0,
          commentary,
        ]
      );

      publishEvent(matchId, { type: 'ball', ...rows[0] });
      console.log(`Synced #${nextSeq}: ${commentary}`);
    } catch (err) {
      console.error('Live sync error:', err.message);
    }
  };

  syncOnce();
  return setInterval(syncOnce, intervalMs);
}