export default function BallFeed({ balls }) {
  if (!balls.length) {
    return (
      <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-8 text-center space-y-1">
        <p className="text-sm font-medium text-slate-200">Waiting for the first delivery</p>
        <p className="text-xs text-slate-500">Live balls appear here every 3 seconds.</p>
      </div>
    );
  }

  const ordered = [...balls].reverse();

  return (
    <div className="space-y-2.5" role="feed" aria-label="Ball by ball commentary">
      {ordered.map((b) => {
        const label = b.is_wicket
          ? 'W'
          : !b.is_legal
          ? `${b.extras}wd`
          : String(b.runs);

        const badgeColor = b.is_wicket
          ? 'bg-rose-600 text-white shadow-sm shadow-rose-900/50'
          : b.runs === 6
          ? 'bg-violet-600 text-white shadow-sm shadow-violet-900/50'
          : b.runs === 4
          ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-900/50'
          : 'bg-slate-800 text-slate-200 border border-slate-700';

        const accentBorder = b.is_wicket
          ? 'border-l-rose-500'
          : b.runs === 6
          ? 'border-l-violet-500'
          : b.runs === 4
          ? 'border-l-emerald-500'
          : 'border-l-slate-700';

        return (
          <article
            key={b.seq}
            className={`rounded-2xl bg-slate-900/90 border border-slate-800/90 border-l-4 ${accentBorder} p-3.5 flex gap-3 items-start`}
          >
            <div
              className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-xs font-bold tabular-nums ${badgeColor}`}
            >
              {label}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-medium text-slate-300 tabular-nums">
                  Over {b.over_num}.{b.ball_in_over}
                  <span className="text-slate-600 mx-1.5">•</span>
                  <span className="text-slate-500">#{b.seq}</span>
                </span>
                <span className="truncate">
                  {b.bowler} to <strong className="text-slate-200 font-medium">{b.batter}</strong>
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-100">
                {b.commentary || (
                  <span className="inline-flex items-center gap-1.5 text-xs italic text-slate-500 animate-pulse">
                    Generating AI commentary...
                  </span>
                )}
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}