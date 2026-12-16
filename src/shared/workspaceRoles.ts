import type { ClassroomPost, GeneratedTest, UserProfile, UserRole } from './types';

export interface ClassroomSectionCard {
  id: string;
  gradeLabel: string;
  sectionLabel: string;
  displayName: string;
  subjectFocus: string;
  teacherName: string;
  studentCount: number;
  postCount: number;
  examCount: number;
  isCustomSection: boolean;
}

export interface CustomClassroomSectionInput {
  id: string;
  gradeLabel: string;
  sectionLabel: string;
  displayName: string;
  subjectFocus: string;
  teacherName: string;
}

export interface StudentClassPerformanceRow {
  id: string;
  name: string;
  streakDays: number;
  classLabel: string;
}

export function parseGradeAndSection(rawClassLabel: string): {
  gradeLabel: string;
  sectionLabel: string;
  displayName: string;
} {
  const trimmed = rawClassLabel.trim();
  if (!trimmed) {
    return {
      gradeLabel: 'Grade 10',
      sectionLabel: 'Section A',
      displayName: 'Grade 10 — Section A',
    };
  }

  // Match "Grade 10 — Section A", "Grade 10 - A", "Class 10A", "Class 11 B", "Class 10"
  const explicitMatch = trimmed.match(/^(?:Grade|Class)\s+(\d{1,2})\s*(?:[-—·]\s*(?:Section\s+)?([A-Z]))?$/i);
  if (explicitMatch) {
    const gradeNum = explicitMatch[1];
    const sec = (explicitMatch[2] || 'A').toUpperCase();
    return {
      gradeLabel: `Grade ${gradeNum}`,
      sectionLabel: `Section ${sec}`,
      displayName: `Grade ${gradeNum} — Section ${sec}`,
    };
  }

  const compactMatch = trimmed.match(/^(?:Grade|Class)\s*(\d{1,2})\s*([A-Z])$/i);
  if (compactMatch) {
    const gradeNum = compactMatch[1];
    const sec = compactMatch[2].toUpperCase();
    return {
      gradeLabel: `Grade ${gradeNum}`,
      sectionLabel: `Section ${sec}`,
      displayName: `Grade ${gradeNum} — Section ${sec}`,
    };
  }

  return {
    gradeLabel: trimmed,
    sectionLabel: 'Section A',
    displayName: trimmed,
  };
}

function matchesClassLabel(candidateLabel: string, targetLabel: string): boolean {
  const a = parseGradeAndSection(candidateLabel);
  const b = parseGradeAndSection(targetLabel);
  return a.displayName.toLowerCase() === b.displayName.toLowerCase();
}

export function buildGradeSectionClassrooms(params: {
  role: UserRole;
  userName: string;
  userClassLabel: string;
  assignedClasses?: string[];
  customSections?: CustomClassroomSectionInput[];
  tenantStudents: UserProfile[];
  posts: ClassroomPost[];
  tests: GeneratedTest[];
}): ClassroomSectionCard[] {
  const cardMap = new Map<string, ClassroomSectionCard>();

  const ensureCard = (
    rawLabel: string,
    opts?: {
      id?: string;
      subjectFocus?: string;
      teacherName?: string;
      isCustomSection?: boolean;
    }
  ) => {
    const parsed = parseGradeAndSection(rawLabel);
    const key = parsed.displayName.toLowerCase();
    const existing = cardMap.get(key);
    if (existing) {
      if (opts?.subjectFocus && existing.subjectFocus === 'All Core Subjects') {
        existing.subjectFocus = opts.subjectFocus;
      }
      if (opts?.isCustomSection) {
        existing.isCustomSection = true;
      }
      return existing;
    }

    const created: ClassroomSectionCard = {
      id: opts?.id || `sec_${key.replace(/[^a-z0-9]+/g, '_')}`,
      gradeLabel: parsed.gradeLabel,
      sectionLabel: parsed.sectionLabel,
      displayName: parsed.displayName,
      subjectFocus: opts?.subjectFocus || 'All Core Subjects',
      teacherName: opts?.teacherName || params.userName || 'Faculty Mentor',
      studentCount: 0,
      postCount: 0,
      examCount: 0,
      isCustomSection: Boolean(opts?.isCustomSection),
    };
    cardMap.set(key, created);
    return created;
  };

  for (const sec of params.customSections ?? []) {
    ensureCard(sec.displayName || `${sec.gradeLabel} — ${sec.sectionLabel}`, {
      id: sec.id,
      subjectFocus: sec.subjectFocus || 'All Core Subjects',
      teacherName: sec.teacherName || params.userName,
      isCustomSection: true,
    });
  }

  for (const cls of params.assignedClasses ?? []) {
    if (cls.trim()) ensureCard(cls);
  }

  if (params.role === 'student') {
    const studentSection = ensureCard(params.userClassLabel || 'Grade 10 — Section A', {
      teacherName: 'Class Teacher',
    });
    studentSection.studentCount = params.tenantStudents.filter((s) =>
      matchesClassLabel(s.classLabel || 'Grade 10 — Section A', studentSection.displayName)
    ).length || 1;
    studentSection.postCount = params.posts.filter(
      (p) =>
        p.classLabel === 'All Classes' ||
        matchesClassLabel(p.classLabel, studentSection.displayName)
    ).length;
    studentSection.examCount = params.tests.filter(
      (t) =>
        t.published &&
        (t.classLabel.toLowerCase().includes('all') ||
          matchesClassLabel(t.classLabel, studentSection.displayName) ||
          t.classLabel.includes(studentSection.gradeLabel.replace('Grade ', '')))
    ).length;
    return [studentSection];
  }

  // Staff view: include sections from students, posts, and tests
  for (const stu of params.tenantStudents) {
    if (stu.classLabel.trim()) {
      ensureCard(stu.classLabel);
    }
  }
  for (const post of params.posts) {
    if (post.classLabel && post.classLabel !== 'All Classes') {
      ensureCard(post.classLabel, { subjectFocus: post.subject });
    }
  }
  for (const t of params.tests) {
    if (t.classLabel && !t.classLabel.includes('–') && !t.classLabel.toLowerCase().includes('all')) {
      ensureCard(t.classLabel, { subjectFocus: t.subject });
    }
  }

  if (cardMap.size === 0) {
    ensureCard('Grade 10 — Section A', { subjectFocus: 'Science & Maths' });
    ensureCard('Grade 11 — Section B', { subjectFocus: 'Physics & Chemistry' });
    ensureCard('Grade 12 — Section C', { subjectFocus: 'Board & STEM Prep' });
  }

  const cards = Array.from(cardMap.values());
  for (const card of cards) {
    card.studentCount = params.tenantStudents.filter((s) =>
      matchesClassLabel(s.classLabel || 'Grade 10 — Section A', card.displayName)
    ).length;
    card.postCount = params.posts.filter(
      (p) => p.classLabel === 'All Classes' || matchesClassLabel(p.classLabel, card.displayName)
    ).length;
    card.examCount = params.tests.filter((t) =>
      matchesClassLabel(t.classLabel, card.displayName)
    ).length;
  }

  return cards.sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function projectClassPerformanceRows(
  students: Array<{ id: string; name: string; classLabel: string; streakDays: number; points?: number; score?: number }>
): StudentClassPerformanceRow[] {
  return [...students]
    .sort((a, b) => b.streakDays - a.streakDays || a.name.localeCompare(b.name))
    .map((s) => ({
      id: s.id,
      name: s.name,
      streakDays: Number(s.streakDays ?? 0),
      classLabel: s.classLabel || 'Grade 10 — Section A',
    }));
}

export function classifyDriveFileForAi(
  mimeType: string,
  fileName: string
): 'text' | 'pdf' | 'image' | 'unsupported' {
  const mime = mimeType.toLowerCase().trim();
  const ext = fileName.toLowerCase().split('.').pop() || '';

  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    ['txt', 'md', 'csv', 'json'].includes(ext)
  ) {
    return 'text';
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    return 'image';
  }
  return 'unsupported';
}
