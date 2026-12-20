import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TIMETABLE_CSV_TEMPLATE,
  normalizeTimeHHMM,
  normalizeWeekday,
  parseTimetableCsv,
  validateTimetableEntryInput,
} from './timetableUtils';

test('normalizeWeekday maps full and abbreviated names case-insensitively', () => {
  assert.equal(normalizeWeekday('mon'), 'Monday');
  assert.equal(normalizeWeekday('Tuesday'), 'Tuesday');
  assert.equal(normalizeWeekday('THURS'), 'Thursday');
  assert.equal(normalizeWeekday('Sunday'), null);
});

test('normalizeTimeHHMM validates and pads 24h times', () => {
  assert.equal(normalizeTimeHHMM('8:30'), '08:30');
  assert.equal(normalizeTimeHHMM('14:05'), '14:05');
  assert.equal(normalizeTimeHHMM('25:00'), null);
  assert.equal(normalizeTimeHHMM('9am'), null);
});

test('validateTimetableEntryInput enforces startTime < endTime and valid period', () => {
  const ok = validateTimetableEntryInput({
    weekday: 'Mon',
    periodNumber: 1,
    startTime: '8:30',
    endTime: '9:15',
    subject: 'Physics',
    teacherName: 'Dr. Rao',
    room: 'Lab 1',
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.entry.weekday, 'Monday');
    assert.equal(ok.entry.startTime, '08:30');
  }

  const badTime = validateTimetableEntryInput({
    weekday: 'Monday',
    periodNumber: 2,
    startTime: '10:00',
    endTime: '09:30',
    subject: 'Maths',
  });
  assert.equal(badTime.valid, false);
});

test('parseTimetableCsv parses valid template cleanly', () => {
  const res = parseTimetableCsv(TIMETABLE_CSV_TEMPLATE);
  assert.equal(res.errors.length, 0);
  assert.equal(res.entries.length, 4);
  assert.equal(res.entries[0].subject, 'Physics');
  assert.equal(res.entries[0].weekday, 'Monday');
  assert.equal(res.entries[0].periodNumber, 1);
});

test('parseTimetableCsv reports missing headers, invalid rows, and duplicate slots', () => {
  const badHeader = parseTimetableCsv('day,room\nMonday,101');
  assert.equal(badHeader.entries.length, 0);
  assert.equal(badHeader.errors[0].row, 1);

  const mixedCsv = [
    'weekday,period,start_time,end_time,subject,teacher,room',
    'Monday,1,08:30,09:15,Physics,Dr. Rao,101',
    'Monday,1,09:20,10:05,Chemistry,Ms. Nair,102',
    'Funday,2,09:20,10:05,Maths,Mr. Iyer,103',
    'Tuesday,2,10:30,09:30,Biology,Dr. Sen,104',
  ].join('\n');

  const res = parseTimetableCsv(mixedCsv);
  assert.equal(res.entries.length, 1);
  assert.equal(res.errors.length, 3);
  assert.equal(res.errors[0].row, 3);
  assert.match(res.errors[0].message, /Duplicate slot/i);
  assert.equal(res.errors[1].row, 4);
  assert.match(res.errors[1].message, /Invalid weekday/i);
  assert.equal(res.errors[2].row, 5);
  assert.match(res.errors[2].message, /after start time/i);
});
