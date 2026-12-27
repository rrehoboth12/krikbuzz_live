import 'dotenv/config';
import { pool } from './src/db/index.js';

const byStatus = await pool.query(`
  SELECT status, COUNT(*)::int AS matches
  FROM matches
  GROUP BY status
  ORDER BY status
`);
console.table(byStatus.rows);

const totals = await pool.query(`
  SELECT
    (SELECT COUNT(*)::int FROM matches) AS total_matches,
    (SELECT COUNT(*)::int FROM balls) AS total_balls
`);
console.log(totals.rows[0]);

await pool.end();
