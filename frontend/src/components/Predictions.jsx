import { useState } from 'react';
import { apiFetch } from '../api';
import VirtualGround from './VirtualGround';

const BUCKETS = ['0-5', '6-10', '11+'];

export default function Predictions({ matchId, balls, user, onSubmitted }) {
  const [bucket, setBucket] = useState('6-10');
  const [status, setStatus] = useState(null);
  const [lockedPick, setLockedPick] = useState(null);

  const lastBall = balls.length ? balls[balls.length - 1] : null;
  const currentOver = lastBall?.over_num ?? 0;
  const nextOver = currentOver + 1;

  // Balls already bowled in the current over
  const overBalls = balls.filter((b) => b.over_num === currentOver && b.is_legal);
  const overRuns = balls
    .filter((b) => b.over_num === currentOver)
    .reduce((s, b) => s + b.runs + b.extras, 0);

  async function submitPrediction() {
    if (!user) return setStatus({ type: 'error', msg: 'Sign in to lock a prediction.' });
    try {
      await apiFetch(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        body: JSON.stringify({ innings: 1, over: nextOver, bucket }),
      });
      setLockedPick({ over: nextOver, bucket });
      setStatus({ type: 'ok', msg: `Locked ${bucket} runs for Over ${nextOver}!` });
      onSubmitted?.();
    } catch (err) {
      setStatus({ type: 'error', msg: err.message });
    }
  }

  return (
    <div className="space-y-4">
      <VirtualGround lastBall={lastBall} overPrediction={lockedPick} />

      <section className="rounded-2xl bg-[#0d0818] border border-white/10 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">Over {nextOver} Prediction</h2>
            <p className="text-[11px] text-zinc-400">
              Current Over {currentOver}: {overRuns} runs in {overBalls.length}/6 balls
            </p>
          </div>
          <span className="text-[11px] text-violet-300">10 pts exact · 3 pts adj</span>
        </div>

        {/* Live 6-ball simulation tracker */}
        <div className="grid grid-cols-6 gap-1.5">
          {Array.from({ length: 6 }).map((_, idx) => {
            const b = overBalls[idx];
            const txt = b ? (b.is_wicket ? 'W' : String(b.runs)) : '•';
            const cls = !b
              ? 'bg-white/[0.03] border-dashed border-white/15 text-zinc-600'
              : b.is_wicket
              ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
              : b.runs >= 4
              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
              : 'bg-violet-500/15 border-violet-400/30 text-violet-200';
            return (
              <div
                key={idx}
                className={`h-9 rounded-lg border flex items-center justify-center text-xs font-bold tabular-nums ${cls}`}
              >
                {txt}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {BUCKETS.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBucket(b)}
              className={`py-2.5 rounded-xl border text-xs font-semibold transition ${
                bucket === b
                  ? 'bg-violet-600 border-violet-400 text-white'
                  : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/[0.08]'
              }`}
            >
              {b} runs
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={submitPrediction}
          className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white transition"
        >
          Lock Prediction
        </button>

        {status && (
          <p
            className={`text-xs ${
              status.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {status.msg}
          </p>
        )}
      </section>
    </div>
  );
}