import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canActorAssignRole,
  defaultClassLabelForRole,
  deriveShortName,
  isSafeLogoUrlOrDataUri,
  isValidSchoolSubdomain,
  normalizeSchoolSubdomain,
} from './schoolRegistration.ts';

test('deriveShortName produces concise display names from long school names', () => {
  assert.equal(deriveShortName('Green Valley Public School'), 'Green Valley');
  assert.equal(deriveShortName('Oakridge High'), 'Oakridge High');
  assert.equal(deriveShortName('   '), '');
});

test('normalizeSchoolSubdomain creates clean school domains from names or custom hosts', () => {
  assert.equal(normalizeSchoolSubdomain('Green Valley Public School'), 'green-valley-public-school.classory.app');
  assert.equal(normalizeSchoolSubdomain('https://learn.oakridge.edu/login'), 'learn.oakridge.edu');
  assert.equal(normalizeSchoolSubdomain('portal.stmarys.in'), 'portal.stmarys.in');
});

test('isValidSchoolSubdomain validates domain labels and blocks malformed hosts', () => {
  assert.equal(isValidSchoolSubdomain('greenvalley.classory.app'), true);
  assert.equal(isValidSchoolSubdomain('learn.stmarys.in'), true);
  assert.equal(isValidSchoolSubdomain('localhost'), false);
  assert.equal(isValidSchoolSubdomain('bad domain!'), false);
  assert.equal(isValidSchoolSubdomain('a..b.com'), false);
});

test('isSafeLogoUrlOrDataUri accepts https and base64 images while rejecting javascript URIs', () => {
  assert.equal(isSafeLogoUrlOrDataUri(''), true);
  assert.equal(isSafeLogoUrlOrDataUri('https://cdn.example.com/logo.png'), true);
  assert.equal(isSafeLogoUrlOrDataUri('data:image/png;base64,AAAA'), true);
  assert.equal(isSafeLogoUrlOrDataUri('javascript:alert(1)'), false);
  assert.equal(isSafeLogoUrlOrDataUri('http://insecure.example.com/logo.png'), false);
});

test('canActorAssignRole enforces strict RBAC between principals and teachers', () => {
  assert.equal(canActorAssignRole('principal', 'teacher'), true);
  assert.equal(canActorAssignRole('correspondent', 'principal'), true);
  assert.equal(canActorAssignRole('teacher', 'student'), true);
  assert.equal(canActorAssignRole('teacher', 'parent'), true);
  assert.equal(canActorAssignRole('teacher', 'teacher'), false);
  assert.equal(canActorAssignRole('teacher', 'principal'), false);
  assert.equal(canActorAssignRole('student', 'student'), false);
});

test('defaultClassLabelForRole supplies clean defaults when omitted', () => {
  assert.equal(defaultClassLabelForRole('student', 'Class 12B'), 'Class 12B');
  assert.equal(defaultClassLabelForRole('teacher'), 'Faculty');
  assert.equal(defaultClassLabelForRole('parent'), 'Parent Portal');
  assert.equal(defaultClassLabelForRole('principal'), 'All Classes');
});
