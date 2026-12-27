import { useState } from 'react';
import { apiFetch } from '../api';

export default function FanChat({ matchId, messages, user, onOpenAuth }) {
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);

  async function handleSend(e) {
    e.preventDefault();
    if (!text.trim() || !user) return;
    setSending(true);
    setError(null);
    try {
      await apiFetch(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        body: JSON.stringify({ text: text.trim() }),
      });
      setText('');
    } catch (err) {
      setError(err.status === 422 ? `Blocked by AI moderation: ${err.message}` : err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Fan Chat</h2>
        <span className="text-[11px] text-slate-500">5 msgs / 10s · AI moderated</span>
      </div>

      <div className="h-60 overflow-y-auto space-y-2 pr-1">
        {!messages.length ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-500">
            No messages yet. Start the banter.
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id || m.created_at}
              className="text-sm bg-slate-800/70 border border-slate-800 rounded-xl px-3 py-2"
            >
              <span className="font-semibold text-indigo-300 mr-2">{m.user_name}</span>
              <span className="text-slate-100">{m.text}</span>
            </div>
          ))
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2"
        >
          {error}
        </p>
      )}

      {user ? (
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Say something about this ball..."
            disabled={sending}
            className="flex-1 rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-400"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-sm font-semibold text-white transition"
          >
            Send
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={onOpenAuth}
          className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-indigo-300 transition"
        >
          Sign in to join the live chat
        </button>
      )}
    </section>
  );
}