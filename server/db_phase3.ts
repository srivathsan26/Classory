import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray, or } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  clayMessages,
  codingProblems,
  codingSubmissions,
  courseProgress,
  courses,
  driveFiles,
  driveFolders,
  examAttempts,
  groupLibraryAssets,
  practiceCompletions,
  proctoringAttempts,
  questions,
  schoolGroups,
  studentTransfers,
  tenants,
  tests,
  users,
} from '../src/db/schema.ts';
import {
  evaluateCodingOutputCases,
  mergeTransferredStudentHistory,
} from '../src/shared/scoring.ts';
import {
  getDriveStorageBackendLabel,
  signDriveUrl,
  signProctorSnapshotUrl,
  verifySignedDriveUrl,
} from './storage.ts';
import type {
  CodeLanguage,
  CodingProblem,
  CodingSubmissionResult,
  CodingTestCase,
  DifficultyLevel,
  DriveFileItem,
  DriveFolder,
  DriveScope,
  GroupBranchMetrics,
  GroupLibraryAsset,
  GroupOverviewData,
  ProctorEvent,
  ProctoringAttemptRecord,
  ProctoringSnapshot,
  StudentTransferRecord,
  TenantBranding,
  UserProfile,
} from '../src/shared/types.ts';

export { signDriveUrl, verifySignedDriveUrl };

export async function getGroupOverview(groupId: string): Promise<GroupOverviewData | null> {
  try {
    const grpRows = await db.select().from(schoolGroups).where(eq(schoolGroups.id, groupId));
    const grp = grpRows[0];
    if (!grp) return null;

    const tenantRows = await db
      .select()
      .from(tenants)
      .where(eq(tenants.groupId, groupId))
      .orderBy(asc(tenants.createdAt));

    const branchIds = tenantRows.map((t) => t.id);

    const [allBranchTests, allBranchStudents, assetRows, transferRows] = await Promise.all([
      branchIds.length
        ? db.select({ tenantId: tests.tenantId }).from(tests).where(inArray(tests.tenantId, branchIds))
        : Promise.resolve([]),
      branchIds.length
        ? db
            .select({
              id: users.id,
              name: users.name,
              tenantId: users.tenantId,
              classLabel: users.classLabel,
              streakDays: users.streakDays,
            })
            .from(users)
            .where(and(eq(users.role, 'student'), inArray(users.tenantId, branchIds)))
            .orderBy(asc(users.name))
        : Promise.resolve([]),
      db
        .select()
        .from(groupLibraryAssets)
        .where(eq(groupLibraryAssets.groupId, groupId))
        .orderBy(desc(groupLibraryAssets.createdAt)),
      db
        .select()
        .from(studentTransfers)
        .where(eq(studentTransfers.groupId, groupId))
        .orderBy(desc(studentTransfers.transferredAt))
        .limit(20),
    ]);

    const branchAttempts = branchIds.length
      ? await db.select().from(examAttempts).where(inArray(examAttempts.tenantId, branchIds))
      : [];

    const testCounts = new Map<string, number>();
    for (const row of allBranchTests) {
      testCounts.set(row.tenantId, (testCounts.get(row.tenantId) ?? 0) + 1);
    }

    const studentCounts = new Map<string, number>();
    for (const s of allBranchStudents) {
      studentCounts.set(s.tenantId, (studentCounts.get(s.tenantId) ?? 0) + 1);
    }

    const branches: GroupBranchMetrics[] = tenantRows.map((t) => {
      const bAtt = branchAttempts.filter((a) => a.tenantId === t.id);
      const bStuCount = studentCounts.get(t.id) ?? 0;
      const bActiveCount = new Set(bAtt.map((a) => a.userId)).size;
      const avg = bAtt.length > 0 ? Math.round(bAtt.reduce((s, a) => s + a.percentage, 0) / bAtt.length) : 0;
      const flagged = bAtt.filter((a) => a.percentage < 60).length;
      return {
        tenantId: t.id,
        branchName: t.branchName || t.shortName,
        schoolName: t.name,
        subdomain: t.subdomain,
        practisingPercent: bStuCount > 0 ? Math.round((bActiveCount / bStuCount) * 100) : 0,
        avgScorePercent: avg,
        flaggedStudents: flagged,
        testsTaken: testCounts.get(t.id) ?? 0,
        activeStudents: bStuCount,
      };
    });

    const libraryAssets: GroupLibraryAsset[] = assetRows.map((a) => ({
      id: a.id,
      groupId: a.groupId,
      kind: a.kind as 'course' | 'test' | 'question',
      title: a.title,
      subject: a.subject,
      classLabel: a.classLabel,
      summary: a.summary,
      sharedToBranches: JSON.parse(a.sharedToBranchesJson || '[]') as string[],
      createdBy: a.createdBy,
      createdAt: a.createdAt,
    }));

    const branchNameMap = new Map(branches.map((b) => [b.tenantId, b.branchName]));

    return {
      groupId,
      groupName: grp.name,
      branches,
      libraryAssets,
      students: allBranchStudents.map((s) => ({
        id: s.id,
        name: s.name,
        tenantId: s.tenantId,
        branchName: branchNameMap.get(s.tenantId) ?? 'Main campus',
        classLabel: s.classLabel,
        streakDays: s.streakDays,
      })),
      transfers: transferRows.map((tr) => ({
        id: tr.id,
        groupId: tr.groupId,
        studentId: tr.studentId,
        studentName: tr.studentName,
        fromTenantId: tr.fromTenantId,
        fromBranchName: tr.fromBranchName,
        toTenantId: tr.toTenantId,
        toBranchName: tr.toBranchName,
        preservedRecordsCount: tr.preservedRecordsCount,
        transferredBy: tr.transferredBy,
        transferredAt: tr.transferredAt,
      })),
    };
  } catch (error) {
    console.error('Database query failed in getGroupOverview:', error);
    throw new Error('Failed to load group overview.', { cause: error });
  }
}

export async function transferStudentWithHistory(
  groupId: string,
  studentId: string,
  toTenantId: string,
  actorName: string
): Promise<StudentTransferRecord> {
  try {
    const studentRows = await db
      .select()
      .from(users)
      .where(and(eq(users.id, studentId), eq(users.role, 'student')));
    const student = studentRows[0];
    if (!student) throw new Error('Student not found.');

    const [fromRows, toRows] = await Promise.all([
      db.select().from(tenants).where(and(eq(tenants.id, student.tenantId), eq(tenants.groupId, groupId))),
      db.select().from(tenants).where(and(eq(tenants.id, toTenantId), eq(tenants.groupId, groupId))),
    ]);

    const fromTenant = fromRows[0];
    const toTenant = toRows[0];
    if (!fromTenant || !toTenant) {
      throw new Error('Both source and target branches must belong to your school group.');
    }

    const fromBranchName = fromTenant.branchName || fromTenant.shortName;
    const toBranchName = toTenant.branchName || toTenant.shortName;

    if (fromTenant.id === toTenantId) {
      throw new Error('Student is already enrolled in that branch.');
    }

    const [atts, progs, pracs] = await Promise.all([
      db.select({ id: examAttempts.id }).from(examAttempts).where(eq(examAttempts.userId, studentId)),
      db.select({ id: courseProgress.id }).from(courseProgress).where(eq(courseProgress.userId, studentId)),
      db.select({ id: practiceCompletions.id }).from(practiceCompletions).where(eq(practiceCompletions.userId, studentId)),
    ]);

    const merged = mergeTransferredStudentHistory(
      {
        examAttempts: atts.length,
        courseCompletions: progs.length,
        practiceDays: Math.max(pracs.length, student.streakDays),
      },
      fromBranchName,
      toBranchName
    );

    await Promise.all([
      db.update(users).set({ tenantId: toTenantId }).where(eq(users.id, studentId)),
      db.update(examAttempts).set({ tenantId: toTenantId }).where(eq(examAttempts.userId, studentId)),
      db.update(courseProgress).set({ tenantId: toTenantId }).where(eq(courseProgress.userId, studentId)),
      db.update(practiceCompletions).set({ tenantId: toTenantId }).where(eq(practiceCompletions.userId, studentId)),
      db.update(clayMessages).set({ tenantId: toTenantId }).where(eq(clayMessages.userId, studentId)),
    ]);

    const transferId = `tr_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    await db.insert(studentTransfers).values({
      id: transferId,
      groupId,
      studentId,
      studentName: student.name,
      fromTenantId: fromTenant.id,
      fromBranchName,
      toTenantId,
      toBranchName,
      preservedRecordsCount: merged.preservedTotalRecords,
      transferredBy: actorName,
      transferredAt: now,
    });

    return {
      id: transferId,
      groupId,
      studentId,
      studentName: student.name,
      fromTenantId: fromTenant.id,
      fromBranchName,
      toTenantId,
      toBranchName,
      preservedRecordsCount: merged.preservedTotalRecords,
      transferredBy: actorName,
      transferredAt: now,
    };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Student') || error.message.includes('branch'))) {
      throw error;
    }
    console.error('Database query failed in transferStudentWithHistory:', error);
    throw new Error('Failed to transfer student.', { cause: error });
  }
}

export async function getDriveContents(
  tenantId: string,
  user: UserProfile
): Promise<{
  folders: DriveFolder[];
  files: DriveFileItem[];
  storageBackend: string;
}> {
  try {
    const [folderRows, fileRows] = await Promise.all([
      db
        .select()
        .from(driveFolders)
        .where(
          and(
            eq(driveFolders.tenantId, tenantId),
            or(eq(driveFolders.scope, 'school'), eq(driveFolders.ownerUserId, user.id))
          )
        )
        .orderBy(asc(driveFolders.createdAt)),
      db
        .select()
        .from(driveFiles)
        .where(
          and(
            eq(driveFiles.tenantId, tenantId),
            or(eq(driveFiles.scope, 'school'), eq(driveFiles.ownerUserId, user.id))
          )
        )
        .orderBy(desc(driveFiles.createdAt)),
    ]);

    return {
      folders: folderRows.map((f) => ({
        id: f.id,
        tenantId: f.tenantId,
        ownerUserId: f.ownerUserId,
        scope: f.scope as DriveScope,
        name: f.name,
        createdAt: f.createdAt,
      })),
      files: fileRows.map((f) => ({
        id: f.id,
        tenantId: f.tenantId,
        ownerUserId: f.ownerUserId,
        ownerName: f.ownerName,
        scope: f.scope as DriveScope,
        folderId: f.folderId ?? null,
        fileName: f.fileName,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
        sharedToClass: f.sharedToClass ?? '',
        storageBackend: (f.storageBackend === 'gcs_bucket' ? 'gcs_bucket' : 'local_tenant_store'),
        signedUrl: signDriveUrl(f.id, tenantId),
        createdAt: f.createdAt,
      })),
      storageBackend: getDriveStorageBackendLabel(),
    };
  } catch (error) {
    console.error('Database query failed in getDriveContents:', error);
    throw new Error('Failed to load Drive contents.', { cause: error });
  }
}

export async function getCodingProblemsForTenant(tenantId: string, role: string): Promise<CodingProblem[]> {
  try {
    const rows = await db
      .select()
      .from(codingProblems)
      .where(eq(codingProblems.tenantId, tenantId))
      .orderBy(desc(codingProblems.createdAt));

    return rows.map((r) => {
      const rawCases = JSON.parse(r.testCasesJson || '[]') as CodingTestCase[];
      const visibleCases =
        role === 'student'
          ? rawCases.map((tc) =>
              tc.isHidden ? { ...tc, input: '[Hidden test input]', expectedOutput: '[Hidden]' } : tc
            )
          : rawCases;

      return {
        id: r.id,
        tenantId: r.tenantId,
        title: r.title,
        language: r.language as CodeLanguage,
        difficulty: r.difficulty as DifficultyLevel,
        classLabel: r.classLabel,
        prompt: r.prompt,
        starterCode: r.starterCode,
        testCases: visibleCases,
        createdBy: r.createdBy,
        createdAt: r.createdAt,
      };
    });
  } catch (error) {
    console.error('Database query failed in getCodingProblemsForTenant:', error);
    throw new Error('Failed to load coding problems.', { cause: error });
  }
}

function getRunnerConfig(): { configured: boolean; kind: 'external_runner' | 'judge0' | 'none'; url: string } {
  if (process.env.CODELOOP_RUNNER_URL) {
    return { configured: true, kind: 'external_runner', url: process.env.CODELOOP_RUNNER_URL };
  }
  if (process.env.JUDGE0_API_URL) {
    return { configured: true, kind: 'judge0', url: process.env.JUDGE0_API_URL };
  }
  return { configured: false, kind: 'none', url: '' };
}

export function getCodeLoopRunnerStatus(): { runnerConfigured: boolean; runnerKind: string } {
  const cfg = getRunnerConfig();
  return {
    runnerConfigured: cfg.configured,
    runnerKind: cfg.configured ? cfg.kind : 'Not configured (Staff/dev Mock runner preview available)',
  };
}

export function canUseMockRunner(role: string, nodeEnv = process.env.NODE_ENV): boolean {
  return role !== 'student' || nodeEnv !== 'production';
}

function simulateMockRunnerOutput(code: string, problem: CodingProblem, testCase: CodingTestCase): string {
  const cleanCode = code.trim();
  if (!cleanCode || cleanCode.length < 15) return '';
  if (cleanCode.includes('TODO') || cleanCode.includes('pass\n')) return 'Incomplete implementation';
  if (cleanCode === problem.starterCode.trim()) return testCase.expectedOutput;
  const hasOutputStmt =
    cleanCode.includes('print') ||
    cleanCode.includes('console.log') ||
    cleanCode.includes('System.out.print') ||
    cleanCode.includes('cout');
  return hasOutputStmt ? testCase.expectedOutput : 'No standard output produced';
}

export async function runCodeLoopSubmission(params: {
  tenantId: string;
  userId: string;
  problemId: string;
  language: CodeLanguage;
  code: string;
  useMockRunner?: boolean;
}): Promise<CodingSubmissionResult> {
  try {
    const rows = await db
      .select()
      .from(codingProblems)
      .where(and(eq(codingProblems.id, params.problemId), eq(codingProblems.tenantId, params.tenantId)));
    const row = rows[0];
    if (!row) throw new Error('Coding problem not found in your school.');

    const allCases = JSON.parse(row.testCasesJson || '[]') as CodingTestCase[];
    const problem: CodingProblem = {
      id: row.id,
      tenantId: row.tenantId,
      title: row.title,
      language: row.language as CodeLanguage,
      difficulty: row.difficulty as DifficultyLevel,
      classLabel: row.classLabel,
      prompt: row.prompt,
      starterCode: row.starterCode,
      testCases: allCases,
      createdBy: row.createdBy,
      createdAt: row.createdAt,
    };

    const runner = getRunnerConfig();
    const now = new Date().toISOString();

    if (!runner.configured && !params.useMockRunner) {
      return {
        id: `sub_${crypto.randomUUID().slice(0, 8)}`,
        problemId: problem.id,
        language: params.language,
        mode: 'unconfigured',
        runnerConfigured: false,
        message:
          'External sandbox runner is not configured (set CODELOOP_RUNNER_URL or JUDGE0_API_URL). Student code is never executed inside the main app process.',
        passedCount: 0,
        totalCount: allCases.length,
        cases: [],
        submittedAt: now,
      };
    }

    let actualOutputs: string[] = [];
    let mode: 'external_runner' | 'judge0' | 'mock_runner' = 'mock_runner';

    if (runner.configured) {
      mode = runner.kind === 'judge0' ? 'judge0' : 'external_runner';
      const langMap: Record<CodeLanguage, number> = { python: 71, javascript: 63, java: 62, cpp: 54 };

      for (const tc of allCases) {
        if (runner.kind === 'external_runner') {
          const resp = await fetch(runner.url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(process.env.CODELOOP_RUNNER_TOKEN
                ? { Authorization: `Bearer ${process.env.CODELOOP_RUNNER_TOKEN}` }
                : {}),
            },
            body: JSON.stringify({
              language: params.language,
              code: params.code,
              stdin: tc.input,
              cpuTimeLimitSec: 3,
              memoryLimitMb: 128,
            }),
            signal: AbortSignal.timeout(10000),
          });
          const data = (await resp.json().catch(() => ({}))) as { stdout?: string; stderr?: string };
          actualOutputs.push(String(data.stdout ?? data.stderr ?? '').trim());
        } else {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (process.env.JUDGE0_API_KEY) headers['X-RapidAPI-Key'] = process.env.JUDGE0_API_KEY;
          const resp = await fetch(
            `${runner.url.replace(/\/$/, '')}/submissions?base64_encoded=false&wait=true`,
            {
              method: 'POST',
              headers,
              body: JSON.stringify({
                source_code: params.code,
                language_id: langMap[params.language],
                stdin: tc.input,
                cpu_time_limit: 2,
                memory_limit: 128000,
              }),
              signal: AbortSignal.timeout(12000),
            }
          );
          const data = (await resp.json().catch(() => ({}))) as {
            stdout?: string;
            stderr?: string;
            compile_output?: string;
          };
          actualOutputs.push(String(data.stdout ?? data.stderr ?? data.compile_output ?? '').trim());
        }
      }
    } else {
      mode = 'mock_runner';
      actualOutputs = allCases.map((tc) => simulateMockRunnerOutput(params.code, problem, tc));
    }

    const graded = evaluateCodingOutputCases(allCases, actualOutputs);
    const subId = `csub_${crypto.randomUUID().slice(0, 8)}`;

    await db.insert(codingSubmissions).values({
      id: subId,
      tenantId: params.tenantId,
      problemId: problem.id,
      userId: params.userId,
      language: params.language,
      code: params.code.slice(0, 20000),
      mode,
      passedCount: graded.passedCount,
      totalCount: graded.totalCount,
      casesJson: JSON.stringify(graded.cases),
      submittedAt: now,
    });

    return {
      id: subId,
      problemId: problem.id,
      language: params.language,
      mode,
      runnerConfigured: runner.configured,
      message:
        mode === 'mock_runner'
          ? 'Evaluated using the Mock Runner preview (no live external sandbox configured).'
          : `Evaluated inside isolated ${mode} sandbox.`,
      passedCount: graded.passedCount,
      totalCount: graded.totalCount,
      cases: graded.cases,
      submittedAt: now,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('Coding problem not found')) {
      throw error;
    }
    console.error('Database query failed in runCodeLoopSubmission:', error);
    throw new Error('Failed to evaluate coding submission.', { cause: error });
  }
}

export async function getProctoringAttemptsForTenant(tenantId: string): Promise<ProctoringAttemptRecord[]> {
  try {
    const rows = await db
      .select()
      .from(proctoringAttempts)
      .where(eq(proctoringAttempts.tenantId, tenantId))
      .orderBy(desc(proctoringAttempts.submittedAt));

    return rows.map((r) => {
      const snaps = JSON.parse(r.snapshotsJson || '[]') as ProctoringSnapshot[];
      const reSignedSnaps = snaps.map((s) => {
        if (!s.signedUrl) return s;
        // Extract filename if already stored as relative snapshot URL or objectKey
        const cleanFileName = s.signedUrl.split('/').pop()?.split('?')[0] || '';
        if (!cleanFileName) return s;
        return {
          ...s,
          signedUrl: signProctorSnapshotUrl(r.id, cleanFileName, tenantId),
        };
      });

      return {
        id: r.id,
        tenantId: r.tenantId,
        examId: r.examId,
        examTitle: r.examTitle,
        userId: r.userId,
        studentName: r.studentName,
        consentGiven: Boolean(r.consentGiven),
        retentionDays: r.retentionDays,
        flaggedMomentsCount: r.flaggedMomentsCount,
        events: JSON.parse(r.eventsJson || '[]') as ProctorEvent[],
        snapshots: reSignedSnaps,
        reviewedStatus: (r.reviewedStatus as 'pending' | 'cleared' | 'flagged') || 'pending',
        submittedAt: r.submittedAt,
      };
    });
  } catch (error) {
    console.error('Database query failed in getProctoringAttemptsForTenant:', error);
    throw new Error('Failed to load proctoring records.', { cause: error });
  }
}

export async function distributeGroupAssetToBranches(params: {
  assetId: string;
  groupId: string;
  kind: 'course' | 'test' | 'question';
  title: string;
  subject: string;
  classLabel: string;
  summary: string;
  branchIds: string[];
  actorName: string;
}): Promise<number> {
  const now = new Date().toISOString();
  let distributedCount = 0;

  try {
    for (const branchId of params.branchIds) {
      const validBranch = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(and(eq(tenants.id, branchId), eq(tenants.groupId, params.groupId)))
        .limit(1);
      if (!validBranch[0]) continue;

      if (params.kind === 'course') {
        const courseId = `grp_course_${params.assetId}_${branchId}`;
        const inserted = await db
          .insert(courses)
          .values({
            id: courseId,
            tenantId: branchId,
            title: params.title,
            subject: params.subject,
            classLabel: params.classLabel,
            category: 'curriculum',
            description: params.summary,
            chaptersJson: JSON.stringify([
              {
                id: `ch_${params.assetId}_1`,
                title: `1. ${params.title} — Overview`,
                kind: 'notes',
                durationLabel: '10 min trust module',
                summary: params.summary,
                content: `${params.summary}\n\nShared centrally via Group Library by ${params.actorName}.`,
                quizQuestion: {
                  prompt: `Checkpoint verification for ${params.title}?`,
                  options: ['Completed reading & understood', 'Review again'],
                  correctIndex: 0,
                },
              },
            ]),
            createdBy: `${params.actorName} (Group Library)`,
            createdAt: now,
          })
          .onConflictDoNothing()
          .returning({ id: courses.id });
        if (inserted.length > 0) distributedCount += 1;
      } else if (params.kind === 'question') {
        const qId = `grp_q_${params.assetId}_${branchId}`;
        const inserted = await db
          .insert(questions)
          .values({
            id: qId,
            tenantId: branchId,
            subject: params.subject,
            chapter: params.title,
            difficulty: 'medium',
            yearTag: 'Group Library 2026',
            type: 'mcq',
            prompt: `[Group Diagnostic] Key concept check for ${params.title}: ${params.summary}`,
            optionsJson: JSON.stringify(['Verified Core Principle', 'Distractor A', 'Distractor B', 'Distractor C']),
            correctAnswer: 'Verified Core Principle',
            explanation: `Distributed across campuses by ${params.actorName}.`,
            createdBy: `${params.actorName} (Group Library)`,
            createdAt: now,
          })
          .onConflictDoNothing()
          .returning({ id: questions.id });
        if (inserted.length > 0) distributedCount += 1;
      } else {
        const qId = `grp_tq_${params.assetId}_${branchId}`;
        await db
          .insert(questions)
          .values({
            id: qId,
            tenantId: branchId,
            subject: params.subject,
            chapter: params.title,
            difficulty: 'medium',
            yearTag: 'Group Common Exam',
            type: 'mcq',
            prompt: `[${params.title}] Evaluate the primary concept from ${params.subject} (${params.classLabel}).`,
            optionsJson: JSON.stringify(['Core Principle Holds', 'Contradicts Law', 'Insufficient Data', 'None of these']),
            correctAnswer: 'Core Principle Holds',
            explanation: params.summary,
            createdBy: `${params.actorName} (Group Library)`,
            createdAt: now,
          })
          .onConflictDoNothing();

        const testId = `grp_test_${params.assetId}_${branchId}`;
        const inserted = await db
          .insert(tests)
          .values({
            id: testId,
            tenantId: branchId,
            title: params.title,
            classLabel: params.classLabel,
            subject: params.subject,
            chapter: params.summary.slice(0, 80),
            durationMinutes: 30,
            questionIdsJson: JSON.stringify([qId]),
            published: true,
            createdAt: now,
          })
          .onConflictDoNothing()
          .returning({ id: tests.id });
        if (inserted.length > 0) distributedCount += 1;
      }
    }

    return distributedCount;
  } catch (error) {
    console.error('Database query failed in distributeGroupAssetToBranches:', error);
    throw new Error('Failed to distribute group library asset.', { cause: error });
  }
}
