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
  codingProblems,
  courseProgress,
  courses,
  demoLeads,
  driveFolders,
  learningPaths,
  lessons,
  plannerItems,
  questions,
  skillTopics,
  tenants,
  tests,
  users,
} from '../src/db/schema.ts';
import { ensureSeeded } from './migrate_seed.ts';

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
  const slug = `${slugPrefix}-${suffix}`;
  const email = `admin.${slugPrefix}.${suffix}@school.edu`;
  const password = `AdminPass#${suffix}`;
  const res = await requestJson('/api/schools/register', {
    method: 'POST',
    body: {
      schoolName: `${slugPrefix.toUpperCase()} Academy ${suffix}`,
      shortName: slugPrefix.toUpperCase(),
      subdomain: slug,
      board: 'CBSE',
      cityAddress: 'Bengaluru, Karnataka',
      officialEmail: email,
      officialPhone: '+91 80 2200 1122',
      plan: 'enterprise_premium',
      primaryColor: '#1A6560',
      aiEnabled: true,
      allowSelfSignup: true,
      codeLoopEnabled: true,
      adminName,
      adminRole: 'principal',
      adminEmail: email,
      adminPhone: '+91 98450 11223',
      adminPassword: password,
    },
  });
  assert.equal(res.status, 201);
  const tenant = res.json.tenant as { id: string; subdomain: string };
  createdTenantIds.push(tenant.id);
  return {
    tenant,
    token: String(res.json.token),
    user: res.json.user as { id: string; email: string; name: string },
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
        db.delete(plannerItems).where(eq(plannerItems.tenantId, tid)),
        db.delete(skillTopics).where(eq(skillTopics.tenantId, tid)),
        db.delete(learningPaths).where(eq(learningPaths.tenantId, tid)),
        db.delete(courseProgress).where(eq(courseProgress.tenantId, tid)),
        db.delete(classroomPosts).where(eq(classroomPosts.tenantId, tid)),
        db.delete(codingProblems).where(eq(codingProblems.tenantId, tid)),
        db.delete(driveFolders).where(eq(driveFolders.tenantId, tid)),
        db.delete(demoLeads).where(eq(demoLeads.tenantId, tid)),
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

test('Phase 2 parity: Planners, Skill Test, Learning Paths, Course Analytics, Profile Security, Enquiries Isolation & Notifications', async () => {
  const schoolA = await registerSchool('alpha', 'Dr. Asha Rao');
  const schoolB = await registerSchool('beta', 'Mr. Vikram Nair');

  // Create a student under School A for RBAC checks
  const stuRes = await requestJson('/api/admin/members', {
    method: 'POST',
    token: schoolA.token,
    body: {
      name: 'Neha K',
      email: `neha.${suffix}@school.edu`,
      phone: '+91 98450 99887',
      role: 'student',
      classLabel: 'Class 11A',
      password: 'StudentPass#2026',
    },
  });
  assert.equal(stuRes.status, 201);
  const studentLogin = await requestJson('/api/auth/login', {
    method: 'POST',
    body: {
      identifier: `neha.${suffix}@school.edu`,
      password: 'StudentPass#2026',
      schoolSubdomain: schoolA.tenant.subdomain,
    },
  });
  assert.equal(studentLogin.status, 200);
  const studentToken = String(studentLogin.json.token);

  // 1. Principal Overview includes instituteCounts, checklist, recentAuditLogs
  const overview = await requestJson('/api/principal/overview?range=week', { token: schoolA.token });
  assert.equal(overview.status, 200);
  assert.ok(overview.json.instituteCounts);
  assert.ok(overview.json.checklist);
  assert.ok(Array.isArray(overview.json.recentAuditLogs));

  // 2. Planners CRUD + seeded assignments/exams
  const today = new Date().toISOString().slice(0, 10);
  const createEvent = await requestJson('/api/planners', {
    method: 'POST',
    token: schoolA.token,
    body: {
      kind: 'event',
      title: 'Science Exhibition Prep',
      description: 'Lab safety briefing',
      scheduledDate: today,
      startTime: '14:00',
      endTime: '15:00',
      sharedWithSchool: true,
    },
  });
  assert.equal(createEvent.status, 201);
  const eventId = (createEvent.json.item as { id: string }).id;

  const createTask = await requestJson('/api/planners', {
    method: 'POST',
    token: schoolA.token,
    body: {
      kind: 'task',
      title: 'Review Physics Worksheet',
      scheduledDate: today,
      startTime: '16:00',
      endTime: '16:30',
      sharedWithSchool: false,
    },
  });
  assert.equal(createTask.status, 201);
  const taskId = (createTask.json.item as { id: string }).id;

  const patchTask = await requestJson(`/api/planners/${taskId}`, {
    method: 'PATCH',
    token: schoolA.token,
    body: { completed: true },
  });
  assert.equal(patchTask.status, 200);
  assert.equal((patchTask.json.item as { completed: boolean }).completed, true);

  const listPlanners = await requestJson('/api/planners', { token: schoolA.token });
  assert.equal(listPlanners.status, 200);
  const plannerList = listPlanners.json.items as Array<{ id: string; kind: string }>;
  assert.ok(plannerList.some((i) => i.id === eventId));
  assert.ok(plannerList.some((i) => i.id === taskId));

  const delPlanner = await requestJson(`/api/planners/${eventId}`, {
    method: 'DELETE',
    token: schoolA.token,
  });
  assert.equal(delPlanner.status, 200);

  // 3. Skill Test Topics CRUD + Student RBAC
  const studentSkillPost = await requestJson('/api/skill-topics', {
    method: 'POST',
    token: studentToken,
    body: { title: 'Blocked Topic', subject: 'Maths', classLabel: 'Class 11', lessonsCount: 5 },
  });
  assert.equal(studentSkillPost.status, 403);

  const createTopic = await requestJson('/api/skill-topics', {
    method: 'POST',
    token: schoolA.token,
    body: {
      title: 'Electromagnetism Rapid Drills',
      subject: 'Physics',
      classLabel: 'Class 11',
      lessonsCount: 6,
      active: true,
      dailyChallengeDate: today,
    },
  });
  assert.equal(createTopic.status, 201);
  const topicId = String(createTopic.json.id);

  const patchTopic = await requestJson(`/api/skill-topics/${topicId}`, {
    method: 'PATCH',
    token: schoolA.token,
    body: { lessonsCount: 8, active: false },
  });
  assert.equal(patchTopic.status, 200);

  const listTopics = await requestJson('/api/skill-topics', { token: studentToken });
  assert.equal(listTopics.status, 200);
  assert.ok((listTopics.json.topics as Array<{ id: string }>).some((t) => t.id === topicId));

  const delTopic = await requestJson(`/api/skill-topics/${topicId}`, {
    method: 'DELETE',
    token: schoolA.token,
  });
  assert.equal(delTopic.status, 200);

  // 4. Courses (extraChapters + visibility) + Course Analytics
  const courseRes = await requestJson('/api/courses', {
    method: 'POST',
    token: schoolA.token,
    body: {
      title: 'Thermodynamics Mastery',
      subject: 'Physics',
      classLabel: 'Class 11',
      category: 'curriculum',
      visibility: 'public',
      language: 'English',
      instructorName: 'Dr. Asha Rao',
      published: true,
      chapterTitle: 'First Law of Thermodynamics',
      chapterKind: 'video',
      chapterContent: 'Internal energy, heat, and work relationships.',
      extraChapters: [
        {
          title: 'Second Law & Entropy',
          kind: 'notes',
          content: 'Carnot efficiency and spontaneous direction.',
        },
      ],
    },
  });
  assert.equal(courseRes.status, 201);
  const createdCourseId = String(courseRes.json.id);

  const analyticsRes = await requestJson('/api/courses/analytics', { token: schoolA.token });
  assert.equal(analyticsRes.status, 200);
  assert.ok((analyticsRes.json.totals as { totalCourses: number }).totalCourses >= 1);
  assert.equal((analyticsRes.json.monthlyTrend as unknown[]).length, 12);

  // 5. Learning Paths CRUD + Student RBAC
  const studentLpRes = await requestJson('/api/learning-paths', {
    method: 'POST',
    token: studentToken,
    body: {
      title: 'Unauthorized Track',
      description: 'Should fail',
      credentialTitle: 'None',
      courseIds: [createdCourseId],
    },
  });
  assert.equal(studentLpRes.status, 403);

  const lpRes = await requestJson('/api/learning-paths', {
    method: 'POST',
    token: schoolA.token,
    body: {
      title: 'Senior Physics Track',
      description: 'Core thermodynamics and mechanics track.',
      credentialTitle: 'Physics Honours Certificate',
      courseIds: [createdCourseId],
      skills: ['Thermodynamics', 'Energy Conservation'],
      studyDurationDays: 45,
      pageDesign: 'elevated',
      colorPreset: 'emerald',
      published: true,
    },
  });
  assert.equal(lpRes.status, 201);
  const lpId = String(lpRes.json.id);

  const lpUpdate = await requestJson(`/api/learning-paths/${lpId}`, {
    method: 'PUT',
    token: schoolA.token,
    body: { studyDurationDays: 60, colorPreset: 'blue' },
  });
  assert.equal(lpUpdate.status, 200);

  const lpGet = await requestJson('/api/learning-paths', { token: schoolA.token });
  assert.equal(lpGet.status, 200);
  const createdLp = (lpGet.json.learningPaths as Array<{ id: string; studyDurationDays: number; colorPreset: string }>).find(
    (p) => p.id === lpId
  );
  assert.ok(createdLp);
  assert.equal(createdLp.studyDurationDays, 60);
  assert.equal(createdLp.colorPreset, 'blue');

  const lpDel = await requestJson(`/api/learning-paths/${lpId}`, {
    method: 'DELETE',
    token: schoolA.token,
  });
  assert.equal(lpDel.status, 200);

  // 6. Profile Settings & Change Password
  const profGet = await requestJson('/api/profile/settings', { token: schoolA.token });
  assert.equal(profGet.status, 200);
  assert.ok(typeof profGet.json.securityScore === 'number');

  const profPut = await requestJson('/api/profile/settings', {
    method: 'PUT',
    token: schoolA.token,
    body: {
      bio: 'Principal and Senior Physics Educator',
      designation: 'Principal',
      department: 'Science',
      location: 'Bengaluru',
      subjectsTaught: ['Physics', 'Astronomy'],
      preferences: {
        emailNotifications: true,
        pushNotifications: true,
        language: 'English',
        showInDirectory: true,
        shareProgressWithTeachers: true,
        allowParentDigest: true,
      },
    },
  });
  assert.equal(profPut.status, 200);
  assert.equal(profPut.json.designation, 'Principal');

  const badPass = await requestJson('/api/profile/change-password', {
    method: 'POST',
    token: schoolA.token,
    body: { currentPassword: 'WrongPassword123', newPassword: 'NewStrongPassword#2026' },
  });
  assert.equal(badPass.status, 400);

  const goodPass = await requestJson('/api/profile/change-password', {
    method: 'POST',
    token: schoolA.token,
    body: { currentPassword: schoolA.password, newPassword: 'NewStrongPassword#2026' },
  });
  assert.equal(goodPass.status, 200);
  const rotatedToken = String(goodPass.json.token);
  assert.ok(rotatedToken.length > 20);

  // Old token should be rejected after sessionVersion rotation!
  const staleProfile = await requestJson('/api/profile/settings', { token: schoolA.token });
  assert.equal(staleProfile.status, 401);

  // 7. Enquiries Tenant Isolation
  const leadRes = await requestJson('/api/leads', {
    method: 'POST',
    body: {
      schoolName: 'Alpha Parents Group',
      schoolSubdomain: schoolA.tenant.subdomain,
      contactName: 'Ramesh Iyer',
      phone: '+91 99000 12345',
      email: `ramesh.${suffix}@example.com`,
      planInterest: 'enterprise_premium',
      notes: 'Grade 11 admission query',
    },
  });
  assert.equal(leadRes.status, 201);
  const enquiryId = String(leadRes.json.id);

  const enqA = await requestJson('/api/admin/enquiries', { token: rotatedToken });
  assert.equal(enqA.status, 200);
  assert.ok((enqA.json.enquiries as Array<{ id: string }>).some((e) => e.id === enquiryId));

  const patchEnqA = await requestJson(`/api/admin/enquiries/${enquiryId}`, {
    method: 'PATCH',
    token: rotatedToken,
    body: { status: 'contacted' },
  });
  assert.equal(patchEnqA.status, 200);
  assert.equal((patchEnqA.json.enquiry as { status: string }).status, 'contacted');

  // School B MUST NOT see or update School A's enquiry
  const enqB = await requestJson('/api/admin/enquiries', { token: schoolB.token });
  assert.equal(enqB.status, 200);
  assert.equal((enqB.json.enquiries as Array<{ id: string }>).some((e) => e.id === enquiryId), false);

  const crossPatch = await requestJson(`/api/admin/enquiries/${enquiryId}`, {
    method: 'PATCH',
    token: schoolB.token,
    body: { status: 'resolved' },
  });
  assert.equal(crossPatch.status, 404);

  // 8. Notifications Feed & Read Persistence
  const notifGet = await requestJson('/api/notifications', { token: rotatedToken });
  assert.equal(notifGet.status, 200);
  const notifications = notifGet.json.notifications as Array<{ id: string; read: boolean }>;
  assert.ok(notifications.length >= 1);

  const firstId = notifications[0].id;
  const markRead = await requestJson('/api/notifications/read', {
    method: 'POST',
    token: rotatedToken,
    body: { notificationIds: [firstId] },
  });
  assert.equal(markRead.status, 200);

  const notifAfter = await requestJson('/api/notifications', { token: rotatedToken });
  const updatedFirst = (notifAfter.json.notifications as Array<{ id: string; read: boolean }>).find(
    (n) => n.id === firstId
  );
  assert.equal(updatedFirst?.read, true);
});
