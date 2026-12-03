import React, { useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  EyeOff,
  Play,
  Plus,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { CodeLanguage, CodingProblem, CodingSubmissionResult, DifficultyLevel } from '../shared/types';

interface ProblemsResponse {
  problems: CodingProblem[];
  runnerConfigured: boolean;
  runnerKind: string;
  allowMockRunner?: boolean;
}

const DEFAULT_SNIPPETS: Record<CodeLanguage, string> = {
  python: 'n = input().strip()\nprint(n)\n',
  javascript: 'const fs = require("fs");\nconst s = fs.readFileSync(0, "utf8").trim();\nconsole.log(s);\n',
  java: 'import java.util.*;\npublic class Main {\n  public static void main(String[] args) {\n    Scanner sc = new Scanner(System.in);\n    System.out.println(sc.nextLine());\n  }\n}\n',
  cpp: '#include <iostream>\nusing namespace std;\nint main() {\n  string s; getline(cin, s);\n  cout << s << endl;\n  return 0;\n}\n',
};

export const CodeLoopPage: React.FC = () => {
  const { user, tenant, apiFetch } = useAuth();
  const [problems, setProblems] = useState<CodingProblem[]>([]);
  const [runnerConfigured, setRunnerConfigured] = useState(false);
  const [runnerKind, setRunnerKind] = useState('');
  const [allowMockRunner, setAllowMockRunner] = useState<boolean | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedProblemId, setSelectedProblemId] = useState('');
  const [language, setLanguage] = useState<CodeLanguage>('python');
  const [code, setCode] = useState('');
  const [usePlainEditor, setUsePlainEditor] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<CodingSubmissionResult | null>(null);

  // Teacher create coding problem form
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newLang, setNewLang] = useState<CodeLanguage>('python');
  const [newDiff, setNewDiff] = useState<DifficultyLevel>('medium');
  const [newPrompt, setNewPrompt] = useState('');
  const [newStarter, setNewStarter] = useState(DEFAULT_SNIPPETS.python);
  const [tc1In, setTc1In] = useState('5');
  const [tc1Out, setTc1Out] = useState('25');
  const [tc2In, setTc2In] = useState('12');
  const [tc2Out, setTc2Out] = useState('144');

  const isStaff = user?.role === 'teacher' || user?.role === 'principal' || user?.role === 'correspondent';
  const canMockRun = Boolean(allowMockRunner ?? (isStaff || import.meta.env.DEV));

  const loadProblems = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<ProblemsResponse>('/api/codeloop/problems');
      setProblems(res.problems ?? []);
      setRunnerConfigured(Boolean(res.runnerConfigured));
      setRunnerKind(res.runnerKind ?? '');
      setAllowMockRunner(res.allowMockRunner);
      if (res.problems?.length > 0) {
        const first = res.problems[0];
        setSelectedProblemId(first.id);
        setLanguage(first.language);
        setCode(first.starterCode);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load CodeLoop problems.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProblems();
  }, [tenant?.codeLoopEnabled]);

  const activeProblem = problems.find((p) => p.id === selectedProblemId) ?? null;

  const selectProblem = (p: CodingProblem) => {
    setSelectedProblemId(p.id);
    setLanguage(p.language);
    setCode(p.starterCode);
    setResult(null);
    setError('');
  };

  const handleRun = async (useMockRunner: boolean) => {
    if (!activeProblem) return;
    setRunning(true);
    setError('');
    try {
      const res = await apiFetch<CodingSubmissionResult>('/api/codeloop/run', {
        method: 'POST',
        body: JSON.stringify({
          problemId: activeProblem.id,
          language,
          code,
          useMockRunner,
        }),
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleCreateProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newPrompt.trim()) {
      setError('Enter problem title and statement.');
      return;
    }
    setError('');
    try {
      const res = await apiFetch<ProblemsResponse & { id: string }>('/api/codeloop/problems', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          language: newLang,
          difficulty: newDiff,
          classLabel: 'Class 11',
          prompt: newPrompt.trim(),
          starterCode: newStarter,
          testCases: [
            { input: tc1In, expectedOutput: tc1Out, isHidden: false },
            { input: tc2In, expectedOutput: tc2Out, isHidden: true },
          ],
        }),
      });
      setProblems(res.problems);
      const created = res.problems.find((p) => p.id === res.id);
      if (created) selectProblem(created);
      setShowCreate(false);
      setNewTitle('');
      setNewPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create coding problem.');
    }
  };

  if (tenant && tenant.codeLoopEnabled === false) {
    return (
      <div className="classory-card p-8 space-y-2">
        <h1 className="text-xl font-bold">CodeLoop coding lab is disabled</h1>
        <p className="text-sm text-[var(--grey-text)]">
          Ask your school Principal or Management to enable CodeLoop in School Governance settings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-900)]">In-Browser Coding Lab · Isolated Sandbox Architecture</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">CodeLoop workspace</h1>
          <p className="mt-1 text-sm text-[var(--grey-text)]">
            Python, Java, C++, and JavaScript problems with hidden test cases and per-case output diff. Student code never executes inside the main app process.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isStaff && (
            <button
              type="button"
              onClick={() => setShowCreate((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showCreate ? 'Close creator' : 'New coding problem'}</span>
            </button>
          )}
        </div>
      </div>

      {/* External Runner Configuration Banner */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${
          runnerConfigured
            ? 'border-[var(--teal-500)]/30 bg-[var(--teal-50)] text-[var(--teal-900)]'
            : 'border-[var(--coral)] bg-[var(--peach-50)] text-[var(--ink)]'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {runnerConfigured ? (
            <ShieldCheck className="h-4.5 w-4.5 shrink-0 text-[var(--teal-900)] mt-0.5" />
          ) : (
            <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-[var(--red)] mt-0.5" />
          )}
          <div>
            <div className="font-bold">
              {runnerConfigured
                ? `Isolated runner active (${runnerKind})`
                : 'External sandbox runner not configured'}
            </div>
            <div className="text-[var(--grey-text)] mt-0.5">
              {runnerConfigured
                ? 'Submissions run inside an isolated container with strict CPU/memory/time caps and no network access.'
                : canMockRun
                  ? 'Set CODELOOP_RUNNER_URL or JUDGE0_API_URL for live code execution. Staff/dev users can test grading & output diff via the Mock Runner Preview below.'
                  : 'External sandbox runner not configured yet. Ask your school administrator to configure CODELOOP_RUNNER_URL or JUDGE0_API_URL for live code execution.'}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-[var(--red-50)] p-4 text-sm text-[var(--red)]">
          {error}
        </div>
      )}

      {/* Teacher Create Problem Form */}
      {showCreate && isStaff && (
        <form onSubmit={handleCreateProblem} className="classory-card p-6 space-y-4">
          <h2 className="text-base font-bold">Create coding problem with hidden test cases</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Problem title (e.g. Square of N)"
              className="rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
            />
            <select
              value={newLang}
              onChange={(e) => {
                const l = e.target.value as CodeLanguage;
                setNewLang(l);
                setNewStarter(DEFAULT_SNIPPETS[l]);
              }}
              className="rounded-xl border border-[var(--grey-border)] bg-white px-3 py-2 text-xs"
            >
              <option value="python">Python</option>
              <option value="javascript">JavaScript</option>
              <option value="java">Java</option>
              <option value="cpp">C++</option>
            </select>
            <select
              value={newDiff}
              onChange={(e) => setNewDiff(e.target.value as DifficultyLevel)}
              className="rounded-xl border border-[var(--grey-border)] bg-white px-3 py-2 text-xs"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          <textarea
            rows={2}
            value={newPrompt}
            onChange={(e) => setNewPrompt(e.target.value)}
            placeholder="Describe input format, output format, and constraints…"
            className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
          />
          <textarea
            rows={3}
            value={newStarter}
            onChange={(e) => setNewStarter(e.target.value)}
            placeholder="Starter code…"
            className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 font-mono text-xs"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-[var(--grey-50)] p-3 space-y-2">
              <div className="text-xs font-bold">Visible sample test case</div>
              <input
                type="text"
                value={tc1In}
                onChange={(e) => setTc1In(e.target.value)}
                placeholder="Stdin input"
                className="w-full rounded-lg border border-[var(--grey-border)] bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={tc1Out}
                onChange={(e) => setTc1Out(e.target.value)}
                placeholder="Expected stdout"
                className="w-full rounded-lg border border-[var(--grey-border)] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="rounded-xl bg-[var(--grey-50)] p-3 space-y-2">
              <div className="text-xs font-bold flex items-center gap-1">
                <EyeOff className="h-3.5 w-3.5 text-[var(--teal-900)]" />
                <span>Hidden evaluation test case</span>
              </div>
              <input
                type="text"
                value={tc2In}
                onChange={(e) => setTc2In(e.target.value)}
                placeholder="Hidden stdin input"
                className="w-full rounded-lg border border-[var(--grey-border)] bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={tc2Out}
                onChange={(e) => setTc2Out(e.target.value)}
                placeholder="Hidden expected stdout"
                className="w-full rounded-lg border border-[var(--grey-border)] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            className="rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Publish coding problem
          </button>
        </form>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Problem List + Details */}
        <div className="lg:col-span-4 space-y-4">
          <div className="classory-card p-5 space-y-2.5">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Code2 className="h-4 w-4 text-[var(--teal-900)]" />
              <span>Assigned problems ({problems.length})</span>
            </h2>
            {loading ? (
              <div className="text-xs text-[var(--grey-text)]">Loading problems…</div>
            ) : (
              <div className="space-y-1.5">
                {problems.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectProblem(p)}
                    className={`w-full text-left rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                      p.id === selectedProblemId
                        ? 'border-[var(--teal-900)] bg-[var(--teal-50)]'
                        : 'border-[var(--grey-border)] bg-white hover:bg-[var(--grey-50)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--ink)]">{p.title}</span>
                      <span className="uppercase text-[10px] font-bold text-[var(--teal-900)]">{p.language}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--grey-text)]">
                      {p.classLabel} · {p.difficulty} · {p.testCases.length} test cases
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeProblem && (
            <div className="classory-card p-5 space-y-3">
              <div className="text-xs font-bold uppercase text-[var(--teal-900)]">
                {activeProblem.classLabel} · {activeProblem.language}
              </div>
              <h3 className="text-base font-bold">{activeProblem.title}</h3>
              <p className="text-xs leading-relaxed text-[var(--grey-text)]">{activeProblem.prompt}</p>

              <div className="space-y-2 pt-1">
                <div className="text-xs font-bold">Test cases</div>
                {activeProblem.testCases.map((tc, i) => (
                  <div key={tc.id} className="rounded-xl bg-[var(--grey-50)] p-2.5 text-[11px]">
                    <div className="font-semibold flex items-center justify-between">
                      <span>Case #{i + 1}</span>
                      {tc.isHidden && (
                        <span className="inline-flex items-center gap-1 text-[var(--grey-text)]">
                          <EyeOff className="h-3 w-3" /> Hidden
                        </span>
                      )}
                    </div>
                    {!tc.isHidden && (
                      <div className="mt-1 font-mono text-[var(--grey-text)]">
                        In: {tc.input} → Out: {tc.expectedOutput}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Editor + Run Results */}
        <div className="lg:col-span-8 space-y-4">
          <div className="classory-card overflow-hidden">
            <div className="border-b border-[var(--grey-border)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-white">
              <div className="flex items-center gap-1.5">
                {(['python', 'javascript', 'java', 'cpp'] as CodeLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase cursor-pointer ${
                      language === lang
                        ? 'bg-[var(--ink)] text-white'
                        : 'bg-[var(--grey-50)] text-[var(--grey-text)]'
                    }`}
                  >
                    {lang === 'cpp' ? 'C++' : lang}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setUsePlainEditor((prev) => !prev)}
                className="text-[11px] font-semibold text-[var(--grey-text)] hover:text-[var(--ink)] cursor-pointer"
              >
                {usePlainEditor ? 'Switch to Monaco Editor' : 'Plain text mode'}
              </button>
            </div>

            <div className="h-[320px] w-full bg-[#1e1e1e]" data-testid="codeloop-editor">
              {usePlainEditor ? (
                <textarea
                  aria-label="Code editor"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="h-full w-full resize-none bg-[#1e1e1e] p-4 font-mono text-xs text-white focus:outline-none"
                />
              ) : (
                <Editor
                  height="320px"
                  language={language === 'cpp' ? 'cpp' : language}
                  value={code}
                  onChange={(val) => setCode(val ?? '')}
                  theme="vs-dark"
                  loading={
                    <textarea
                      aria-label="Code editor fallback"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      className="h-full w-full resize-none bg-[#1e1e1e] p-4 font-mono text-xs text-white"
                    />
                  }
                  options={{
                    minimap: { enabled: false },
                    fontSize: 13,
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                  }}
                />
              )}
            </div>

            <div className="border-t border-[var(--grey-border)] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={running || !activeProblem}
                  onClick={() => handleRun(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{running ? 'Running…' : 'Submit to sandbox'}</span>
                </button>

                {!runnerConfigured && canMockRun && (
                  <button
                    type="button"
                    disabled={running || !activeProblem}
                    onClick={() => handleRun(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--ink)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] cursor-pointer"
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    <span>Run via Mock Runner preview</span>
                  </button>
                )}
              </div>
              <span className="text-[11px] text-[var(--grey-text)]">Limits: 3s CPU · 128 MB RAM · Offline</span>
            </div>
          </div>

          {/* Results / Per-Case Diff */}
          {result && (
            <div className="classory-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase text-[var(--teal-900)]">
                    Mode: {result.mode.replace('_', ' ')}
                  </span>
                  <h3 className="mt-0.5 text-base font-bold">
                    {result.mode === 'unconfigured'
                      ? 'Runner not configured'
                      : `${result.passedCount} / ${result.totalCount} test cases passed`}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--grey-text)]">{result.message}</p>
                </div>
              </div>

              {result.cases.length > 0 && (
                <div className="space-y-2.5">
                  {result.cases.map((c) => (
                    <div
                      key={c.id}
                      className={`rounded-xl border p-3.5 text-xs ${
                        c.passed
                          ? 'border-[var(--teal-500)]/30 bg-[var(--teal-50)]/50'
                          : 'border-[var(--red)]/25 bg-[var(--red-50)]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="flex items-center gap-1.5">
                          {c.passed ? (
                            <CheckCircle2 className="h-4 w-4 text-[var(--teal-900)]" />
                          ) : (
                            <XCircle className="h-4 w-4 text-[var(--red)]" />
                          )}
                          Case #{c.index} {c.isHidden ? '(Hidden)' : ''}
                        </span>
                        <span className={c.passed ? 'text-[var(--teal-900)]' : 'text-[var(--red)]'}>
                          {c.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3 font-mono text-[11px]">
                        <div className="rounded-lg bg-white p-2">
                          <div className="text-[var(--grey-text)]">Input</div>
                          <div>{c.input}</div>
                        </div>
                        <div className="rounded-lg bg-white p-2">
                          <div className="text-[var(--grey-text)]">Expected</div>
                          <div>{c.expectedOutput}</div>
                        </div>
                        <div className="rounded-lg bg-white p-2">
                          <div className="text-[var(--grey-text)]">Actual</div>
                          <div>{c.actualOutput || '(empty)'}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
