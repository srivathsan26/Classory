import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGradeSectionClassrooms,
  classifyDriveFileForAi,
  parseGradeAndSection,
  projectClassPerformanceRows,
} from './workspaceRoles';
import type { UserProfile } from './types';

test('parseGradeAndSection normalizes Class 10A and Grade 11 — Section B formats', () => {
  assert.equal(parseGradeAndSection('Class 10A').displayName, 'Grade 10 — Section A');
  assert.equal(parseGradeAndSection('Grade 11 — Section B').displayName, 'Grade 11 — Section B');
  assert.equal(parseGradeAndSection('Class 12').displayName, 'Grade 12 — Section A');
});

test('buildGradeSectionClassrooms restricts students to their authorized section and shows teacher sections', () => {
  const students: UserProfile[] = [
    {
      id: 's1',
      tenantId: 't1',
      name: 'Aarav',
      email: 'a@s.edu',
      phone: '',
      role: 'student',
      classLabel: 'Class 10A',
      streakDays: 5,
    },
    {
      id: 's2',
      tenantId: 't1',
      name: 'Diya',
      email: 'd@s.edu',
      phone: '',
      role: 'student',
      classLabel: 'Class 11B',
      streakDays: 8,
    },
  ];

  const teacherCards = buildGradeSectionClassrooms({
    role: 'teacher',
    userName: 'Dr. Rao',
    userClassLabel: '',
    assignedClasses: ['Grade 10 — Section A', 'Grade 11 — Section B'],
    tenantStudents: students,
    posts: [],
    tests: [],
  });
  assert.equal(teacherCards.length, 2);
  assert.equal(teacherCards[0].displayName, 'Grade 10 — Section A');
  assert.equal(teacherCards[0].studentCount, 1);

  const studentCards = buildGradeSectionClassrooms({
    role: 'student',
    userName: 'Aarav',
    userClassLabel: 'Class 10A',
    tenantStudents: students,
    posts: [],
    tests: [],
  });
  assert.equal(studentCards.length, 1);
  assert.equal(studentCards[0].displayName, 'Grade 10 — Section A');
});

test('projectClassPerformanceRows strips scores and points, exposing only Name and Streak', () => {
  const rows = projectClassPerformanceRows([
    { id: '1', name: 'Riya', classLabel: 'Class 10A', streakDays: 3, points: 420, score: 92 },
    { id: '2', name: 'Kabir', classLabel: 'Class 10A', streakDays: 9, points: 110, score: 68 },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'Kabir');
  assert.equal(rows[0].streakDays, 9);
  assert.equal('points' in rows[0], false);
  assert.equal('score' in rows[0], false);
});

test('classifyDriveFileForAi distinguishes text, pdf, image, and unsupported files', () => {
  assert.equal(classifyDriveFileForAi('text/plain', 'notes.txt'), 'text');
  assert.equal(classifyDriveFileForAi('application/pdf', 'chapter.pdf'), 'pdf');
  assert.equal(classifyDriveFileForAi('image/png', 'diagram.png'), 'image');
  assert.equal(
    classifyDriveFileForAi('application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'doc.docx'),
    'unsupported'
  );
});
