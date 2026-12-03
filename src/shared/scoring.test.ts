import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateChapterBreakdown,
  canAccessFeature,
  computeCourseCompletion,
  computeExamScoreWithNegativeMarking,
  computeTenantThemeVars,
  evaluateCodingOutputCases,
  evaluateExamWithSections,
  mergeTransferredStudentHistory,
  scorePracticeSet,
  shuffleQuestionsDeterministic,
  summarizeBatchWeakAreas,
  validateDriveUpload,
  validateLeadInput,
  validateSudoku4x4,
} from './scoring';
import type { PracticeQuestion, TenantBranding } from './types';

test('scorePracticeSet calculates score, percentage, feedback, and streak increment', () => {
  const questions: PracticeQuestion[] = [
    {
      id: 'q1',
      prompt: 'What happens in a decomposition reaction?',
      options: ['Two elements combine', 'One compound breaks into two or more', 'Heat is absorbed only', 'No change'],
      correctIndex: 1,
      explanation: 'One compound breaks down into simpler products.',
      chapter: 'Chemical reactions',
    },
    {
      id: 'q2',
      prompt: 'Which gas is evolved when CaCO3 is heated?',
      options: ['O2', 'H2', 'CO2', 'N2'],
      correctIndex: 2,
      explanation: 'Thermal decomposition of CaCO3 yields CaO and CO2.',
      chapter: 'Chemical reactions',
    },
  ];

  const firstRun = scorePracticeSet(questions, [1, 0], 18, false);
  assert.equal(firstRun.score, 1);
  assert.equal(firstRun.total, 2);
  assert.equal(firstRun.percentage, 50);
  assert.equal(firstRun.newStreakDays, 19);
  assert.equal(firstRun.feedback[0].isCorrect, true);
  assert.equal(firstRun.feedback[1].isCorrect, false);

  const repeatRun = scorePracticeSet(questions, [1, 2], 19, true);
  assert.equal(repeatRun.score, 2);
  assert.equal(repeatRun.percentage, 100);
  assert.equal(repeatRun.newStreakDays, 19);
});

test('calculateChapterBreakdown flags chapters below 60% for reteach', () => {
  const breakdown = calculateChapterBreakdown([
    { chapter: 'Light', earned: 78, possible: 100 },
    { chapter: 'Sound', earned: 66, possible: 100 },
    { chapter: 'Structure of the atom', earned: 49, possible: 100 },
  ]);

  assert.deepEqual(breakdown, [
    { chapter: 'Light', percent: 78, reteach: false },
    { chapter: 'Sound', percent: 66, reteach: false },
    { chapter: 'Structure of the atom', percent: 49, reteach: true },
  ]);
});

test('computeTenantThemeVars validates hex colours and generates tint', () => {
  const tenant: TenantBranding = {
    id: 't1',
    name: 'Test School',
    shortName: 'Test',
    subdomain: 'learn.test.in',
    logoUrl: '',
    primaryColor: '#1E3A8A',
    accentColor: '#3B82F6',
    coralColor: '#F4A582',
    hideClassoryBranding: true,
    aiEnabled: true,
    plan: 'enterprise_premium',
    allowSelfSignup: true,
  };

  const vars = computeTenantThemeVars(tenant);
  assert.equal(vars['--teal-900'], '#1E3A8A');
  assert.equal(vars['--teal-500'], '#3B82F6');
  assert.match(vars['--teal-50'], /^#[0-9A-F]{6}$/);
});

test('validateLeadInput catches invalid phone and email', () => {
  const bad = validateLeadInput({
    schoolName: 'A',
    contactName: 'B',
    phone: '123',
    email: 'invalid',
    planInterest: 'enterprise_premium',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.schoolName);
  assert.ok(bad.errors.phone);
  assert.ok(bad.errors.email);

  const good = validateLeadInput({
    schoolName: 'St. Marys School',
    contactName: 'Priya Principal',
    phone: '+91 94439 89324',
    email: 'principal@stmarys.edu.in',
    planInterest: 'enterprise_premium',
  });
  assert.equal(good.valid, true);
});

test('computeExamScoreWithNegativeMarking deducts 0.25 for wrong answers', () => {
  const result = computeExamScoreWithNegativeMarking(
    [
      { id: '1', correctAnswer: 'A', marks: 4 },
      { id: '2', correctAnswer: 'B', marks: 4 },
      { id: '3', correctAnswer: 'C', marks: 4 },
    ],
    { '1': 'A', '2': 'D' },
    0.25
  );
  assert.equal(result.earned, 3);
  assert.equal(result.total, 12);
  assert.equal(result.correctCount, 1);
  assert.equal(result.wrongCount, 1);
});

test('evaluateExamWithSections computes section-wise and total scores accurately', () => {
  const res = evaluateExamWithSections(
    [
      { id: 'q1', correctAnswer: 'Oxidation' },
      { id: 'q2', correctAnswer: 'Hydrogen' },
      { id: 'q3', correctAnswer: '9.8' },
    ],
    { q1: 'Oxidation', q2: 'Oxygen', q3: '9.8' },
    [
      { id: 'sec_a', title: 'Section A · Chemistry', subject: 'Chemistry', marksPerQuestion: 4, questionIds: ['q1', 'q2'] },
      { id: 'sec_b', title: 'Section B · Physics', subject: 'Physics', marksPerQuestion: 4, questionIds: ['q3'] },
    ],
    0.25
  );
  assert.equal(res.earned, 7);
  assert.equal(res.total, 12);
  assert.equal(res.sectionScores[0].earned, 3);
  assert.equal(res.sectionScores[1].earned, 4);
});

test('shuffleQuestionsDeterministic is reproducible for same seed', () => {
  const arr = ['q1', 'q2', 'q3', 'q4', 'q5'];
  const first = shuffleQuestionsDeterministic(arr, 'student_priya_exam_1');
  const second = shuffleQuestionsDeterministic(arr, 'student_priya_exam_1');
  assert.deepEqual(first, second);
  assert.equal(first.length, 5);
});

test('computeCourseCompletion tracks progress and certificate eligibility', () => {
  const partial = computeCourseCompletion(3, ['ch1', 'ch1', 'ch2']);
  assert.equal(partial.progressPercent, 67);
  assert.equal(partial.eligibleForCertificate, false);

  const complete = computeCourseCompletion(3, ['ch1', 'ch2', 'ch3']);
  assert.equal(complete.progressPercent, 100);
  assert.equal(complete.eligibleForCertificate, true);
});

test('validateSudoku4x4 validates valid and invalid 4x4 boards', () => {
  const valid = [
    [1, 2, 3, 4],
    [3, 4, 1, 2],
    [2, 1, 4, 3],
    [4, 3, 2, 1],
  ];
  assert.equal(validateSudoku4x4(valid), true);

  const invalid = [
    [1, 2, 3, 4],
    [1, 4, 3, 2],
    [2, 1, 4, 3],
    [4, 3, 2, 1],
  ];
  assert.equal(validateSudoku4x4(invalid), false);
});

test('canAccessFeature gates NEET/JEE behind Premium plan and Proctoring behind opt-in flag', () => {
  assert.equal(
    canAccessFeature({ plan: 'enterprise_basic', aiEnabled: true, proctoringEnabled: false, codeLoopEnabled: true }, 'neet_jee'),
    false
  );
  assert.equal(
    canAccessFeature({ plan: 'enterprise_premium', aiEnabled: false, proctoringEnabled: false, codeLoopEnabled: true }, 'neet_jee'),
    true
  );
  assert.equal(
    canAccessFeature({ plan: 'enterprise_premium', aiEnabled: true, proctoringEnabled: false, codeLoopEnabled: true }, 'proctoring'),
    false
  );
  assert.equal(
    canAccessFeature({ plan: 'enterprise_premium', aiEnabled: true, proctoringEnabled: true, codeLoopEnabled: true }, 'proctoring'),
    true
  );
});

test('validateDriveUpload enforces file size and MIME/extension allowlist', () => {
  assert.equal(validateDriveUpload('notes.pdf', 'application/pdf', 1024 * 500).valid, true);
  assert.equal(validateDriveUpload('malware.sh', 'text/plain', 500).valid, false);
  assert.equal(validateDriveUpload('huge.pdf', 'application/pdf', 10 * 1024 * 1024).valid, false);
});

test('evaluateCodingOutputCases masks hidden inputs and computes exact pass/fail diff', () => {
  const res = evaluateCodingOutputCases(
    [
      { id: 'tc1', input: '2 3', expectedOutput: '5', isHidden: false },
      { id: 'tc2', input: '10 20', expectedOutput: '30', isHidden: true },
    ],
    ['5', '25']
  );
  assert.equal(res.passedCount, 1);
  assert.equal(res.totalCount, 2);
  assert.equal(res.cases[0].passed, true);
  assert.equal(res.cases[1].passed, false);
  assert.equal(res.cases[1].input, '[Hidden input]');
});

test('mergeTransferredStudentHistory preserves historical records across branch transfer', () => {
  const transfer = mergeTransferredStudentHistory(
    { examAttempts: 3, courseCompletions: 2, practiceDays: 18 },
    'Main campus',
    'Branch 2 · North'
  );
  assert.equal(transfer.transferred, true);
  assert.equal(transfer.preservedTotalRecords, 23);
  assert.match(transfer.auditSummary, /Branch 2/);
});

test('summarizeBatchWeakAreas surfaces weakest chapters and per-student gaps', () => {
  const summary = summarizeBatchWeakAreas([
    { studentName: 'Priya', chapter: 'Rotation', subject: 'Physics', percent: 45 },
    { studentName: 'Karthik', chapter: 'Rotation', subject: 'Physics', percent: 55 },
    { studentName: 'Priya', chapter: 'Kinematics', subject: 'Physics', percent: 88 },
  ]);
  assert.equal(summary.weakestChapters[0].chapter, 'Rotation');
  assert.equal(summary.weakestChapters[0].studentsBelow, 2);
  assert.equal(summary.studentWeaknesses[0].studentName, 'Karthik');
  const priya = summary.studentWeaknesses.find((s) => s.studentName === 'Priya');
  assert.deepEqual(priya?.weakChapters, ['Rotation']);
});

