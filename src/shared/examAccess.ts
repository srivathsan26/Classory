export type ParsedExamTarget =
  | { kind: 'all' }
  | { kind: 'grade_range'; minGrade: number; maxGrade: number }
  | { kind: 'grade_section'; grade: number; section: string }
  | { kind: 'grade_only'; grade: number }
  | { kind: 'exact'; value: string };

const SCHOOL_WIDE_LABELS = new Set([
  'all',
  'all classes',
  'all grades',
  'all sections',
  'school-wide',
  'school wide',
]);

/**
 * Parses existing free-text classLabel values WITHOUT inventing a default section
 * when a label is grade-only (e.g. "Class 10" vs "Class 10A").
 */
export function parseExamTarget(rawLabel: string): ParsedExamTarget {
  const trimmed = rawLabel.trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed) {
    return { kind: 'exact', value: '' };
  }
  if (SCHOOL_WIDE_LABELS.has(lower)) {
    return { kind: 'all' };
  }

  // Grade range: e.g. "Class 10–11", "Classes 8-12", "Grade 10 - 11"
  const rangeMatch = trimmed.match(/^(?:Grade(?:s)?|Class(?:es)?)\s*(\d{1,2})\s*[–—-]\s*(\d{1,2})$/i);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    return {
      kind: 'grade_range',
      minGrade: Math.min(a, b),
      maxGrade: Math.max(a, b),
    };
  }

  // Explicit grade + section: e.g. "Grade 10 — Section A", "Class 10 - B", "Class 10 · C", "Class 10A"
  const sectionMatch = trimmed.match(
    /^(?:Grade|Class)\s*(\d{1,2})(?:\s*[-—·]\s*(?:Section\s+|Sec\.?\s*)?|\s+(?:Section\s+|Sec\.?\s*)?)?([A-Z])$/i
  );
  if (sectionMatch) {
    return {
      kind: 'grade_section',
      grade: Number(sectionMatch[1]),
      section: sectionMatch[2].toUpperCase(),
    };
  }

  // Grade only: e.g. "Class 10", "Grade 11"
  const gradeOnlyMatch = trimmed.match(/^(?:Grade|Class)\s*(\d{1,2})$/i);
  if (gradeOnlyMatch) {
    return {
      kind: 'grade_only',
      grade: Number(gradeOnlyMatch[1]),
    };
  }

  return { kind: 'exact', value: lower };
}

/**
 * Determines whether a student may access an exam based strictly on the existing
 * `published` boolean and `classLabel` string on the `tests` table.
 * Fails closed when either label is missing or section assignment does not match.
 */
export function canStudentAccessExam(
  exam: { published: boolean; classLabel: string },
  studentClassLabel: string | null | undefined
): boolean {
  if (!exam.published) return false;

  const examRaw = (exam.classLabel ?? '').trim();
  const studentRaw = (studentClassLabel ?? '').trim();
  if (!examRaw || !studentRaw) return false;

  const target = parseExamTarget(examRaw);
  if (target.kind === 'all') return true;

  const student = parseExamTarget(studentRaw);

  if (target.kind === 'grade_section') {
    return (
      student.kind === 'grade_section' &&
      student.grade === target.grade &&
      student.section === target.section
    );
  }

  if (target.kind === 'grade_only') {
    return (
      (student.kind === 'grade_only' || student.kind === 'grade_section') &&
      student.grade === target.grade
    );
  }

  if (target.kind === 'grade_range') {
    return (
      (student.kind === 'grade_only' || student.kind === 'grade_section') &&
      student.grade >= target.minGrade &&
      student.grade <= target.maxGrade
    );
  }

  return examRaw.toLowerCase() === studentRaw.toLowerCase();
}

/**
 * Existing schema has NO explicit `resultsReleased` / `showAnswerKey` flag.
 * Reuses `settings.endAt` as the only existing release boundary:
 * answer keys and explanations remain hidden from students when `endAt` is
 * absent, invalid, or still in the future.
 */
export function canStudentViewAnswerKeys(
  exam: { settings?: { endAt?: string | null } | null },
  nowMs: number = Date.now()
): boolean {
  const endAt = exam.settings?.endAt?.trim() ?? '';
  if (!endAt) return false;
  const endMs = Date.parse(endAt);
  if (Number.isNaN(endMs)) return false;
  return nowMs > endMs;
}

export function sanitizeExamForStudent<
  T extends { questions: Array<{ correctAnswer: string; explanation: string }> },
>(exam: T): T {
  return {
    ...exam,
    questions: exam.questions.map((q) => ({
      ...q,
      correctAnswer: '',
      explanation: '',
    })),
  };
}

export interface ExamReviewItem {
  questionId: string;
  prompt: string;
  givenAnswer: string;
  correctAnswer?: string;
  isCorrect?: boolean;
  explanation?: string;
}

export function buildExamReview(
  questions: Array<{ id: string; prompt: string; correctAnswer: string; explanation: string }>,
  answers: Record<string, string>,
  includeAnswerKeys: boolean
): ExamReviewItem[] {
  return questions.map((q) => {
    const given = (answers[q.id] ?? '').trim();
    if (!includeAnswerKeys) {
      return {
        questionId: q.id,
        prompt: q.prompt,
        givenAnswer: given,
      };
    }
    return {
      questionId: q.id,
      prompt: q.prompt,
      givenAnswer: given,
      correctAnswer: q.correctAnswer,
      isCorrect: Boolean(given) && given.toLowerCase() === q.correctAnswer.trim().toLowerCase(),
      explanation: q.explanation,
    };
  });
}
