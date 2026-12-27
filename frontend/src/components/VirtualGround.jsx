import { useEffect, useState } from 'react';

function getBallVisual(ball) {
  if (!ball) {
    return {
      label: 'READY',
      endX: 118,
      endY: 112,
      color: '#e2e8f0',
      swingDeg: -10,
      arcY: 70,
      badge: 'bg-white/10 text-zinc-200',
    };
  }
  if (ball.is_wicket) {
    return {
      label: 'WICKET!',
      endX: 62,
      endY: 112,
      color: '#f43f5e',
      swingDeg: -75,
      arcY: 88,
      badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    };
  }
  if (!ball.is_legal) {
    return {
      label: `WIDE +${ball.extras}`,
      endX: 50,
      endY: 72,
      color: '#f59e0b',
      swingDeg: 0,
      arcY: 75,
      badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    };
  }
  if (ball.runs === 6) {
    return {
      label: 'SIX! 6',
      endX: 430,
      endY: 22,
      color: '#a855f7',
      swingDeg: -115,
      arcY: 16,
      badge: 'bg-violet-500/25 text-violet-200 border-violet-400/50',
    };
  }
  if (ball.runs === 4) {
    return {
      label: 'FOUR! 4',
      endX: 435,
      endY: 185,
      color: '#10b981',
      swingDeg: -95,
      arcY: 120,
      badge: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50',
    };
  }
  if (ball.runs === 0) {
    return {
      label: 'DOT BALL',
      endX: 185,
      endY: 114,
      color: '#94a3b8',
      swingDeg: -35,
      arcY: 96,
      badge: 'bg-zinc-700/50 text-zinc-200 border-zinc-600/50',
    };
  }
  return {
    label: `${ball.runs} RUN${ball.runs > 1 ? 'S' : ''}`,
    endX: 255 + ball.runs * 22,
    endY: ball.runs % 2 === 0 ? 158 : 66,
    color: '#38bdf8',
    swingDeg: -60,
    arcY: 82,
    badge: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
  };
}

export default function VirtualGround({ lastBall, overPrediction }) {
  const [phase, setPhase] = useState('idle'); // idle | bowling | hit
  const visual = getBallVisual(lastBall);

  useEffect(() => {
    if (!lastBall) return;
    setPhase('bowling');
    const hitTimer = setTimeout(() => setPhase('hit'), 480);
    const idleTimer = setTimeout(() => setPhase('idle'), 1900);
    return () => {
      clearTimeout(hitTimer);
      clearTimeout(idleTimer);
    };
  }, [lastBall?.seq]);

  const ballPos =
    phase === 'idle'
      ? { x: 378, y: 98 }
      : phase === 'bowling'
      ? { x: 118, y: 112 }
      : { x: visual.endX, y: visual.endY };

  const batAngle = phase === 'hit' ? visual.swingDeg : phase === 'bowling' ? 28 : 8;
  const bowlerOffset = phase === 'bowling' ? -18 : 0;

  return (
    <section className="rounded-2xl bg-[#0d0818] border border-white/10 p-4 space-y-3 overflow-hidden">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white">Virtual Ground</h2>
          <p className="text-[11px] text-zinc-400">
            {lastBall
              ? `Over ${lastBall.over_num}.${lastBall.ball_in_over} · ${lastBall.bowler} → ${lastBall.batter}`
              : 'Waiting for delivery...'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {overPrediction && (
            <span className="px-2.5 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-[11px] font-medium text-violet-200">
              Pick: {overPrediction.bucket} runs
            </span>
          )}
          <span
            className={`px-2.5 py-1 rounded-full border text-[11px] font-bold tracking-wide ${visual.badge}`}
          >
            {visual.label}
          </span>
        </div>
      </div>

      {/* Interactive SVG Stadium */}
      <div className="relative rounded-xl overflow-hidden border border-emerald-500/20 bg-emerald-950/60">
        <svg
          viewBox="0 0 480 220"
          className="w-full h-auto block"
          role="img"
          aria-label="Simulated cricket ground showing batter on left, bowler on right, bat swing and ball movement"
        >
          {/* Turf bands */}
          <defs>
            <radialGradient id="turfGlow" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#0f6b47" />
              <stop offset="100%" stopColor="#063726" />
            </radialGradient>
          </defs>
          <rect width="480" height="220" fill="url(#turfGlow)" />

          {/* Boundary & 30-yard circle */}
          <ellipse
            cx="240"
            cy="110"
            rx="222"
            ry="98"
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="2"
          />
          <ellipse
            cx="240"
            cy="110"
            rx="155"
            ry="66"
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />

          {/* Pitch strip */}
          <rect x="74" y="88" width="332" height="44" rx="4" fill="#d6b98c" opacity="0.9" />
          {/* Creases */}
          <line x1="106" y1="88" x2="106" y2="132" stroke="#ffffff" strokeWidth="2" opacity="0.85" />
          <line x1="374" y1="88" x2="374" y2="132" stroke="#ffffff" strokeWidth="2" opacity="0.85" />

          {/* Left Stumps (Batter end) */}
          <g
            transform={
              phase === 'hit' && lastBall?.is_wicket ? 'translate(68,100) rotate(-18)' : 'translate(68,98)'
            }
            style={{ transition: 'transform 220ms ease-out' }}
          >
            <rect x="0" y="0" width="3" height="24" rx="1" fill="#f8fafc" />
            <rect x="5" y="0" width="3" height="24" rx="1" fill="#f8fafc" />
            <rect x="10" y="0" width="3" height="24" rx="1" fill="#f8fafc" />
          </g>

          {/* Right Stumps (Bowler end) */}
          <g transform="translate(399,98)">
            <rect x="0" y="0" width="3" height="24" rx="1" fill="#f8fafc" />
            <rect x="5" y="0" width="3" height="24" rx="1" fill="#f8fafc" />
            <rect x="10" y="0" width="3" height="24" rx="1" fill="#f8fafc" />
          </g>

          {/* Shot trajectory arc */}
          {phase === 'hit' && lastBall && (
            <path
              d={`M 118 112 Q ${(118 + visual.endX) / 2} ${visual.arcY} ${visual.endX} ${visual.endY}`}
              fill="none"
              stroke={visual.color}
              strokeWidth="2.5"
              strokeDasharray="5 5"
              opacity="0.85"
            />
          )}

          {/* Batter (LEFT SIDE) */}
          <g transform="translate(96, 86)">
            {/* Head */}
            <circle cx="8" cy="-10" r="7" fill="#38bdf8" />
            {/* Helmet visor */}
            <rect x="10" y="-12" width="7" height="3" rx="1" fill="#0f172a" />
            {/* Torso */}
            <rect x="2" y="-2" width="12" height="22" rx="4" fill="#2563eb" />
            {/* Legs */}
            <line x1="5" y1="20" x2="2" y2="38" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
            <line x1="11" y1="20" x2="15" y2="38" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
            {/* Animated Bat */}
            <g
              transform={`translate(12, 8) rotate(${batAngle})`}
              style={{ transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            >
              <rect x="0" y="-2" width="4" height="10" rx="1" fill="#0f172a" />
              <rect x="-1" y="7" width="6" height="22" rx="2" fill="#f5c06b" />
            </g>
            <text x="-10" y="56" fontSize="9" fill="#cbd5e1" fontWeight="600">
              BATTER
            </text>
          </g>

          {/* Bowler (RIGHT SIDE) */}
          <g
            transform={`translate(${382 + bowlerOffset}, 86)`}
            style={{ transition: 'transform 380ms ease-out' }}
          >
            {/* Head */}
            <circle cx="0" cy="-10" r="7" fill="#facc15" />
            {/* Torso */}
            <rect x="-6" y="-2" width="12" height="22" rx="4" fill="#ca8a04" />
            {/* Bowling arm */}
            <line
              x1="-4"
              y1="2"
              x2={phase === 'bowling' ? -18 : -10}
              y2={phase === 'bowling' ? -12 : 12}
              stroke="#fde047"
              strokeWidth="4"
              strokeLinecap="round"
              style={{ transition: 'all 260ms ease-out' }}
            />
            {/* Legs */}
            <line x1="-3" y1="20" x2="-6" y2="38" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" />
            <line x1="3" y1="20" x2="7" y2="38" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" />
            <text x="-18" y="56" fontSize="9" fill="#cbd5e1" fontWeight="600">
              BOWLER
            </text>
          </g>

          {/* Cricket Ball */}
          <circle
            cx={ballPos.x}
            cy={ballPos.y}
            r="5.5"
            fill={phase === 'hit' ? visual.color : '#ef4444'}
            stroke="#fff"
            strokeWidth="1.2"
            style={{
              transition:
                phase === 'bowling'
                  ? 'cx 460ms linear, cy 460ms ease-in'
                  : 'cx 520ms cubic-bezier(0.2, 0.8, 0.2, 1), cy 520ms ease-out',
            }}
          />
        </svg>
      </div>
    </section>
  );
}