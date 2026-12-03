import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Flame, Grid, RefreshCw, Sparkles, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { validateSudoku4x4 } from '../shared/scoring';
import type { GamificationOverview } from '../shared/types';

// 4x4 Science Sudoku (fixed clues = non-zero; 0 = editable)
const INITIAL_SUDOKU: number[][] = [
  [1, 0, 3, 4],
  [3, 4, 0, 2],
  [2, 1, 4, 0],
  [0, 3, 2, 1],
];

const MEMORY_PAIRS = [
  { key: 'H', label: 'H', pairId: 'hydrogen' },
  { key: 'H-name', label: 'Hydrogen', pairId: 'hydrogen' },
  { key: 'O', label: 'O', pairId: 'oxygen' },
  { key: 'O-name', label: 'Oxygen', pairId: 'oxygen' },
  { key: 'Fe', label: 'Fe', pairId: 'iron' },
  { key: 'Fe-name', label: 'Iron', pairId: 'iron' },
  { key: 'Cu', label: 'Cu', pairId: 'copper' },
  { key: 'Cu-name', label: 'Copper', pairId: 'copper' },
];

export const GamificationPage: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const [overview, setOverview] = useState<GamificationOverview | null>(null);
  const [activeGame, setActiveGame] = useState<'sudoku' | 'memory' | 'logic'>('sudoku');
  const [statusMsg, setStatusMsg] = useState('');

  // Sudoku state
  const [grid, setGrid] = useState<number[][]>(() => INITIAL_SUDOKU.map((r) => [...r]));
  const [sudokuError, setSudokuError] = useState('');

  // Memory match state
  const [cards] = useState(() => {
    const order = [0, 5, 2, 7, 1, 4, 6, 3];
    return order.map((i) => MEMORY_PAIRS[i]);
  });
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [matchedPairs, setMatchedPairs] = useState<string[]>([]);

  // Logic puzzle state
  const [logicChoice, setLogicChoice] = useState<string>('');

  const loadStats = async () => {
    const res = await apiFetch<GamificationOverview>('/api/gamification');
    setOverview(res);
  };

  useEffect(() => {
    loadStats().catch(() => {});
  }, []);

  const recordWin = async (game: 'sudoku' | 'memory' | 'logic') => {
    const res = await apiFetch<{ xpEarned: number; overview: GamificationOverview }>('/api/gamification/win', {
      method: 'POST',
      body: JSON.stringify({ game }),
    });
    setOverview(res.overview);
    setStatusMsg(`Solved! Earned +${res.xpEarned} XP on your school leaderboard.`);
  };

  const cycleSudokuCell = (r: number, c: number) => {
    if (INITIAL_SUDOKU[r][c] !== 0) return;
    setSudokuError('');
    setGrid((prev) =>
      prev.map((row, ri) =>
        ri === r ? row.map((val, ci) => (ci === c ? (val % 4) + 1 : val)) : row
      )
    );
  };

  const checkSudoku = async () => {
    if (!validateSudoku4x4(grid)) {
      setSudokuError('Each row, column, and 2x2 box must contain 1, 2, 3, and 4 once.');
      return;
    }
    setSudokuError('');
    await recordWin('sudoku');
  };

  const handleFlipCard = (idx: number) => {
    const card = cards[idx];
    if (matchedPairs.includes(card.pairId) || flippedIndices.includes(idx) || flippedIndices.length >= 2) {
      return;
    }
    const nextFlipped = [...flippedIndices, idx];
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length === 2) {
      const [firstIdx, secondIdx] = nextFlipped;
      if (cards[firstIdx].pairId === cards[secondIdx].pairId) {
        const nextMatched = [...matchedPairs, cards[firstIdx].pairId];
        setMatchedPairs(nextMatched);
        setFlippedIndices([]);
        if (nextMatched.length === 4) {
          recordWin('memory').catch(() => {});
        }
      } else {
        setTimeout(() => setFlippedIndices([]), 550);
      }
    }
  };

  const checkLogic = async () => {
    if (logicChoice === '2') {
      await recordWin('logic');
    } else {
      setStatusMsg('Hint: Balance oxygen atoms first on both sides of 2H₂ + O₂ → 2H₂O.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-900)]">Gamification &amp; Brain Games</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Keep your daily habit sharp</h1>
        </div>

        <div className="flex items-center gap-3 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--red-50)] px-3 py-2 text-[var(--red)] tabular-nums">
            <Flame className="h-4 w-4" />
            {overview?.streakDays ?? user?.streakDays ?? 0} day streak
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-50)] px-3 py-2 text-[var(--teal-900)] tabular-nums">
            <Sparkles className="h-4 w-4" />
            {overview?.xp ?? 0} XP · Rank #{overview?.rank ?? 1}
          </span>
        </div>
      </div>

      {statusMsg && (
        <div role="status" className="rounded-2xl bg-[var(--teal-50)] border border-[var(--teal-500)]/30 p-4 text-sm font-semibold text-[var(--teal-900)] flex items-center gap-2">
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Interactive Game Arena */}
        <div className="lg:col-span-7 classory-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-xl bg-[var(--grey-50)] p-1">
              {[
                { id: 'sudoku', label: '4x4 Sudoku (+40 XP)' },
                { id: 'memory', label: 'Element Memory (+30 XP)' },
                { id: 'logic', label: 'Logic Sprint (+35 XP)' },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setActiveGame(g.id as 'sudoku' | 'memory' | 'logic');
                    setStatusMsg('');
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    activeGame === g.id ? 'bg-[var(--teal-900)] text-white' : 'text-[var(--grey-text)]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          {activeGame === 'sudoku' && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--grey-text)]">
                Tap empty cells to cycle 1–4 until every row, column, and 2x2 box holds 1, 2, 3, and 4.
              </p>

              <div className="mx-auto grid max-w-[260px] grid-cols-4 gap-2">
                {grid.map((row, ri) =>
                  row.map((val, ci) => {
                    const isFixed = INITIAL_SUDOKU[ri][ci] !== 0;
                    return (
                      <button
                        key={`${ri}-${ci}`}
                        type="button"
                        disabled={isFixed}
                        onClick={() => cycleSudokuCell(ri, ci)}
                        aria-label={`Row ${ri + 1} Column ${ci + 1} value ${val || 'empty'}`}
                        className={`h-14 rounded-xl border text-lg font-bold tabular-nums transition-colors ${
                          isFixed
                            ? 'border-[var(--grey-border)] bg-[var(--grey-50)] text-[var(--ink)]'
                            : 'border-[var(--teal-500)] bg-[var(--teal-50)]/60 text-[var(--teal-900)] cursor-pointer hover:bg-[var(--teal-50)]'
                        }`}
                      >
                        {val === 0 ? '·' : val}
                      </button>
                    );
                  })
                )}
              </div>

              {sudokuError && (
                <div role="alert" className="rounded-xl bg-[var(--red-50)] p-3 text-xs text-[var(--red)]">
                  {sudokuError}
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setGrid(INITIAL_SUDOKU.map((r) => [...r]));
                    setSudokuError('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reset board
                </button>
                <button
                  type="button"
                  onClick={checkSudoku}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Grid className="h-3.5 w-3.5" />
                  Check Sudoku solution
                </button>
              </div>
            </div>
          )}

          {activeGame === 'memory' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-[var(--grey-text)]">
                <span>Match each chemical symbol with its element name.</span>
                <span className="font-bold tabular-nums">{matchedPairs.length} / 4 pairs</span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {cards.map((card, idx) => {
                  const isMatched = matchedPairs.includes(card.pairId);
                  const isRevealed = isMatched || flippedIndices.includes(idx);
                  return (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => handleFlipCard(idx)}
                      className={`h-20 rounded-2xl border text-sm font-bold transition-all cursor-pointer ${
                        isMatched
                          ? 'border-[var(--teal-500)] bg-[var(--teal-50)] text-[var(--teal-900)]'
                          : isRevealed
                            ? 'border-[var(--teal-900)] bg-white text-[var(--ink)]'
                            : 'border-[var(--grey-border)] bg-[var(--teal-900)] text-white'
                      }`}
                    >
                      {isRevealed ? card.label : '?'}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setMatchedPairs([]);
                  setFlippedIndices([]);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Shuffle &amp; restart
              </button>
            </div>
          )}

          {activeGame === 'logic' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[var(--grey-50)] p-4 text-sm">
                <p className="font-bold">Balance Check Logic:</p>
                <p className="mt-1 text-[var(--grey-text)]">
                  In <span className="font-mono font-bold text-[var(--ink)]">_ H₂ + O₂ → 2 H₂O</span>, what coefficient goes in front of H₂?
                </p>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {['1', '2', '3', '4'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setLogicChoice(opt)}
                    className={`min-h-[44px] rounded-xl border text-sm font-bold cursor-pointer ${
                      logicChoice === opt
                        ? 'border-[var(--teal-900)] bg-[var(--teal-50)] text-[var(--teal-900)]'
                        : 'border-[var(--grey-border)] bg-white'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!logicChoice}
                onClick={checkLogic}
                className="rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                Verify answer
              </button>
            </div>
          )}
        </div>

        {/* Trophies & School Leaderboard */}
        <div className="lg:col-span-5 space-y-6">
          <div className="classory-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Trophies &amp; badges</h2>
              <Trophy className="h-4.5 w-4.5 text-[var(--coral)]" />
            </div>

            <div className="space-y-2.5">
              {(overview?.trophies ?? []).map((t) => (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-xs ${
                    t.earned
                      ? 'border-[var(--teal-500)]/40 bg-[var(--teal-50)]/50'
                      : 'border-[var(--grey-border)] bg-[var(--grey-50)] opacity-70'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Award className={`h-4 w-4 shrink-0 ${t.earned ? 'text-[var(--teal-900)]' : 'text-[var(--grey-text)]'}`} />
                    <div>
                      <div className="font-bold">{t.title}</div>
                      <div className="text-[var(--grey-text)]">{t.description}</div>
                    </div>
                  </div>
                  <span className={`font-bold ${t.earned ? 'text-[var(--teal-900)]' : 'text-[var(--grey-text)]'}`}>
                    {t.earned ? 'Earned' : 'Locked'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="classory-card p-6 space-y-4">
            <h2 className="text-base font-bold">School leaderboard</h2>
            <div className="space-y-2">
              {(overview?.leaderboard ?? []).map((entry, idx) => (
                <div
                  key={entry.userId}
                  className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs ${
                    entry.userId === user?.id
                      ? 'bg-[var(--teal-900)] text-white font-semibold'
                      : 'bg-[var(--grey-50)] text-[var(--ink)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 text-center font-bold tabular-nums">#{idx + 1}</span>
                    <span>
                      {entry.name} · <span className="opacity-75">{entry.classLabel}</span>
                    </span>
                  </div>
                  <span className="font-bold tabular-nums">{entry.xp} XP</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
