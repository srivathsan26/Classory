import type {
  DemoLeadInput,
  ExamSectionConfig,
  PracticeQuestion,
  PracticeSubmissionResult,
  TenantBranding,
} from './types';

export function scorePracticeSet(
  questions: PracticeQuestion[],
  selectedIndices: number[],
  currentStreakDays: number,
  alreadyCompletedToday: boolean
): PracticeSubmissionResult {
  const feedback = questions.map((q, idx) => {
    const selectedIndex = typeof selectedIndices[idx] === 'number' ? selectedIndices[idx] : -1;
    const isCorrect = selectedIndex === q.correctIndex;
    return {
      questionId: q.id,
      prompt: q.prompt,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation,
    };
  });

  const score = feedback.filter((item) => item.isCorrect).length;
  const total = questions.length;
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
  const newStreakDays = alreadyCompletedToday ? currentStreakDays : currentStreakDays + 1;

  return {
    score,
    total,
    percentage,
    newStreakDays,
    feedback,
  };
}

export interface ChapterMetricInput {
  chapter: string;
  earned: number;
  possible: number;
}

export function calculateChapterBreakdown(
  items: ChapterMetricInput[],
  reteachThreshold = 60
): Array<{ chapter: string; percent: number; reteach: boolean }> {
  return items.map((item) => {
    const percent = item.possible > 0 ? Math.round((item.earned / item.possible) * 100) : 0;
    return {
      chapter: item.chapter,
      percent,
      reteach: percent < reteachThreshold,
    };
  });
}

export function isValidHexColor(hex: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(hex.trim());
}

export function computeLightTintHex(hex: string): string {
  if (!isValidHexColor(hex)) {
    return '#E6F4F2';
  }
  const clean = hex.trim().slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const mix = (channel: number) => Math.round(channel + (255 - channel) * 0.88);
  const toHex = (val: number) => val.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
}

export function computeTenantThemeVars(tenant: TenantBranding): Record<string, string> {
  const primary = isValidHexColor(tenant.primaryColor) ? tenant.primaryColor : '#1A6560';
  const accent = isValidHexColor(tenant.accentColor) ? tenant.accentColor : '#2BA89A';
  const coral = isValidHexColor(tenant.coralColor) ? tenant.coralColor : '#F4A582';
  return {
    '--teal-900': primary,
    '--teal-500': accent,
    '--teal-50': computeLightTintHex(primary),
    '--coral': coral,
  };
}

export function validateLeadInput(input: Partial<DemoLeadInput>): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  if (!input.schoolName || input.schoolName.trim().length < 2) {
    errors.schoolName = 'Please enter your school name.';
  }
  if (!input.contactName || input.contactName.trim().length < 2) {
    errors.contactName = 'Please enter a contact name.';
  }
  const phoneDigits = (input.phone ?? '').replace(/\D/g, '');
  if (phoneDigits.length < 10) {
    errors.phone = 'Please enter a valid 10-digit phone or WhatsApp number.';
  }
  const email = (input.email ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Please enter a valid school or work email address.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function computeExamScoreWithNegativeMarking(
  questions: Array<{ id: string; correctAnswer: string; marks: number }>,
  answers: Record<string, string>,
  negativeMarkFraction = 0.25
): { earned: number; total: number; correctCount: number; wrongCount: number } {
  let earned = 0;
  let total = 0;
  let correctCount = 0;
  let wrongCount = 0;

  for (const q of questions) {
    total += q.marks;
    const given = (answers[q.id] ?? '').trim();
    if (!given) {
      continue;
    }
    if (given.toLowerCase() === q.correctAnswer.trim().toLowerCase()) {
      earned += q.marks;
      correctCount += 1;
    } else {
      earned -= q.marks * negativeMarkFraction;
      wrongCount += 1;
    }
  }

  return {
    earned: Math.max(0, Math.round(earned * 100) / 100),
    total,
    correctCount,
    wrongCount,
  };
}

export function shuffleQuestionsDeterministic<T>(items: T[], seedString: string): T[] {
  const copy = [...items];
  let hash = 2166136261;
  for (let i = 0; i < seedString.length; i++) {
    hash ^= seedString.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let i = copy.length - 1; i > 0; i--) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const j = Math.abs(hash) % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function evaluateExamWithSections(
  questions: Array<{ id: string; correctAnswer: string }>,
  answers: Record<string, string>,
  sections: ExamSectionConfig[],
  negativeMarkFraction = 0.25
): {
  earned: number;
  total: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  sectionScores: Array<{ sectionTitle: string; earned: number; total: number }>;
} {
  const qMap = new Map(questions.map((q) => [q.id, q]));

  if (!sections || sections.length === 0) {
    const res = computeExamScoreWithNegativeMarking(
      questions.map((q) => ({ ...q, marks: 4 })),
      answers,
      negativeMarkFraction
    );
    return {
      ...res,
      percentage: res.total > 0 ? Math.round((res.earned / res.total) * 100) : 0,
      sectionScores: [{ sectionTitle: 'All Questions', earned: res.earned, total: res.total }],
    };
  }

  let totalEarned = 0;
  let totalMax = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  const sectionScores: Array<{ sectionTitle: string; earned: number; total: number }> = [];

  for (const sec of sections) {
    const secQs = sec.questionIds
      .map((id) => qMap.get(id))
      .filter((q): q is { id: string; correctAnswer: string } => Boolean(q))
      .map((q) => ({ ...q, marks: sec.marksPerQuestion || 4 }));
    const secResult = computeExamScoreWithNegativeMarking(secQs, answers, negativeMarkFraction);
    totalEarned += secResult.earned;
    totalMax += secResult.total;
    totalCorrect += secResult.correctCount;
    totalWrong += secResult.wrongCount;
    sectionScores.push({
      sectionTitle: sec.title,
      earned: secResult.earned,
      total: secResult.total,
    });
  }

  const roundedEarned = Math.round(totalEarned * 100) / 100;
  return {
    earned: roundedEarned,
    total: totalMax,
    percentage: totalMax > 0 ? Math.round((roundedEarned / totalMax) * 100) : 0,
    correctCount: totalCorrect,
    wrongCount: totalWrong,
    sectionScores,
  };
}

export function computeCourseCompletion(
  totalChapters: number,
  completedChapterIds: string[]
): { progressPercent: number; completedCount: number; eligibleForCertificate: boolean } {
  const uniqueCompleted = new Set(completedChapterIds).size;
  const clamped = Math.min(totalChapters, uniqueCompleted);
  const progressPercent = totalChapters > 0 ? Math.round((clamped / totalChapters) * 100) : 0;
  return {
    progressPercent,
    completedCount: clamped,
    eligibleForCertificate: totalChapters > 0 && clamped >= totalChapters,
  };
}

export function validateSudoku4x4(grid: number[][]): boolean {
  if (grid.length !== 4 || grid.some((row) => row.length !== 4)) return false;
  const expected = '1,2,3,4';
  for (let i = 0; i < 4; i++) {
    const rowSorted = [...grid[i]].sort((a, b) => a - b).join(',');
    if (rowSorted !== expected) return false;
    const colSorted = [grid[0][i], grid[1][i], grid[2][i], grid[3][i]].sort((a, b) => a - b).join(',');
    if (colSorted !== expected) return false;
  }
  for (const rOff of [0, 2]) {
    for (const cOff of [0, 2]) {
      const box = [
        grid[rOff][cOff],
        grid[rOff][cOff + 1],
        grid[rOff + 1][cOff],
        grid[rOff + 1][cOff + 1],
      ]
        .sort((a, b) => a - b)
        .join(',');
      if (box !== expected) return false;
    }
  }
  return true;
}

export function canAccessFeature(
  tenant: Pick<TenantBranding, 'plan' | 'aiEnabled' | 'proctoringEnabled' | 'codeLoopEnabled'>,
  feature: 'neet_jee' | 'ai' | 'proctoring' | 'codeloop'
): boolean {
  if (feature === 'neet_jee') {
    return tenant.plan === 'enterprise_premium';
  }
  if (feature === 'ai') {
    return Boolean(tenant.aiEnabled);
  }
  if (feature === 'proctoring') {
    return Boolean(tenant.proctoringEnabled);
  }
  return tenant.codeLoopEnabled !== false;
}

const ALLOWED_DRIVE_MIME_PREFIXES = [
  'application/pdf',
  'text/plain',
  'text/csv',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument',
  'application/msword',
];

const BLOCKED_DRIVE_EXTENSIONS = ['.exe', '.sh', '.bat', '.cmd', '.msi', '.js', '.mjs', '.html', '.htm', '.php'];

export const MAX_DRIVE_FILE_BYTES = 5 * 1024 * 1024;

export function validateDriveUpload(
  fileName: string,
  mimeType: string,
  sizeBytes: number
): { valid: boolean; error?: string } {
  const cleanName = fileName.trim().toLowerCase();
  if (!cleanName || cleanName.length > 140) {
    return { valid: false, error: 'File name must be between 1 and 140 characters.' };
  }
  if (BLOCKED_DRIVE_EXTENSIONS.some((ext) => cleanName.endsWith(ext))) {
    return { valid: false, error: 'Executable or script file types are blocked for school safety.' };
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_DRIVE_FILE_BYTES) {
    return { valid: false, error: 'File size must be between 1 byte and 5 MB.' };
  }
  const normalizedMime = mimeType.trim().toLowerCase();
  const mimeAllowed = ALLOWED_DRIVE_MIME_PREFIXES.some((prefix) => normalizedMime.startsWith(prefix));
  if (!mimeAllowed) {
    return { valid: false, error: 'Allowed file types: PDF, PNG/JPG/WEBP images, TXT/CSV/MD notes, or Office docs.' };
  }
  return { valid: true };
}

export function evaluateCodingOutputCases(
  testCases: Array<{ id: string; input: string; expectedOutput: string; isHidden: boolean }>,
  actualOutputs: string[]
): {
  passedCount: number;
  totalCount: number;
  cases: Array<{
    id: string;
    index: number;
    isHidden: boolean;
    input: string;
    expectedOutput: string;
    actualOutput: string;
    passed: boolean;
  }>;
} {
  const cases = testCases.map((tc, idx) => {
    const actual = (actualOutputs[idx] ?? '').trim();
    const expected = tc.expectedOutput.trim();
    const passed = actual === expected;
    return {
      id: tc.id,
      index: idx + 1,
      isHidden: tc.isHidden,
      input: tc.isHidden ? '[Hidden input]' : tc.input,
      expectedOutput: tc.isHidden ? '[Hidden expected output]' : expected,
      actualOutput: tc.isHidden && !passed ? 'Output did not match hidden test expectation' : actual,
      passed,
    };
  });

  return {
    passedCount: cases.filter((c) => c.passed).length,
    totalCount: cases.length,
    cases,
  };
}

export function mergeTransferredStudentHistory(
  historyCounts: { examAttempts: number; courseCompletions: number; practiceDays: number },
  fromBranch: string,
  toBranch: string
): { transferred: boolean; preservedTotalRecords: number; auditSummary: string } {
  const preservedTotalRecords =
    Math.max(0, historyCounts.examAttempts) +
    Math.max(0, historyCounts.courseCompletions) +
    Math.max(0, historyCounts.practiceDays);
  return {
    transferred: fromBranch !== toBranch,
    preservedTotalRecords,
    auditSummary: `Transferred from ${fromBranch} to ${toBranch} with ${preservedTotalRecords} historical records intact.`,
  };
}

export function summarizeBatchWeakAreas(
  studentChapterScores: Array<{ studentName: string; chapter: string; subject: string; percent: number }>,
  threshold = 60
): {
  weakestChapters: Array<{ chapter: string; subject: string; avgPercent: number; studentsBelow: number }>;
  studentWeaknesses: Array<{ studentName: string; avgPercent: number; weakChapters: string[] }>;
} {
  const chapterMap = new Map<string, { subject: string; sum: number; count: number; below: number }>();
  const studentMap = new Map<string, { sum: number; count: number; weak: Set<string> }>();

  for (const row of studentChapterScores) {
    const ch = chapterMap.get(row.chapter) ?? { subject: row.subject, sum: 0, count: 0, below: 0 };
    ch.sum += row.percent;
    ch.count += 1;
    if (row.percent < threshold) ch.below += 1;
    chapterMap.set(row.chapter, ch);

    const st = studentMap.get(row.studentName) ?? { sum: 0, count: 0, weak: new Set<string>() };
    st.sum += row.percent;
    st.count += 1;
    if (row.percent < threshold) st.weak.add(row.chapter);
    studentMap.set(row.studentName, st);
  }

  const weakestChapters = Array.from(chapterMap.entries())
    .map(([chapter, agg]) => ({
      chapter,
      subject: agg.subject,
      avgPercent: Math.round(agg.sum / agg.count),
      studentsBelow: agg.below,
    }))
    .sort((a, b) => a.avgPercent - b.avgPercent);

  const studentWeaknesses = Array.from(studentMap.entries())
    .map(([studentName, agg]) => ({
      studentName,
      avgPercent: Math.round(agg.sum / agg.count),
      weakChapters: Array.from(agg.weak),
    }))
    .sort((a, b) => a.avgPercent - b.avgPercent);

  return { weakestChapters, studentWeaknesses };
}

