import crypto from 'node:crypto';
import { and, desc, eq, lt } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  auditLogs,
  authTokens,
  clayMessages,
  codingSubmissions,
  consentRecords,
  courseProgress,
  examAttempts,
  examDrafts,
  gamificationStats,
  practiceCompletions,
  proctoringAttempts,
  storageBlobs,
  studentAlerts,
  tenants,
  users,
} from '../src/db/schema.ts';
import { deleteTenantObject } from './storage.ts';
import type {
  AuditLogEntry,
  ConsentRecord,
  ConsentScope,
  ProctoringSnapshot,
  UserProfile,
  UserRole,
} from '../src/shared/types.ts';

export async function logAuditEvent(params: {
  tenantId: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'system';
  action: string;
  targetType: string;
  targetId: string;
  details?: Record<string, unknown>;
}): Promise<AuditLogEntry> {
  const id = `aud_${crypto.randomUUID().slice(0, 10)}`;
  const createdAt = new Date().toISOString();
  const details = params.details ?? {};

  await db.insert(auditLogs).values({
    id,
    tenantId: params.tenantId,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    detailsJson: JSON.stringify(details),
    createdAt,
  });

  return {
    id,
    tenantId: params.tenantId,
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: (params.actorRole === 'system' ? 'principal' : params.actorRole) as UserRole,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    details,
    createdAt,
  };
}

export async function getAuditLogsForTenant(tenantId: string, limit = 100): Promise<AuditLogEntry[]> {
  const rows = await db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.tenantId, tenantId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    tenantId: r.tenantId,
    actorId: r.actorId,
    actorName: r.actorName,
    actorRole: r.actorRole as UserRole,
    action: r.action,
    targetType: r.targetType,
    targetId: r.targetId,
    details: (() => {
      try {
        return JSON.parse(r.detailsJson || '{}') as Record<string, unknown>;
      } catch {
        return {};
      }
    })(),
    createdAt: r.createdAt,
  }));
}

export async function recordConsent(params: {
  tenantId: string;
  userId: string;
  studentId: string;
  actorRole: UserRole;
  scope: ConsentScope;
  policyVersion: string;
  consented: boolean;
  detail: string;
}): Promise<ConsentRecord> {
  const id = `con_${crypto.randomUUID().slice(0, 10)}`;
  const consentedAt = new Date().toISOString();

  await db.insert(consentRecords).values({
    id,
    tenantId: params.tenantId,
    userId: params.userId,
    studentId: params.studentId,
    actorRole: params.actorRole,
    scope: params.scope,
    policyVersion: params.policyVersion,
    consented: params.consented,
    detail: params.detail,
    consentedAt,
  });

  return {
    id,
    tenantId: params.tenantId,
    userId: params.userId,
    studentId: params.studentId,
    actorRole: params.actorRole,
    scope: params.scope,
    policyVersion: params.policyVersion,
    consented: params.consented,
    detail: params.detail,
    consentedAt,
  };
}

export async function getConsentRecordsForTenant(tenantId: string, studentId?: string): Promise<ConsentRecord[]> {
  const rows = studentId
    ? await db
        .select()
        .from(consentRecords)
        .where(and(eq(consentRecords.tenantId, tenantId), eq(consentRecords.studentId, studentId)))
        .orderBy(desc(consentRecords.consentedAt))
    : await db
        .select()
        .from(consentRecords)
        .where(eq(consentRecords.tenantId, tenantId))
        .orderBy(desc(consentRecords.consentedAt))
        .limit(150);

  return rows.map((r) => ({
    id: r.id,
    tenantId: r.tenantId,
    userId: r.userId,
    studentId: r.studentId,
    actorRole: r.actorRole as UserRole,
    scope: r.scope as ConsentScope,
    policyVersion: r.policyVersion,
    consented: Boolean(r.consented),
    detail: r.detail,
    consentedAt: r.consentedAt,
  }));
}

export async function getStudentProctoringConsentStatus(tenantId: string, studentId: string): Promise<{
  schoolConsent: ConsentRecord | null;
  parentConsent: ConsentRecord | null;
}> {
  const [schoolRows, parentRows] = await Promise.all([
    db
      .select()
      .from(consentRecords)
      .where(and(eq(consentRecords.tenantId, tenantId), eq(consentRecords.scope, 'school_proctoring')))
      .orderBy(desc(consentRecords.consentedAt))
      .limit(1),
    db
      .select()
      .from(consentRecords)
      .where(
        and(
          eq(consentRecords.tenantId, tenantId),
          eq(consentRecords.studentId, studentId),
          eq(consentRecords.scope, 'parent_proctoring')
        )
      )
      .orderBy(desc(consentRecords.consentedAt))
      .limit(1),
  ]);

  const mapRow = (r: typeof consentRecords.$inferSelect | undefined): ConsentRecord | null =>
    r
      ? {
          id: r.id,
          tenantId: r.tenantId,
          userId: r.userId,
          studentId: r.studentId,
          actorRole: r.actorRole as UserRole,
          scope: r.scope as ConsentScope,
          policyVersion: r.policyVersion,
          consented: Boolean(r.consented),
          detail: r.detail,
          consentedAt: r.consentedAt,
        }
      : null;

  return {
    schoolConsent: mapRow(schoolRows[0]),
    parentConsent: mapRow(parentRows[0]),
  };
}

export async function exportStudentData(tenantId: string, studentId: string) {
  const userRows = await db
    .select()
    .from(users)
    .where(and(eq(users.tenantId, tenantId), eq(users.id, studentId)));
  const student = userRows[0];
  if (!student) return null;

  const [
    attempts,
    drafts,
    practice,
    progress,
    gamification,
    clay,
    alerts,
    coding,
    proctoring,
    consents,
  ] = await Promise.all([
    db.select().from(examAttempts).where(and(eq(examAttempts.tenantId, tenantId), eq(examAttempts.userId, studentId))),
    db.select().from(examDrafts).where(and(eq(examDrafts.tenantId, tenantId), eq(examDrafts.userId, studentId))),
    db.select().from(practiceCompletions).where(and(eq(practiceCompletions.tenantId, tenantId), eq(practiceCompletions.userId, studentId))),
    db.select().from(courseProgress).where(and(eq(courseProgress.tenantId, tenantId), eq(courseProgress.userId, studentId))),
    db.select().from(gamificationStats).where(and(eq(gamificationStats.tenantId, tenantId), eq(gamificationStats.userId, studentId))),
    db.select().from(clayMessages).where(and(eq(clayMessages.tenantId, tenantId), eq(clayMessages.userId, studentId))),
    db.select().from(studentAlerts).where(and(eq(studentAlerts.tenantId, tenantId), eq(studentAlerts.studentId, studentId))),
    db.select().from(codingSubmissions).where(and(eq(codingSubmissions.tenantId, tenantId), eq(codingSubmissions.userId, studentId))),
    db.select().from(proctoringAttempts).where(and(eq(proctoringAttempts.tenantId, tenantId), eq(proctoringAttempts.userId, studentId))),
    db.select().from(consentRecords).where(and(eq(consentRecords.tenantId, tenantId), eq(consentRecords.studentId, studentId))),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    tenantId,
    profile: {
      id: student.id,
      name: student.name,
      email: student.email,
      phone: student.phone,
      role: student.role,
      classLabel: student.classLabel,
      streakDays: student.streakDays,
      emailVerified: student.emailVerified,
      createdAt: student.createdAt,
    },
    examAttempts: attempts,
    examDrafts: drafts,
    practiceCompletions: practice,
    courseProgress: progress,
    gamificationStats: gamification,
    clayMessages: clay,
    studentAlerts: alerts,
    codingSubmissions: coding,
    proctoringAttempts: proctoring,
    consentRecords: consents,
  };
}

export async function deleteStudentData(
  tenantId: string,
  studentId: string,
  actor: UserProfile
): Promise<{ deleted: boolean; deletedRecords: Record<string, number> }> {
  const userRows = await db
    .select()
    .from(users)
    .where(and(eq(users.tenantId, tenantId), eq(users.id, studentId)));
  const target = userRows[0];
  if (!target) {
    return { deleted: false, deletedRecords: {} };
  }

  // Delete any stored proctoring snapshot blobs first
  const procRows = await db
    .select()
    .from(proctoringAttempts)
    .where(and(eq(proctoringAttempts.tenantId, tenantId), eq(proctoringAttempts.userId, studentId)));

  let deletedBlobs = 0;
  for (const proc of procRows) {
    const snaps = JSON.parse(proc.snapshotsJson || '[]') as ProctoringSnapshot[];
    for (const sn of snaps) {
      const ext = sn.signedUrl?.includes('.png') ? 'png' : 'jpg';
      const objectKey = `tenants/${tenantId}/proctoring/${proc.id}/${sn.id}.${ext}`;
      await deleteTenantObject({ objectKey, tenantId });
      deletedBlobs++;
    }
  }

  const [
    delAttempts,
    delDrafts,
    delPractice,
    delCourseProg,
    delGam,
    delClay,
    delAlerts,
    delCoding,
    delProc,
    delConsents,
    delTokens,
  ] = await Promise.all([
    db.delete(examAttempts).where(and(eq(examAttempts.tenantId, tenantId), eq(examAttempts.userId, studentId))).returning({ id: examAttempts.id }),
    db.delete(examDrafts).where(and(eq(examDrafts.tenantId, tenantId), eq(examDrafts.userId, studentId))).returning({ id: examDrafts.id }),
    db.delete(practiceCompletions).where(and(eq(practiceCompletions.tenantId, tenantId), eq(practiceCompletions.userId, studentId))).returning({ id: practiceCompletions.id }),
    db.delete(courseProgress).where(and(eq(courseProgress.tenantId, tenantId), eq(courseProgress.userId, studentId))).returning({ id: courseProgress.id }),
    db.delete(gamificationStats).where(and(eq(gamificationStats.tenantId, tenantId), eq(gamificationStats.userId, studentId))).returning({ id: gamificationStats.id }),
    db.delete(clayMessages).where(and(eq(clayMessages.tenantId, tenantId), eq(clayMessages.userId, studentId))).returning({ id: clayMessages.id }),
    db.delete(studentAlerts).where(and(eq(studentAlerts.tenantId, tenantId), eq(studentAlerts.studentId, studentId))).returning({ id: studentAlerts.id }),
    db.delete(codingSubmissions).where(and(eq(codingSubmissions.tenantId, tenantId), eq(codingSubmissions.userId, studentId))).returning({ id: codingSubmissions.id }),
    db.delete(proctoringAttempts).where(and(eq(proctoringAttempts.tenantId, tenantId), eq(proctoringAttempts.userId, studentId))).returning({ id: proctoringAttempts.id }),
    db.delete(consentRecords).where(and(eq(consentRecords.tenantId, tenantId), eq(consentRecords.studentId, studentId))).returning({ id: consentRecords.id }),
    db.delete(authTokens).where(and(eq(authTokens.tenantId, tenantId), eq(authTokens.userId, studentId))).returning({ id: authTokens.id }),
  ]);

  // Unlink any parent referencing this student
  await db
    .update(users)
    .set({ linkedStudentId: null })
    .where(and(eq(users.tenantId, tenantId), eq(users.linkedStudentId, studentId)));

  await db.delete(users).where(and(eq(users.tenantId, tenantId), eq(users.id, studentId)));

  const deletedRecords = {
    examAttempts: delAttempts.length,
    examDrafts: delDrafts.length,
    practiceCompletions: delPractice.length,
    courseProgress: delCourseProg.length,
    gamificationStats: delGam.length,
    clayMessages: delClay.length,
    studentAlerts: delAlerts.length,
    codingSubmissions: delCoding.length,
    proctoringAttempts: delProc.length,
    proctoringBlobs: deletedBlobs,
    consentRecords: delConsents.length,
    authTokens: delTokens.length,
    user: 1,
  };

  await logAuditEvent({
    tenantId,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'student_data_deleted',
    targetType: 'student',
    targetId: studentId,
    details: { studentEmail: target.email, deletedRecords },
  });

  return { deleted: true, deletedRecords };
}

export async function purgeExpiredProctoringSnapshots(nowMs = Date.now()): Promise<{
  tenantsScanned: number;
  attemptsPurged: number;
  blobsDeleted: number;
  expiredStorageBlobsDeleted: number;
}> {
  const allTenants = await db.select().from(tenants);
  let attemptsPurged = 0;
  let blobsDeleted = 0;

  for (const tenant of allTenants) {
    const tenantAttempts = await db
      .select()
      .from(proctoringAttempts)
      .where(eq(proctoringAttempts.tenantId, tenant.id));

    let tenantAttemptsDeleted = 0;
    let tenantBlobsDeleted = 0;

    for (const att of tenantAttempts) {
      const retentionDays = Math.max(1, att.retentionDays || tenant.proctoringRetentionDays || 30);
      const submittedMs = Date.parse(att.submittedAt);
      const cutoffMs = submittedMs + retentionDays * 24 * 60 * 60 * 1000;
      if (!Number.isNaN(submittedMs) && cutoffMs <= nowMs) {
        const snaps = JSON.parse(att.snapshotsJson || '[]') as ProctoringSnapshot[];
        for (const sn of snaps) {
          for (const ext of ['jpg', 'png']) {
            const objectKey = `tenants/${tenant.id}/proctoring/${att.id}/${sn.id}.${ext}`;
            await deleteTenantObject({ objectKey, tenantId: tenant.id });
          }
          tenantBlobsDeleted++;
        }
        await db
          .delete(proctoringAttempts)
          .where(and(eq(proctoringAttempts.id, att.id), eq(proctoringAttempts.tenantId, tenant.id)));
        tenantAttemptsDeleted++;
      }
    }

    if (tenantAttemptsDeleted > 0) {
      attemptsPurged += tenantAttemptsDeleted;
      blobsDeleted += tenantBlobsDeleted;
      await logAuditEvent({
        tenantId: tenant.id,
        actorId: 'cloud_scheduler',
        actorName: 'Scheduled Retention Cleanup',
        actorRole: 'system',
        action: 'proctoring_retention_cleanup',
        targetType: 'proctoring_attempts',
        targetId: tenant.id,
        details: {
          retentionDays: tenant.proctoringRetentionDays,
          attemptsPurged: tenantAttemptsDeleted,
          blobsDeleted: tenantBlobsDeleted,
        },
      });
    }
  }

  // Also purge any directly expired rows from Postgres fallback storage_blobs
  const nowIso = new Date(nowMs).toISOString();
  const expiredBlobs = await db
    .select({ objectKey: storageBlobs.objectKey, tenantId: storageBlobs.tenantId })
    .from(storageBlobs)
    .where(lt(storageBlobs.retentionExpiresAt, nowIso));

  for (const row of expiredBlobs) {
    await deleteTenantObject({ objectKey: row.objectKey, tenantId: row.tenantId });
  }

  return {
    tenantsScanned: allTenants.length,
    attemptsPurged,
    blobsDeleted,
    expiredStorageBlobsDeleted: expiredBlobs.length,
  };
}
