import { useEffect, useMemo, useState } from 'react';
import { apiFetch, getStoredUser } from './api';
import { useMatchSocket } from './hooks/useMatchSocket';
import AuthModal from './components/AuthModal';
import Scoreboard from './components/Scoreboard';
import BallFeed from './components/BallFeed';
import Predictions from './components/Predictions';
import Leaderboard from './components/Leaderboard';
import FanChat from './components/FanChat';
import AskMatch from './components/AskMatch';
import VirtualGround from './components/VirtualGround';
import MatchHistory from './components/MatchHistory';
import BroadcastCompare from './components/BroadcastCompare';

const LIVE_MATCH_ID = 'demo';

export default function App() {
  const [user, setUser] = useState(() => getStoredUser());
  const [authOpen, setAuthOpen] = useState(false);
  const [liveMatch, setLiveMatch] = useState(null);
  const [tab, setTab] = useState('feed');
  const [lbRefresh, setLbRefresh] = useState(0);

  const [mode, setMode] = useState('live'); // 'live' | 'replay'
  const [replayState, setReplayState] = useState({
    match: null,
    balls: [],
    cursor: 0,
    playing: false,
    speed: 1,
  });
  const [replayLoading, setReplayLoading] = useState(false);

  const { balls: liveBalls, chat, status } = useMatchSocket(LIVE_MATCH_ID);

  useEffect(() => {
    apiFetch('/api/matches')
      .then((d) => {
        const found = (d.matches || []).find((m) => m.id === LIVE_MATCH_ID);
        if (found) setLiveMatch(found);
      })
      .catch(() => {});
  }, []);

  // Replay playback timer
  useEffect(() => {
    if (mode !== 'replay' || !replayState.playing) return;
    const delayMs =
      replayState.speed === 5 ? 300 : replayState.speed === 2 ? 750 : 1500;

    const timer = setInterval(() => {
      setReplayState((prev) => {
        if (prev.cursor >= prev.balls.length) {
          return { ...prev, playing: false };
        }
        return { ...prev, cursor: prev.cursor + 1 };
      });
    }, delayMs);

    return () => clearInterval(timer);
  }, [mode, replayState.playing, replayState.speed]);

  const activeMatch = mode === 'replay' ? replayState.match : liveMatch;
  const activeMatchId = activeMatch?.id || LIVE_MATCH_ID;

  const activeBalls = useMemo(() => {
    if (mode === 'replay') {
      return replayState.balls.slice(0, replayState.cursor);
    }
    return liveBalls;
  }, [mode, replayState.balls, replayState.cursor, liveBalls]);

  const lastBall = useMemo(
    () => (activeBalls.length ? activeBalls[activeBalls.length - 1] : null),
    [activeBalls]
  );

  // Innings-aware stats so multi-innings Cricsheet replays don't show 0/0 early on
  const stats = useMemo(() => {
    const latestInnings = activeBalls.length
      ? activeBalls[activeBalls.length - 1].innings
      : activeMatch?.current_innings || 1;

    const innBalls = activeBalls.filter((b) => b.innings === latestInnings);
    const runs = innBalls.reduce(
      (s, b) => s + Number(b.runs || 0) + Number(b.extras || 0),
      0
    );
    const wickets = innBalls.filter((b) => b.is_wicket).length;
    const legal = innBalls.filter((b) => b.is_legal).length;
    const overs = `${Math.floor(legal / 6)}.${legal % 6}`;

    return {
      runs,
      wickets,
      overs,
      innings: latestInnings,
      recent: activeBalls.slice(-5).reverse(),
    };
  }, [activeBalls, activeMatch?.current_innings]);

  const scoreboardMatch = useMemo(() => {
    if (!activeMatch) return null;
    if (mode !== 'replay') return activeMatch;
    return { ...activeMatch, current_innings: stats.innings };
  }, [activeMatch, mode, stats.innings]);

  async function handleSimulate() {
    await apiFetch(`/api/matches/${LIVE_MATCH_ID}/simulate`, { method: 'POST' });
  }

  async function handleSelectReplay(selectedMatch) {
    setReplayLoading(true);
    try {
      const data = await apiFetch(`/api/matches/${selectedMatch.id}/replay`);
      const balls = Array.isArray(data?.balls) ? data.balls : [];
      if (!balls.length) return;

      setMode('replay');
      setTab('feed');
      setReplayState({
        match: data.match || selectedMatch,
        balls,
        cursor: 1,
        playing: true,
        speed: 1,
      });
      document.getElementById('match-centre')?.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      console.error('Failed to load replay:', err);
    } finally {
      setReplayLoading(false);
    }
  }

  function handleSelectLive() {
    setReplayState((prev) => ({ ...prev, playing: false }));
    setMode('live');
  }

  function handleReplayControl(patch) {
    setReplayState((prev) => ({ ...prev, ...patch }));
  }

  const jumpToTab = (nextTab) => {
    setTab(nextTab);
    document.getElementById('match-centre')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#06030c] text-zinc-100 selection:bg-violet-500/30">
      {/* Hero with violet radial glow */}
      <div className="relative overflow-hidden border-b border-white/10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-[-10%] h-[460px] w-[560px] rounded-full bg-violet-600/30 blur-[140px]"
        />

        {/* Floating navbar */}
        <header className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-xl bg-violet-600 flex items-center justify-center text-sm font-bold shadow-[0_0_24px_rgba(139,92,246,0.65)]">
              K
            </span>
            <span className="font-bold tracking-tight text-white">Krikbuzz Live</span>
          </div>

          <nav className="hidden md:flex items-center gap-6 px-5 py-2 rounded-full bg-white/[0.04] border border-white/10 text-xs text-zinc-300">
            <button onClick={() => jumpToTab('feed')} className="hover:text-white">
              {mode === 'replay' ? 'Replay Feed' : 'Live Feed'}
            </button>
            <button onClick={() => jumpToTab('compare')} className="hover:text-white">
              Compare
            </button>
            <button onClick={() => jumpToTab('predict')} className="hover:text-white">
              Predictions
            </button>
            <button onClick={() => jumpToTab('chat')} className="hover:text-white">
              Fan Chat
            </button>
            <button onClick={() => jumpToTab('ask')} className="hover:text-white">
              Ask AI
            </button>
          </nav>

          <div className="flex items-center gap-2">
            {mode === 'replay' && (
              <button
                onClick={handleSelectLive}
                className="px-3 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold"
              >
                Back to Live
              </button>
            )}
            {user?.role === 'admin' && mode === 'live' && (
              <button
                onClick={handleSimulate}
                className="px-3 py-1.5 rounded-full bg-amber-400 text-zinc-950 text-xs font-semibold"
              >
                +1 Ball
              </button>
            )}
            {user ? (
              <button
                onClick={() => {
                  localStorage.clear();
                  setUser(null);
                }}
                className="px-4 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 text-xs font-medium"
              >
                {user.name} · Out
              </button>
            ) : (
              <button
                onClick={() => setAuthOpen(true)}
                className="px-4 py-2 rounded-full bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white shadow-[0_0_24px_rgba(124,58,237,0.5)] transition"
              >
                Sign up
              </button>
            )}
          </div>
        </header>

        {/* Hero grid */}
        <section className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-12 lg:py-16 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/25 text-xs text-violet-200">
              <span
                className={`h-2 w-2 rounded-full ${
                  mode === 'replay' ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
                }`}
              />
              {mode === 'replay'
                ? `REPLAY · ${activeMatch?.title || activeMatchId}`
                : `${status.toUpperCase()} · Sub-second seq replay`}
            </div>

            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.05]">
              Every Ball.
              <br />
              Zero Lag.
            </h1>

            <p className="max-w-xl text-sm sm:text-base text-zinc-400 leading-relaxed">
              Real-time cricket commentary, archived ball-by-ball replays,
              over-bucket predictions, live leaderboards, moderated fan chat, and grounded AI Q&A.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={() => {
                  handleSelectLive();
                  jumpToTab('feed');
                }}
                className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold text-white shadow-[0_0_30px_rgba(124,58,237,0.45)] transition"
              >
                Watch live match
              </button>
              <button
                onClick={() =>
                  document.getElementById('match-history')?.scrollIntoView({ behavior: 'smooth' })
                }
                className="px-5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/15 text-sm font-medium text-zinc-200 transition"
              >
                Browse archive
              </button>
            </div>
          </div>

          {/* Phone frame preview */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-[300px] rounded-[2.5rem] p-3 bg-gradient-to-b from-violet-400/35 via-white/10 to-zinc-900 shadow-[0_25px_90px_-15px_rgba(124,58,237,0.55)]">
              <div className="rounded-[2rem] bg-[#0b0714] border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="font-semibold text-violet-300 truncate pr-2">
                    {activeMatch?.team_a || 'IND'} vs {activeMatch?.team_b || 'AUS'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full ${
                      mode === 'replay'
                        ? 'bg-amber-400/15 text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {mode === 'replay' ? 'REPLAY' : 'LIVE'}
                  </span>
                </div>
                <div className="text-3xl font-extrabold tabular-nums text-white">
                  {stats.runs}/{stats.wickets}{' '}
                  <span className="text-sm font-normal text-zinc-400">({stats.overs} ov)</span>
                </div>
                <div className="space-y-1.5">
                  {stats.recent.map((b) => (
                    <div
                      key={b.seq}
                      className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2 text-xs"
                    >
                      <span className="text-zinc-300 truncate pr-2">
                        {b.bowler} → {b.batter}
                      </span>
                      <span className="font-bold text-violet-300 shrink-0">
                        {b.is_wicket ? 'W' : !b.is_legal ? `${b.extras}wd` : `${b.runs}r`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature strip */}
        <div className="border-t border-white/10 bg-white/[0.02]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 overflow-x-auto text-xs text-zinc-400">
            <button onClick={() => jumpToTab('feed')} className="shrink-0 hover:text-white">
              Ball-by-Ball Feed
            </button>
            <span className="text-zinc-700">•</span>
            <button onClick={() => jumpToTab('compare')} className="shrink-0 hover:text-white">
              Broadcast Compare
            </button>
            <span className="text-zinc-700">•</span>
            <button onClick={() => jumpToTab('predict')} className="shrink-0 hover:text-white">
              Over Predictions
            </button>
            <span className="text-zinc-700">•</span>
            <button onClick={() => jumpToTab('predict')} className="shrink-0 hover:text-white">
              Live Leaderboard
            </button>
            <span className="text-zinc-700">•</span>
            <button onClick={() => jumpToTab('chat')} className="shrink-0 hover:text-white">
              Moderated Chat
            </button>
            <span className="text-zinc-700">•</span>
            <button onClick={() => jumpToTab('ask')} className="shrink-0 hover:text-white">
              Ask the Match AI
            </button>
          </div>
        </div>
      </div>

      {/* Match Centre */}
      <main
        id="match-centre"
        className={`${
          tab === 'compare' ? 'max-w-6xl' : 'max-w-3xl'
        } mx-auto px-4 py-8 space-y-4 transition-all`}
      >
        <div id="match-history">
          <MatchHistory
            activeMatchId={activeMatchId}
            mode={mode}
            onSelectLive={handleSelectLive}
            onSelectReplay={handleSelectReplay}
            replayState={replayState}
            onReplayControl={handleReplayControl}
          />
        </div>

        {replayLoading && (
          <div className="text-xs text-amber-300 px-1">Loading ball-by-ball replay…</div>
        )}

        <Scoreboard
          match={scoreboardMatch}
          balls={activeBalls}
          status={mode === 'replay' ? 'replay' : status}
        />

        <nav className="grid grid-cols-5 gap-1 bg-[#0d0818] p-1 rounded-2xl border border-white/10">
          {[
            ['feed', mode === 'replay' ? 'Replay' : 'Feed'],
            ['compare', 'Compare'],
            ['predict', 'Predict'],
            ['chat', 'Chat'],
            ['ask', 'Ask AI'],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`py-2 rounded-xl text-xs font-semibold transition ${
                tab === key
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {tab === 'feed' && (
          <div className="space-y-4">
            <VirtualGround lastBall={lastBall} />
            <BallFeed balls={activeBalls} />
          </div>
        )}
        {tab === 'compare' && (
          <BroadcastCompare
            mode={mode}
            match={scoreboardMatch}
            balls={activeBalls}
            lastBall={lastBall}
            replayState={replayState}
            onReplayControl={handleReplayControl}
          />
        )}
        {tab === 'predict' && (
          <div className="space-y-4">
            <Predictions
              matchId={LIVE_MATCH_ID}
              balls={liveBalls}
              user={user}
              onSubmitted={() => setLbRefresh((n) => n + 1)}
            />
            <Leaderboard matchId={LIVE_MATCH_ID} refreshKey={lbRefresh} />
          </div>
        )}
        {tab === 'chat' && (
          <FanChat
            matchId={LIVE_MATCH_ID}
            messages={chat}
            user={user}
            onOpenAuth={() => setAuthOpen(true)}
          />
        )}
        {tab === 'ask' && <AskMatch matchId={activeMatchId} />}
      </main>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(loggedInUser) => setUser(loggedInUser)}
      />
    </div>
  );
}