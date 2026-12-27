import { useState } from 'react';
import { apiFetch } from '../api';

const QUICK_PROMPTS = [
  'Who is the top scorer?',
  'How many wickets so far?',
  'What is the current run rate?',
];

export default function AskMatch({ matchId }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [loading, setLoading] = useState(false);

  async function ask(q) {
    const trimmed = q.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    setLoading(true);
    try {
      const data = await apiFetch(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question: trimmed }),
      });
      setAnswer(data.answer);
    } catch (err) {
      setAnswer(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-white">Ask the Match</h2>
        <p className="text-xs text-slate-400">Answers strictly from stored ball data.</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => ask(q)}
            className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-300 transition"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. Who is the top scorer so far?"
          className="flex-1 rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-sm font-semibold transition"
        >
          {loading ? '...' : 'Ask'}
        </button>
      </form>

      {answer && (
        <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3 text-sm leading-relaxed text-slate-100">
          {answer}
        </div>
      )}
    </section>
  );
}