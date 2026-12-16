import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSubjectQuizTimeline,
  buildTodayTasks,
  categorizeMaterialShelf,
  filterSubjectExamAttempts,
  formatShortDayMonth,
  getSubjectDescriptor,
  MATERIAL_SHELVES,
  matchSubjectKey,
  splitPyqQuestions,
} from './classroomWorkspace.ts';

test('matchSubjectKey normalizes subject aliases into the 4 wireframe classrooms', () => {
  assert.equal(matchSubjectKey('Physics'), 'physics');
  assert.equal(matchSubjectKey('11 · Advanced Physics'), 'physics');
  assert.equal(matchSubjectKey('Che'), 'chemistry');
  assert.equal(matchSubjectKey('Science'), 'chemistry');
  assert.equal(matchSubjectKey('Mathematics'), 'maths');
  assert.equal(matchSubjectKey('Bio'), 'biology');
  assert.equal(matchSubjectKey('History'), null);
});

test('getSubjectDescriptor resolves both full keys and wireframe short labels', () => {
  assert.equal(getSubjectDescriptor('phy')?.title, 'Physics');
  assert.equal(getSubjectDescriptor('physics')?.shortLabel, 'Phy');
  assert.equal(getSubjectDescriptor('math')?.title, 'Maths');
  assert.equal(getSubjectDescriptor('unknown'), null);
});

test('categorizeMaterialShelf respects explicit publisher keywords and deterministic fallback', () => {
  assert.equal(categorizeMaterialShelf({ title: 'NCERT Chapter 3 Laws of Motion' }), 'NCERT');
  assert.equal(categorizeMaterialShelf({ title: 'Oswaal Solved Papers Set A' }), 'OSWAAL');
  assert.equal(categorizeMaterialShelf({ title: 'SL Arora Numericals' }), 'SL Arora');
  assert.equal(categorizeMaterialShelf({ title: 'All in ONE Quick Revision' }), 'All in ONE');

  const fallback = categorizeMaterialShelf({ id: 'les_1', title: 'Electrolysis Basics' });
  assert.equal(MATERIAL_SHELVES.includes(fallback), true);
});

test('splitPyqQuestions separates MCQs from descriptive/written questions', () => {
  const split = splitPyqQuestions([
    { id: '1', type: 'mcq' },
    { id: '2', type: 'multi_select' },
    { id: '3', type: 'descriptive' },
    { id: '4', type: 'fill_blank' },
  ]);
  assert.equal(split.mcqs.length, 2);
  assert.equal(split.writings.length, 2);
});

test('buildSubjectQuizTimeline generates Today plus chronological past dates with status', () => {
  assert.equal(formatShortDayMonth('2026-12-02'), '2 Dec');
  const timeline = buildSubjectQuizTimeline({
    todayIso: '2026-12-06',
    completions: [
      { practiceDate: '2026-12-06', score: 9, total: 10 },
      { practiceDate: '2026-12-04', score: 7, total: 10 },
    ],
  });
  assert.equal(timeline.length, 3);
  assert.equal(timeline[0].label, 'Today');
  assert.equal(timeline[0].completed, true);
  assert.equal(timeline[0].scoreLabel, '9/10');
  assert.equal(timeline[1].label, '5 Dec');
  assert.equal(timeline[1].completed, false);
  assert.equal(timeline[2].label, '4 Dec');
  assert.equal(timeline[2].completed, true);
});

test('buildTodayTasks mirrors completion status from daily quiz', () => {
  const pending = buildTodayTasks({
    completedToday: false,
    chapterTitle: 'Chemical reactions',
    unreadAnnouncements: 2,
    upcomingExamTitle: 'Physics Test - 04',
  });
  assert.equal(pending.length, 3);
  assert.equal(pending[0].done, false);
  assert.match(pending[2].title, /Physics Test - 04/);

  const done = buildTodayTasks({
    completedToday: true,
    chapterTitle: 'Chemical reactions',
    unreadAnnouncements: 0,
  });
  assert.equal(done[0].done, true);
});

test('filterSubjectExamAttempts safely handles undefined examAttempts and missing sectionScores', () => {
  assert.deepEqual(filterSubjectExamAttempts(undefined, 'physics'), []);
  assert.deepEqual(filterSubjectExamAttempts(null, 'physics'), []);

  const mixed = [
    { id: 'a1', testTitle: 'Midterm Physics Unit 1', sectionScores: undefined },
    { id: 'a2', testTitle: 'Term 1 Mixed Assessment', sectionScores: null },
    {
      id: 'a3',
      testTitle: 'Combined Science Exam',
      sectionScores: [null, { sectionTitle: 'Physics Mechanics' }, { sectionTitle: 'Chemistry' }],
    },
    null,
  ];

  const physicsMatches = filterSubjectExamAttempts(mixed, 'physics');
  assert.deepEqual(
    physicsMatches.map((m) => m?.id),
    ['a1', 'a3']
  );

  const mathsMatches = filterSubjectExamAttempts(mixed, 'maths');
  assert.deepEqual(mathsMatches, []);
});

