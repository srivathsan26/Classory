import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, ArrowUp, BookOpen, Check, Plus, Sparkles, Trash2, X } from 'lucide-react';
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
  const [searchParams, setSearchParams] = useSearchParams();
  const [messages, setMessages] = useState<ClayMessage[]>([]);
  const [lessons, setLessons] = useState<LessonMeta[]>([]);
  const [input, setInput] = useState('');
  const [selectedLesson, setSelectedLesson] = useState<LessonMeta | null>(null);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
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
    void loadHistory();
  }, []);

  useEffect(() => {
    const topicParam = searchParams.get('topic');
    if (!topicParam) return;
    setInput((prev) => (prev.trim() ? prev : `Explain ${topicParam} step by step`));
    if (lessons.length > 0) {
      const match = lessons.find(
        (l) =>
          topicParam.toLowerCase().includes(l.subject.toLowerCase()) ||
          topicParam.toLowerCase().includes(l.chapter.toLowerCase())
      );
      if (match) setSelectedLesson(match);
    }
    const next = new URLSearchParams(searchParams);
    next.delete('topic');
    setSearchParams(next, { replace: true });
  }, [searchParams, lessons, setSearchParams]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || sending) return;
    setError('');
    setSending(true);
    setContextMenuOpen(false);

    const contextualQuestion = selectedLesson
      ? `[${selectedLesson.subject} · ${selectedLesson.chapter}] ${trimmed}`.slice(0, 790)
      : trimmed.slice(0, 790);

    try {
      const data = await apiFetch<{ studentMessage: ClayMessage; clayMessage: ClayMessage }>('/api/clay/ask', {
        method: 'POST',
        body: JSON.stringify({ question: contextualQuestion }),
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
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">AI Study Companion</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Clay AI</h1>
          <p className="mt-1 text-sm text-[var(--grey-text)]">
            {lessons.length > 0 ? (
              <>
                Grounded in teacher notes:{' '}
                <span className="font-medium text-[var(--ink)]">
                  {lessons
                    .slice(0, 4)
                    .map((l) => `${l.subject} · ${l.chapter}`)
                    .join(' · ')}
                  {lessons.length > 4 ? ` (+${lessons.length - 4} more)` : ''}
                </span>
              </>
            ) : (
              'Answers strictly from your teachers’ uploaded lessons — step by step.'
            )}
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--grey-text)] hover:text-[var(--red)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear chat
          </button>
        )}
      </div>

      {!tenant?.aiEnabled && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] border border-[var(--red)]/20 p-4 text-sm text-[var(--red)] flex items-center gap-2.5">
          <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
          <span>
            AI features are currently turned OFF by your school administrator. A Principal can enable Clay AI under <strong>Branding &amp; AI</strong>.
          </span>
        </div>
      )}

      {/* Main Canvas matching Wireframe Page 8 */}
      <div className="classory-card relative flex flex-col min-h-[540px] max-h-[640px] overflow-hidden">
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-[var(--grey-text)]">
              Loading conversation…
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center text-center max-w-lg mx-auto py-8">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
                <Sparkles className="h-5 w-5" />
              </span>
              <h2 className="mt-5 text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
                Ask, the unclear
              </h2>
              <p className="mt-2 text-sm text-[var(--grey-text)]">
                Clay guides you step by step using only your teachers&apos; uploaded lessons and chapters.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending || !tenant?.aiEnabled}
                    onClick={() => void sendQuestion(prompt)}
                    className="classory-btn rounded-xl border border-[var(--grey-border)] bg-[var(--grey-50)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--teal-ink)] hover:bg-[var(--teal-surface)] cursor-pointer disabled:opacity-50 text-left"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={`flex flex-col ${m.role === 'student' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'student'
                      ? 'bg-[var(--teal-900)] text-white rounded-br-sm'
                      : 'bg-[var(--teal-surface)] text-[var(--ink)] rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
                {m.sourceLesson && (
                  <span className="mt-1 text-[11px] text-[var(--grey-text)]">
                    Source: {m.sourceLesson}
                  </span>
                )}
              </motion.div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div role="alert" className="border-t border-[var(--red)]/20 bg-[var(--red-50)] px-5 py-2.5 text-xs font-medium text-[var(--red)]">
            {error}
          </div>
        )}

        {/* Attached lesson context indicator */}
        {selectedLesson && (
          <div className="border-t border-[var(--grey-border)] bg-[var(--teal-surface)] px-5 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--teal-ink)]">
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              Focusing on: {selectedLesson.subject} · {selectedLesson.chapter} ({selectedLesson.title})
            </span>
            <button
              type="button"
              onClick={() => setSelectedLesson(null)}
              aria-label="Clear lesson context"
              className="rounded-md p-1 text-[var(--grey-text)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Wireframe "+" Lesson Context Popover */}
        <AnimatePresence>
          {contextMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
              role="dialog"
              aria-label="Choose a teacher lesson as context"
              className="absolute bottom-[74px] left-4 right-4 sm:right-auto sm:w-96 rounded-2xl border border-[var(--grey-border)] bg-[var(--surface-card)] p-3 shadow-lg z-20 space-y-1.5 max-h-64 overflow-y-auto"
            >
            <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-[var(--grey-text)]">
              <span>Attach chapter or note context</span>
              <button
                type="button"
                onClick={() => setContextMenuOpen(false)}
                aria-label="Close context picker"
                className="p-0.5 hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {lessons.length === 0 ? (
              <p className="px-2 py-3 text-xs text-[var(--grey-text)]">
                No uploaded teacher lessons found yet for your school.
              </p>
            ) : (
              lessons.map((lesson) => {
                const isSelected = selectedLesson?.id === lesson.id;
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => {
                      setSelectedLesson(isSelected ? null : lesson);
                      setContextMenuOpen(false);
                    }}
                      className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--teal-surface)] text-[var(--teal-ink)] font-semibold'
                        : 'hover:bg-[var(--grey-50)] text-[var(--ink)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{lesson.title}</div>
                      <div className="text-[11px] text-[var(--grey-text)] truncate">
                        {lesson.subject} · {lesson.chapter}
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-[var(--teal-ink)]" />}
                  </button>
                );
              })
            )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Wireframe Page 8 Bottom Pill Composer (+ button · input · send arrow) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="border-t border-[var(--grey-border)] bg-[var(--surface-card)] px-4 py-3"
        >
          <div className="flex items-center gap-2 rounded-full border border-[var(--grey-border)] bg-[var(--surface-subtle)] px-2 py-1.5 focus-within:border-[var(--teal-ink)] focus-within:bg-[var(--surface-card)] transition-colors">
            <button
              type="button"
              disabled={!tenant?.aiEnabled}
              onClick={() => setContextMenuOpen((o) => !o)}
              aria-label="Attach lesson context"
              title="Choose a teacher lesson or chapter"
              className={`classory-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full cursor-pointer disabled:opacity-50 ${
                selectedLesson || contextMenuOpen
                  ? 'bg-[var(--teal-900)] text-white'
                  : 'bg-[var(--surface-elevated)] border border-[var(--grey-border)] text-[var(--ink)] hover:bg-[var(--teal-surface)]'
              }`}
            >
              <Plus className="h-4 w-4" />
            </button>

            <label htmlFor="clay-input" className="sr-only">
              Ask, the unclear
            </label>
            <input
              id="clay-input"
              type="text"
              value={input}
              disabled={sending || !tenant?.aiEnabled}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask, the unclear…"
              className="flex-1 bg-transparent px-2 py-1.5 text-sm text-[var(--ink)] placeholder:text-[var(--grey-text)] focus:outline-none disabled:opacity-60"
            />

            <button
              type="submit"
              disabled={sending || !input.trim() || !tenant?.aiEnabled}
              aria-label="Send message to Clay AI"
              className="classory-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--teal-900)] text-white hover:opacity-95 disabled:opacity-40 cursor-pointer"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

