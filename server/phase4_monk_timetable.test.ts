import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Server } from 'node:http';
import test from 'node:test';
import { eq } from 'drizzle-orm';

process.env.DISABLE_AUTO_LISTEN = '1';
process.env.SUPPRESS_REQUEST_LOGS = '1';
process.env.EXPOSE_AUTH_TOKENS_FOR_TEST = '1';

import { app } from '../server.ts';
import { db, pool } from '../src/db/index.ts';
import {
  auditLogs,
  authTokens,
  classroomPosts,
  classroomSections,
  clayMessages,
  codingProblems,
  courseProgress,
  courses,
  driveFiles,
  driveFolders,
  examAttempts,
  lessons,
  practiceCompletions,
  questions,
  storageBlobs,
  tenants,
  tests,
  timetableEntries,
  tutoringSessions,
  users,
} from '../src/db/schema.ts';
import { signSessionToken } from './auth.ts';
import { hashPassword } from './db.ts';
import {
  DEFAULT_PRIVACY_POLICY,
  DEFAULT_TERMS_TEXT,
  ensureSeeded,
  seedStarterWorkspaceForSchool,
} from './migrate_seed.ts';

let server: Server;
let baseUrl = '';
const suffix = crypto.randomUUID().slice(0, 6);
const createdTenantIds: string[] = [];

async function requestJson(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

async function registerSchool(slugPrefix: string, adminName: string) {
  const tenantId = `tenant_${slugPrefix}_p4_${suffix}`;
  const slug = `${slugPrefix}-p4-${suffix}.classory.app`;
  const email = `admin.${slugPrefix}.p4.${suffix}@school.edu`;
  const password = `AdminPass#${suffix}`;
  const now = new Date().toISOString();
  const userId = `u_adm_${slugPrefix}_${suffix}`;

  await db.insert(tenants).values({
    id: tenantId,
    name: `${slugPrefix.toUpperCase()} Academy ${suffix}`,
    shortName: slugPrefix.toUpperCase(),
    subdomain: slug,
    logoUrl: '',
    primaryColor: '#1A6560',
    accentColor: '#2BA89A',
    coralColor: '#F4A582',
    hideClassoryBranding: false,
    aiEnabled: true,
    plan: 'enterprise_premium',
    allowSelfSignup: true,
    proctoringEnabled: false,
    proctoringRetentionDays: 30,
    codeLoopEnabled: true,
    groupId: '',
    branchName: 'Main Campus',
    isDemo: false,
    privacyPolicyText: DEFAULT_PRIVACY_POLICY,
    termsOfServiceText: DEFAULT_TERMS_TEXT,
    policyVersion: '2026.1',
    createdAt: now,
  });
  createdTenantIds.push(tenantId);

  await seedStarterWorkspaceForSchool({
    tenantId,
    schoolName: `${slugPrefix.toUpperCase()} Academy ${suffix}`,
    adminName,
  });

  await db.insert(users).values({
    id: userId,
    tenantId,
    name: adminName,
    email,
    phone: '+91 98450 11223',
    passwordHash: hashPassword(password),
    role: 'principal',
    classLabel: 'Administration',
    streakDays: 0,
    linkedStudentId: null,
    emailVerified: true,
    sessionVersion: 1,
    createdAt: now,
  });

  const token = signSessionToken(
    {
      id: userId,
      tenantId,
      name: adminName,
      email,
      phone: '+91 98450 11223',
      role: 'principal',
      classLabel: 'Administration',
      streakDays: 0,
      emailVerified: true,
    },
    1
  );
  return {
    tenant: { id: tenantId, subdomain: slug },
    token,
    user: { id: userId, email, name: adminName },
    password,
  };
}

test.before(async () => {
  await ensureSeeded();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr !== 'string') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  try {
    for (const tid of createdTenantIds) {
      await Promise.all([
        db.delete(auditLogs).where(eq(auditLogs.tenantId, tid)),
        db.delete(authTokens).where(eq(authTokens.tenantId, tid)),
        db.delete(clayMessages).where(eq(clayMessages.tenantId, tid)),
        db.delete(tutoringSessions).where(eq(tutoringSessions.tenantId, tid)),
        db.delete(timetableEntries).where(eq(timetableEntries.tenantId, tid)),
        db.delete(classroomSections).where(eq(classroomSections.tenantId, tid)),
        db.delete(practiceCompletions).where(eq(practiceCompletions.tenantId, tid)),
        db.delete(examAttempts).where(eq(examAttempts.tenantId, tid)),
        db.delete(courseProgress).where(eq(courseProgress.tenantId, tid)),
        db.delete(classroomPosts).where(eq(classroomPosts.tenantId, tid)),
        db.delete(codingProblems).where(eq(codingProblems.tenantId, tid)),
        db.delete(storageBlobs).where(eq(storageBlobs.tenantId, tid)),
        db.delete(driveFiles).where(eq(driveFiles.tenantId, tid)),
        db.delete(driveFolders).where(eq(driveFolders.tenantId, tid)),
        db.delete(tests).where(eq(tests.tenantId, tid)),
        db.delete(lessons).where(eq(lessons.tenantId, tid)),
        db.delete(questions).where(eq(questions.tenantId, tid)),
        db.delete(courses).where(eq(courses.tenantId, tid)),
      ]);
      await db.delete(users).where(eq(users.tenantId, tid));
      await db.delete(tenants).where(eq(tenants.id, tid));
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  }
});

test('Phase 4: Monk AI RBAC & Drive isolation, Student Analytics/Questions/ClassPerformance, Timetable CRUD/CSV, Tutoring & Classrooms', async () => {
  const schoolA = await registerSchool('mka', 'Dr. Kavita Rao');
  const schoolB = await registerSchool('mkb', 'Mr. Suresh Menon');

  // Provision Teacher and two Students in School A
  const createMember = async (payload: Record<string, unknown>) => {
    const res = await requestJson('/api/admin/members', {
      method: 'POST',
      token: schoolA.token,
      body: payload,
    });
    assert.equal(res.status, 201);
    return res.json.member as { id: string; email: string };
  };

  const teacherMember = await createMember({
    name: 'Priya Sharma',
    email: `priya.teacher.${suffix}@school.edu`,
    phone: '+91 98450 10001',
    role: 'teacher',
    classLabel: 'Class 10A',
    assignedClasses: ['Class 10A', 'Class 10B'],
    password: 'TeacherPass#2026',
  });

  const student1Member = await createMember({
    name: 'Rohan Verma',
    email: `rohan.s1.${suffix}@school.edu`,
    phone: '+91 98450 10002',
    role: 'student',
    classLabel: 'Class 10A',
    password: 'StudentPass#2026',
  });

  const student2Member = await createMember({
    name: 'Meera Iyer',
    email: `meera.s2.${suffix}@school.edu`,
    phone: '+91 98450 10003',
    role: 'student',
    classLabel: 'Class 10A',
    password: 'StudentPass#2026',
  });

  const loginAs = async (email: string, password: string, subdomain: string) => {
    const res = await requestJson('/api/auth/login', {
      method: 'POST',
      body: { identifier: email, password, schoolSubdomain: subdomain },
    });
    assert.equal(res.status, 200);
    return String(res.json.token);
  };

  const teacherToken = await loginAs(teacherMember.email, 'TeacherPass#2026', schoolA.tenant.subdomain);
  const student1Token = await loginAs(student1Member.email, 'StudentPass#2026', schoolA.tenant.subdomain);
  const student2Token = await loginAs(student2Member.email, 'StudentPass#2026', schoolA.tenant.subdomain);

  // 1. Monk AI RBAC: Students MUST get 403 for teacher-only modes
  for (const mode of ['question_paper', 'quiz', 'teaching_material']) {
    const blockedRes = await requestJson('/api/monk/ask', {
      method: 'POST',
      token: student1Token,
      body: { mode, prompt: 'Generate a 100 mark exam paper' },
    });
    assert.equal(blockedRes.status, 403, `Expected 403 for student requesting mode=${mode}`);
  }

  // 2. Drive isolation & unsupported file handling in Monk AI
  const s2PersonalUpload = await requestJson('/api/drive/upload', {
    method: 'POST',
    token: student2Token,
    body: {
      scope: 'personal',
      fileName: 'meera-private-notes.txt',
      mimeType: 'text/plain',
      textContent: 'Private personal revision summary for Meera.',
      sharedToClass: '',
    },
  });
  assert.equal(s2PersonalUpload.status, 201);
  const s2FileId = String(s2PersonalUpload.json.fileId);

  const schoolBUpload = await requestJson('/api/drive/upload', {
    method: 'POST',
    token: schoolB.token,
    body: {
      scope: 'school',
      fileName: 'school-b-syllabus.txt',
      mimeType: 'text/plain',
      textContent: 'School B internal notes.',
      sharedToClass: 'Class 10A',
    },
  });
  assert.equal(schoolBUpload.status, 201);
  const schoolBFileId = String(schoolBUpload.json.fileId);

  const crossStudentMonk = await requestJson('/api/monk/ask', {
    method: 'POST',
    token: student1Token,
    body: {
      mode: 'chat',
      prompt: 'Summarize this note',
      driveFileIds: [s2FileId],
    },
  });
  assert.equal(crossStudentMonk.status, 403);

  const crossTenantMonk = await requestJson('/api/monk/ask', {
    method: 'POST',
    token: teacherToken,
    body: {
      mode: 'chat',
      prompt: 'Summarize this syllabus',
      driveFileIds: [schoolBFileId],
    },
  });
  assert.equal(crossTenantMonk.status, 403);

  const docxUpload = await requestJson('/api/drive/upload', {
    method: 'POST',
    token: teacherToken,
    body: {
      scope: 'school',
      fileName: 'worksheet.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      contentBase64: Buffer.from('PK\x03\x04fake-docx').toString('base64'),
      sharedToClass: 'Class 10A',
    },
  });
  assert.equal(docxUpload.status, 201);
  const docxFileId = String(docxUpload.json.fileId);

  const unsupportedDriveMonk = await requestJson('/api/monk/ask', {
    method: 'POST',
    token: teacherToken,
    body: {
      mode: 'chat',
      prompt: 'Use this docx',
      driveFileIds: [docxFileId],
    },
  });
  assert.equal(unsupportedDriveMonk.status, 400);

  // 3. Question Bank Security: /api/teacher/questions -> 403 for students; /api/student/questions excludes active/unpublished exam questions
  const teacherQsForbidden = await requestJson('/api/teacher/questions', { token: student1Token });
  assert.equal(teacherQsForbidden.status, 403);

  const createBankQ = async (prompt: string) => {
    const qRes = await requestJson('/api/teacher/questions', {
      method: 'POST',
      token: teacherToken,
      body: {
        subject: 'Physics',
        chapter: 'Optics',
        difficulty: 'medium',
        type: 'mcq',
        prompt,
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        correctAnswer: 'Option A',
        explanation: 'Explanation text.',
      },
    });
    assert.equal(qRes.status, 201);
    return String(qRes.json.id);
  };

  const standaloneQId = await createBankQ('Standalone practice question on refraction');
  const secretExamQId = await createBankQ('Confidential unpublished exam question on Snell law');

  const createTestRes = await requestJson('/api/exams', {
    method: 'POST',
    token: teacherToken,
    body: {
      title: 'Confidential Term Test',
      subject: 'Physics',
      classLabel: 'Class 10A',
      durationMinutes: 45,
      questionIds: [secretExamQId],
    },
  });
  assert.equal(createTestRes.status, 201);

  const studentQsRes = await requestJson('/api/student/questions', { token: student1Token });
  assert.equal(studentQsRes.status, 200);
  const studentQs = studentQsRes.json.questions as Array<{ id: string }>;
  assert.ok(studentQs.some((q) => q.id === standaloneQId), 'Standalone practice question should be visible');
  assert.equal(
    studentQs.some((q) => q.id === secretExamQId),
    false,
    'Active/unpublished exam question must NOT be exposed in student Question Bank'
  );

  // 4. Student Home Class Performance: ONLY userId, name, streakDays (strictly NO score/points)
  const stuHomeRes = await requestJson('/api/student/home', { token: student1Token });
  assert.equal(stuHomeRes.status, 200);
  const classPerf = stuHomeRes.json.classPerformance as Array<Record<string, unknown>>;
  assert.ok(Array.isArray(classPerf) && classPerf.length >= 2);
  for (const row of classPerf) {
    assert.deepEqual(Object.keys(row).sort(), ['classLabel', 'id', 'name', 'streakDays']);
    assert.equal('score' in row, false);
    assert.equal('points' in row, false);
  }

  // 5. Student Personal Analytics isolation: Student 1 sees ONLY Student 1's own practice/exam data
  const practiceSubmitS2 = await requestJson('/api/student/practice/submit', {
    method: 'POST',
    token: student2Token,
    body: { selectedIndices: [0, 0, 0] },
  });
  assert.equal(practiceSubmitS2.status, 200);

  const s1Analytics = await requestJson('/api/student/analytics', { token: student1Token });
  assert.equal(s1Analytics.status, 200);
  assert.equal(s1Analytics.json.studentName, 'Rohan Verma');
  assert.equal((s1Analytics.json.practiceHistory as unknown[]).length, 0);
  assert.equal((s1Analytics.json.recentExamAttempts as unknown[]).length, 0);

  const s2Analytics = await requestJson('/api/student/analytics', { token: student2Token });
  assert.equal(s2Analytics.status, 200);
  assert.equal(s2Analytics.json.studentName, 'Meera Iyer');
  assert.equal((s2Analytics.json.practiceHistory as unknown[]).length, 1);

  // 6. Timetable CRUD & CSV import validation
  const badCsv = await requestJson('/api/timetable/import', {
    method: 'POST',
    token: student1Token,
    body: {
      csv: 'weekday,period,start_time,end_time,subject,teacher,room\nFunday,1,08:30,09:15,Physics,Dr. Rao,Lab 1',
      replaceExisting: false,
    },
  });
  assert.equal(badCsv.status, 400);
  assert.ok(Array.isArray(badCsv.json.errors) && badCsv.json.errors.length > 0);

  const goodCsv = await requestJson('/api/timetable/import', {
    method: 'POST',
    token: student1Token,
    body: {
      csv: [
        'weekday,period,start_time,end_time,subject,teacher,room,class_label',
        'Monday,1,08:30,09:15,Mathematics,Mr. Verma,Room 201,Class 10A',
        'Tuesday,2,09:20,10:05,Physics,Priya Sharma,Lab 2,Class 10A',
      ].join('\n'),
      replaceExisting: true,
    },
  });
  assert.equal(goodCsv.status, 201);
  assert.equal(goodCsv.json.importedCount, 2);

  const manualSlot = await requestJson('/api/timetable', {
    method: 'POST',
    token: student1Token,
    body: {
      weekday: 'Wednesday',
      periodNumber: 3,
      startTime: '10:20',
      endTime: '11:05',
      subject: 'Chemistry',
      teacherName: 'Ms. Nair',
      room: 'Chem Lab',
      classLabel: 'Class 10A',
    },
  });
  assert.equal(manualSlot.status, 201);
  const createdSlotId = String(manualSlot.json.id);

  // Student 2 cannot edit Student 1's personal slot
  const forbiddenSlotEdit = await requestJson(`/api/timetable/${createdSlotId}`, {
    method: 'PUT',
    token: student2Token,
    body: {
      weekday: 'Wednesday',
      periodNumber: 3,
      startTime: '10:20',
      endTime: '11:05',
      subject: 'Hacked',
    },
  });
  assert.equal(forbiddenSlotEdit.status, 403);

  const editOwnSlot = await requestJson(`/api/timetable/${createdSlotId}`, {
    method: 'PUT',
    token: student1Token,
    body: {
      weekday: 'Wednesday',
      periodNumber: 4,
      startTime: '11:10',
      endTime: '11:55',
      subject: 'Organic Chemistry',
      teacherName: 'Ms. Nair',
      room: 'Chem Lab 2',
    },
  });
  assert.equal(editOwnSlot.status, 200);
  const editedEntries = editOwnSlot.json.entries as Array<{ id: string; subject: string; periodNumber: number }>;
  assert.equal(editedEntries.find((e) => e.id === createdSlotId)?.subject, 'Organic Chemistry');

  const delOwnSlot = await requestJson(`/api/timetable/${createdSlotId}`, {
    method: 'DELETE',
    token: student1Token,
  });
  assert.equal(delOwnSlot.status, 200);

  // 7. Teacher Tutoring RBAC, persistence & tenant isolation
  const studentTutorForbidden = await requestJson('/api/teacher/tutoring', { token: student1Token });
  assert.equal(studentTutorForbidden.status, 403);

  const createTut = await requestJson('/api/teacher/tutoring', {
    method: 'POST',
    token: teacherToken,
    body: {
      studentId: student1Member.id,
      subject: 'Physics',
      topic: 'Ray Optics & Sign Convention',
      scheduledFor: '2026-12-20T15:30',
      notes: 'Focus on mirror formula numericals.',
      generateAiStudyPlan: false,
    },
  });
  assert.equal(createTut.status, 201);
  const tutId = String(createTut.json.id);

  const patchTut = await requestJson(`/api/teacher/tutoring/${tutId}`, {
    method: 'PATCH',
    token: teacherToken,
    body: { status: 'completed', notes: 'Completed ray diagram drills.' },
  });
  assert.equal(patchTut.status, 200);
  const tutList = patchTut.json.sessions as Array<{ id: string; status: string }>;
  assert.equal(tutList.find((s) => s.id === tutId)?.status, 'completed');

  const crossTenantTutPatch = await requestJson(`/api/teacher/tutoring/${tutId}`, {
    method: 'PATCH',
    token: schoolB.token,
    body: { status: 'cancelled' },
  });
  assert.equal(crossTenantTutPatch.status, 404);

  // 8. Classroom Sections & Teacher Dashboard
  const studentSectionForbidden = await requestJson('/api/classrooms/sections', {
    method: 'POST',
    token: student1Token,
    body: { gradeLabel: 'Grade 12', sectionLabel: 'Z' },
  });
  assert.equal(studentSectionForbidden.status, 403);

  const addSectionRes = await requestJson('/api/classrooms/sections', {
    method: 'POST',
    token: teacherToken,
    body: { gradeLabel: 'Class 12', sectionLabel: 'C', subjectFocus: 'Physics & Calculus' },
  });
  assert.equal(addSectionRes.status, 201);
  assert.equal(addSectionRes.json.classLabel, 'Class 12C');

  const teacherDash = await requestJson('/api/teacher/dashboard', { token: teacherToken });
  assert.equal(teacherDash.status, 200);
  assert.equal(teacherDash.json.teacherName, 'Priya Sharma');
  const assignedClasses = teacherDash.json.assignedClasses as string[];
  assert.ok(assignedClasses.includes('Class 10A'));

  const classroomsRes = await requestJson('/api/classrooms', { token: teacherToken });
  assert.equal(classroomsRes.status, 200);
  const classroomSectionsList = classroomsRes.json.sections as Array<{ displayName: string }>;
  assert.ok(classroomSectionsList.some((s) => s.displayName === 'Grade 12 — Section C'));
});
