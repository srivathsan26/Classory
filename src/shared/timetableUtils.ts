export const TIMETABLE_WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export type TimetableWeekday = (typeof TIMETABLE_WEEKDAYS)[number];

export interface TimetableEntryDraft {
  weekday: TimetableWeekday;
  periodNumber: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacherName: string;
  room: string;
  classLabel?: string;
}

export interface TimetableCsvParseResult {
  entries: TimetableEntryDraft[];
  errors: Array<{ row: number; message: string }>;
}

export const TIMETABLE_CSV_TEMPLATE = [
  'weekday,period,start_time,end_time,subject,teacher,room',
  'Monday,1,08:30,09:15,Physics,Dr. Kavita Rao,Lab 201',
  'Monday,2,09:20,10:05,Mathematics,Mr. Arjun Iyer,Room 104',
  'Tuesday,1,08:30,09:15,Chemistry,Ms. Priya Nair,Chem Lab',
  'Wednesday,1,08:30,09:15,Biology,Dr. Meera Sen,Bio Lab',
].join('\n');

const WEEKDAY_ALIASES: Record<string, TimetableWeekday> = {
  mon: 'Monday',
  monday: 'Monday',
  tue: 'Tuesday',
  tues: 'Tuesday',
  tuesday: 'Tuesday',
  wed: 'Wednesday',
  wednesday: 'Wednesday',
  thu: 'Thursday',
  thur: 'Thursday',
  thurs: 'Thursday',
  thursday: 'Thursday',
  fri: 'Friday',
  friday: 'Friday',
  sat: 'Saturday',
  saturday: 'Saturday',
};

export function normalizeWeekday(raw: string): TimetableWeekday | null {
  const key = raw.trim().toLowerCase();
  return WEEKDAY_ALIASES[key] ?? null;
}

export function normalizeTimeHHMM(raw: string): string | null {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm)) return null;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function validateTimetableEntryInput(input: {
  weekday: string;
  periodNumber: number | string;
  startTime: string;
  endTime: string;
  subject: string;
  teacherName?: string;
  room?: string;
  classLabel?: string;
}): { valid: true; entry: TimetableEntryDraft } | { valid: false; error: string } {
  const weekday = normalizeWeekday(String(input.weekday ?? ''));
  if (!weekday) {
    return {
      valid: false,
      error: `Invalid weekday "${input.weekday}". Use Monday through Saturday.`,
    };
  }

  const periodNum = Number(input.periodNumber);
  if (!Number.isInteger(periodNum) || periodNum < 1 || periodNum > 10) {
    return {
      valid: false,
      error: `Invalid period "${input.periodNumber}". Period must be a whole number from 1 to 10.`,
    };
  }

  const startTime = normalizeTimeHHMM(String(input.startTime ?? ''));
  if (!startTime) {
    return {
      valid: false,
      error: `Invalid start_time "${input.startTime}". Use 24-hour HH:MM format (e.g. 08:30).`,
    };
  }

  const endTime = normalizeTimeHHMM(String(input.endTime ?? ''));
  if (!endTime) {
    return {
      valid: false,
      error: `Invalid end_time "${input.endTime}". Use 24-hour HH:MM format (e.g. 09:15).`,
    };
  }

  if (startTime >= endTime) {
    return {
      valid: false,
      error: `End time (${endTime}) must be after start time (${startTime}).`,
    };
  }

  const subject = String(input.subject ?? '').trim();
  if (subject.length < 1 || subject.length > 80) {
    return {
      valid: false,
      error: 'Subject is required (1 to 80 characters).',
    };
  }

  return {
    valid: true,
    entry: {
      weekday,
      periodNumber: periodNum,
      startTime,
      endTime,
      subject,
      teacherName: String(input.teacherName ?? '').trim().slice(0, 80),
      room: String(input.room ?? '').trim().slice(0, 40),
      classLabel: String(input.classLabel ?? '').trim().slice(0, 60) || undefined,
    },
  };
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseTimetableCsv(csvText: string): TimetableCsvParseResult {
  const cleaned = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { entries: [], errors: [{ row: 1, message: 'CSV file is empty. Upload or paste timetable rows.' }] };
  }

  const rawLines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (rawLines.length < 2) {
    return {
      entries: [],
      errors: [
        {
          row: 1,
          message:
            'CSV must include a header row (weekday,period,start_time,end_time,subject,teacher,room) and at least one schedule row.',
        },
      ],
    };
  }

  const rawHeaders = splitCsvLine(rawLines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const colIndex = (aliases: string[]): number => rawHeaders.findIndex((h) => aliases.includes(h));

  const idxWeekday = colIndex(['weekday', 'day']);
  const idxPeriod = colIndex(['period', 'period_number', 'slot']);
  const idxStart = colIndex(['start_time', 'start']);
  const idxEnd = colIndex(['end_time', 'end']);
  const idxSubject = colIndex(['subject', 'course']);
  const idxTeacher = colIndex(['teacher', 'teacher_name', 'faculty']);
  const idxRoom = colIndex(['room', 'location']);
  const idxClass = colIndex(['class', 'class_label', 'section']);

  const missingHeaders: string[] = [];
  if (idxWeekday === -1) missingHeaders.push('weekday');
  if (idxPeriod === -1) missingHeaders.push('period');
  if (idxStart === -1) missingHeaders.push('start_time');
  if (idxEnd === -1) missingHeaders.push('end_time');
  if (idxSubject === -1) missingHeaders.push('subject');

  if (missingHeaders.length > 0) {
    return {
      entries: [],
      errors: [
        {
          row: 1,
          message: `Missing required CSV header column(s): ${missingHeaders.join(', ')}. Expected: weekday,period,start_time,end_time,subject,teacher,room`,
        },
      ],
    };
  }

  const entries: TimetableEntryDraft[] = [];
  const errors: Array<{ row: number; message: string }> = [];
  const seenSlots = new Set<string>();

  for (let i = 1; i < rawLines.length; i += 1) {
    const rowNumber = i + 1;
    const cols = splitCsvLine(rawLines[i]);
    if (cols.length < 5) {
      errors.push({
        row: rowNumber,
        message: `Expected at least 5 columns (found ${cols.length}).`,
      });
      continue;
    }

    const validation = validateTimetableEntryInput({
      weekday: cols[idxWeekday] ?? '',
      periodNumber: cols[idxPeriod] ?? '',
      startTime: cols[idxStart] ?? '',
      endTime: cols[idxEnd] ?? '',
      subject: cols[idxSubject] ?? '',
      teacherName: idxTeacher >= 0 ? cols[idxTeacher] ?? '' : '',
      room: idxRoom >= 0 ? cols[idxRoom] ?? '' : '',
      classLabel: idxClass >= 0 ? cols[idxClass] ?? '' : '',
    });

    if (!validation.valid) {
      errors.push({ row: rowNumber, message: validation.error });
      continue;
    }

    const slotKey = `${validation.entry.weekday}:${validation.entry.periodNumber}`;
    if (seenSlots.has(slotKey)) {
      errors.push({
        row: rowNumber,
        message: `Duplicate slot for ${validation.entry.weekday} period ${validation.entry.periodNumber}.`,
      });
      continue;
    }

    seenSlots.add(slotKey);
    entries.push(validation.entry);
  }

  return { entries, errors };
}
