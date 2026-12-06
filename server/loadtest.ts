import crypto from 'node:crypto';
import type { Server } from 'node:http';
import { eq, inArray, like } from 'drizzle-orm';

process.env.DISABLE_AUTO_LISTEN = '1';
process.env.SUPPRESS_REQUEST_LOGS = '1';

import { app } from '../server.ts';
import { db, pool } from '../src/db/index.ts';
import {
  classroomPosts,
  codingProblems,
  courses,
  driveFolders,
  examAttempts,
  examDrafts,
  lessons,
  questions,
  tenants,
  tests,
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

const STUDENT_COUNT = 500;
const RUN_TAG = `lt_${crypto.randomUUID().slice(0, 6)}`;
const LT_TENANT_ID = `tenant_${RUN_TAG}`;
const ltSuffix = LT_TENANT_ID.replace(/[^a-z0-9]/gi, '').slice(-8);
const LT_TEST_ID = `test_diag_${ltSuffix}`;
const LT_QUESTION_ID = `q_che_${ltSuffix}`;

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

async function main() {
  await ensureSeeded();

  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = addr && typeof addr !== 'string' ? `http://127.0.0.1:${addr.port}` : 'http://127.0.0.1:8080';

  const now = new Date().toISOString();
  await db.insert(tenants).values({
    id: LT_TENANT_ID,
    name: `Load Test Academy ${RUN_TAG}`,
    shortName: 'Load Academy',
    subdomain: `load-${RUN_TAG}.classory.app`,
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
    branchName: 'Main',
    isDemo: false,
    privacyPolicyText: DEFAULT_PRIVACY_POLICY,
    termsOfServiceText: DEFAULT_TERMS_TEXT,
    policyVersion: '2026.1',
    createdAt: now,
  });

  await seedStarterWorkspaceForSchool({
    tenantId: LT_TENANT_ID,
    schoolName: `Load Test Academy ${RUN_TAG}`,
    adminName: 'Load Admin',
  });

  const passwordHash = hashPassword('LoadTestPass#2026');
  const studentRows: Array<typeof users.$inferInsert> = [];
  const tokens: Array<{ userId: string; token: string }> = [];

  for (let i = 0; i < STUDENT_COUNT; i++) {
    const userId = `u_${RUN_TAG}_${i}`;
    const email = `${RUN_TAG}.${i}@loadtest.edu`;
    studentRows.push({
      id: userId,
      tenantId: LT_TENANT_ID,
      name: `Load Student ${i}`,
      email,
      phone: '',
      passwordHash,
      role: 'student',
      classLabel: 'Class 11',
      streakDays: 1,
      linkedStudentId: null,
      emailVerified: true,
      sessionVersion: 1,
      createdAt: now,
    });
    tokens.push({
      userId,
      token: signSessionToken(
        {
          id: userId,
          tenantId: LT_TENANT_ID,
          name: `Load Student ${i}`,
          email,
          phone: '',
          role: 'student',
          classLabel: 'Class 11',
          streakDays: 1,
          emailVerified: true,
        },
        1
      ),
    });
  }

  let errorCount = 0;
  try {
    await db.insert(users).values(studentRows);

    const startLatencies: number[] = [];
    const draftLatencies: number[] = [];
    const submitLatencies: number[] = [];

    const totalStart = performance.now();

    // 500 concurrent students starting exam, autosaving a draft, and submitting exam
    await Promise.all(
      tokens.map(async ({ userId, token }, idx) => {
        const headers = {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        };

        const t0 = performance.now();
        const startRes = await fetch(`${baseUrl}/api/exams`, { headers });
        startLatencies.push(performance.now() - t0);
        if (!startRes.ok) {
          errorCount++;
          return;
        }

        const t1 = performance.now();
        const draftRes = await fetch(`${baseUrl}/api/exams/${LT_TEST_ID}/draft`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            answers: { [LT_QUESTION_ID]: 'Thermal decomposition reaction' },
            tabSwitches: 0,
          }),
        });
        draftLatencies.push(performance.now() - t1);
        if (!draftRes.ok) {
          errorCount++;
          return;
        }

        const t2 = performance.now();
        const subRes = await fetch(`${baseUrl}/api/exams/${LT_TEST_ID}/submit`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            answers: { [LT_QUESTION_ID]: 'Thermal decomposition reaction' },
            tabSwitches: 0,
            idempotencyKey: `idem_${RUN_TAG}_${userId}_${idx}`,
          }),
        });
        submitLatencies.push(performance.now() - t2);
        if (!subRes.ok) {
          errorCount++;
        }
      })
    );

    const totalMs = Number((performance.now() - totalStart).toFixed(2));
    const sortNums = (arr: number[]) => [...arr].sort((a, b) => a - b);
    const sSorted = sortNums(startLatencies);
    const dSorted = sortNums(draftLatencies);
    const subSorted = sortNums(submitLatencies);
    const allSorted = sortNums([...startLatencies, ...draftLatencies, ...submitLatencies]);

    const summary = {
      concurrentStudents: STUDENT_COUNT,
      totalRequests: STUDENT_COUNT * 3,
      errors: errorCount,
      errorRatePercent: Number(((errorCount / (STUDENT_COUNT * 3)) * 100).toFixed(4)),
      wallTimeMs: totalMs,
      overallMs: {
        min: percentile(allSorted, 1),
        p50: percentile(allSorted, 50),
        p95: percentile(allSorted, 95),
        p99: percentile(allSorted, 99),
      },
      startExamMs: {
        p50: percentile(sSorted, 50),
        p95: percentile(sSorted, 95),
      },
      autosaveDraftMs: {
        p50: percentile(dSorted, 50),
        p95: percentile(dSorted, 95),
      },
      submitExamMs: {
        p50: percentile(subSorted, 50),
        p95: percentile(subSorted, 95),
      },
    };
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    const ids = tokens.map((t) => t.userId);
    await Promise.all([
      db.delete(examAttempts).where(inArray(examAttempts.userId, ids)),
      db.delete(examDrafts).where(inArray(examDrafts.userId, ids)),
      db.delete(driveFolders).where(eq(driveFolders.tenantId, LT_TENANT_ID)),
      db.delete(codingProblems).where(eq(codingProblems.tenantId, LT_TENANT_ID)),
      db.delete(classroomPosts).where(eq(classroomPosts.tenantId, LT_TENANT_ID)),
      db.delete(courses).where(eq(courses.tenantId, LT_TENANT_ID)),
      db.delete(tests).where(eq(tests.tenantId, LT_TENANT_ID)),
      db.delete(questions).where(eq(questions.tenantId, LT_TENANT_ID)),
      db.delete(lessons).where(eq(lessons.tenantId, LT_TENANT_ID)),
      db.delete(users).where(like(users.id, `u_${RUN_TAG}_%`)),
    ]);
    await db.delete(tenants).where(eq(tenants.id, LT_TENANT_ID));
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  }

  if (errorCount > 0) {
    process.exit(1);
  }
}

void main();
