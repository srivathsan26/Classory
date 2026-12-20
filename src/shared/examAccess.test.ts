import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildExamReview,
  canStudentAccessExam,
  canStudentViewAnswerKeys,
  parseExamTarget,
  sanitizeExamForStudent,
} from './examAccess.ts';

test('parseExamTarget distinguishes grade-only, grade-section, ranges, and school-wide labels', () => {
  assert.deepEqual(parseExamTarget('All Classes'), { kind: 'all' });
  assert.deepEqual(parseExamTarget('Class 10–11'), { kind: 'grade_range', minGrade: 10, maxGrade: 11 });
  assert.deepEqual(parseExamTarget('Class 10A'), { kind: 'grade_section', grade: 10, section: 'A' });
  assert.deepEqual(parseExamTarget('Grade 10 — Section B'), { kind: 'grade_section', grade: 10, section: 'B' });
  assert.deepEqual(parseExamTarget('Class 10'), { kind: 'grade_only', grade: 10 });
  assert.deepEqual(parseExamTarget('Olympiad Batch'), { kind: 'exact', value: 'olympiad batch' });
});

test('canStudentAccessExam enforces published flag and class/section matching', () => {
  assert.equal(canStudentAccessExam({ published: false, classLabel: 'Class 10A' }, 'Class 10A'), false);
  assert.equal(canStudentAccessExam({ published: true, classLabel: 'Class 10A' }, ''), false);
  assert.equal(canStudentAccessExam({ published: true, classLabel: '' }, 'Class 10A'), false);

  // Exact section matching across formatting variants
  assert.equal(canStudentAccessExam({ published: true, classLabel: 'Class 10A' }, 'Class 10A'), true);
  assert.equal(
    canStudentAccessExam({ published: true, classLabel: 'Grade 10 — Section A' }, 'Class 10A'),
    true
  );
  assert.equal(canStudentAccessExam({ published: true, classLabel: 'Class 10A' }, 'Class 10B'), false);
  assert.equal(canStudentAccessExam({ published: true, classLabel: 'Class 10A' }, 'Class 10'), false);

  // Grade-only exam allows any section in that grade, blocks other grades
  assert.equal(canStudentAccessExam({ published: true, classLabel: 'Class 10' }, 'Class 10A'), true);
  assert.equal(canStudentAccessExam({ published: true, classLabel: 'Class 10' }, 'Class 10B'), true);
  assert.equal(canStudentAccessExam({ published: true, classLabel: 'Class 10' }, 'Class 11A'), false);

  // Seeded grade range ("Class 10–11") and school-wide ("All Classes")
  assert.equal(canStudentAccessExam({ published: true, classLabel: 'Class 10–11' }, 'Class 10A'), true);
  assert.equal(canStudentAccessExam({ published: true, classLabel: 'Class 10–11' }, 'Class 11B'), true);
  assert.equal(canStudentAccessExam({ published: true, classLabel: 'Class 10–11' }, 'Class 9A'), false);
  assert.equal(canStudentAccessExam({ published: true, classLabel: 'All Classes' }, 'Class 9A'), true);
});

test('canStudentViewAnswerKeys fails closed until settings.endAt passes', () => {
  const now = Date.parse('2026-12-20T10:00:00.000Z');
  assert.equal(canStudentViewAnswerKeys({ settings: undefined }, now), false);
  assert.equal(canStudentViewAnswerKeys({ settings: { endAt: '' } }, now), false);
  assert.equal(canStudentViewAnswerKeys({ settings: { endAt: 'not-a-date' } }, now), false);
  assert.equal(canStudentViewAnswerKeys({ settings: { endAt: '2026-12-20T10:05:00.000Z' } }, now), false);
  assert.equal(canStudentViewAnswerKeys({ settings: { endAt: '2026-12-20T10:00:00.000Z' } }, now), false);
  assert.equal(canStudentViewAnswerKeys({ settings: { endAt: '2026-12-20T09:59:59.000Z' } }, now), true);
});

test('sanitizeExamForStudent and buildExamReview strip answer keys and correctness when disallowed', () => {
  const exam = {
    id: 't1',
    questions: [
      { id: 'q1', prompt: '2+2?', correctAnswer: '4', explanation: 'Basic addition' },
      { id: 'q2', prompt: '3+3?', correctAnswer: '6', explanation: 'Simple sum' },
    ],
  };
  const sanitized = sanitizeExamForStudent(exam);
  assert.equal(sanitized.questions[0].correctAnswer, '');
  assert.equal(sanitized.questions[0].explanation, '');

  const hidden = buildExamReview(exam.questions, { q1: '4', q2: '5' }, false);
  for (const item of hidden) {
    assert.deepEqual(Object.keys(item).sort(), ['givenAnswer', 'prompt', 'questionId']);
    assert.equal('isCorrect' in item, false);
    assert.equal('correctAnswer' in item, false);
    assert.equal('explanation' in item, false);
  }
  assert.equal(hidden[0].givenAnswer, '4');
  assert.equal(hidden[1].givenAnswer, '5');

  const revealed = buildExamReview(exam.questions, { q1: '4', q2: '5' }, true);
  assert.equal(revealed[0].isCorrect, true);
  assert.equal(revealed[0].correctAnswer, '4');
  assert.equal(revealed[0].explanation, 'Basic addition');
  assert.equal(revealed[1].isCorrect, false);
  assert.equal(revealed[1].correctAnswer, '6');
  assert.equal(revealed[1].explanation, 'Simple sum');
});
