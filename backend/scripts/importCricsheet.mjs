import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { pool } from '../src/db/index.js';

for (const envPath of [path.resolve('.env'), path.resolve('backend/.env')]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

const DATA_DIR = fs.existsSync(path.resolve('data/cricsheet'))
  ? path.resolve('data/cricsheet')
  : path.resolve('backend/data/cricsheet');

function walkJsonFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJsonFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.json')) out.push(full);
  }
  return out;
}

async function importFile(filePath) {
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const info = data.info || {};

  const fileId = path.basename(filePath, '.json');
  const matchId = `cs_${fileId}`;
  const teamA = info.teams?.[0] || 'TEAM A';
  const teamB = info.teams?.[1] || 'TEAM B';
  const eventName = info.event?.name || info.match_type || 'Cricket Match';
  const dateStr = info.dates?.[0] || '';
  const title = `${teamA} vs ${teamB} — ${eventName}${dateStr ? ` (${dateStr})` : ''}`;

  await pool.query(
    `INSERT INTO matches (id, title, team_a, team_b, status, current_innings, last_seq)
     VALUES ($1, $2, $3, $4, 'completed', $5, 0)
     ON CONFLICT (id) DO NOTHING`,
    [matchId, title, teamA, teamB, data.innings?.length || 1]
  );

  const { rows: existing } = await pool.query(
    'SELECT COUNT(*)::int AS cnt FROM balls WHERE match_id = $1',
    [matchId]
  );
  if (existing[0].cnt > 0) {
    console.log(`Skipping ${matchId} (${existing[0].cnt} balls already in DB)`);
    return;
  }

  const rows = [];
  let seq = 0;

  for (let innIdx = 0; innIdx < (data.innings || []).length; innIdx++) {
    const innings = innIdx + 1;
    for (const overObj of data.innings[innIdx].overs || []) {
      const overNum = Number(overObj.over ?? 0);
      let ballInOver = 0;

      for (const d of overObj.deliveries || []) {
        seq += 1;
        const extrasObj = d.extras || {};
        const isLegal = !(extrasObj.wides || extrasObj.noballs);
        if (isLegal) ballInOver += 1;

        const batterRuns = Number(d.runs?.batter ?? 0);
        const extrasRuns = Number(d.runs?.extras ?? 0);
        const isWicket = Array.isArray(d.wickets) && d.wickets.length > 0;
        const wicketKind = isWicket ? d.wickets[0].kind : null;

        const commentary = isWicket
          ? `WICKET! ${d.batter} (${wicketKind}) off ${d.bowler}`
          : batterRuns === 6
          ? `SIX! ${d.batter} launches ${d.bowler}`
          : batterRuns === 4
          ? `FOUR! ${d.batter} drives ${d.bowler}`
          : !isLegal
          ? `Extra (${Object.keys(extrasObj).join('/')}) — ${d.bowler} to ${d.batter}`
          : `${d.bowler} to ${d.batter}, ${batterRuns} run${batterRuns === 1 ? '' : 's'}`;

        rows.push([
          matchId, seq, innings, overNum, ballInOver,
          d.batter || 'Batter', d.bowler || 'Bowler',
          batterRuns, extrasRuns, isWicket, isLegal, commentary,
        ]);
      }
    }
  }

  const BATCH = 250;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    const values = [];
    const placeholders = chunk.map((r, idx) => {
      const base = idx * 12;
      values.push(...r);
      return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11},$${base + 12})`;
    });
    await pool.query(
      `INSERT INTO balls (
         match_id, seq, innings, over_num, ball_in_over,
         batter, bowler, runs, extras, is_wicket, is_legal, commentary
       ) VALUES ${placeholders.join(',')}`,
      values
    );
  }

  await pool.query('UPDATE matches SET last_seq = $1 WHERE id = $2', [seq, matchId]);
  console.log(`Imported ${matchId}: ${title} (${seq} balls)`);
}

async function main() {
  if (!fs.existsSync(DATA_DIR)) {
    console.error(`Folder not found: ${DATA_DIR}`);
    process.exit(1);
  }
  const files = walkJsonFiles(DATA_DIR);
  console.log(`Found ${files.length} JSON files in ${DATA_DIR}`);
  for (const file of files) await importFile(file);
  await pool.end();
  console.log('Done.');
}

main().catch((err) => {
  console.error('Import failed:', err);
  process.exit(1);
});