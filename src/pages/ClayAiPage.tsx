import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, Bot, Send, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { ClayMessage } from '../shared/types';

interface LessonMeta {
  id: string;
  title: string;
  subject: string;
  chapter: string;
}

export const ClayAiPage: React.FC = () => {
  const { tenant, apiFetch } = useAuth();
  const [messages, setMessages] = useState<ClayMessage[]>([]);
  const [lessons, setLessons] = useState<LessonMeta[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ messages: ClayMessage[]; lessons: LessonMeta[] }>('/api/clay/history');
      setMessages(data.messages ?? []);
      setLessons(data.lessons ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Clay AI chat.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || sending) return;
    setError('');
    setSending(true);

    try {
      const data = await apiFetch<{ studentMessage: ClayMessage; clayMessage: ClayMessage }>('/api/clay/ask', {
        method: 'POST',
        body: JSON.stringify({ question: trimmed }),
      });
      setMessages((prev) => [...prev, data.studentMessage, data.clayMessage]);
      setInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clay AI could not respond.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    await apiFetch('/api/clay/history', { method: 'DELETE' });
    setMessages([]);
  };

  const starterPrompts = [
    'Why is this a decomposition?',
    'Why does a ball slow down when I throw it up?',
    'How do I tell oxidation from reduction in CuO + H2?',
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-900)]">Clay AI Tutor · 24×7</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Ask Clay anything…</h1>
          <p className="text-sm text-[var(--grey-text)]">
            Answers strictly from your teachers&apos; uploaded lessons — step by step, never giving the answer away.
          </p>
        </div>

        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--grey-text)] hover:text-[var(--red)] cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear chat
        </button>
      </div>

      {!tenant?.aiEnabled && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] border border-[var(--red)]/20 p-4 text-sm text-[var(--red)] flex items-center gap-2.5">
          <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
          <span>
            AI features are currently turned OFF by your school administrator. A Principal can enable Clay AI under <strong>Branding &amp; AI</strong>.
          </span>
        </div>
      )}

      {/* Grounded Teacher Lessons Indicator */}
      <div className="rounded-2xl bg-white border border-[var(--grey-border)] px-4 py-3 flex flex-wrap items-center gap-2 text-xs">
        <BookOpen className="h-4 w-4 text-[var(--teal-900)] shrink-0" />
        <span className="font-semibold text-[var(--ink)]">Grounded in teacher notes:</span>
        {lessons.map((l) => (
          <span key={l.id} className="rounded-lg bg-[var(--teal-50)] px-2.5 py-1 font-medium text-[var(--teal-900)]">
            {l.subject} · {l.chapter}
          </span>
        ))}
      </div>

      {/* Chat Thread Container */}
      <div className="classory-card flex flex-col h-[520px] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="text-sm text-[var(--grey-text)]">Loading conversation…</div>
          ) : messages.length === 0 ? (
            <div className="py-10 text-center max-w-md mx-auto">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--teal-50)] text-[var(--teal-900)]">
                <Bot className="h-6 w-6" />
              </span>
              <h2 className="mt-3 text-base font-bold">Start a step-by-step study session</h2>
              <p className="mt-1 text-xs text-[var(--grey-text)]">
                Ask any doubt from your uploaded chapters, or pick a prompt below.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'student' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'student'
                      ? 'bg-[var(--teal-900)] text-white rounded-br-sm'
                      : 'bg-[var(--teal-50)] text-[var(--ink)] rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
                {m.sourceLesson && (
                  <span className="mt-1 text-[11px] text-[var(--grey-text)]">
                    Source: {m.sourceLesson}
                  </span>
                )}
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {/* Starter Prompts */}
        <div className="border-t border-[var(--grey-border)] bg-[var(--grey-50)] px-4 py-2.5 flex flex-wrap gap-2">
          {starterPrompts.map((p) => (
            <button
              key={p}
              type="button"
              disabled={sending || !tenant?.aiEnabled}
              onClick={() => sendQuestion(p)}
              className="rounded-lg border border-[var(--grey-border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--teal-500)] cursor-pointer disabled:opacity-50"
            >
              {p}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="border-t border-[var(--red)]/20 bg-[var(--red-50)] px-4 py-2.5 text-xs font-medium text-[var(--red)]">
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="border-t border-[var(--grey-border)] bg-white p-3 flex items-center gap-2.5"
        >
          <label htmlFor="clay-input" className="sr-only">
            Ask Clay anything
          </label>
          <input
            id="clay-input"
            type="text"
            value={input}
            disabled={sending || !tenant?.aiEnabled}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Clay anything from your lessons…"
            className="flex-1 rounded-xl border border-[var(--grey-border)] px-4 py-2.5 text-sm focus:border-[var(--teal-900)] focus:outline-none disabled:bg-[var(--grey-50)]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim() || !tenant?.aiEnabled}
            aria-label="Send message to Clay AI"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--teal-900)] px-4 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">{sending ? 'Thinking…' : 'Ask'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
