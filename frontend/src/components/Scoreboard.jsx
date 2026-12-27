export default function Scoreboard({ match, balls, status }) {
  const innings = match?.current_innings || 1;
  const innBalls = balls.filter((b) => b.innings === innings);

  const runs = innBalls.reduce((sum, b) => sum + b.runs + b.extras, 0);
  const wickets = innBalls.filter((b) => b.is_wicket).length;
  const legalBalls = innBalls.filter((b) => b.is_legal).length;

  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  const rr = legalBalls > 0 ? ((runs / legalBalls) * 6).toFixed(2) : '0.00';

  const statusConfig = {
    live: {
      badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      dot: 'bg-emerald-400 animate-pulse',
      label: 'LIVE',
    },
    connecting: {
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      dot: 'bg-amber-400 animate-pulse',
      label: 'SYNCING',
    },
    reconnecting: {
      badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
      dot: 'bg-rose-400',
      label: 'RECONNECTING',
    },
  }[status] || {
    badge: 'bg-slate-800 text-slate-300 border-slate-700',
    dot: 'bg-slate-400',
    label: status.toUpperCase(),
  };

  return (
    <section
      aria-label="Live Scoreboard"
      className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-slate-800/90 p-5 shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-slate-400">
            <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 font-semibold">
              {match?.team_a || 'IND'}
            </span>
            <span>vs</span>
            <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 font-semibold">
              {match?.team_b || 'AUS'}
            </span>
            <span className="text-slate-600">•</span>
            <span>Inn {innings}</span>
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-4xl font-extrabold tracking-tight text-white tabular-nums">
              {runs}/{wickets}
            </span>
            <span className="text-sm font-medium text-slate-400 tabular-nums">
              ({overs} ov)
            </span>
          </div>
        </div>

        <span
          role="status"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-full border ${statusConfig.badge}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dot}`} />
          {statusConfig.label}
        </span>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-800/80 grid grid-cols-3 gap-2 text-xs">
        <div>
          <span className="block text-slate-500">Run Rate</span>
          <strong className="text-slate-100 text-sm tabular-nums">{rr}</strong>
        </div>
        <div>
          <span className="block text-slate-500">Legal Balls</span>
          <strong className="text-slate-100 text-sm tabular-nums">{legalBalls}</strong>
        </div>
        <div className="text-right">
          <span className="block text-slate-500">Synced</span>
          <strong className="text-slate-100 text-sm tabular-nums">#{balls.length}</strong>
        </div>
      </div>
    </section>
  );
}