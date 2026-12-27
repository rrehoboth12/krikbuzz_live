import { useEffect, useMemo, useRef, useState } from 'react';
import VirtualGround from './VirtualGround';

function parseYouTubeId(url) {
  if (!url) return null;
  const match = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{6,})/
  );
  return match ? match[1] : null;
}

export default function BroadcastCompare({
  mode,
  match,
  balls,
  lastBall,
  replayState,
  onReplayControl,
}) {
  const videoRef = useRef(null);

  const [sourceType, setSourceType] = useState('file'); // 'file' | 'url' | 'youtube'
  const [videoUrl, setVideoUrl] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [layout, setLayout] = useState('split'); // 'split' | 'pip' | 'stage'
  const [audioSource, setAudioSource] = useState('original'); // 'original' | 'muted'
  const [secondsPerBall, setSecondsPerBall] = useState(1.5);
  const [autoSync, setAutoSync] = useState(true);
  const [stageMode, setStageMode] = useState(false);

  useEffect(() => {
    return () => {
      if (fileUrl) URL.revokeObjectURL(fileUrl);
    };
  }, [fileUrl]);

  const activeSrc = sourceType === 'file' ? fileUrl : videoUrl.trim();
  const ytId = sourceType === 'youtube' ? parseYouTubeId(videoUrl.trim()) : null;

  const isPlaying = mode === 'replay' ? Boolean(replayState?.playing) : true;
  const speed = mode === 'replay' ? replayState?.speed || 1 : 1;

  // Keep HTML5 video playback rate and play/pause aligned with replay controls
  useEffect(() => {
    const el = videoRef.current;
    if (!el || sourceType === 'youtube' || !activeSrc) return;

    el.playbackRate = speed;
    el.muted = audioSource === 'muted';

    if (mode === 'replay') {
      if (replayState?.playing) {
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    }
  }, [activeSrc, sourceType, mode, replayState?.playing, speed, audioSource]);

  // Map ball cursor -> video timestamp when scrubbing or auto-syncing in replay mode
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !autoSync || mode !== 'replay' || sourceType === 'youtube' || !activeSrc) {
      return;
    }
    const targetTime = Math.max(0, (replayState?.cursor || 0) * secondsPerBall);
    if (Number.isFinite(el.duration) && targetTime > el.duration) return;
    if (Math.abs(el.currentTime - targetTime) > 0.85) {
      el.currentTime = targetTime;
    }
  }, [replayState?.cursor, secondsPerBall, autoSync, mode, sourceType, activeSrc]);

  const scoreboardLine = useMemo(() => {
    if (!balls.length) return '0/0 (0.0 ov)';
    const inn = balls[balls.length - 1].innings;
    const innBalls = balls.filter((b) => b.innings === inn);
    const runs = innBalls.reduce((s, b) => s + Number(b.runs || 0) + Number(b.extras || 0), 0);
    const wkts = innBalls.filter((b) => b.is_wicket).length;
    const legal = innBalls.filter((b) => b.is_legal).length;
    return `${runs}/${wkts} (${Math.floor(legal / 6)}.${legal % 6} ov)`;
  }, [balls]);

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    setFileUrl(URL.createObjectURL(file));
    setSourceType('file');
  }

  function handleMasterToggle() {
    if (mode === 'replay') {
      onReplayControl?.({ playing: !replayState?.playing });
    } else if (videoRef.current) {
      if (videoRef.current.paused) videoRef.current.play().catch(() => {});
      else videoRef.current.pause();
    }
  }

  const originalPane = (
    <div className="relative rounded-2xl overflow-hidden bg-black border border-white/10 min-h-[260px] flex flex-col">
      <div className="flex items-center justify-between px-3 py-2 bg-black/70 border-b border-white/10 text-[11px]">
        <span className="font-semibold text-amber-300 uppercase tracking-wider">
          Original / Reference Feed
        </span>
        <span className="text-zinc-400">
          {sourceType === 'youtube' ? 'Embed (no frame sync)' : `${speed}x`}
        </span>
      </div>

      {sourceType === 'youtube' && ytId ? (
        <iframe
          title="Original reference broadcast"
          src={`https://www.youtube.com/embed/${ytId}?rel=0`}
          className="w-full flex-1 min-h-[240px]"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : activeSrc ? (
        <video
          ref={videoRef}
          src={activeSrc}
          controls
          playsInline
          className="w-full flex-1 object-cover bg-black"
        />
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-xs text-zinc-400 space-y-2">
          <p className="text-zinc-200 font-medium">No reference video loaded</p>
          <p>Pick a local MP4/WebM export or paste a direct video / YouTube URL above.</p>
        </div>
      )}
    </div>
  );

  const simulationPane = (
    <div className="relative rounded-2xl overflow-hidden bg-[#090512] border border-violet-400/25 min-h-[260px] flex flex-col">
      <div className="flex items-center justify-between px-3 py-2 bg-violet-950/40 border-b border-white/10 text-[11px]">
        <span className="font-semibold text-violet-300 uppercase tracking-wider">
          Simulation · {match?.title || 'Live Match'}
        </span>
        <span className="font-mono text-zinc-200">{scoreboardLine}</span>
      </div>

      <div className="p-3 flex-1 flex flex-col justify-between gap-3">
        <VirtualGround lastBall={lastBall} />
        <div className="flex items-center justify-between text-xs text-zinc-300 bg-white/[0.04] rounded-xl px-3 py-2">
          <span className="truncate pr-2">
            {lastBall
              ? `${lastBall.bowler} → ${lastBall.batter}: ${lastBall.commentary || ''}`
              : 'Waiting for delivery...'}
          </span>
          <span className="font-mono font-bold text-amber-300 shrink-0">
            {lastBall
              ? lastBall.is_wicket
                ? 'W'
                : !lastBall.is_legal
                  ? `${lastBall.extras}wd`
                  : `${lastBall.runs}r`
              : '—'}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <section
      className={`rounded-2xl border border-white/10 bg-[#0d0818] p-4 space-y-3 ${
        stageMode ? 'ring-2 ring-violet-500/60' : ''
      }`}
    >
      {/* Source & Broadcast Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-medium cursor-pointer">
          Load MP4/WebM
          <input type="file" accept="video/*" onChange={handleFileChange} className="hidden" />
        </label>

        <select
          value={sourceType}
          onChange={(e) => setSourceType(e.target.value)}
          className="rounded-xl bg-[#150e24] border border-white/10 px-2.5 py-1.5 text-xs text-zinc-200"
        >
          <option value="file">Local File</option>
          <option value="url">Direct Video URL</option>
          <option value="youtube">YouTube Link</option>
        </select>

        {sourceType !== 'file' && (
          <input
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder={
              sourceType === 'youtube'
                ? 'Paste YouTube watch or share URL...'
                : 'Paste direct .mp4 / .webm URL...'
            }
            className="flex-1 min-w-[200px] rounded-xl bg-white/[0.04] border border-white/10 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-violet-400/60"
          />
        )}

        <div className="flex items-center gap-1 bg-white/[0.03] p-1 rounded-xl border border-white/10 text-[11px]">
          {[
            ['split', 'Side-by-Side'],
            ['pip', 'PiP'],
            ['stage', 'Sim Focus'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setLayout(key)}
              className={`px-2.5 py-1 rounded-lg font-medium ${
                layout === key ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Sync & Broadcast Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-300 border-t border-white/10 pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleMasterToggle}
            className="px-3 py-1 rounded-lg bg-amber-400 text-zinc-950 font-bold"
          >
            {isPlaying ? 'Pause Broadcast' : 'Play Broadcast'}
          </button>

          <button
            type="button"
            onClick={() => setAudioSource((a) => (a === 'original' ? 'muted' : 'original'))}
            className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10"
          >
            Audio: {audioSource === 'original' ? 'Original' : 'Muted'}
          </button>

          {mode === 'replay' && (
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => setAutoSync(e.target.checked)}
                className="accent-violet-500"
              />
              Sync to ball
            </label>
          )}

          {mode === 'replay' && sourceType !== 'youtube' && (
            <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
              Sec/ball
              <input
                type="number"
                min={0.2}
                max={10}
                step={0.1}
                value={secondsPerBall}
                onChange={(e) => setSecondsPerBall(Number(e.target.value) || 1.5)}
                className="w-16 rounded-lg bg-[#150e24] border border-white/10 px-2 py-0.5 text-zinc-100"
              />
            </label>
          )}
        </div>

        <button
          type="button"
          onClick={() => setStageMode((s) => !s)}
          className={`px-3 py-1 rounded-lg border font-semibold ${
            stageMode
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-white/[0.05] border-white/10 text-zinc-200'
          }`}
        >
          {stageMode ? 'ON AIR (OBS Ready)' : 'Broadcast Mode'}
        </button>
      </div>

      {/* Comparison Stage */}
      {layout === 'split' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {originalPane}
          {simulationPane}
        </div>
      )}

      {layout === 'pip' && (
        <div className="relative">
          {simulationPane}
          <div className="mt-3 md:mt-0 md:absolute md:bottom-4 md:right-4 md:w-72 shadow-2xl">
            {originalPane}
          </div>
        </div>
      )}

      {layout === 'stage' && <div className="space-y-3">{simulationPane}</div>}
    </section>
  );
}