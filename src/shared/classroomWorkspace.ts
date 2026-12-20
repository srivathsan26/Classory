export type SubjectKey = 'physics' | 'chemistry' | 'maths' | 'biology';

export type MaterialShelf = 'NCERT' | 'OSWAAL' | 'SL Arora' | 'All in ONE';

export const MATERIAL_SHELVES: readonly MaterialShelf[] = ['NCERT', 'OSWAAL', 'SL Arora', 'All in ONE'];

export interface SubjectDescriptor {
  key: SubjectKey;
  shortLabel: string;
  title: string;
  description: string;
}

export const SUBJECT_CATALOG: readonly SubjectDescriptor[] = [
  {
    key: 'physics',
    shortLabel: 'Phy',
    title: 'Physics',
    description: 'Motion under Gravity, Rotational Mechanics & Laws of Motion',
  },
  {
    key: 'chemistry',
    shortLabel: 'Che',
    title: 'Chemistry',
    description: 'Chemical Reactions, Atomic Structure & Thermodynamics',
  },
  {
    key: 'maths',
    shortLabel: 'Math',
    title: 'Maths',
    description: 'Quadratic Equations, Complex Numbers & Sequences',
  },
  {
    key: 'biology',
    shortLabel: 'Bio',
    title: 'Biology',
    description: 'Plant Kingdom, Cell Cycle & Human Physiology',
  },
];

export function matchSubjectKey(rawSubject: string): SubjectKey | null {
  const s = (rawSubject || '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'phy' || s.includes('physics')) return 'physics';
  if (s === 'che' || s.includes('chem') || s === 'science') return 'chemistry';
  if (s === 'math' || s.includes('math')) return 'maths';
  if (s === 'bio' || s.includes('bio')) return 'biology';
  return null;
}

export function getSubjectDescriptor(key: string | undefined): SubjectDescriptor | null {
  if (!key) return null;
  const normalized = key.trim().toLowerCase();
  return (
    SUBJECT_CATALOG.find(
      (item) => item.key === normalized || item.shortLabel.toLowerCase() === normalized
    ) ?? null
  );
}

export function categorizeMaterialShelf(item: {
  id?: string;
  title: string;
  chapter?: string;
  summary?: string;
}): MaterialShelf {
  const haystack = `${item.title} ${item.chapter ?? ''} ${item.summary ?? ''}`.toLowerCase();
  if (haystack.includes('oswaal')) return 'OSWAAL';
  if (haystack.includes('sl arora') || haystack.includes('arora')) return 'SL Arora';
  if (haystack.includes('all in one') || haystack.includes('all-in-one')) return 'All in ONE';
  if (haystack.includes('ncert')) return 'NCERT';

  // Deterministic spread across the four wireframe shelves for teacher/school notes
  const seed = `${item.id ?? ''}${item.title}`;
  let sum = 0;
  for (let i = 0; i < seed.length; i++) {
    sum += seed.charCodeAt(i);
  }
  const idx = sum % MATERIAL_SHELVES.length;
  return MATERIAL_SHELVES[idx];
}

export interface PyqQuestionLike {
  id: string;
  type: string;
  subject: string;
  chapter: string;
  difficulty?: string;
  yearTag: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export function splitPyqQuestions<T extends { type: string }>(items: T[]): {
  mcqs: T[];
  writings: T[];
} {
  const mcqs: T[] = [];
  const writings: T[] = [];
  for (const item of items) {
    if (item.type === 'descriptive' || item.type === 'fill_blank') {
      writings.push(item);
    } else {
      mcqs.push(item);
    }
  }
  return { mcqs, writings };
}

export interface SubjectQuizSession {
  id: string;
  label: string;
  dateIso: string;
  isToday: boolean;
  completed: boolean;
  scoreLabel: string | null;
}

export function formatShortDayMonth(isoDate: string): string {
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function shiftIsoDays(isoDate: string, deltaDays: number): string {
  const base = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export function buildSubjectQuizTimeline(params: {
  todayIso: string;
  completions: Array<{ practiceDate: string; score: number; total: number }>;
}): SubjectQuizSession[] {
  const todayKey = params.todayIso.slice(0, 10);
  const byDate = new Map<string, { score: number; total: number }>();
  for (const c of params.completions) {
    const day = c.practiceDate.slice(0, 10);
    if (!byDate.has(day)) {
      byDate.set(day, { score: c.score, total: c.total });
    }
  }

  const dates = [todayKey, shiftIsoDays(todayKey, -1), shiftIsoDays(todayKey, -2)];
  return dates.map((d, idx) => {
    const match = byDate.get(d);
    return {
      id: idx === 0 ? 'today' : d,
      label: idx === 0 ? 'Today' : formatShortDayMonth(d),
      dateIso: d,
      isToday: idx === 0,
      completed: Boolean(match),
      scoreLabel: match ? `${match.score}/${match.total}` : null,
    };
  });
}

export interface TodayTaskItem {
  id: string;
  title: string;
  detail: string;
  done: boolean;
  to: string;
}

export function buildTodayTasks(params: {
  completedToday: boolean;
  chapterTitle: string;
  unreadAnnouncements: number;
  upcomingExamTitle?: string | null;
}): TodayTaskItem[] {
  return [
    {
      id: 'task_daily_quiz',
      title: `Quiz / questions · ${params.chapterTitle}`,
      detail: params.completedToday ? 'Completed today · tap to revise again' : '10 short questions · keep streak alive',
      done: params.completedToday,
      to: '/app/classrooms/chemistry?tab=quiz&quiz=today',
    },
    {
      id: 'task_pyq_practice',
      title: 'PYQ practice · Physics & Chemistry',
      detail: 'Review MCQs & written answers in Classrooms',
      done: false,
      to: '/app/classrooms/physics?tab=pyq',
    },
    {
      id: 'task_exam_prep',
      title: params.upcomingExamTitle ? `Teacher exam · ${params.upcomingExamTitle}` : 'Check assigned teacher exams',
      detail: params.unreadAnnouncements > 0 ? `${params.unreadAnnouncements} class notice waiting` : 'Timed & evaluated tests',
      done: false,
      to: '/app/exams',
    },
  ];
}

export interface ExamAttemptFilterable {
  testTitle?: string | null;
  sectionScores?: Array<{ sectionTitle?: string | null } | null | undefined> | null;
}

export function filterSubjectExamAttempts<T extends ExamAttemptFilterable>(
  examAttempts: readonly (T | null | undefined)[] | null | undefined,
  subjectKey: SubjectKey
): T[] {
  if (!Array.isArray(examAttempts)) return [];
  return examAttempts.filter((attempt): attempt is T => {
    if (!attempt) return false;
    if (matchSubjectKey(attempt.testTitle ?? '') === subjectKey) return true;
    return (
      Array.isArray(attempt.sectionScores) &&
      attempt.sectionScores.some(
        (sec: { sectionTitle?: string | null } | null | undefined) =>
          Boolean(sec) && matchSubjectKey(sec?.sectionTitle ?? '') === subjectKey
      )
    );
  });
}

