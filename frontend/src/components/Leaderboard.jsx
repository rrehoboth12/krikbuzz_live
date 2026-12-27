import { useEffect, useState } from 'react';
import { apiFetch } from '../api';

export default function Leaderboard({ matchId, refreshKey }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch(`/api/matches/${matchId}/leaderboard`)
      .then((data) => active && setRows(data.leaderboard || []))
      .catch(() => active && setRows([]))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [matchId, refreshKey]);

  return (
    <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
      <h2 className="text-sm font-semibold text-white mb-3">Leaderboard</h2>
      {loading ? (
        <p className="text-xs text-slate-400">Loading standings...</p>
      ) : !rows.length ? (
        <p className="text-xs text-slate-400">No settled predictions yet.</p>
      ) : (
        <ol className="space-y-2">
          {rows.map((r, idx) => (
            <li
              key={r.id}
              className="flex items-center justify-between text-sm bg-slate-800/70 rounded-lg px-3 py-2"
            >
              <span className="text-slate-200">
                <strong className="text-slate-400 mr-2">#{idx + 1}</strong>
                {r.name}
              </span>
              <span className="font-semibold text-amber-300 tabular-nums">{r.points} pts</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}