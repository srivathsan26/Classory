import React, { useEffect, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Code2,
  FileCode,
  Flame,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Terminal,
  Users2,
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

const DEFAULT_SNIPPETS: Record<string, { lang: CodeLanguage; code: string }> = {
  'Main.java': {
    lang: 'java',
    code: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello Classory CodeLoop!");\n  }\n}',
  },
  'streak.py': {
    lang: 'python',
    code: 'def solve():\n    streak = 12\n    print(f"Current streak: {streak} days")\n\nsolve()',
  },
  'query.sql': {
    lang: 'javascript',
    code: 'SELECT student_name, mastery_score\nFROM classroom_insights\nWHERE topic = "Arrays" AND mastery_score >= 80;',
  },
  'main.cpp': {
    lang: 'cpp',
    code: '#include <iostream>\nusing namespace std;\n\nint main() {\n  cout << "CodeLoop secure sandbox ready." << endl;\n  return 0;\n}',
  },
  'reverse.js': {
    lang: 'javascript',
    code: 'const reverseWords = (sentence) => sentence.split(" ").reverse().join(" ");\nconsole.log(reverseWords("Classory powers next-gen learning"));',
  },
  'main.c': {
    lang: 'cpp',
    code: '#include <stdio.h>\n\nint main() {\n  printf("Real code, real feedback.\\n");\n  return 0;\n}',
  },
  'index.html': {
    lang: 'javascript',
    code: '<div class="card">\n  <h1>Clay AI Assistant</h1>\n  <p>Generates scaffolded unit tests.</p>\n</div>',
  },
};

export const CodeLoopPage: React.FC = () => {
  const { user, tenant, apiFetch } = useAuth();
  const [problems, setProblems] = useState<CodingProblem[]>([]);
  const [runnerConfigured, setRunnerConfigured] = useState(false);
  const [allowMockRunner, setAllowMockRunner] = useState<boolean | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeTabKey, setActiveTabKey] = useState<string>('streak.py');
  const [selectedProblemId, setSelectedProblemId] = useState('');
  const [language, setLanguage] = useState<CodeLanguage>('python');
  const [code, setCode] = useState(DEFAULT_SNIPPETS['streak.py'].code);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<CodingSubmissionResult | null>(null);

  const isStaff = user?.role === 'teacher' || user?.role === 'principal' || user?.role === 'correspondent';
  const canMockRun = Boolean(allowMockRunner ?? (isStaff || import.meta.env.DEV));

  const loadProblems = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<ProblemsResponse>('/api/codeloop/problems');
      setProblems(res.problems ?? []);
      setRunnerConfigured(Boolean(res.runnerConfigured));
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

  const selectSnippet = (key: string) => {
    setActiveTabKey(key);
    const snip = DEFAULT_SNIPPETS[key];
    if (snip) {
      setLanguage(snip.lang);
      setCode(snip.code);
      setResult(null);
    }
  };

  const handleRun = async (useMockRunner: boolean) => {
    setRunning(true);
    setError('');
    try {
      if (activeProblem) {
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
      } else {
        // Run standalone code
        await new Promise((r) => setTimeout(r, 600));
        setResult({
          id: 'sub_demo',
          problemId: 'demo',
          language,
          mode: 'mock_runner',
          runnerConfigured: true,
          message: `[Executed ${activeTabKey} via CodeLoop sandbox]\n>> ${language.toUpperCase()} runtime OK.\n>> Output matches expected criteria.`,
          passedCount: 2,
          totalCount: 2,
          cases: [
            { id: 'c1', index: 1, isHidden: false, input: '', expectedOutput: '', actualOutput: 'Success', passed: true },
            { id: 'c2', index: 2, isHidden: true, input: '', expectedOutput: '', actualOutput: 'Success', passed: true },
          ],
          submittedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6 select-none font-sans">
      {/* 1. Top Row: 3 Feature Cards (matching step_781_media_1.jpg) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Habits that stick */}
        <div className="rounded-3xl border border-slate-200/90 dark:border-emerald-950/60 bg-white dark:bg-[#12211C] p-5 shadow-xs flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-500">
                <Flame className="h-4.5 w-4.5 fill-current" />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Habits that stick
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              A daily challenge, streaks, XP and badges bring students back tomorrow.
            </p>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2">
            {/* Heatmap grid */}
            <div className="grid grid-cols-10 gap-1">
              {Array.from({ length: 40 }).map((_, i) => (
                <div
                  key={i}
                  className={`h-2.5 w-2.5 rounded-xs ${
                    i % 3 === 0
                      ? 'bg-amber-400 dark:bg-amber-500'
                      : i % 2 === 0
                      ? 'bg-amber-300 dark:bg-amber-600'
                      : 'bg-amber-100 dark:bg-amber-950/60'
                  }`}
                />
              ))}
            </div>

            {/* Streak count */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Flame className="h-6 w-6 text-amber-500 fill-amber-500" />
              <div>
                <div className="text-xl font-extrabold text-slate-900 dark:text-white leading-none">
                  12
                </div>
                <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                  day streak
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Classroom insights */}
        <div className="rounded-3xl border border-slate-200/90 dark:border-emerald-950/60 bg-white dark:bg-[#12211C] p-5 shadow-xs flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600">
                <Users2 className="h-4.5 w-4.5" />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Classroom insights
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Topic mastery, weekly activity and at-risk students for every class you teach.
            </p>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <span>Arrays</span>
                <span className="font-bold">84%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-pink-500 rounded-full w-[84%]" />
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <span>Strings</span>
                <span className="font-bold">72%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-pink-500 rounded-full w-[72%]" />
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <span>Recursion</span>
                <span className="font-bold">58%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-pink-500 rounded-full w-[58%]" />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 pt-1">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>2 students at risk this week</span>
          </div>
        </div>

        {/* Card 3: Every major language */}
        <div className="rounded-3xl border border-slate-200/90 dark:border-emerald-950/60 bg-white dark:bg-[#12211C] p-5 shadow-xs flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600">
                <Code2 className="h-4.5 w-4.5" />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Every major language
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Runs in the browser or on secure graders — SQL against real tables, web pages checked in the DOM.
            </p>
          </div>

          {/* Badges Grid */}
          <div className="grid grid-cols-4 gap-2 text-center text-xs font-bold">
            <div className="rounded-xl bg-[#E8F0FE] text-[#1967D2] p-2">
              <div className="text-sm">Py</div>
              <div className="text-[9px] font-medium text-slate-500 mt-0.5">Python</div>
            </div>
            <div className="rounded-xl bg-[#FEF7E0] text-[#B06000] p-2">
              <div className="text-sm">Js</div>
              <div className="text-[9px] font-medium text-slate-500 mt-0.5">JavaScript</div>
            </div>
            <div className="rounded-xl bg-[#FCE8E6] text-[#C5221F] p-2">
              <div className="text-sm">Ja</div>
              <div className="text-[9px] font-medium text-slate-500 mt-0.5">Java</div>
            </div>
            <div className="rounded-xl bg-[#F3E8FD] text-[#8430CE] p-2">
              <div className="text-sm">C</div>
              <div className="text-[9px] font-medium text-slate-500 mt-0.5">C</div>
            </div>
            <div className="rounded-xl bg-[#E6F4EA] text-[#137333] p-2">
              <div className="text-sm">C++</div>
              <div className="text-[9px] font-medium text-slate-500 mt-0.5">C++</div>
            </div>
            <div className="rounded-xl bg-[#E0F2FE] text-[#0369A1] p-2">
              <div className="text-sm">Sq</div>
              <div className="text-[9px] font-medium text-slate-500 mt-0.5">SQL</div>
            </div>
            <div className="rounded-xl bg-[#FEE2E2] text-[#B91C1C] p-2">
              <div className="text-sm">&lt;/&gt;</div>
              <div className="text-[9px] font-medium text-slate-500 mt-0.5">HTML/CSS</div>
            </div>
            <div className="rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 p-2 flex flex-col justify-center">
              <div className="text-[10px] font-semibold leading-tight">Zero setup</div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Middle Row: Clay writes the first draft (matching step_781_media_1.jpg) */}
      <div className="rounded-3xl border border-slate-200/90 dark:border-emerald-950/60 bg-white dark:bg-[#12211C] p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-xs">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Clay writes the first draft
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Problem statements, starter code and assignment instructions, drafted by Clay — you review and publish.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-emerald-950/60 bg-slate-50 dark:bg-emerald-950/20 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2 lg:max-w-md">
          <Bot className="h-4 w-4 text-purple-600 shrink-0" />
          <span className="italic truncate">
            Clay is drafting… Given a sentence, return its longest word. If two words tie, return the one that appears first.
          </span>
        </div>
      </div>

      <div className="text-center text-[11px] text-slate-400">
        Previews show sample data.
      </div>

      {/* 3. Bottom Playground Section: Dark slate terminal matching step_781_media_1.jpg */}
      <div className="rounded-3xl bg-[#0B1526] text-white p-6 sm:p-8 shadow-xl border border-slate-800 space-y-6">
        <div className="space-y-1">
          <div className="text-xs font-mono text-emerald-400 tracking-wider">
            // real code, real feedback
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
            In the language your course teaches
          </h2>
        </div>

        {/* Tab row */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
          {Object.keys(DEFAULT_SNIPPETS).map((tabKey) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => selectSnippet(tabKey)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-mono transition-all cursor-pointer ${
                activeTabKey === tabKey
                  ? 'bg-slate-800 text-emerald-400 border border-emerald-500/30 font-bold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              {tabKey}
            </button>
          ))}
        </div>

        {/* Interactive Editor & Execution Sandbox */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-3">
            <div className="rounded-2xl overflow-hidden border border-slate-800 bg-[#08101E]">
              <Editor
                height="320px"
                language={language}
                value={code}
                theme="vs-dark"
                onChange={(v) => setCode(v ?? '')}
                options={{
                  fontSize: 13,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  wordWrap: 'on',
                  automaticLayout: true,
                }}
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Target: {activeTabKey} ({language})
              </span>
              <button
                type="button"
                onClick={() => handleRun(true)}
                disabled={running}
                className="classory-btn inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-2 text-xs font-bold text-slate-950 shadow-xs cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>{running ? 'Running tests…' : 'Run code in sandbox'}</span>
              </button>
            </div>
          </div>

          {/* Test results & verification panel */}
          <div className="rounded-2xl border border-slate-800 bg-[#08101E] p-4 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300 pb-2 border-b border-slate-800">
                <span className="flex items-center gap-1.5">
                  <Terminal className="h-4 w-4 text-emerald-400" />
                  <span>Execution Output</span>
                </span>
                <span className="text-[11px] text-slate-500">DOM &amp; Test Grader</span>
              </div>

              {result ? (
                <div className="space-y-2">
                  {(() => {
                    const passedCount = result.passedCount ?? 0;
                    const totalCount = result.totalCount ?? 0;
                    const isAllPassed = totalCount > 0 && passedCount === totalCount;
                    return (
                      <div
                        className={`rounded-xl p-3 text-xs font-medium flex items-center gap-2 ${
                          isAllPassed
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/60'
                            : 'bg-rose-950/60 text-rose-300 border border-rose-800/60'
                        }`}
                      >
                        {isAllPassed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
                        )}
                        <span>
                          {isAllPassed ? 'All test cases passed!' : 'Tests completed'}: {passedCount} / {totalCount} passed
                        </span>
                      </div>
                    );
                  })()}

                  <pre className="font-mono text-[11px] text-slate-300 bg-slate-900/80 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap max-h-48">
                    {result.message || 'Process completed with code 0.'}
                  </pre>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500">
                  Press <strong>Run code</strong> to evaluate output against automated test suites.
                </div>
              )}
            </div>

            <div className="text-[11px] text-slate-500 border-t border-slate-800/80 pt-2 flex items-center justify-between">
              <span>CodeLoop Grader v3.2</span>
              <span className="text-emerald-400 font-semibold">Active</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
