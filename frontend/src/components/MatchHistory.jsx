import { useEffect, useState } from 'react';
import { apiFetch } from '../api';

export default function MatchHistory({
  activeMatchId,
  mode,
  onSelectLive,
  onSelectReplay,
  replayState,
  onReplayControl,
}) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState(mode === 'replay' ? 'archive' : 'live');
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const statusParam = tab === 'live' ? 'live' : 'completed';
        const data = await apiFetch(
          `/api/matches/search?q=${encodeURIComponent(query)}&status=${statusParam}`
        );
        if (!cancelled) setMatches(data.matches || []);
      } catch (err) {
        console.error('Failed to search matches:', err);
        if (!cancelled) setMatches([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, tab]);

  const isReplay = mode === 'replay' && replayState;
  const totalBalls = replayState?.balls?.length || 0;
  const cursor = replayState?.cursor || 0;

  return (
    <div className="rounded-2xl bg-[#0d0818] border border-white/10 p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setTab('live');
            if (mode === 'replay') onSelectLive?.();
          }}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
            tab === 'live'
              ? 'bg-violet-600 text-white'
              : 'bg-white/[0.04] text-zinc-300 border border-white/10 hover:text-white'
          }`}
        >
          Live Now
        </button>

        <button
          type="button"
          onClick={() => setTab('archive')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
            tab === 'archive'
              ? 'bg-violet-600 text-white'
              : 'bg-white/[0.04] text-zinc-300 border border-white/10 hover:text-white'
          }`}
        >
          Archive / Replay
        </button>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search team or tournament (e.g. Indian Premier League)..."
          className="flex-1 min-w-[220px] rounded-xl bg-white/[0.04] border border-white/10 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-violet-400/60"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-52 overflow-y-auto pr-1">
        {loading && (
          <div className="text-xs text-zinc-400 py-2">Searching matches...</div>
        )}
        {!loading && matches.length === 0 && (
          <div className="text-xs text-zinc-400 py-2">
            No {tab === 'live' ? 'live' : 'archived'} matches found.
          </div>
        )}
        {matches.map((m) => {
          const active = m.id === activeMatchId;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => (m.status === 'live' ? onSelectLive?.(m) : onSelectReplay?.(m))}
              className={`text-left rounded-xl p-3 border transition ${
                active
                  ? 'bg-violet-500/15 border-violet-400/60'
                  : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
              }`}
            >
              <div
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  m.status === 'live' ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {m.status === 'live' ? 'LIVE' : 'REPLAY'}
              </div>
              <div className="text-xs font-semibold text-white mt-0.5 truncate">
                {m.title}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1">
                {m.last_seq ?? 0} deliveries recorded
              </div>
            </button>
          );
        })}
      </div>

      {isReplay && (
        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onReplayControl?.({ playing: !replayState.playing })}
            className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-zinc-950 text-xs font-bold"
          >
            {replayState.playing ? 'Pause' : 'Play'}
          </button>

          {[1, 2, 5].map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => onReplayControl?.({ speed: spd })}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                replayState.speed === spd
                  ? 'bg-violet-600 text-white border-violet-400/50'
                  : 'bg-white/[0.04] text-zinc-300 border-white/10'
              }`}
            >
              {spd}x
            </button>
          ))}

          <input
            type="range"
            min={0}
            max={totalBalls}
            value={cursor}
            onChange={(e) => onReplayControl?.({ cursor: Number(e.target.value) })}
            className="flex-1 min-w-[150px] accent-violet-500"
          />

          <span className="font-mono text-xs text-zinc-300 tabular-nums">
            Ball {cursor} / {totalBalls}
          </span>
        </div>
      )}
    </div>
  );
}
