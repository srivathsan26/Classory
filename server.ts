import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { and, asc, count, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db, pool } from './src/db/index.ts';
import {
  classroomPosts,
  classroomSections,
  clayMessages,
  codingProblems,
  courseProgress,
  courses,
  demoLeads,
  driveFiles,
  driveFolders,
  examAttempts,
  examDrafts,
  gradingSubmissions,
  groupLibraryAssets,
  learningPaths,
  lessons,
  plannerItems,
  practiceCompletions,
  proctoringAttempts,
  questions,
  skillTopics,
  studentAlerts,
  tenants,
  tests,
  timetableEntries,
  tutoringSessions,
  users,
} from './src/db/schema.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  clearSessionCookie,
  consumeAuthToken,
  createAuthToken,
  getOrCreateGoogleUser,
  logoutAllSessionsForUser,
  requireAuth,
  requireRole,
  resolveSessionFromRequest,
  SESSION_TTL_MS,
  setSessionCookie,
  signSessionToken,
} from './server/auth.ts';
import type { AuthenticatedRequest } from './server/auth.ts';
import {
  getAllTenants,
  getClassroomPosts,
  getClassroomSectionsForTenant,
  getClayMessages,
  getCoursesForTenantUser,
  getDailyPracticeQuestions,
  getDeepAnalytics,
  getExamAttemptsForTenant,
  getGradingReport,
  getLearningPathsForTenantUser,
  getLessonsForTenant,
  getMembersForTenant,
  getParentOverview,
  getPrincipalOverview,
  getQuestionsForTenant,
  getStudentAnalytics,
  getStudentStanding,
  getStudentsForTenant,
  getTeacherDashboardData,
  getTenantById,
  getTestByIdForTenant,
  getTestsForTenant,
  getTimetableEntriesForUser,
  getTutoringSessionsForTenant,
  hashPassword,
  invalidateTenantTestsCache,
  mapTenantRow,
  mapUserRow,
  verifyPassword,
} from './server/db.ts';
import {
  canUseMockRunner,
  distributeGroupAssetToBranches,
  getCodeLoopRunnerStatus,
  getCodingProblemsForTenant,
  getDriveContents,
  getGroupOverview,
  getProctoringAttemptsForTenant,
  runCodeLoopSubmission,
  signDriveUrl,
  transferStudentWithHistory,
  verifySignedDriveUrl,
} from './server/db_phase3.ts';
import {
  askClayTutor,
  askMonkStudent,
  checkAiRateLimit,
  generateRemedialStudyPlanWithAi,
  generateTestQuestionsWithAi,
  gradeAnswerWithAi,
  loadAuthorizedDriveDocsForAi,
  runMonkTeacherTool,
} from './server/gemini.ts';
import { reportError, requestLoggerMiddleware } from './server/logger.ts';
import {
  DEFAULT_PRIVACY_POLICY,
  DEFAULT_TERMS_TEXT,
  ensureSeeded,
  seedStarterWorkspaceForSchool,
} from './server/migrate_seed.ts';
import {
  deleteStudentData,
  exportStudentData,
  getAuditLogsForTenant,
  getConsentRecordsForTenant,
  getStudentProctoringConsentStatus,
  logAuditEvent,
  purgeExpiredProctoringSnapshots,
  recordConsent,
} from './server/privacy.ts';
import {
  deleteTenantObject,
  getTenantObject,
  putTenantObject,
  signProctorSnapshotUrl,
  verifyProctorSnapshotUrl,
} from './server/storage.ts';
import {
  bootstrapAdminSchema,
  brandingUpdateSchema,
  changePasswordSchema,
  classroomPostSchema,
  classroomSectionCreateSchema,
  clayAskSchema,
  codeLoopProblemSchema,
  codeLoopRunSchema,
  consentSchema,
  courseCompleteChapterSchema,
  courseCreateSchema,
  createMemberSchema,
  csvImportSchema,
  driveFolderSchema,
  drivePatchSchema,
  driveUploadSchema,
  enquiryStatusSchema,
  examCreateSchema,
  examDraftSchema,
  examSubmitSchema,
  forgotPasswordSchema,
  googleAuthSchema,
  gradingEvaluateSchema,
  groupLibraryCreateSchema,
  groupLibraryShareSchema,
  groupTransferSchema,
  leadSchema,
  learningPathCreateSchema,
  learningPathUpdateSchema,
  lessonCreateSchema,
  linkParentSchema,
  loginSchema,
  memberCsvImportSchema,
  monkAskSchema,
  notificationsReadSchema,
  plannerItemCreateSchema,
  plannerItemPatchSchema,
  practiceSubmitSchema,
  proctoringAttemptSchema,
  proctoringReviewSchema,
  profileSettingsUpdateSchema,
  publishTestSchema,
  questionCreateSchema,
  questionUpdateSchema,
  registerSchoolSchema,
  resetPasswordSchema,
  reteachAlertSchema,
  signupSchema,
  skillTopicCreateSchema,
  skillTopicPatchSchema,
  testGenerateSchema,
  timetableEntrySchema,
  timetableImportSchema,
  tutoringCreateSchema,
  tutoringPatchSchema,
  validateBody,
  verifyEmailSchema,
} from './server/validation.ts';
import {
  canAccessFeature,
  computeCourseCompletion,
  evaluateExamWithSections,
  isValidHexColor,
  scorePracticeSet,
  validateDriveUpload,
} from './src/shared/scoring.ts';
import { computeCourseAnalytics, computeSecuritySentinelScore } from './src/shared/plannerUtils.ts';
import { parseTimetableCsv, validateTimetableEntryInput } from './src/shared/timetableUtils.ts';
import { buildGradeSectionClassrooms, projectClassPerformanceRows } from './src/shared/workspaceRoles.ts';
import {
  buildExamReview,
  canStudentAccessExam,
  canStudentViewAnswerKeys,
  sanitizeExamForStudent,
} from './src/shared/examAccess.ts';
import {
  canActorAssignRole,
  defaultClassLabelForRole,
  deriveShortName,
  isSafeLogoUrlOrDataUri,
  isValidSchoolSubdomain,
  normalizeSchoolSubdomain,
} from './src/shared/schoolRegistration.ts';
import type {
  AppNotificationItem,
  CodeLanguage,
  CourseChapter,
  CsvImportSummary,
  ExamSettings,
  MonkAiMode,
  PlannerItem,
  ProctorEvent,
  ProctoringSnapshot,
  QuestionType,
  UserProfilePreferences,
  UserRole,
} from './src/shared/types.ts';

export const app = express();
app.set('trust proxy', 1);

// Security headers tuned for Vite/Monaco/Firebase SSO & AI Studio preview iframe
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          "'unsafe-eval'",
          'https://cdn.jsdelivr.net',
          'https://apis.google.com',
          'https://www.gstatic.com',
        ],
        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://fonts.googleapis.com',
          'https://cdn.jsdelivr.net',
        ],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: [
          "'self'",
          'https://identitytoolkit.googleapis.com',
          'https://securetoken.googleapis.com',
          'https://www.googleapis.com',
          'https://cdn.jsdelivr.net',
        ],
        frameSrc: ["'self'", 'https://*.firebaseapp.com', 'https://accounts.google.com'],
        workerSrc: ["'self'", 'blob:'],
        frameAncestors: ["'self'", 'https://aistudio.google.com', 'https://*.google.com', 'https://*.run.app'],
      },
    },
    xFrameOptions: false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  })
);

// Dynamic CORS allowlist: configured origins, APP_URL, classory.app subdomains, same-host, & local dev
let cachedTenantHosts: Set<string> = new Set();
let lastTenantHostsLoad = 0;

async function getTenantAllowedOrigins(): Promise<Set<string>> {
  const now = Date.now();
  if (now - lastTenantHostsLoad > 60_000) {
    try {
      const rows = await db.select({ subdomain: tenants.subdomain }).from(tenants);
      cachedTenantHosts = new Set(
        rows
          .map((r) => r.subdomain.trim().toLowerCase())
          .filter(Boolean)
          .flatMap((h) => [`https://${h}`, `http://${h}`])
      );
      lastTenantHostsLoad = now;
    } catch {
      // keep previous set
    }
  }
  return cachedTenantHosts;
}

export async function isCorsOriginAllowed(origin: string | undefined, reqHost?: string): Promise<boolean> {
  if (!origin) return true;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  // Allow exact same host (handles dynamic Cloud Run & AI Studio preview hostnames)
  if (reqHost && parsed.host.toLowerCase() === reqHost.toLowerCase()) {
    return true;
  }

  const configured = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.includes(origin)) {
    return true;
  }

  if (process.env.APP_URL) {
    try {
      const appOrigin = new URL(process.env.APP_URL).origin;
      if (origin === appOrigin) return true;
    } catch {
      // ignore invalid APP_URL
    }
  }

  if (/^https:\/\/([a-z0-9-]+\.)*classory\.app$/i.test(origin)) {
    return true;
  }

  if (process.env.NODE_ENV !== 'production') {
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    ) {
      return true;
    }
  }

  const tenantOrigins = await getTenantAllowedOrigins();
  return tenantOrigins.has(origin.toLowerCase());
}

app.use((req: Request, res: Response, next: NextFunction) => {
  const reqHost = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  const corsMiddleware = cors({
    origin: (origin, callback) => {
      void isCorsOriginAllowed(origin, reqHost).then((allowed) => {
        if (allowed) {
          callback(null, true);
        } else {
          const err = new Error('Origin not allowed by CORS policy.') as Error & { status?: number };
          err.status = 403;
          callback(err);
        }
      });
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Scheduler-Secret', 'X-Request-Id'],
  });
  corsMiddleware(req, res, next);
});

app.use(express.json({ limit: '8mb' }));
app.use(requestLoggerMiddleware);

function shouldExposeAuthTokenPreview(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.EXPOSE_AUTH_TOKENS_FOR_TEST === '1';
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

// Health check endpoints (Cloud Run liveness/readiness)
app.get('/healthz', async (req: Request, res: Response) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({
      status: 'ok',
      db: 'connected',
      service: 'classory',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    reportError(err, req, { endpoint: '/healthz' });
    res.status(503).json({
      status: 'degraded',
      db: 'disconnected',
      service: 'classory',
      timestamp: new Date().toISOString(),
    });
  }
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'classory', timestamp: new Date().toISOString() });
});

// Ensure Cloud SQL schema seed data exists lazily on first API request
app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/health') {
    next();
    return;
  }
  try {
    await ensureSeeded();
    next();
  } catch (err) {
    reportError(err, req, { stage: 'ensureSeeded' });
    res.status(503).json({ error: 'Database temporarily unavailable. Please retry in a moment.' });
  }
});

// Public tenant directory & legal policy resolution
app.get('/api/public/tenants', async (req: Request, res: Response) => {
  try {
    const [all, adminRows] = await Promise.all([
      getAllTenants(),
      db
        .select({ tenantId: users.tenantId, role: users.role })
        .from(users)
        .where(inArray(users.role, ['principal', 'correspondent'])),
    ]);
    const adminsPerTenant = new Set(adminRows.map((r) => r.tenantId));
    const visible = all.map((t) => ({
      ...t,
      needsAdminSetup: !adminsPerTenant.has(t.id),
    }));
    res.json({ tenants: visible });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load schools.' });
  }
});

// Single-school context resolution (no multi-school selector exposed to end users)
app.get('/api/public/school-context', async (req: Request, res: Response) => {
  try {
    const rawSchool = typeof req.query.school === 'string' ? req.query.school.trim().toLowerCase() : '';
    const rawHost = (
      typeof req.query.host === 'string' && req.query.host
        ? req.query.host
        : String(req.headers['x-forwarded-host'] || req.headers.host || '')
    )
      .split(',')[0]
      .split(':')[0]
      .trim()
      .toLowerCase();

    const lookupValue = rawSchool || rawHost;
    let matchedRow: typeof tenants.$inferSelect | undefined;

    if (lookupValue) {
      const rows = await db
        .select()
        .from(tenants)
        .where(or(eq(tenants.subdomain, lookupValue), eq(tenants.id, lookupValue)))
        .limit(1);
      if (rows[0]) {
        matchedRow = rows[0];
      }
    }

    if (!matchedRow) {
      res.json({ resolved: false, school: null });
      return;
    }

    const adminRows = await db
      .select({ total: count() })
      .from(users)
      .where(and(eq(users.tenantId, matchedRow.id), inArray(users.role, ['principal', 'correspondent'])));

    res.json({
      resolved: true,
      school: {
        ...mapTenantRow(matchedRow),
        needsAdminSetup: Number(adminRows[0]?.total ?? 0) === 0,
      },
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to resolve school context.' });
  }
});

// Independent School Registration (creates isolated school workspace + first administrator)
app.post('/api/schools/register', async (req: Request, res: Response) => {
  const parsed = validateBody(registerSchoolSchema, req, res);
  if (!parsed) return;

  try {
    const clientIp = req.ip || 'unknown';
    const allowed = await checkAiRateLimit(`school_register:${clientIp}`, 30, 60 * 60 * 1000);
    if (!allowed) {
      res.status(429).json({ error: 'Too many school registrations from this network. Please retry later.' });
      return;
    }

    const normalizedDomain = normalizeSchoolSubdomain(parsed.subdomain);
    if (!isValidSchoolSubdomain(normalizedDomain)) {
      res.status(400).json({ error: 'Enter a valid school web address (e.g. greenvalley.classory.app or learn.school.edu).' });
      return;
    }

    if (parsed.primaryColor && !isValidHexColor(parsed.primaryColor)) {
      res.status(400).json({ error: 'Primary colour must be a valid #RRGGBB hex code.' });
      return;
    }

    if (!isSafeLogoUrlOrDataUri(parsed.logoUrl ?? '')) {
      res.status(400).json({ error: 'Logo must be an HTTPS URL or uploaded PNG/JPEG/WEBP/SVG image.' });
      return;
    }

    const existingDomain = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.subdomain, normalizedDomain))
      .limit(1);
    if (existingDomain[0]) {
      res.status(409).json({ error: `A school workspace with web address "${normalizedDomain}" already exists. Sign in instead or choose another address.` });
      return;
    }

    const tenantId = `tenant_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    const shortName = parsed.shortName.trim() || deriveShortName(parsed.schoolName);
    const branchLabel = `${parsed.board} · ${parsed.cityAddress}`.slice(0, 120);

    const insertedTenant = await db
      .insert(tenants)
      .values({
        id: tenantId,
        name: parsed.schoolName.trim(),
        shortName,
        subdomain: normalizedDomain,
        logoUrl: parsed.logoUrl ?? '',
        primaryColor: parsed.primaryColor || '#1A6560',
        accentColor: '#2BA89A',
        coralColor: '#F4A582',
        hideClassoryBranding: false,
        aiEnabled: parsed.aiEnabled,
        plan: parsed.plan,
        allowSelfSignup: parsed.allowSelfSignup,
        proctoringEnabled: false,
        proctoringRetentionDays: 30,
        codeLoopEnabled: parsed.codeLoopEnabled,
        groupId: '',
        branchName: branchLabel,
        isDemo: false,
        privacyPolicyText: DEFAULT_PRIVACY_POLICY,
        termsOfServiceText: DEFAULT_TERMS_TEXT,
        policyVersion: '2026.1',
        createdAt: now,
      })
      .returning();

    const adminId = `u_adm_${crypto.randomUUID().slice(0, 8)}`;
    const cleanAdminEmail = parsed.adminEmail.toLowerCase();
    const insertedAdmin = await db
      .insert(users)
      .values({
        id: adminId,
        tenantId,
        name: parsed.adminName.trim(),
        email: cleanAdminEmail,
        phone: parsed.adminPhone || parsed.officialPhone || '',
        passwordHash: hashPassword(parsed.adminPassword),
        role: parsed.adminRole,
        classLabel: 'All Classes',
        streakDays: 0,
        linkedStudentId: null,
        emailVerified: true,
        sessionVersion: 1,
        createdAt: now,
      })
      .returning();

    await seedStarterWorkspaceForSchool({
      tenantId,
      schoolName: parsed.schoolName.trim(),
      adminName: parsed.adminName.trim(),
    });

    const tenant = mapTenantRow(insertedTenant[0]);
    const user = mapUserRow(insertedAdmin[0]);
    const token = signSessionToken(user, 1);
    setSessionCookie(req, res, token);
    lastTenantHostsLoad = 0;

    await logAuditEvent({
      tenantId,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'school_registered',
      targetType: 'tenant',
      targetId: tenantId,
      details: {
        subdomain: normalizedDomain,
        board: parsed.board,
        cityAddress: parsed.cityAddress,
        officialEmail: parsed.officialEmail || cleanAdminEmail,
        officialPhone: parsed.officialPhone || parsed.adminPhone || '',
      },
    });

    res.status(201).json({ user, tenant, token });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Could not complete school registration.' });
  }
});

app.get('/api/public/legal', async (req: Request, res: Response) => {
  try {
    const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
    if (!tenantId) {
      res.status(400).json({ error: 'School tenantId is required.' });
      return;
    }
    const tenant = await getTenantById(tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'School tenant not found.' });
      return;
    }
    res.json({
      tenantId: tenant.id,
      name: tenant.name,
      shortName: tenant.shortName,
      privacyPolicyText: tenant.privacyPolicyText ?? '',
      termsOfServiceText: tenant.termsOfServiceText ?? '',
      policyVersion: tenant.policyVersion ?? '2026.1',
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load legal documents.' });
  }
});

// Lead capture (kept API-validated for partner inquiries if called externally)
app.post('/api/leads', async (req: Request, res: Response) => {
  const parsed = validateBody(leadSchema, req, res);
  if (!parsed) return;

  const id = `lead_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  let notificationStatus = 'queued_for_incrix_partnerships';
  const webhookUrl = process.env.LEAD_EMAIL_WEBHOOK_URL;
  if (webhookUrl) {
    try {
      const hookResp = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: 'business@incrix.com',
          subject: `Classory Demo Request: ${parsed.schoolName}`,
          lead: { id, ...parsed },
        }),
      });
      notificationStatus = hookResp.ok ? 'dispatched_to_business@incrix.com' : 'queued_webhook_retry';
    } catch {
      notificationStatus = 'queued_webhook_retry';
    }
  }

  try {
    let resolvedTenantId = '';
    const sessionResolved = await resolveSessionFromRequest(req);
    if (sessionResolved) {
      resolvedTenantId = sessionResolved.user.tenantId;
    } else if (parsed.schoolSubdomain) {
      const normSub = normalizeSchoolSubdomain(parsed.schoolSubdomain);
      const tRows = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.subdomain, normSub))
        .limit(1);
      resolvedTenantId = tRows[0]?.id ?? '';
    }

    await db.insert(demoLeads).values({
      id,
      tenantId: resolvedTenantId,
      schoolName: parsed.schoolName,
      contactName: parsed.contactName,
      phone: parsed.phone,
      email: parsed.email.toLowerCase(),
      planInterest: parsed.planInterest,
      notes: parsed.notes,
      status: 'new',
      notificationTarget: 'business@incrix.com',
      notificationStatus,
      createdAt: now,
    });

    res.status(201).json({
      id,
      message: 'Inquiry saved! Our partnerships team (business@incrix.com) will respond within 24 hours.',
      notificationTarget: 'business@incrix.com',
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Could not save inquiry.' });
  }
});

// Authentication routes
app.get('/api/auth/me', async (req: Request, res: Response) => {
  try {
    const resolved = await resolveSessionFromRequest(req);
    if (!resolved) {
      res.status(200).json({ authenticated: false, user: null, tenant: null });
      return;
    }
    const tenant = await getTenantById(resolved.user.tenantId);
    res.json({ authenticated: true, user: resolved.user, tenant });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to inspect session.' });
  }
});

// Initial school administrator onboarding (strictly available ONLY when a tenant has 0 admins)
app.post('/api/auth/bootstrap-admin', async (req: Request, res: Response) => {
  const parsed = validateBody(bootstrapAdminSchema, req, res);
  if (!parsed) return;

  try {
    const tenant = await getTenantById(parsed.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'School tenant not found.' });
      return;
    }

    const adminCountRows = await db
      .select({ total: count() })
      .from(users)
      .where(and(eq(users.tenantId, tenant.id), inArray(users.role, ['principal', 'correspondent'])));

    if (Number(adminCountRows[0]?.total ?? 0) > 0) {
      res.status(403).json({
        error: 'This school already has an administrator. Please sign in or ask your principal to invite you.',
      });
      return;
    }

    const cleanEmail = parsed.email.toLowerCase();
    const existingEmail = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenant.id), eq(users.email, cleanEmail)));
    if (existingEmail[0]) {
      res.status(409).json({ error: 'An account with this email already exists in this school.' });
      return;
    }

    const id = `u_adm_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const inserted = await db
      .insert(users)
      .values({
        id,
        tenantId: tenant.id,
        name: parsed.name,
        email: cleanEmail,
        phone: parsed.phone || '',
        passwordHash: hashPassword(parsed.password),
        role: parsed.role,
        classLabel: 'All Classes',
        streakDays: 0,
        linkedStudentId: null,
        emailVerified: true,
        sessionVersion: 1,
        createdAt: now,
      })
      .returning();

    const user = mapUserRow(inserted[0]);
    const token = signSessionToken(user, 1);
    setSessionCookie(req, res, token);

    await logAuditEvent({
      tenantId: tenant.id,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'admin_bootstrapped',
      targetType: 'tenant',
      targetId: tenant.id,
      details: { email: user.email, role: user.role },
    });

    res.status(201).json({ user, tenant, token });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Could not initialize school administrator.' });
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  const parsed = validateBody(loginSchema, req, res);
  if (!parsed) return;

  const cleanId = parsed.identifier.toLowerCase();
  const cleanPassword = parsed.password;

  try {
    let targetTenantId = parsed.tenantId?.trim() || '';
    if (!targetTenantId && parsed.schoolSubdomain?.trim()) {
      const normalized = normalizeSchoolSubdomain(parsed.schoolSubdomain);
      const tRows = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.subdomain, normalized)).limit(1);
      if (!tRows[0]) {
        res.status(404).json({ error: `No registered school found for "${normalized}".` });
        return;
      }
      targetTenantId = tRows[0].id;
    }

    const normalizedDigits = cleanId.replace(/\D/g, '');
    const candidateRows = targetTenantId
      ? await db.select().from(users).where(eq(users.tenantId, targetTenantId))
      : await db.select().from(users);

    const matchingIdentityRows = candidateRows.filter((u) => {
      if (u.email.toLowerCase() === cleanId) return true;
      if (normalizedDigits.length >= 6) {
        const phoneDigits = u.phone.replace(/\D/g, '');
        if (phoneDigits && phoneDigits.endsWith(normalizedDigits)) return true;
      }
      return false;
    });

    let matchedRow: (typeof candidateRows)[number] | undefined;
    for (const candidate of matchingIdentityRows) {
      if (verifyPassword(cleanPassword, candidate.passwordHash)) {
        matchedRow = candidate;
        break;
      }
    }

    if (!matchedRow) {
      res.status(401).json({ error: 'Invalid email/phone or password.' });
      return;
    }

    const tenant = await getTenantById(matchedRow.tenantId);
    if (!tenant) {
      res.status(403).json({ error: 'School workspace is unavailable.' });
      return;
    }

    const user = mapUserRow(matchedRow);
    const token = signSessionToken(user, Number(matchedRow.sessionVersion ?? 1));
    setSessionCookie(req, res, token);
    res.json({ user, tenant, token });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Sign in failed.' });
  }
});

// Single Sign-On (Google Sign-In via Firebase Auth ID Token verification)
app.post('/api/auth/google', async (req: Request, res: Response) => {
  const parsed = validateBody(googleAuthSchema, req, res);
  if (!parsed) return;

  try {
    const decoded = await adminAuth.verifyIdToken(parsed.idToken);
    if (!decoded.email) {
      res.status(400).json({ error: 'Google account must include a verified email address.' });
      return;
    }

    let resolvedTenantId = parsed.tenantId?.trim() || '';
    if (!resolvedTenantId && parsed.schoolSubdomain?.trim()) {
      const normalized = normalizeSchoolSubdomain(parsed.schoolSubdomain);
      const tRows = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.subdomain, normalized)).limit(1);
      if (!tRows[0]) {
        res.status(404).json({ error: `No registered school found for "${normalized}".` });
        return;
      }
      resolvedTenantId = tRows[0].id;
    }
    if (!resolvedTenantId) {
      res.status(400).json({ error: 'Enter your school web address to sign in with Google.' });
      return;
    }

    const { user, sessionVersion } = await getOrCreateGoogleUser({
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name || decoded.email.split('@')[0],
      tenantId: resolvedTenantId,
    });
    const tenant = await getTenantById(user.tenantId);
    const token = signSessionToken(user, sessionVersion);
    setSessionCookie(req, res, token);
    res.json({ user, tenant, token });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Google SSO failed';
    if (msg === 'TENANT_NOT_FOUND') {
      res.status(404).json({ error: 'Selected school tenant was not found.' });
      return;
    }
    if (msg === 'SELF_SIGNUP_DISABLED') {
      res.status(403).json({ error: 'Self sign-up is disabled by this school administrator. Ask your coordinator to invite your email.' });
      return;
    }
    reportError(err, req);
    res.status(401).json({ error: 'Could not verify Google sign-in token.' });
  }
});

app.post('/api/auth/signup', async (req: Request, res: Response) => {
  const parsed = validateBody(signupSchema, req, res);
  if (!parsed) return;

  try {
    let resolvedTenantId = parsed.tenantId?.trim() || '';
    if (!resolvedTenantId && parsed.schoolSubdomain?.trim()) {
      const normalized = normalizeSchoolSubdomain(parsed.schoolSubdomain);
      const tRows = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.subdomain, normalized)).limit(1);
      if (!tRows[0]) {
        res.status(404).json({ error: `No registered school found for "${normalized}".` });
        return;
      }
      resolvedTenantId = tRows[0].id;
    }
    if (!resolvedTenantId) {
      res.status(400).json({ error: 'Enter your school web address to join an existing school.' });
      return;
    }

    const tenant = await getTenantById(resolvedTenantId);
    if (!tenant) {
      res.status(404).json({ error: 'School tenant not found.' });
      return;
    }
    if (!tenant.allowSelfSignup) {
      res.status(403).json({ error: 'Self sign-up is currently disabled by school admin.' });
      return;
    }

    const cleanEmail = parsed.email.toLowerCase();
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenant.id), eq(users.email, cleanEmail)));
    if (existing[0]) {
      res.status(409).json({ error: 'An account with this email already exists in this school.' });
      return;
    }

    let linkedStudentId: string | null = null;
    if (parsed.role === 'parent' && parsed.studentEmail) {
      const stuRows = await db
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.tenantId, tenant.id),
            eq(users.email, parsed.studentEmail.toLowerCase()),
            eq(users.role, 'student')
          )
        );
      linkedStudentId = stuRows[0]?.id ?? null;
    }

    const id = `u_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const passHash = hashPassword(parsed.password);
    const safeClass = parsed.classLabel || (parsed.role === 'student' ? 'Class 10A' : parsed.role === 'parent' ? 'Parent Portal' : 'Faculty');

    const inserted = await db
      .insert(users)
      .values({
        id,
        tenantId: tenant.id,
        name: parsed.name,
        email: cleanEmail,
        phone: parsed.phone || '',
        passwordHash: passHash,
        role: parsed.role,
        classLabel: safeClass,
        streakDays: parsed.role === 'student' ? 1 : 0,
        linkedStudentId,
        emailVerified: false,
        sessionVersion: 1,
        createdAt: now,
      })
      .returning();

    const { rawToken } = await createAuthToken({
      userId: id,
      tenantId: tenant.id,
      kind: 'email_verify',
    });

    const user = mapUserRow(inserted[0]);
    const token = signSessionToken(user, 1);
    setSessionCookie(req, res, token);
    res.status(201).json({
      user,
      tenant,
      token,
      verificationRequired: true,
      ...(shouldExposeAuthTokenPreview() ? { verifyTokenPreview: rawToken } : {}),
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Sign up failed.' });
  }
});

app.post('/api/auth/verify-email', async (req: Request, res: Response) => {
  const parsed = validateBody(verifyEmailSchema, req, res);
  if (!parsed) return;

  try {
    const consumed = await consumeAuthToken({ rawToken: parsed.token, kind: 'email_verify' });
    if (!consumed) {
      res.status(400).json({ error: 'Verification token is invalid or has expired.' });
      return;
    }

    await db
      .update(users)
      .set({ emailVerified: true })
      .where(and(eq(users.id, consumed.userId), eq(users.tenantId, consumed.tenantId)));

    res.json({ ok: true, emailVerified: true });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to verify email.' });
  }
});

app.post('/api/auth/resend-verification', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    if (user.emailVerified) {
      res.json({ ok: true, emailVerified: true, message: 'Email is already verified.' });
      return;
    }
    const { rawToken } = await createAuthToken({
      userId: user.id,
      tenantId: user.tenantId,
      kind: 'email_verify',
    });
    res.json({
      ok: true,
      sent: true,
      ...(shouldExposeAuthTokenPreview() ? { verifyTokenPreview: rawToken } : {}),
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to issue verification token.' });
  }
});

app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
  const parsed = validateBody(forgotPasswordSchema, req, res);
  if (!parsed) return;

  try {
    let targetTenantId = parsed.tenantId?.trim() || '';
    if (!targetTenantId && parsed.schoolSubdomain?.trim()) {
      const normalized = normalizeSchoolSubdomain(parsed.schoolSubdomain);
      const tRows = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.subdomain, normalized)).limit(1);
      targetTenantId = tRows[0]?.id ?? '';
    }
    const rows = targetTenantId
      ? await db
          .select()
          .from(users)
          .where(and(eq(users.tenantId, targetTenantId), eq(users.email, parsed.email.toLowerCase())))
      : await db.select().from(users).where(eq(users.email, parsed.email.toLowerCase()));
    const row = rows[0];
    let resetTokenPreview: string | undefined;
    if (row) {
      const created = await createAuthToken({
        userId: row.id,
        tenantId: row.tenantId,
        kind: 'password_reset',
      });
      if (shouldExposeAuthTokenPreview()) {
        resetTokenPreview = created.rawToken;
      }
    }

    res.json({
      ok: true,
      message: 'If an account matches that email in the selected school, password reset instructions have been issued.',
      ...(resetTokenPreview ? { resetTokenPreview } : {}),
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to initiate password reset.' });
  }
});

app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
  const parsed = validateBody(resetPasswordSchema, req, res);
  if (!parsed) return;

  try {
    const consumed = await consumeAuthToken({ rawToken: parsed.token, kind: 'password_reset' });
    if (!consumed) {
      res.status(400).json({ error: 'Password reset token is invalid or has expired.' });
      return;
    }

    const updated = await db
      .update(users)
      .set({
        passwordHash: hashPassword(parsed.newPassword),
        sessionVersion: sql`${users.sessionVersion} + 1`,
      })
      .where(and(eq(users.id, consumed.userId), eq(users.tenantId, consumed.tenantId)))
      .returning();

    if (updated[0]) {
      await logAuditEvent({
        tenantId: consumed.tenantId,
        actorId: updated[0].id,
        actorName: updated[0].name,
        actorRole: updated[0].role as UserRole,
        action: 'password_reset',
        targetType: 'user',
        targetId: updated[0].id,
      });
    }

    clearSessionCookie(req, res);
    res.json({ ok: true, message: 'Password updated and existing sessions signed out.' });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to reset password.' });
  }
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.post('/api/auth/logout-all', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const newVersion = await logoutAllSessionsForUser(user.id, user.tenantId);
    await logAuditEvent({
      tenantId: user.tenantId,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'logout_all_sessions',
      targetType: 'user',
      targetId: user.id,
      details: { sessionVersion: newVersion },
    });
    clearSessionCookie(req, res);
    res.json({ ok: true, sessionVersion: newVersion, message: 'Signed out across all devices.' });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to invalidate all sessions.' });
  }
});

// Multi-tenant Branding, Policies & Governance (Principal / Correspondent)
app.get('/api/tenant/branding', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenant = await getTenantById(req.authUser!.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant not found.' });
      return;
    }
    res.json({ tenant });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load school branding.' });
  }
});

app.put(
  '/api/tenant/branding',
  requireAuth,
  requireRole('principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(brandingUpdateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const tenantId = user.tenantId;
      const current = await getTenantById(tenantId);
      if (!current) {
        res.status(404).json({ error: 'Tenant not found.' });
        return;
      }

      const nextName = parsed.name ?? current.name;
      const nextShort = parsed.shortName ?? current.shortName;
      const nextSubdomain = parsed.subdomain
        ? parsed.subdomain.toLowerCase().replace(/[^a-z0-9.-]/g, '') || current.subdomain
        : current.subdomain;

      const nextLogo = parsed.logoUrl !== undefined ? parsed.logoUrl : current.logoUrl;
      if (
        nextLogo &&
        !nextLogo.startsWith('https://') &&
        !nextLogo.startsWith('http://') &&
        !nextLogo.startsWith('data:image/')
      ) {
        res.status(400).json({ error: 'Logo URL must start with https://, http://, or data:image/.' });
        return;
      }

      const nextPrimary =
        parsed.primaryColor && isValidHexColor(parsed.primaryColor) ? parsed.primaryColor : current.primaryColor;
      const nextAccent =
        parsed.accentColor && isValidHexColor(parsed.accentColor) ? parsed.accentColor : current.accentColor;
      const nextCoral =
        parsed.coralColor && isValidHexColor(parsed.coralColor) ? parsed.coralColor : current.coralColor;
      const nextHide = parsed.hideClassoryBranding ?? current.hideClassoryBranding;
      const nextAi = parsed.aiEnabled ?? current.aiEnabled;
      const nextSignup = parsed.allowSelfSignup ?? current.allowSelfSignup;
      const nextPlan = parsed.plan ?? current.plan;
      const nextProctoring = parsed.proctoringEnabled ?? Boolean(current.proctoringEnabled);
      const nextRetention = parsed.proctoringRetentionDays ?? current.proctoringRetentionDays ?? 30;
      const nextCodeLoop = parsed.codeLoopEnabled ?? current.codeLoopEnabled !== false;
      const nextPrivacy = parsed.privacyPolicyText ?? current.privacyPolicyText ?? '';
      const nextTerms = parsed.termsOfServiceText ?? current.termsOfServiceText ?? '';
      const nextPolicyVersion = parsed.policyVersion ?? current.policyVersion ?? '2026.1';

      try {
        await db
          .update(tenants)
          .set({
            name: nextName,
            shortName: nextShort,
            subdomain: nextSubdomain,
            logoUrl: nextLogo,
            primaryColor: nextPrimary,
            accentColor: nextAccent,
            coralColor: nextCoral,
            hideClassoryBranding: nextHide,
            aiEnabled: nextAi,
            plan: nextPlan,
            allowSelfSignup: nextSignup,
            proctoringEnabled: nextProctoring,
            proctoringRetentionDays: nextRetention,
            codeLoopEnabled: nextCodeLoop,
            privacyPolicyText: nextPrivacy,
            termsOfServiceText: nextTerms,
            policyVersion: nextPolicyVersion,
          })
          .where(eq(tenants.id, tenantId));
      } catch {
        res.status(409).json({ error: 'That subdomain is already used by another school.' });
        return;
      }

      if (nextProctoring && !current.proctoringEnabled) {
        await recordConsent({
          tenantId,
          userId: user.id,
          studentId: 'school',
          actorRole: user.role,
          scope: 'school_proctoring',
          policyVersion: nextPolicyVersion,
          consented: true,
          detail: `School leadership enabled optional consent-first proctoring (${nextRetention}-day retention).`,
        });
      }

      await logAuditEvent({
        tenantId,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'branding_and_policy_updated',
        targetType: 'tenant',
        targetId: tenantId,
        details: {
          plan: nextPlan,
          aiEnabled: nextAi,
          proctoringEnabled: nextProctoring,
          proctoringRetentionDays: nextRetention,
          policyVersion: nextPolicyVersion,
        },
      });

      const updated = await getTenantById(tenantId);
      res.json({ tenant: updated });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to update branding.' });
    }
  }
);

// Minor Privacy, Consent Records, Student Export/Deletion, Audit Logs, Scheduled Cleanup
app.get('/api/privacy/consents', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const queryStudentId = typeof req.query.studentId === 'string' ? req.query.studentId : undefined;
    if (user.role === 'student') {
      const status = await getStudentProctoringConsentStatus(user.tenantId, user.id);
      const records = await getConsentRecordsForTenant(user.tenantId, user.id);
      res.json({ records, ...status });
      return;
    }
    if (user.role === 'parent') {
      const studentId = user.linkedStudentId || 'unlinked';
      const status = await getStudentProctoringConsentStatus(user.tenantId, studentId);
      const records = user.linkedStudentId ? await getConsentRecordsForTenant(user.tenantId, user.linkedStudentId) : [];
      res.json({ records, ...status });
      return;
    }
    const records = await getConsentRecordsForTenant(user.tenantId, queryStudentId);
    res.json({ records });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load consent records.' });
  }
});

app.post('/api/privacy/consent', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(consentSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const tenant = await getTenantById(user.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'Tenant not found.' });
      return;
    }

    let targetStudentId = parsed.studentId || 'school';

    if (parsed.scope === 'school_proctoring') {
      if (user.role !== 'principal' && user.role !== 'correspondent') {
        res.status(403).json({ error: 'Only principal or correspondent can record school-level proctoring consent.' });
        return;
      }
      targetStudentId = 'school';
    } else if (parsed.scope === 'parent_proctoring') {
      if (user.role === 'parent') {
        if (!user.linkedStudentId) {
          res.status(400).json({ error: 'No student linked to this parent account yet.' });
          return;
        }
        targetStudentId = user.linkedStudentId;
      } else if (user.role === 'principal' || user.role === 'correspondent') {
        if (!parsed.studentId || parsed.studentId === 'school') {
          res.status(400).json({ error: 'Provide a studentId to record parent consent on file.' });
          return;
        }
        const stuRows = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.id, parsed.studentId), eq(users.tenantId, user.tenantId)));
        if (!stuRows[0]) {
          res.status(404).json({ error: 'Student not found in school.' });
          return;
        }
        targetStudentId = stuRows[0].id;
      } else {
        res.status(403).json({ error: 'Parent or school administrator authorization is required for minor proctoring consent.' });
        return;
      }
    } else {
      targetStudentId = user.role === 'parent' ? user.linkedStudentId || user.id : user.id;
    }

    const record = await recordConsent({
      tenantId: user.tenantId,
      userId: user.id,
      studentId: targetStudentId,
      actorRole: user.role,
      scope: parsed.scope,
      policyVersion: parsed.policyVersion || tenant.policyVersion || '2026.1',
      consented: parsed.consented,
      detail:
        parsed.detail ||
        `${parsed.scope} ${parsed.consented ? 'granted' : 'withdrawn'} by ${user.name} (${user.role})`,
    });

    await logAuditEvent({
      tenantId: user.tenantId,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'consent_recorded',
      targetType: parsed.scope,
      targetId: targetStudentId,
      details: { consented: parsed.consented, policyVersion: record.policyVersion },
    });

    res.status(201).json({ record });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to record consent.' });
  }
});

app.get('/api/privacy/students/:id/export', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const targetId = String(req.params.id);
    const isStaff = user.role === 'principal' || user.role === 'correspondent' || user.role === 'teacher';
    const isSelf = user.role === 'student' && user.id === targetId;
    const isLinkedParent = user.role === 'parent' && user.linkedStudentId === targetId;

    if (!isStaff && !isSelf && !isLinkedParent) {
      res.status(403).json({ error: 'Not authorized to export this student data.' });
      return;
    }

    const payload = await exportStudentData(user.tenantId, targetId);
    if (!payload) {
      res.status(404).json({ error: 'Student record not found in your school.' });
      return;
    }

    await logAuditEvent({
      tenantId: user.tenantId,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'student_data_exported',
      targetType: 'student',
      targetId,
    });

    res.json(payload);
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to export student data.' });
  }
});

app.delete('/api/privacy/students/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const targetId = String(req.params.id);
    const isAdmin = user.role === 'principal' || user.role === 'correspondent';
    const isSelf = user.role === 'student' && user.id === targetId;
    const isLinkedParent = user.role === 'parent' && user.linkedStudentId === targetId;

    if (!isAdmin && !isSelf && !isLinkedParent) {
      res.status(403).json({ error: 'Only principal, correspondent, linked parent, or the student may erase student data.' });
      return;
    }

    const result = await deleteStudentData(user.tenantId, targetId, user);
    if (!result.deleted) {
      res.status(404).json({ error: 'Student not found in your school.' });
      return;
    }

    res.json({ ok: true, deletedRecords: result.deletedRecords });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to erase student data.' });
  }
});

app.get(
  '/api/admin/audit-logs',
  requireAuth,
  requireRole('principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const logs = await getAuditLogsForTenant(req.authUser!.tenantId);
      res.json({ logs });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load audit logs.' });
    }
  }
);

// Cloud Scheduler authenticated retention cleanup endpoint (GCS + Cloud SQL fallback)
app.post('/api/internal/cleanup/proctoring', async (req: Request, res: Response) => {
  const expectedSecret = process.env.SCHEDULER_SECRET;
  if (!expectedSecret) {
    res.status(503).json({ error: 'SCHEDULER_SECRET is not configured on the server.' });
    return;
  }

  const authHeader = req.headers.authorization;
  const headerSecret =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : String(req.headers['x-scheduler-secret'] ?? '').trim();

  const expectedBuf = Buffer.from(expectedSecret, 'utf8');
  const providedBuf = Buffer.from(headerSecret, 'utf8');
  if (!headerSecret || expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    res.status(401).json({ error: 'Unauthorized scheduler request.' });
    return;
  }

  try {
    const summary = await purgeExpiredProctoringSnapshots();
    res.json({ ok: true, ...summary });
  } catch (err) {
    reportError(err, req, { endpoint: '/api/internal/cleanup/proctoring' });
    res.status(500).json({ error: 'Failed to execute retention cleanup.' });
  }
});

// School Directory: Staff, Teachers, Students & Parents Management
app.get(
  '/api/admin/members',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const members = await getMembersForTenant(req.authUser!.tenantId);
      const staffCount = members.filter((m) =>
        ['teacher', 'principal', 'correspondent'].includes(m.role)
      ).length;
      const studentCount = members.filter((m) => m.role === 'student').length;
      const parentCount = members.filter((m) => m.role === 'parent').length;
      res.json({ members, counts: { staffCount, studentCount, parentCount } });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load school directory.' });
    }
  }
);

app.post(
  '/api/admin/members',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(createMemberSchema, req, res);
    if (!parsed) return;

    try {
      const actor = req.authUser!;
      if (!canActorAssignRole(actor.role, parsed.role)) {
        res.status(403).json({
          error: 'Only a Principal or Correspondent can add staff, teachers, or school administrators.',
        });
        return;
      }

      const cleanEmail = parsed.email.toLowerCase();
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.tenantId, actor.tenantId), eq(users.email, cleanEmail)))
        .limit(1);
      if (existing[0]) {
        res.status(409).json({ error: 'A member with this email already exists in your school.' });
        return;
      }

      let linkedStudentId: string | null = null;
      if (parsed.role === 'parent' && parsed.studentEmail) {
        const stuRows = await db
          .select({ id: users.id })
          .from(users)
          .where(
            and(
              eq(users.tenantId, actor.tenantId),
              eq(users.email, parsed.studentEmail.toLowerCase()),
              eq(users.role, 'student')
            )
          )
          .limit(1);
        linkedStudentId = stuRows[0]?.id ?? null;
      }

      const memberId = `u_${parsed.role.slice(0, 3)}_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      const rawPassword = parsed.password || crypto.randomBytes(12).toString('base64url');
      const safeClassLabel = defaultClassLabelForRole(parsed.role, parsed.classLabel);

      const inserted = await db
        .insert(users)
        .values({
          id: memberId,
          tenantId: actor.tenantId,
          name: parsed.name.trim(),
          email: cleanEmail,
          phone: parsed.phone || '',
          passwordHash: hashPassword(rawPassword),
          role: parsed.role,
          classLabel: safeClassLabel,
          assignedClassesJson: JSON.stringify(parsed.assignedClasses ?? []),
          streakDays: parsed.role === 'student' ? 1 : 0,
          linkedStudentId,
          emailVerified: Boolean(parsed.password),
          sessionVersion: 1,
          createdAt: now,
        })
        .returning();

      if (parsed.role === 'student') {
        if (parsed.parentEmail) {
          const cleanParentEmail = parsed.parentEmail.toLowerCase();
          const existingParent = await db
            .select({ id: users.id })
            .from(users)
            .where(and(eq(users.tenantId, actor.tenantId), eq(users.email, cleanParentEmail)))
            .limit(1);
          if (existingParent[0]) {
            await db
              .update(users)
              .set({ linkedStudentId: memberId })
              .where(eq(users.id, existingParent[0].id));
          } else {
            await db.insert(users).values({
              id: `u_par_${crypto.randomUUID().slice(0, 8)}`,
              tenantId: actor.tenantId,
              name: parsed.parentName?.trim() || `Parent of ${parsed.name.trim()}`,
              email: cleanParentEmail,
              phone: '',
              passwordHash: hashPassword(crypto.randomBytes(12).toString('base64url')),
              role: 'parent',
              classLabel: `Parent · ${safeClassLabel}`,
              streakDays: 0,
              linkedStudentId: memberId,
              emailVerified: false,
              sessionVersion: 1,
              createdAt: now,
            });
          }
        }
      }

      let resetTokenPreview: string | undefined;
      if (!parsed.password) {
        const invite = await createAuthToken({
          userId: memberId,
          tenantId: actor.tenantId,
          kind: 'password_reset',
        });
        if (shouldExposeAuthTokenPreview()) {
          resetTokenPreview = invite.rawToken;
        }
      }

      await logAuditEvent({
        tenantId: actor.tenantId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'member_created',
        targetType: 'user',
        targetId: memberId,
        details: { role: parsed.role, email: cleanEmail, classLabel: safeClassLabel },
      });

      const members = await getMembersForTenant(actor.tenantId);
      res.status(201).json({
        member: mapUserRow(inserted[0]),
        members,
        ...(resetTokenPreview ? { resetTokenPreview } : {}),
      });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to add school member.' });
    }
  }
);

app.post(
  '/api/admin/members/import',
  requireAuth,
  requireRole('principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(memberCsvImportSchema, req, res);
    if (!parsed) return;

    try {
      const actor = req.authUser!;
      const lines = parsed.csv
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length === 0) {
        res.status(400).json({ error: 'CSV contains no rows.' });
        return;
      }

      const firstCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
      const hasHeader = firstCells.includes('email') || firstCells.includes('name');
      const dataLines = hasHeader ? lines.slice(1) : lines;

      const summary: CsvImportSummary = {
        importedCount: 0,
        skippedCount: 0,
        parentsLinkedCount: 0,
        errors: [],
        createdStudents: [],
      };
      const now = new Date().toISOString();

      for (let i = 0; i < dataLines.length; i++) {
        const rowNum = i + (hasHeader ? 2 : 1);
        const cells = parseCsvLine(dataLines[i]);
        const name = (cells[0] ?? '').trim();
        const email = (cells[1] ?? '').trim().toLowerCase();
        const phone = (cells[2] ?? '').trim();
        const classOrDept = (cells[3] ?? '').trim();
        const fifthCell = (cells[4] ?? '').trim();
        const roleCell = fifthCell.toLowerCase();
        const isFifthParentEmail = parsed.defaultRole === 'student' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fifthCell);
        const assignedRole: UserRole =
          roleCell === 'teacher' || roleCell === 'staff'
            ? 'teacher'
            : roleCell === 'parent'
            ? 'parent'
            : roleCell === 'principal'
            ? 'principal'
            : parsed.defaultRole;

        if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          summary.errors.push({ row: rowNum, message: 'Provide valid full name and email.' });
          continue;
        }

        const existing = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.tenantId, actor.tenantId), eq(users.email, email)))
          .limit(1);
        if (existing[0]) {
          summary.skippedCount++;
          continue;
        }

        const memberId = `u_${assignedRole.slice(0, 3)}_${crypto.randomUUID().slice(0, 8)}`;
        const safeClass = defaultClassLabelForRole(assignedRole, classOrDept);
        await db.insert(users).values({
          id: memberId,
          tenantId: actor.tenantId,
          name,
          email,
          phone,
          passwordHash: hashPassword(crypto.randomBytes(12).toString('base64url')),
          role: assignedRole,
          classLabel: safeClass,
          streakDays: assignedRole === 'student' ? 1 : 0,
          linkedStudentId: null,
          emailVerified: false,
          sessionVersion: 1,
          createdAt: now,
        });

        if (assignedRole === 'student') {
          if (isFifthParentEmail) {
            const pEmail = fifthCell.toLowerCase();
            const existingParent = await db
              .select({ id: users.id })
              .from(users)
              .where(and(eq(users.tenantId, actor.tenantId), eq(users.email, pEmail)))
              .limit(1);
            if (existingParent[0]) {
              await db
                .update(users)
                .set({ linkedStudentId: memberId })
                .where(eq(users.id, existingParent[0].id));
              summary.parentsLinkedCount++;
            } else {
              await db.insert(users).values({
                id: `u_par_${crypto.randomUUID().slice(0, 8)}`,
                tenantId: actor.tenantId,
                name: `Parent of ${name}`,
                email: pEmail,
                phone: '',
                passwordHash: hashPassword(crypto.randomBytes(12).toString('base64url')),
                role: 'parent',
                classLabel: `Parent · ${safeClass}`,
                streakDays: 0,
                linkedStudentId: memberId,
                emailVerified: false,
                sessionVersion: 1,
                createdAt: now,
              });
              summary.parentsLinkedCount++;
            }
          }
        }

        summary.importedCount++;
        summary.createdStudents.push({ id: memberId, name, email, classLabel: safeClass });
      }

      await logAuditEvent({
        tenantId: actor.tenantId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'members_csv_imported',
        targetType: 'users',
        targetId: actor.tenantId,
        details: {
          defaultRole: parsed.defaultRole,
          importedCount: summary.importedCount,
          skippedCount: summary.skippedCount,
        },
      });

      const members = await getMembersForTenant(actor.tenantId);
      res.status(201).json({ ...summary, members });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to import school directory CSV.' });
    }
  }
);

app.delete(
  '/api/admin/members/:memberId',
  requireAuth,
  requireRole('principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const actor = req.authUser!;
      const memberId = String(req.params.memberId);

      if (memberId === actor.id) {
        res.status(400).json({ error: 'You cannot remove your own active administrator account.' });
        return;
      }

      const targetRows = await db
        .select()
        .from(users)
        .where(and(eq(users.tenantId, actor.tenantId), eq(users.id, memberId)))
        .limit(1);
      const target = targetRows[0];
      if (!target) {
        res.status(404).json({ error: 'Member not found in your school.' });
        return;
      }

      if (target.role === 'principal' || target.role === 'correspondent') {
        const adminRows = await db
          .select({ total: count() })
          .from(users)
          .where(and(eq(users.tenantId, actor.tenantId), inArray(users.role, ['principal', 'correspondent'])));
        if (Number(adminRows[0]?.total ?? 0) <= 1) {
          res.status(400).json({ error: 'Cannot remove the sole administrator of this school.' });
          return;
        }
      }

      await deleteStudentData(actor.tenantId, memberId, actor);
      const members = await getMembersForTenant(actor.tenantId);
      res.json({ ok: true, members });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to remove member.' });
    }
  }
);

// Teacher Roster, Bulk CSV Student Import & Parent-Child Linking
app.get(
  '/api/teacher/students',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const students = await getStudentsForTenant(req.authUser!.tenantId);
      res.json({ students });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load school student roster.' });
    }
  }
);

app.post(
  '/api/teacher/students/import',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(csvImportSchema, req, res);
    if (!parsed) return;

    try {
      const actor = req.authUser!;
      const lines = parsed.csv
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length === 0) {
        res.status(400).json({ error: 'CSV contains no rows.' });
        return;
      }

      const firstCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
      const hasHeader = firstCells.includes('email') || firstCells.includes('name');
      const dataLines = hasHeader ? lines.slice(1) : lines;

      const summary: CsvImportSummary = {
        importedCount: 0,
        skippedCount: 0,
        parentsLinkedCount: 0,
        errors: [],
        createdStudents: [],
      };

      const now = new Date().toISOString();

      for (let i = 0; i < dataLines.length; i++) {
        const rowNum = i + (hasHeader ? 2 : 1);
        const cells = parseCsvLine(dataLines[i]);
        const name = (cells[0] ?? '').trim();
        const email = (cells[1] ?? '').trim().toLowerCase();
        const phone = (cells[2] ?? '').trim();
        const classLabel = (cells[3] ?? '').trim() || 'Class 10A';
        const parentEmail = (cells[4] ?? '').trim().toLowerCase();

        if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          summary.errors.push({ row: rowNum, message: 'Provide valid student name and email.' });
          continue;
        }

        const existing = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.tenantId, actor.tenantId), eq(users.email, email)));

        if (existing[0]) {
          summary.skippedCount++;
          continue;
        }

        const studentId = `u_stu_${crypto.randomUUID().slice(0, 8)}`;
        const tempPass = crypto.randomBytes(12).toString('base64url');
        await db.insert(users).values({
          id: studentId,
          tenantId: actor.tenantId,
          name,
          email,
          phone,
          passwordHash: hashPassword(tempPass),
          role: 'student',
          classLabel,
          streakDays: 1,
          linkedStudentId: null,
          emailVerified: false,
          sessionVersion: 1,
          createdAt: now,
        });

        const { rawToken } = await createAuthToken({
          userId: studentId,
          tenantId: actor.tenantId,
          kind: 'email_verify',
        });

        if (parentEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail)) {
          const existingParent = await db
            .select({ id: users.id })
            .from(users)
            .where(and(eq(users.tenantId, actor.tenantId), eq(users.email, parentEmail)));
          if (existingParent[0]) {
            await db
              .update(users)
              .set({ linkedStudentId: studentId })
              .where(eq(users.id, existingParent[0].id));
          } else {
            await db.insert(users).values({
              id: `u_par_${crypto.randomUUID().slice(0, 8)}`,
              tenantId: actor.tenantId,
              name: `Parent of ${name}`,
              email: parentEmail,
              phone: '',
              passwordHash: hashPassword(crypto.randomBytes(12).toString('base64url')),
              role: 'parent',
              classLabel: `Parent · ${classLabel}`,
              streakDays: 0,
              linkedStudentId: studentId,
              emailVerified: false,
              sessionVersion: 1,
              createdAt: now,
            });
          }
          summary.parentsLinkedCount++;
        }

        summary.importedCount++;
        summary.createdStudents.push({
          id: studentId,
          name,
          email,
          classLabel,
          ...(shouldExposeAuthTokenPreview() ? { verifyToken: rawToken } : {}),
        });
      }

      await logAuditEvent({
        tenantId: actor.tenantId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'students_csv_imported',
        targetType: 'users',
        targetId: actor.tenantId,
        details: {
          importedCount: summary.importedCount,
          skippedCount: summary.skippedCount,
          parentsLinkedCount: summary.parentsLinkedCount,
        },
      });

      res.status(201).json(summary);
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to import CSV roster.' });
    }
  }
);

app.post(
  '/api/teacher/parents/link',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(linkParentSchema, req, res);
    if (!parsed) return;

    try {
      const actor = req.authUser!;
      const stuRows = await db
        .select()
        .from(users)
        .where(
          and(eq(users.id, parsed.studentId), eq(users.tenantId, actor.tenantId), eq(users.role, 'student'))
        );
      const student = stuRows[0];
      if (!student) {
        res.status(404).json({ error: 'Student not found in your school.' });
        return;
      }

      const cleanParentEmail = parsed.parentEmail.toLowerCase();
      const parentRows = await db
        .select()
        .from(users)
        .where(and(eq(users.tenantId, actor.tenantId), eq(users.email, cleanParentEmail)));

      let parentRow: typeof users.$inferSelect;
      if (parentRows[0]) {
        const updated = await db
          .update(users)
          .set({ linkedStudentId: student.id, role: 'parent' })
          .where(eq(users.id, parentRows[0].id))
          .returning();
        parentRow = updated[0];
      } else {
        const inserted = await db
          .insert(users)
          .values({
            id: `u_par_${crypto.randomUUID().slice(0, 8)}`,
            tenantId: actor.tenantId,
            name: parsed.parentName || `Parent of ${student.name}`,
            email: cleanParentEmail,
            phone: parsed.parentPhone || '',
            passwordHash: hashPassword(crypto.randomBytes(12).toString('base64url')),
            role: 'parent',
            classLabel: `Parent · ${student.classLabel}`,
            streakDays: 0,
            linkedStudentId: student.id,
            emailVerified: false,
            sessionVersion: 1,
            createdAt: new Date().toISOString(),
          })
          .returning();
        parentRow = inserted[0];
      }

      await logAuditEvent({
        tenantId: actor.tenantId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'parent_linked',
        targetType: 'student',
        targetId: student.id,
        details: { parentEmail: cleanParentEmail, parentId: parentRow.id },
      });

      res.json({ ok: true, parent: mapUserRow(parentRow) });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to link parent account.' });
    }
  }
);

// Principal & Management overview
app.get(
  '/api/principal/overview',
  requireAuth,
  requireRole('principal', 'correspondent', 'teacher'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const range = req.query.range === 'month' ? 'month' : 'week';
      const data = await getPrincipalOverview(req.authUser!.tenantId, range);
      res.json(data);
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load principal overview.' });
    }
  }
);

// Parent overview
app.get(
  '/api/parent/overview',
  requireAuth,
  requireRole('parent', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await getParentOverview(req.authUser!.tenantId, req.authUser!);
      res.json(data);
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load parent overview.' });
    }
  }
);

// Student Home & Daily Practice Set
app.get('/api/student/home', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const today = new Date().toISOString().slice(0, 10);
    const [qs, recentCompletions, posts, standing, tenantTests] = await Promise.all([
      getDailyPracticeQuestions(user.tenantId),
      db
        .select()
        .from(practiceCompletions)
        .where(
          and(
            eq(practiceCompletions.tenantId, user.tenantId),
            eq(practiceCompletions.userId, user.id)
          )
        )
        .orderBy(desc(practiceCompletions.createdAt))
        .limit(10),
      getClassroomPosts(user.tenantId),
      getStudentStanding(user.tenantId, user),
      getTestsForTenant(user.tenantId),
    ]);
    const completion = recentCompletions.find((c) => c.practiceDate === today);
    const announcements = posts
      .filter((p) => p.kind === 'announcement')
      .slice(0, 5);
    const visibleExams =
      user.role === 'student'
        ? tenantTests.filter((t) => canStudentAccessExam(t, user.classLabel))
        : tenantTests;
    const nextExam = visibleExams.find((t) => t.published) ?? visibleExams[0];

    res.json({
      studentName: user.name,
      classLabel: user.classLabel,
      streakDays: user.streakDays,
      chapterTitle: qs[0]?.chapter ?? 'Chemical reactions',
      subject: 'Chemistry',
      completedToday: Boolean(completion),
      lastScore: completion ? { score: completion.score, total: completion.total } : null,
      questions: qs.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        chapter: q.chapter,
      })),
      announcements,
      unreadAnnouncementsCount: announcements.length,
      rank: standing.rank,
      points: standing.points,
      leaderboard: standing.leaderboard.slice(0, 6),
      classPerformance: projectClassPerformanceRows(
        standing.leaderboard.map((row) => ({
          id: row.userId,
          name: row.name,
          classLabel: row.classLabel,
          streakDays: row.streakDays,
          points: row.points,
        }))
      ).slice(0, 8),
      recentPractice: recentCompletions.map((c) => ({
        practiceDate: c.practiceDate,
        chapter: c.chapter,
        score: c.score,
        total: c.total,
      })),
      upcomingExamTitle: nextExam?.title ?? null,
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load student daily practice.' });
  }
});

// Student-scoped personal analytics ONLY (zero cross-student exposure)
app.get('/api/student/analytics', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const data = await getStudentAnalytics(user.tenantId, user);
    res.json(data);
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load student analytics.' });
  }
});

// Teacher Dashboard overview
app.get(
  '/api/teacher/dashboard',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const data = await getTeacherDashboardData(user.tenantId, user);
      res.json(data);
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load teacher dashboard.' });
    }
  }
);

app.post('/api/student/practice/submit', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(practiceSubmitSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const today = new Date().toISOString().slice(0, 10);
    const [qs, existing] = await Promise.all([
      getDailyPracticeQuestions(user.tenantId),
      db
        .select({ id: practiceCompletions.id })
        .from(practiceCompletions)
        .where(
          and(
            eq(practiceCompletions.tenantId, user.tenantId),
            eq(practiceCompletions.userId, user.id),
            eq(practiceCompletions.practiceDate, today)
          )
        )
        .limit(1),
    ]);

    const alreadyCompleted = Boolean(existing[0]);
    const result = scorePracticeSet(qs, parsed.selectedIndices, user.streakDays, alreadyCompleted);

    await db.insert(practiceCompletions).values({
      id: `pc_${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      userId: user.id,
      practiceDate: today,
      chapter: qs[0]?.chapter ?? 'Chemical reactions',
      score: result.score,
      total: result.total,
      createdAt: new Date().toISOString(),
    });

    if (!alreadyCompleted) {
      await db
        .update(users)
        .set({ streakDays: result.newStreakDays })
        .where(and(eq(users.id, user.id), eq(users.tenantId, user.tenantId)));
    }

    res.json(result);
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to submit daily practice.' });
  }
});

// Monk AI & legacy Clay AI compatibility routes
app.get('/api/monk/history', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const [messages, tenantLessons, driveData] = await Promise.all([
      getClayMessages(user.tenantId, user.id),
      getLessonsForTenant(user.tenantId),
      getDriveContents(user.tenantId, user),
    ]);
    res.json({
      messages,
      lessons: tenantLessons.map((l) => ({
        id: l.id,
        title: l.title,
        subject: l.subject,
        chapter: l.chapter,
        classLabel: l.classLabel,
      })),
      driveFiles: driveData.files,
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load Monk AI history.' });
  }
});

app.delete('/api/monk/history', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    await db
      .delete(clayMessages)
      .where(and(eq(clayMessages.tenantId, user.tenantId), eq(clayMessages.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to clear Monk AI history.' });
  }
});

app.post('/api/monk/ask', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(monkAskSchema, req, res);
  if (!parsed) return;

  const user = req.authUser!;
  const isStaff = ['teacher', 'principal', 'correspondent'].includes(user.role);
  const teacherOnlyModes: MonkAiMode[] = ['question_paper', 'quiz', 'teaching_material'];

  if (!isStaff && teacherOnlyModes.includes(parsed.mode)) {
    res.status(403).json({
      error: 'Question Paper, Quiz Builder, and Teaching Material modes are restricted to teachers and school staff.',
    });
    return;
  }

  try {
    const tenant = await getTenantById(user.tenantId);
    if (!tenant?.aiEnabled) {
      res.status(403).json({ error: 'Monk AI is currently turned off by your school administrator.' });
      return;
    }

    const allowed = await checkAiRateLimit(`monk:${user.tenantId}:${user.id}`);
    if (!allowed) {
      res.status(429).json({ error: 'Too many requests to Monk AI. Please wait a minute and try again.' });
      return;
    }

    const [tenantLessons, history, driveDocs] = await Promise.all([
      getLessonsForTenant(user.tenantId),
      getClayMessages(user.tenantId, user.id),
      loadAuthorizedDriveDocsForAi(user.tenantId, user, parsed.driveFileIds ?? []),
    ]);

    let answer = '';
    let sourceLesson = '';
    let quizQuestions: unknown;
    let paperDraft: unknown;

    if (isStaff && ['question_paper', 'quiz', 'teaching_material', 'chat'].includes(parsed.mode)) {
      const result = await runMonkTeacherTool({
        mode: parsed.mode as 'question_paper' | 'quiz' | 'teaching_material' | 'chat',
        prompt: parsed.prompt,
        teacherName: user.name,
        classLabel: parsed.classLabel || user.classLabel || 'Class 10',
        subject: parsed.subject || 'Science',
        chapter: parsed.chapter || 'General',
        questionCount: parsed.questionCount,
        durationMinutes: parsed.durationMinutes,
        lessons: tenantLessons,
        driveDocs,
        history,
      });
      answer = result.answer;
      sourceLesson = result.sourceLesson;
      paperDraft = result.paperDraft;
    } else {
      const result = await askMonkStudent({
        mode: (parsed.mode === 'daily_quiz' || parsed.mode === 'assignment_work'
          ? parsed.mode
          : 'chat') as 'assignment_work' | 'daily_quiz' | 'chat',
        prompt: parsed.prompt,
        studentName: user.name,
        classLabel: user.classLabel,
        subject: parsed.subject,
        chapter: parsed.chapter,
        questionCount: parsed.questionCount,
        lessons: tenantLessons,
        driveDocs,
        history,
      });
      answer = result.answer;
      sourceLesson = result.sourceLesson;
      quizQuestions = result.quizQuestions;
    }

    const now = new Date().toISOString();
    const userMsgId = `cm_${crypto.randomUUID().slice(0, 8)}`;
    const monkMsgId = `cm_${crypto.randomUUID().slice(0, 8)}`;

    await db.insert(clayMessages).values([
      {
        id: userMsgId,
        tenantId: user.tenantId,
        userId: user.id,
        role: 'student',
        text: parsed.prompt,
        sourceLesson: null,
        createdAt: now,
      },
      {
        id: monkMsgId,
        tenantId: user.tenantId,
        userId: user.id,
        role: 'monk',
        text: answer,
        sourceLesson,
        createdAt: new Date(Date.now() + 1).toISOString(),
      },
    ]);

    res.json({
      userMessage: {
        id: userMsgId,
        role: 'student',
        text: parsed.prompt,
        mode: parsed.mode,
        driveFileIds: parsed.driveFileIds,
        createdAt: now,
      },
      monkMessage: {
        id: monkMsgId,
        role: 'monk',
        text: answer,
        sourceLesson,
        mode: parsed.mode,
        driveFileIds: parsed.driveFileIds,
        createdAt: now,
      },
      quizQuestions,
      paperDraft,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI error';
    if (msg === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    if (msg === 'DRIVE_FILE_ACCESS_DENIED') {
      res.status(403).json({ error: 'You do not have permission to read one or more selected Drive files.' });
      return;
    }
    if (msg.startsWith('UNSUPPORTED_DRIVE_FILE:')) {
      const fname = msg.split(':')[1] || 'file';
      res.status(400).json({
        error: `Selected Drive file "${fname}" cannot be parsed by Monk AI. Use PDF, plain text, markdown, CSV, JSON, or image files.`,
      });
      return;
    }
    if (msg.startsWith('MISSING_DRIVE_BLOB:')) {
      res.status(404).json({ error: 'Selected Drive file contents could not be retrieved from storage.' });
      return;
    }
    reportError(err, req);
    res.status(502).json({ error: `Monk AI could not complete the request: ${msg}` });
  }
});

// Legacy /api/clay/* compatibility endpoints
app.get('/api/clay/history', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const [messages, tenantLessons] = await Promise.all([
      getClayMessages(user.tenantId, user.id),
      getLessonsForTenant(user.tenantId),
    ]);
    res.json({
      messages,
      lessons: tenantLessons.map((l) => ({
        id: l.id,
        title: l.title,
        subject: l.subject,
        chapter: l.chapter,
      })),
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load Monk AI history.' });
  }
});

app.delete('/api/clay/history', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    await db
      .delete(clayMessages)
      .where(and(eq(clayMessages.tenantId, user.tenantId), eq(clayMessages.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to clear Monk AI history.' });
  }
});

app.post('/api/clay/ask', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(clayAskSchema, req, res);
  if (!parsed) return;

  const user = req.authUser!;
  try {
    const tenant = await getTenantById(user.tenantId);
    if (!tenant?.aiEnabled) {
      res.status(403).json({ error: 'Monk AI is currently turned off by your school administrator.' });
      return;
    }

    const allowed = await checkAiRateLimit(`clay:${user.tenantId}:${user.id}`);
    if (!allowed) {
      res.status(429).json({ error: 'Too many requests to Monk AI. Please wait a minute and try again.' });
      return;
    }

    const [tenantLessons, history] = await Promise.all([
      getLessonsForTenant(user.tenantId),
      getClayMessages(user.tenantId, user.id),
    ]);

    const { answer, sourceLesson } = await askClayTutor({
      question: parsed.question,
      studentName: user.name,
      classLabel: user.classLabel,
      lessons: tenantLessons,
      history: history.map((m) => ({
        role: m.role === 'student' || m.role === 'user' ? 'student' : 'clay',
        text: m.text,
      })),
    });

    const now = new Date().toISOString();
    const studentMsgId = `cm_${crypto.randomUUID().slice(0, 8)}`;
    const clayMsgId = `cm_${crypto.randomUUID().slice(0, 8)}`;

    await db.insert(clayMessages).values([
      {
        id: studentMsgId,
        tenantId: user.tenantId,
        userId: user.id,
        role: 'student',
        text: parsed.question,
        sourceLesson: null,
        createdAt: now,
      },
      {
        id: clayMsgId,
        tenantId: user.tenantId,
        userId: user.id,
        role: 'monk',
        text: answer,
        sourceLesson,
        createdAt: new Date(Date.now() + 1).toISOString(),
      },
    ]);

    res.json({
      studentMessage: { id: studentMsgId, role: 'student', text: parsed.question, createdAt: now },
      clayMessage: { id: clayMsgId, role: 'monk', text: answer, sourceLesson, createdAt: now },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI error';
    if (msg === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    reportError(err, req);
    res.status(502).json({ error: `Monk AI could not complete the request: ${msg}` });
  }
});

// Teacher Lessons (source grounding for Monk AI & imports)
app.get('/api/teacher/lessons', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantLessons = await getLessonsForTenant(req.authUser!.tenantId);
    res.json({ lessons: tenantLessons });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load lessons.' });
  }
});

app.post(
  '/api/teacher/lessons',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(lessonCreateSchema, req, res);
    if (!parsed) return;

    try {
      const id = `les_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      await db.insert(lessons).values({
        id,
        tenantId: req.authUser!.tenantId,
        subject: parsed.subject,
        chapter: parsed.chapter,
        classLabel: parsed.classLabel,
        title: parsed.title,
        content: parsed.content,
        teacherName: req.authUser!.name,
        updatedAt: now,
      });

      const tenantLessons = await getLessonsForTenant(req.authUser!.tenantId);
      res.status(201).json({ lessons: tenantLessons });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to save lesson.' });
    }
  }
);

// Question Bank CRUD (staff) + read-only practice view (student)
app.get('/api/student/questions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const [qs, tenantTests] = await Promise.all([
      getQuestionsForTenant(user.tenantId),
      getTestsForTenant(user.tenantId),
    ]);
    const restrictedQuestionIds = new Set(tenantTests.flatMap((t) => t.questionIds));
    const safePracticeQuestions = qs.filter((q) => !restrictedQuestionIds.has(q.id));
    res.json({ questions: safePracticeQuestions });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load practice question bank.' });
  }
});

app.get(
  '/api/teacher/questions',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const qs = await getQuestionsForTenant(req.authUser!.tenantId);
      res.json({ questions: qs });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load question bank.' });
    }
  }
);

app.post(
  '/api/teacher/questions',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(questionCreateSchema, req, res);
    if (!parsed) return;

    try {
      const id = `qb_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      await db.insert(questions).values({
        id,
        tenantId: req.authUser!.tenantId,
        subject: parsed.subject,
        chapter: parsed.chapter,
        difficulty: parsed.difficulty,
        yearTag: parsed.yearTag,
        type: parsed.type,
        prompt: parsed.prompt,
        optionsJson: JSON.stringify(parsed.options),
        correctAnswer: parsed.correctAnswer,
        explanation: parsed.explanation,
        createdBy: req.authUser!.name,
        createdAt: now,
      });
      const qs = await getQuestionsForTenant(req.authUser!.tenantId);
      res.status(201).json({ id, questions: qs });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to create question.' });
    }
  }
);

app.put(
  '/api/teacher/questions/:id',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(questionUpdateSchema, req, res);
    if (!parsed) return;

    try {
      const qId = String(req.params.id);
      const tenantId = req.authUser!.tenantId;
      const existingRows = await db
        .select()
        .from(questions)
        .where(and(eq(questions.id, qId), eq(questions.tenantId, tenantId)));
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }

      await db
        .update(questions)
        .set({
          subject: parsed.subject ?? existing.subject,
          chapter: parsed.chapter ?? existing.chapter,
          difficulty: parsed.difficulty ?? existing.difficulty,
          yearTag: parsed.yearTag ?? existing.yearTag,
          type: parsed.type ?? existing.type,
          prompt: parsed.prompt ?? existing.prompt,
          optionsJson: JSON.stringify(
            parsed.options ? parsed.options : JSON.parse(existing.optionsJson || '[]')
          ),
          correctAnswer: parsed.correctAnswer ?? existing.correctAnswer,
          explanation: parsed.explanation ?? existing.explanation,
        })
        .where(and(eq(questions.id, qId), eq(questions.tenantId, tenantId)));

      invalidateTenantTestsCache(tenantId);
      const qs = await getQuestionsForTenant(tenantId);
      res.json({ questions: qs });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to update question.' });
    }
  }
);

app.delete(
  '/api/teacher/questions/:id',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const deleted = await db
        .delete(questions)
        .where(and(eq(questions.id, String(req.params.id)), eq(questions.tenantId, req.authUser!.tenantId)))
        .returning({ id: questions.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }
      invalidateTenantTestsCache(req.authUser!.tenantId);
      res.json({ ok: true });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to delete question.' });
    }
  }
);

// AI Test Generator & Published Tests
app.get(
  '/api/teacher/tests',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const allTests = await getTestsForTenant(req.authUser!.tenantId);
      res.json({ tests: allTests });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load tests.' });
    }
  }
);

app.post(
  '/api/teacher/tests/generate',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(testGenerateSchema, req, res);
    if (!parsed) return;

    const user = req.authUser!;
    try {
      const tenant = await getTenantById(user.tenantId);
      if (!tenant?.aiEnabled) {
        res.status(403).json({ error: 'AI Test Generator is turned off by your school administrator.' });
        return;
      }

      const allowed = await checkAiRateLimit(`testgen:${user.tenantId}:${user.id}`);
      if (!allowed) {
        res.status(429).json({ error: 'Rate limit exceeded. Wait a minute before generating another paper.' });
        return;
      }

      const safeTypes: QuestionType[] = parsed.questionTypes ?? ['mcq', 'fill_blank', 'descriptive'];
      const driveDocs = await loadAuthorizedDriveDocsForAi(user.tenantId, user, parsed.driveFileIds ?? []);
      const drafts = await generateTestQuestionsWithAi({
        subject: parsed.subject,
        chapter: parsed.chapter,
        classLabel: parsed.classLabel,
        sourceMaterial: parsed.sourceMaterial.slice(0, 6000),
        questionTypes: safeTypes,
        count: parsed.count,
        driveDocs,
      });
      res.json({ drafts });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI error';
      if (msg === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({
          error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (msg === 'DRIVE_FILE_ACCESS_DENIED') {
        res.status(403).json({ error: 'You do not have permission to read one or more selected Drive files.' });
        return;
      }
      if (msg.startsWith('UNSUPPORTED_DRIVE_FILE:')) {
        const fname = msg.split(':')[1] || 'file';
        res.status(400).json({
          error: `Selected Drive file "${fname}" cannot be parsed. Use PDF, plain text, markdown, CSV, JSON, or image files.`,
        });
        return;
      }
      reportError(err, req);
      res.status(502).json({ error: `AI Test Generator failed: ${msg}` });
    }
  }
);

app.post(
  '/api/teacher/tests',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(publishTestSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const now = new Date().toISOString();
      const qIds: string[] = [];
      const toInsert = parsed.drafts.map((d) => {
        const qId = `qb_${crypto.randomUUID().slice(0, 8)}`;
        qIds.push(qId);
        return {
          id: qId,
          tenantId: user.tenantId,
          subject: parsed.subject,
          chapter: parsed.chapter,
          difficulty: d.difficulty,
          yearTag: '2026 AI Draft',
          type: d.type,
          prompt: d.prompt,
          optionsJson: JSON.stringify(d.options),
          correctAnswer: d.correctAnswer,
          explanation: d.explanation,
          createdBy: user.name,
          createdAt: now,
        };
      });

      await db.insert(questions).values(toInsert);

      const testId = `test_${crypto.randomUUID().slice(0, 8)}`;
      const incomingSettings = parsed.settings as Partial<ExamSettings> | undefined;
      const examSettings: ExamSettings = {
        durationMinutes: parsed.durationMinutes,
        startAt: String(incomingSettings?.startAt ?? ''),
        endAt: String(incomingSettings?.endAt ?? ''),
        shuffleQuestions: Boolean(incomingSettings?.shuffleQuestions),
        negativeMarkFraction:
          typeof incomingSettings?.negativeMarkFraction === 'number'
            ? Math.max(0, Math.min(1, incomingSettings.negativeMarkFraction))
            : 0,
        antiCheatEnabled: incomingSettings?.antiCheatEnabled !== false,
        tabSwitchLimit: Math.max(1, Math.min(10, Number(incomingSettings?.tabSwitchLimit) || 3)),
        instructions: String(incomingSettings?.instructions ?? ''),
        sections:
          Array.isArray(incomingSettings?.sections) && incomingSettings.sections.length > 0
            ? incomingSettings.sections
            : [
                {
                  id: 'sec_1',
                  title: `Section A · ${parsed.subject}`,
                  subject: parsed.subject,
                  marksPerQuestion: 4,
                  questionIds: qIds,
                },
              ],
      };

      await db.insert(tests).values({
        id: testId,
        tenantId: user.tenantId,
        title: parsed.title,
        classLabel: parsed.classLabel,
        subject: parsed.subject,
        chapter: parsed.chapter,
        durationMinutes: parsed.durationMinutes,
        questionIdsJson: JSON.stringify(qIds),
        published: true,
        createdAt: now,
        settingsJson: JSON.stringify(examSettings),
      });

      invalidateTenantTestsCache(user.tenantId);
      const allTests = await getTestsForTenant(user.tenantId);
      res.status(201).json({ testId, tests: allTests });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to publish test.' });
    }
  }
);

// AI Grading & Post-Test Report
app.get(
  '/api/teacher/grading',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const report = await getGradingReport(req.authUser!.tenantId);
      res.json(report);
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load grading report.' });
    }
  }
);

app.post(
  '/api/teacher/grading/evaluate',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(gradingEvaluateSchema, req, res);
    if (!parsed) return;

    const user = req.authUser!;
    try {
      const tenant = await getTenantById(user.tenantId);
      if (!tenant?.aiEnabled) {
        res.status(403).json({ error: 'AI Grading is turned off by your school administrator.' });
        return;
      }

      const allowed = await checkAiRateLimit(`grade:${user.tenantId}:${user.id}`);
      if (!allowed) {
        res.status(429).json({ error: 'Rate limit exceeded. Wait a minute before grading again.' });
        return;
      }

      let subRow: typeof gradingSubmissions.$inferSelect | undefined;
      if (parsed.submissionId) {
        const rows = await db
          .select()
          .from(gradingSubmissions)
          .where(and(eq(gradingSubmissions.id, parsed.submissionId), eq(gradingSubmissions.tenantId, user.tenantId)));
        subRow = rows[0];
      }

      const qPrompt = subRow ? subRow.questionPrompt : parsed.questionPrompt ?? '';
      const refAns = subRow ? subRow.referenceAnswer : parsed.referenceAnswer ?? '';
      const stuAns = subRow ? subRow.studentAnswer : parsed.studentAnswer ?? '';
      const marks = subRow ? subRow.maxMarks : parsed.maxMarks ?? 4;

      if (!qPrompt || !stuAns) {
        res.status(400).json({ error: 'Question prompt and student answer are required.' });
        return;
      }

      const result = await gradeAnswerWithAi({
        questionPrompt: qPrompt,
        referenceAnswer: refAns,
        studentAnswer: stuAns,
        maxMarks: marks,
      });

      if (subRow && parsed.submissionId) {
        await db
          .update(gradingSubmissions)
          .set({
            awardedMarks: result.awardedMarks,
            feedback: result.feedback,
            conceptGap: result.conceptGap,
            gradedBy: 'ai',
          })
          .where(and(eq(gradingSubmissions.id, parsed.submissionId), eq(gradingSubmissions.tenantId, user.tenantId)));
      }

      const report = await getGradingReport(user.tenantId);
      res.json({ result, report });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI error';
      if (msg === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({
          error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      reportError(err, req);
      res.status(502).json({ error: `AI Grading failed: ${msg}` });
    }
  }
);

// Classrooms (Grade & Section Hubs, Announcements, Assignments, Doubt Corner)
app.get('/api/classrooms', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const [posts, tenantLessons, bankQuestions, tenantTests, completions, examAttempts, students, customSections] =
      await Promise.all([
        getClassroomPosts(user.tenantId),
        getLessonsForTenant(user.tenantId),
        getQuestionsForTenant(user.tenantId),
        getTestsForTenant(user.tenantId),
        db
          .select()
          .from(practiceCompletions)
          .where(
            and(
              eq(practiceCompletions.tenantId, user.tenantId),
              eq(practiceCompletions.userId, user.id)
            )
          )
          .orderBy(desc(practiceCompletions.createdAt))
          .limit(20),
        user.role === 'student'
          ? getExamAttemptsForTenant(user.tenantId, user.id)
          : getExamAttemptsForTenant(user.tenantId),
        getStudentsForTenant(user.tenantId),
        getClassroomSectionsForTenant(user.tenantId),
      ]);

    const activeExamQuestionIds = new Set(tenantTests.flatMap((t) => t.questionIds));
    const safeBankPyqs = bankQuestions
      .filter((q) => user.role !== 'student' || !activeExamQuestionIds.has(q.id))
      .map((q) => ({
        id: q.id,
        subject: q.subject,
        chapter: q.chapter,
        difficulty: String(q.difficulty),
        yearTag: q.yearTag,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
      }));

    const sections = buildGradeSectionClassrooms({
      role: user.role,
      userName: user.name,
      userClassLabel: user.classLabel || '',
      assignedClasses: user.assignedClasses,
      customSections: customSections.map((s) => ({
        id: s.id,
        gradeLabel: s.gradeLabel,
        sectionLabel: s.sectionLabel,
        displayName: s.classLabel,
        subjectFocus: s.subjectFocus,
        teacherName: s.createdBy,
      })),
      tenantStudents: students,
      posts,
      tests:
        user.role === 'student'
          ? tenantTests.filter((t) => canStudentAccessExam(t, user.classLabel))
          : tenantTests,
    });

    res.json({
      sections,
      posts,
      lessons: tenantLessons,
      pyqQuestions: safeBankPyqs,
      quizHistory: completions.map((c) => ({
        practiceDate: c.practiceDate,
        chapter: c.chapter,
        score: c.score,
        total: c.total,
      })),
      examAttempts,
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load classrooms.' });
  }
});

app.post(
  '/api/classrooms/sections',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(classroomSectionCreateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const gradeTrim = parsed.gradeLabel.trim();
      const secTrim = parsed.sectionLabel.trim();
      const gradeNumMatch = gradeTrim.match(/(\d{1,2})/);
      const secCharMatch = secTrim.match(/([A-Za-z0-9]+)$/);
      const classLabel =
        gradeNumMatch && secCharMatch
          ? `Class ${gradeNumMatch[1]}${secCharMatch[1].toUpperCase()}`
          : `${gradeTrim} ${secTrim}`.trim();

      const id = `csec_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      await db.insert(classroomSections).values({
        id,
        tenantId: user.tenantId,
        gradeLabel: gradeTrim,
        sectionLabel: secTrim,
        classLabel,
        subjectFocus: parsed.subjectFocus || 'All Subjects',
        createdBy: user.name,
        createdAt: now,
      });

      const [students, posts, customSections, tenantTests] = await Promise.all([
        getStudentsForTenant(user.tenantId),
        getClassroomPosts(user.tenantId),
        getClassroomSectionsForTenant(user.tenantId),
        getTestsForTenant(user.tenantId),
      ]);
      const sections = buildGradeSectionClassrooms({
        role: user.role,
        userName: user.name,
        userClassLabel: user.classLabel || '',
        assignedClasses: user.assignedClasses,
        customSections: customSections.map((s) => ({
          id: s.id,
          gradeLabel: s.gradeLabel,
          sectionLabel: s.sectionLabel,
          displayName: s.classLabel,
          subjectFocus: s.subjectFocus,
          teacherName: s.createdBy,
        })),
        tenantStudents: students,
        posts,
        tests: tenantTests,
      });
      res.status(201).json({ id, classLabel, sections });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to create classroom section.' });
    }
  }
);

app.post('/api/classrooms/posts', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(classroomPostSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const id = `post_${crypto.randomUUID().slice(0, 8)}`;
    await db.insert(classroomPosts).values({
      id,
      tenantId: user.tenantId,
      classLabel: parsed.classLabel || user.classLabel || 'Class 10',
      subject: parsed.subject || 'Science',
      kind: parsed.kind,
      authorName: user.name,
      authorRole: user.role,
      title: parsed.title,
      body: parsed.body,
      createdAt: new Date().toISOString(),
    });

    const posts = await getClassroomPosts(user.tenantId);
    res.status(201).json({ posts });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to create post.' });
  }
});

// Phase 2 & Reliability: Configurable Exams, 30s Autosave Drafts & Idempotent Submit
app.get('/api/exams', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const [allTests, attempts] = await Promise.all([
      getTestsForTenant(user.tenantId),
      user.role === 'student'
        ? getExamAttemptsForTenant(user.tenantId, user.id)
        : getExamAttemptsForTenant(user.tenantId),
    ]);

    const sanitizedTests =
      user.role === 'student'
        ? allTests
            .filter((t) => canStudentAccessExam(t, user.classLabel))
            .map((t) => sanitizeExamForStudent(t))
        : allTests;

    res.json({ exams: sanitizedTests, attempts });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load exams.' });
  }
});

app.post(
  '/api/exams',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(examCreateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const bankQs = await getQuestionsForTenant(user.tenantId);
      const bankIds = new Set(bankQs.map((q) => q.id));
      const requestedSections = parsed.sections ?? [];
      const cleanedSections = requestedSections
        .map((s, idx) => {
          const ids = s.questionIds.map(String).filter((id) => bankIds.has(id));
          return {
            id: s.id || `sec_${idx + 1}`,
            title: (s.title || `Section ${idx + 1}`).trim(),
            subject: (s.subject || parsed.subject || 'Science').trim(),
            marksPerQuestion: Math.max(1, Math.min(20, s.marksPerQuestion || 4)),
            questionIds: ids,
          };
        })
        .filter((s) => s.questionIds.length > 0);

      const flatIds =
        cleanedSections.length > 0
          ? Array.from(new Set(cleanedSections.flatMap((s) => s.questionIds)))
          : (parsed.questionIds ?? []).map(String).filter((id) => bankIds.has(id));

      if (flatIds.length === 0) {
        res.status(400).json({ error: 'Select at least one question from your school Question Bank.' });
        return;
      }

      const examSettings: ExamSettings = {
        durationMinutes: parsed.durationMinutes,
        startAt: parsed.startAt,
        endAt: parsed.endAt,
        shuffleQuestions: parsed.shuffleQuestions,
        negativeMarkFraction: parsed.negativeMarkFraction,
        antiCheatEnabled: parsed.antiCheatEnabled,
        tabSwitchLimit: parsed.tabSwitchLimit,
        instructions: parsed.instructions || '',
        sections:
          cleanedSections.length > 0
            ? cleanedSections
            : [
                {
                  id: 'sec_1',
                  title: `Section A · ${parsed.subject}`,
                  subject: parsed.subject,
                  marksPerQuestion: 4,
                  questionIds: flatIds,
                },
              ],
      };

      const testId = `test_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      await db.insert(tests).values({
        id: testId,
        tenantId: user.tenantId,
        title: parsed.title,
        classLabel: parsed.classLabel,
        subject: parsed.subject,
        chapter: parsed.chapter,
        durationMinutes: parsed.durationMinutes,
        questionIdsJson: JSON.stringify(flatIds),
        published: true,
        createdAt: now,
        settingsJson: JSON.stringify(examSettings),
      });

      invalidateTenantTestsCache(user.tenantId);
      const exams = await getTestsForTenant(user.tenantId);
      res.status(201).json({ testId, exams });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to create exam.' });
    }
  }
);

app.get('/api/exams/:id/draft', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const examId = String(req.params.id);
    const exam = await getTestByIdForTenant(user.tenantId, examId);
    if (!exam) {
      res.status(404).json({ error: 'Exam not found in your school.' });
      return;
    }
    if (user.role === 'student' && !canStudentAccessExam(exam, user.classLabel)) {
      res.status(403).json({ error: 'You do not have access to this exam.' });
      return;
    }

    const draftId = `draft_${examId}_${user.id}`;
    const rows = await db
      .select()
      .from(examDrafts)
      .where(and(eq(examDrafts.id, draftId), eq(examDrafts.tenantId, user.tenantId)));

    const row = rows[0];
    if (!row || row.submittedAttemptId) {
      res.json({ draft: null });
      return;
    }

    res.json({
      draft: {
        testId: row.testId,
        answers: JSON.parse(row.answersJson || '{}') as Record<string, string>,
        tabSwitches: row.tabSwitches,
        startedAt: row.startedAt,
        updatedAt: row.updatedAt,
        submittedAttemptId: row.submittedAttemptId ?? null,
      },
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load exam draft.' });
  }
});

app.put('/api/exams/:id/draft', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(examDraftSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const examId = String(req.params.id);
    const examExists = await getTestByIdForTenant(user.tenantId, examId);

    if (!examExists) {
      res.status(404).json({ error: 'Exam not found in your school.' });
      return;
    }
    if (user.role === 'student' && !canStudentAccessExam(examExists, user.classLabel)) {
      res.status(403).json({ error: 'You do not have access to this exam.' });
      return;
    }

    const draftId = `draft_${examId}_${user.id}`;
    const now = new Date().toISOString();
    const answersJson = JSON.stringify(parsed.answers);

    await db
      .insert(examDrafts)
      .values({
        id: draftId,
        tenantId: user.tenantId,
        testId: examId,
        userId: user.id,
        answersJson,
        tabSwitches: parsed.tabSwitches,
        startedAt: now,
        updatedAt: now,
        submittedAttemptId: null,
      })
      .onConflictDoUpdate({
        target: examDrafts.id,
        set: {
          answersJson,
          tabSwitches: parsed.tabSwitches,
          updatedAt: now,
        },
      });

    res.json({ ok: true, updatedAt: now });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to autosave exam draft.' });
  }
});

app.post('/api/exams/:id/submit', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(examSubmitSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const examId = String(req.params.id);
    const exam = await getTestByIdForTenant(user.tenantId, examId);
    if (!exam) {
      res.status(404).json({ error: 'Exam not found in your school.' });
      return;
    }
    if (user.role === 'student' && !canStudentAccessExam(exam, user.classLabel)) {
      res.status(403).json({ error: 'You do not have access to this exam.' });
      return;
    }
    const includeAnswerKeys = user.role !== 'student' || canStudentViewAnswerKeys(exam);

    const idempotencyKey = parsed.idempotencyKey?.trim() || '';
    if (idempotencyKey) {
      const existingAttRows = await db
        .select()
        .from(examAttempts)
        .where(
          and(
            eq(examAttempts.tenantId, user.tenantId),
            eq(examAttempts.userId, user.id),
            eq(examAttempts.testId, exam.id),
            eq(examAttempts.idempotencyKey, idempotencyKey)
          )
        )
        .limit(1);

      if (existingAttRows[0]) {
        const prev = existingAttRows[0];
        const prevAnswers = JSON.parse(prev.answersJson || '{}') as Record<string, string>;
        const review = buildExamReview(exam.questions, prevAnswers, includeAnswerKeys);
        const attempts = await getExamAttemptsForTenant(user.tenantId, user.role === 'student' ? user.id : undefined);
        let parsedSectionScores: Array<{ sectionTitle: string; earned: number; total: number }> = [];
        try {
          const rawScores = JSON.parse(prev.sectionScoresJson || '[]');
          if (Array.isArray(rawScores)) {
            parsedSectionScores = rawScores;
          }
        } catch {
          parsedSectionScores = [];
        }
        res.status(200).json({
          idempotentReplay: true,
          attempt: {
            id: prev.id,
            testId: prev.testId,
            testTitle: prev.testTitle,
            userId: prev.userId,
            studentName: prev.studentName,
            score: prev.score,
            maxScore: prev.maxScore,
            percentage: prev.percentage,
            correctCount: prev.correctCount,
            wrongCount: prev.wrongCount,
            tabSwitches: prev.tabSwitches,
            sectionScores: parsedSectionScores,
            submittedAt: prev.submittedAt,
          },
          review,
          attempts,
        });
        return;
      }
    }

    const settings = exam.settings!;
    const nowMs = Date.now();
    if (settings.startAt && !Number.isNaN(Date.parse(settings.startAt)) && nowMs < Date.parse(settings.startAt)) {
      res.status(403).json({ error: 'This exam window has not opened yet.' });
      return;
    }
    if (settings.endAt && !Number.isNaN(Date.parse(settings.endAt)) && nowMs > Date.parse(settings.endAt)) {
      res.status(403).json({ error: 'The scheduled window for this exam has closed.' });
      return;
    }

    const safeAnswers: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed.answers)) {
      safeAnswers[String(k)] = String(v ?? '').slice(0, 1000);
    }
    const tabSwitches = parsed.tabSwitches;

    const evaluation = evaluateExamWithSections(
      exam.questions.map((q) => ({ id: q.id, correctAnswer: q.correctAnswer })),
      safeAnswers,
      settings.sections,
      settings.negativeMarkFraction
    );

    const attemptId = `att_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    await db.insert(examAttempts).values({
      id: attemptId,
      tenantId: user.tenantId,
      testId: exam.id,
      testTitle: exam.title,
      userId: user.id,
      studentName: user.name,
      score: evaluation.earned,
      maxScore: evaluation.total,
      percentage: evaluation.percentage,
      correctCount: evaluation.correctCount,
      wrongCount: evaluation.wrongCount,
      tabSwitches,
      sectionScoresJson: JSON.stringify(evaluation.sectionScores),
      answersJson: JSON.stringify(safeAnswers),
      idempotencyKey: idempotencyKey || null,
      submittedAt: now,
    });

    const draftId = `draft_${exam.id}_${user.id}`;
    const [, attempts] = await Promise.all([
      db
        .update(examDrafts)
        .set({ submittedAttemptId: attemptId, updatedAt: now })
        .where(and(eq(examDrafts.id, draftId), eq(examDrafts.tenantId, user.tenantId))),
      getExamAttemptsForTenant(user.tenantId, user.role === 'student' ? user.id : undefined),
    ]);

    const review = buildExamReview(exam.questions, safeAnswers, includeAnswerKeys);
    res.status(201).json({
      idempotentReplay: false,
      attempt: {
        id: attemptId,
        testId: exam.id,
        testTitle: exam.title,
        userId: user.id,
        studentName: user.name,
        score: evaluation.earned,
        maxScore: evaluation.total,
        percentage: evaluation.percentage,
        correctCount: evaluation.correctCount,
        wrongCount: evaluation.wrongCount,
        tabSwitches,
        sectionScores: evaluation.sectionScores,
        submittedAt: now,
      },
      review,
      attempts,
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to submit exam.' });
  }
});

// Phase 2: Courses, Protected Chapters, Certificates & Learning Paths
app.get('/api/courses', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const [tenantCourses, paths] = await Promise.all([
      getCoursesForTenantUser(user.tenantId, user.id),
      getLearningPathsForTenantUser(user.tenantId, user.id),
    ]);
    res.json({ courses: tenantCourses, learningPaths: paths });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load courses.' });
  }
});

app.post(
  '/api/courses',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(courseCreateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const makeChapter = (input: {
        title: string;
        kind: 'video' | 'pdf' | 'notes';
        content: string;
        quizPrompt?: string;
        quizOptions?: string[];
        correctIndex?: number;
      }): CourseChapter => {
        const opts =
          input.quizOptions && input.quizOptions.length >= 2
            ? input.quizOptions
            : ['Concept holds true', 'None of the above'];
        return {
          id: `ch_${crypto.randomUUID().slice(0, 6)}`,
          title: input.title,
          kind: input.kind,
          durationLabel: input.kind === 'video' ? '10 min protected video' : '6 min study notes',
          summary: (parsed.description || input.title).slice(0, 140),
          content: input.content,
          quizQuestion: {
            prompt: input.quizPrompt || `Key takeaway check for ${input.title}?`,
            options: opts,
            correctIndex: Math.max(0, Math.min(opts.length - 1, input.correctIndex ?? 0)),
          },
        };
      };

      const chapters: CourseChapter[] = [
        makeChapter({
          title: parsed.chapterTitle,
          kind: parsed.chapterKind,
          content: parsed.chapterContent,
          quizPrompt: parsed.quizPrompt,
          quizOptions: parsed.quizOptions,
          correctIndex: parsed.correctIndex,
        }),
        ...(parsed.extraChapters ?? []).map((ex) => makeChapter(ex)),
      ];

      const id = `course_${crypto.randomUUID().slice(0, 8)}`;
      await db.insert(courses).values({
        id,
        tenantId: user.tenantId,
        title: parsed.title,
        subject: parsed.subject,
        classLabel: parsed.classLabel,
        category: parsed.category,
        description: parsed.description ?? 'School-curated module with protected chapter notes and quiz.',
        chaptersJson: JSON.stringify(chapters),
        visibility: parsed.visibility ?? 'school',
        language: parsed.language || 'English',
        instructorName: parsed.instructorName || user.name,
        published: parsed.published !== false,
        createdBy: user.name,
        createdAt: new Date().toISOString(),
      });

      const [tenantCourses, paths] = await Promise.all([
        getCoursesForTenantUser(user.tenantId, user.id),
        getLearningPathsForTenantUser(user.tenantId, user.id),
      ]);
      res.status(201).json({ id, courses: tenantCourses, learningPaths: paths });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to create course.' });
    }
  }
);

app.get(
  '/api/courses/analytics',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tenantId = req.authUser!.tenantId;
      const [courseRows, progressRows] = await Promise.all([
        db.select().from(courses).where(eq(courses.tenantId, tenantId)),
        db.select().from(courseProgress).where(eq(courseProgress.tenantId, tenantId)),
      ]);
      const analytics = computeCourseAnalytics(
        courseRows.map((c) => ({
          category: c.category,
          visibility: c.visibility,
          published: c.published,
          createdAt: c.createdAt,
        })),
        progressRows.map((p) => ({
          userId: p.userId,
          certificateIssuedAt: p.certificateIssuedAt ?? null,
        }))
      );
      res.json(analytics);
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to compute course analytics.' });
    }
  }
);

app.post('/api/courses/:id/complete-chapter', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(courseCompleteChapterSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const courseId = String(req.params.id);

    const courseRows = await db
      .select()
      .from(courses)
      .where(and(eq(courses.id, courseId), eq(courses.tenantId, user.tenantId)));
    const courseRow = courseRows[0];
    if (!courseRow) {
      res.status(404).json({ error: 'Course not found in your school.' });
      return;
    }

    const chapters = JSON.parse(courseRow.chaptersJson || '[]') as CourseChapter[];
    const chapter = chapters.find((c) => c.id === parsed.chapterId);
    if (!chapter) {
      res.status(404).json({ error: 'Chapter not found.' });
      return;
    }

    if (typeof parsed.selectedIndex === 'number' && parsed.selectedIndex !== chapter.quizQuestion.correctIndex) {
      const [tenantCourses, paths] = await Promise.all([
        getCoursesForTenantUser(user.tenantId, user.id),
        getLearningPathsForTenantUser(user.tenantId, user.id),
      ]);
      res.json({
        passed: false,
        message: 'Not quite — review the lesson notes above and try the checkpoint question again.',
        courses: tenantCourses,
        learningPaths: paths,
      });
      return;
    }

    const progRows = await db
      .select()
      .from(courseProgress)
      .where(
        and(
          eq(courseProgress.tenantId, user.tenantId),
          eq(courseProgress.courseId, courseId),
          eq(courseProgress.userId, user.id)
        )
      );
    const existingProg = progRows[0];

    const prevIds = existingProg
      ? (JSON.parse(existingProg.completedChaptersJson || '[]') as string[])
      : [];
    const nextIds = Array.from(new Set([...prevIds, chapter.id]));
    const { eligibleForCertificate } = computeCourseCompletion(chapters.length, nextIds);
    const now = new Date().toISOString();
    const certIssuedAt = existingProg?.certificateIssuedAt
      ? existingProg.certificateIssuedAt
      : eligibleForCertificate
        ? now
        : null;

    if (existingProg) {
      await db
        .update(courseProgress)
        .set({
          completedChaptersJson: JSON.stringify(nextIds),
          certificateIssuedAt: certIssuedAt,
          updatedAt: now,
        })
        .where(eq(courseProgress.id, existingProg.id));
    } else {
      await db.insert(courseProgress).values({
        id: `cp_${crypto.randomUUID().slice(0, 8)}`,
        tenantId: user.tenantId,
        courseId,
        userId: user.id,
        completedChaptersJson: JSON.stringify(nextIds),
        certificateIssuedAt: certIssuedAt,
        updatedAt: now,
      });
    }

    const [tenantCourses, paths] = await Promise.all([
      getCoursesForTenantUser(user.tenantId, user.id),
      getLearningPathsForTenantUser(user.tenantId, user.id),
    ]);
    res.json({
      passed: true,
      certificateUnlocked: eligibleForCertificate,
      message: eligibleForCertificate
        ? 'Course 100% completed! Your verifiable school certificate is ready.'
        : 'Chapter completed! Moving forward on your learning path.',
      courses: tenantCourses,
      learningPaths: paths,
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to update course progress.' });
  }
});

app.get('/api/learning-paths', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const paths = await getLearningPathsForTenantUser(user.tenantId, user.id);
    res.json({ learningPaths: paths });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load learning paths.' });
  }
});

app.post(
  '/api/learning-paths',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(learningPathCreateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const validCourses = await db
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.tenantId, user.tenantId));
      const validIds = new Set(validCourses.map((c) => c.id));
      const cleanCourseIds = parsed.courseIds.filter((id) => validIds.has(id));

      const id = `lp_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      await db.insert(learningPaths).values({
        id,
        tenantId: user.tenantId,
        title: parsed.title,
        description: parsed.description,
        credentialTitle: parsed.credentialTitle,
        courseIdsJson: JSON.stringify(cleanCourseIds),
        skillsJson: JSON.stringify(parsed.skills),
        studyDurationDays: parsed.studyDurationDays,
        pageDesign: parsed.pageDesign,
        colorPreset: parsed.colorPreset,
        published: parsed.published,
        createdAt: now,
      });

      const paths = await getLearningPathsForTenantUser(user.tenantId, user.id);
      res.status(201).json({ id, learningPaths: paths });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to create learning path.' });
    }
  }
);

app.put(
  '/api/learning-paths/:id',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(learningPathUpdateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const pathId = String(req.params.id);
      const existingRows = await db
        .select()
        .from(learningPaths)
        .where(and(eq(learningPaths.id, pathId), eq(learningPaths.tenantId, user.tenantId)));
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ error: 'Learning path not found.' });
        return;
      }

      let nextCourseIdsJson = existing.courseIdsJson;
      if (parsed.courseIds) {
        const validCourses = await db
          .select({ id: courses.id })
          .from(courses)
          .where(eq(courses.tenantId, user.tenantId));
        const validIds = new Set(validCourses.map((c) => c.id));
        nextCourseIdsJson = JSON.stringify(parsed.courseIds.filter((id) => validIds.has(id)));
      }

      await db
        .update(learningPaths)
        .set({
          title: parsed.title ?? existing.title,
          description: parsed.description ?? existing.description,
          credentialTitle: parsed.credentialTitle ?? existing.credentialTitle,
          courseIdsJson: nextCourseIdsJson,
          skillsJson: parsed.skills ? JSON.stringify(parsed.skills) : existing.skillsJson,
          studyDurationDays: parsed.studyDurationDays ?? existing.studyDurationDays,
          pageDesign: parsed.pageDesign ?? existing.pageDesign,
          colorPreset: parsed.colorPreset ?? existing.colorPreset,
          published: typeof parsed.published === 'boolean' ? parsed.published : existing.published,
        })
        .where(and(eq(learningPaths.id, pathId), eq(learningPaths.tenantId, user.tenantId)));

      const paths = await getLearningPathsForTenantUser(user.tenantId, user.id);
      res.json({ learningPaths: paths });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to update learning path.' });
    }
  }
);

app.delete(
  '/api/learning-paths/:id',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const pathId = String(req.params.id);
      const deleted = await db
        .delete(learningPaths)
        .where(and(eq(learningPaths.id, pathId), eq(learningPaths.tenantId, user.tenantId)))
        .returning({ id: learningPaths.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Learning path not found.' });
        return;
      }
      const paths = await getLearningPathsForTenantUser(user.tenantId, user.id);
      res.json({ ok: true, learningPaths: paths });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to delete learning path.' });
    }
  }
);

// Phase 2: Deep Analytics & Early-Warning Alerts
app.get(
  '/api/analytics/deep',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await getDeepAnalytics(req.authUser!.tenantId);
      res.json(data);
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load analytics.' });
    }
  }
);

app.post(
  '/api/analytics/reteach-alert',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(reteachAlertSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const existing = await db
        .select({ id: studentAlerts.id })
        .from(studentAlerts)
        .where(and(eq(studentAlerts.tenantId, user.tenantId), eq(studentAlerts.studentId, parsed.studentId)));
      if (!existing[0]) {
        await db.insert(studentAlerts).values({
          id: `al_${crypto.randomUUID().slice(0, 8)}`,
          tenantId: user.tenantId,
          studentId: parsed.studentId,
          studentName: parsed.studentName,
          teacherName: user.name,
          chapter: parsed.chapter,
          message: parsed.message ?? 'Scheduled 15-min remedial check-in',
          createdAt: new Date().toISOString(),
        });
      }

      res.json(await getDeepAnalytics(user.tenantId));
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to log reteach alert.' });
    }
  }
);

// Phase 3B: Multi-Campus Group Library & Student Transfer (Trust Office / Management)
app.get(
  '/api/group/overview',
  requireAuth,
  requireRole('correspondent', 'principal'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tenant = await getTenantById(req.authUser!.tenantId);
      if (!tenant?.groupId) {
        res.status(403).json({
          error: 'Your school is configured as an isolated single campus without a multi-campus group.',
          groupRequired: true,
        });
        return;
      }
      const data = await getGroupOverview(tenant.groupId);
      if (!data) {
        res.status(404).json({ error: 'School group not found.' });
        return;
      }
      res.json(data);
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load group overview.' });
    }
  }
);

app.post(
  '/api/group/library',
  requireAuth,
  requireRole('correspondent', 'principal'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(groupLibraryCreateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const tenant = await getTenantById(user.tenantId);
      if (!tenant?.groupId) {
        res.status(403).json({ error: 'Multi-campus group access is required.', groupRequired: true });
        return;
      }

      const validBranchRows = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.groupId, tenant.groupId));
      const validSet = new Set(validBranchRows.map((b) => b.id));
      const targetBranches = parsed.sharedToBranches.map(String).filter((id) => validSet.has(id));

      const assetId = `gla_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      await db.insert(groupLibraryAssets).values({
        id: assetId,
        groupId: tenant.groupId,
        kind: parsed.kind,
        title: parsed.title,
        subject: parsed.subject,
        classLabel: parsed.classLabel,
        summary: parsed.summary,
        sharedToBranchesJson: JSON.stringify(targetBranches),
        createdBy: user.name,
        createdAt: now,
      });

      await distributeGroupAssetToBranches({
        assetId,
        groupId: tenant.groupId,
        kind: parsed.kind,
        title: parsed.title,
        subject: parsed.subject,
        classLabel: parsed.classLabel,
        summary: parsed.summary,
        branchIds: targetBranches,
        actorName: user.name,
      });

      res.status(201).json(await getGroupOverview(tenant.groupId));
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to share group asset.' });
    }
  }
);

app.put(
  '/api/group/library/:id/share',
  requireAuth,
  requireRole('correspondent', 'principal'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(groupLibraryShareSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const tenant = await getTenantById(user.tenantId);
      if (!tenant?.groupId) {
        res.status(403).json({ error: 'Multi-campus group access is required.', groupRequired: true });
        return;
      }

      const assetId = String(req.params.id);
      const assetRows = await db
        .select()
        .from(groupLibraryAssets)
        .where(and(eq(groupLibraryAssets.id, assetId), eq(groupLibraryAssets.groupId, tenant.groupId)));
      const asset = assetRows[0];
      if (!asset) {
        res.status(404).json({ error: 'Group library item not found.' });
        return;
      }

      const validBranchRows = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.groupId, tenant.groupId));
      const validSet = new Set(validBranchRows.map((b) => b.id));
      const targetBranches = parsed.sharedToBranches.map(String).filter((id) => validSet.has(id));

      await db
        .update(groupLibraryAssets)
        .set({ sharedToBranchesJson: JSON.stringify(targetBranches) })
        .where(and(eq(groupLibraryAssets.id, assetId), eq(groupLibraryAssets.groupId, tenant.groupId)));

      await distributeGroupAssetToBranches({
        assetId,
        groupId: tenant.groupId,
        kind: asset.kind as 'course' | 'test' | 'question',
        title: asset.title,
        subject: asset.subject,
        classLabel: asset.classLabel,
        summary: asset.summary,
        branchIds: targetBranches,
        actorName: user.name,
      });

      res.json(await getGroupOverview(tenant.groupId));
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to update branch sharing.' });
    }
  }
);

app.post(
  '/api/group/transfer',
  requireAuth,
  requireRole('correspondent', 'principal'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(groupTransferSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const tenant = await getTenantById(user.tenantId);
      if (!tenant?.groupId) {
        res.status(403).json({ error: 'Multi-campus group access is required.', groupRequired: true });
        return;
      }

      const transfer = await transferStudentWithHistory(
        tenant.groupId,
        parsed.studentId,
        parsed.toTenantId,
        user.name
      );

      await logAuditEvent({
        tenantId: user.tenantId,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'student_transferred',
        targetType: 'student',
        targetId: parsed.studentId,
        details: {
          fromTenantId: transfer.fromTenantId,
          toTenantId: transfer.toTenantId,
          preservedRecordsCount: transfer.preservedRecordsCount,
        },
      });

      res.status(201).json({ transfer, overview: await getGroupOverview(tenant.groupId) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Transfer failed.' });
    }
  }
);

// Phase 3C: Classory Drive (Stateless GCS / Cloud SQL Blob Storage + Signed URLs)
app.get('/api/drive', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    res.json(await getDriveContents(user.tenantId, user));
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load Drive.' });
  }
});

app.post('/api/drive/folders', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(driveFolderSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    if (parsed.scope === 'school' && (user.role === 'student' || user.role === 'parent')) {
      res.status(403).json({ error: 'Only school staff can create shared school folders.' });
      return;
    }

    const id = `fld_${crypto.randomUUID().slice(0, 8)}`;
    await db.insert(driveFolders).values({
      id,
      tenantId: user.tenantId,
      ownerUserId: user.id,
      scope: parsed.scope,
      name: parsed.name,
      createdAt: new Date().toISOString(),
    });

    res.status(201).json(await getDriveContents(user.tenantId, user));
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to create folder.' });
  }
});

app.post('/api/drive/upload', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(driveUploadSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const cleanName = parsed.fileName.replace(/[/\\]/g, '_');
    if (parsed.scope === 'school' && (user.role === 'student' || user.role === 'parent')) {
      res.status(403).json({ error: 'Students cannot upload directly into shared school folders.' });
      return;
    }

    let fileBuffer: Buffer;
    if (typeof parsed.contentBase64 === 'string' && parsed.contentBase64.length > 0) {
      const cleanB64 = parsed.contentBase64.includes(',') ? parsed.contentBase64.split(',').pop() || '' : parsed.contentBase64;
      fileBuffer = Buffer.from(cleanB64, 'base64');
    } else {
      fileBuffer = Buffer.from(String(parsed.textContent ?? ''), 'utf8');
    }

    const check = validateDriveUpload(cleanName, parsed.mimeType, fileBuffer.byteLength);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    if (parsed.folderId) {
      const validFolder = await db
        .select({ id: driveFolders.id })
        .from(driveFolders)
        .where(
          and(
            eq(driveFolders.id, parsed.folderId),
            eq(driveFolders.tenantId, user.tenantId),
            or(eq(driveFolders.scope, 'school'), eq(driveFolders.ownerUserId, user.id))
          )
        );
      if (!validFolder[0]) {
        res.status(404).json({ error: 'Target folder not found in your Drive.' });
        return;
      }
    }

    const fileId = `drv_${crypto.randomUUID().slice(0, 8)}`;
    const objectKey = `tenants/${user.tenantId}/drive/${fileId}_${cleanName}`;
    const storageBackend = await putTenantObject({
      objectKey,
      tenantId: user.tenantId,
      mimeType: parsed.mimeType,
      buffer: fileBuffer,
    });

    await db.insert(driveFiles).values({
      id: fileId,
      tenantId: user.tenantId,
      ownerUserId: user.id,
      ownerName: user.name,
      scope: parsed.scope,
      folderId: parsed.folderId ? String(parsed.folderId) : null,
      fileName: cleanName,
      mimeType: parsed.mimeType,
      sizeBytes: fileBuffer.byteLength,
      sharedToClass: parsed.sharedToClass,
      storagePath: objectKey,
      storageBackend,
      createdAt: new Date().toISOString(),
    });

    res.status(201).json({
      fileId,
      signedUrl: signDriveUrl(fileId, user.tenantId),
      ...(await getDriveContents(user.tenantId, user)),
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to upload Drive file.' });
  }
});

app.patch('/api/drive/files/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(drivePatchSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const fileId = String(req.params.id);
    const rows = await db
      .select()
      .from(driveFiles)
      .where(and(eq(driveFiles.id, fileId), eq(driveFiles.tenantId, user.tenantId)));
    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: 'File not found in your school Drive.' });
      return;
    }

    if (row.scope === 'personal' && row.ownerUserId !== user.id) {
      res.status(403).json({ error: 'Only the owner can edit a personal Drive file.' });
      return;
    }
    if (row.scope === 'school' && (user.role === 'student' || user.role === 'parent')) {
      res.status(403).json({ error: 'Only school staff can modify shared school files.' });
      return;
    }

    const nextName = parsed.fileName ? parsed.fileName.replace(/[/\\]/g, '_') : row.fileName;
    let nextFolder: string | null = row.folderId ?? null;
    if (parsed.folderId !== undefined) {
      if (!parsed.folderId) {
        nextFolder = null;
      } else {
        const f = await db
          .select({ id: driveFolders.id })
          .from(driveFolders)
          .where(
            and(
              eq(driveFolders.id, parsed.folderId),
              eq(driveFolders.tenantId, user.tenantId),
              or(eq(driveFolders.scope, 'school'), eq(driveFolders.ownerUserId, user.id))
            )
          );
        if (!f[0]) {
          res.status(404).json({ error: 'Destination folder not found.' });
          return;
        }
        nextFolder = parsed.folderId;
      }
    }

    const nextShared = parsed.sharedToClass !== undefined ? parsed.sharedToClass : row.sharedToClass;
    await db
      .update(driveFiles)
      .set({
        fileName: nextName,
        folderId: nextFolder,
        sharedToClass: nextShared,
      })
      .where(and(eq(driveFiles.id, fileId), eq(driveFiles.tenantId, user.tenantId)));

    res.json(await getDriveContents(user.tenantId, user));
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to update Drive file.' });
  }
});

app.delete('/api/drive/files/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const fileId = String(req.params.id);
    const rows = await db
      .select()
      .from(driveFiles)
      .where(and(eq(driveFiles.id, fileId), eq(driveFiles.tenantId, user.tenantId)));
    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    if (row.scope === 'personal' && row.ownerUserId !== user.id) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    if (row.scope === 'school' && (user.role === 'student' || user.role === 'parent')) {
      res.status(403).json({ error: 'Only school staff can remove shared files.' });
      return;
    }

    await deleteTenantObject({ objectKey: row.storagePath, tenantId: user.tenantId });
    await db.delete(driveFiles).where(and(eq(driveFiles.id, fileId), eq(driveFiles.tenantId, user.tenantId)));
    res.json(await getDriveContents(user.tenantId, user));
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to delete Drive file.' });
  }
});

app.get('/api/drive/download/:id', async (req: Request, res: Response) => {
  try {
    const fileId = String(req.params.id);
    const tenantId = String(req.query.tenantId ?? '');
    const exp = Number(req.query.exp ?? 0);
    const sig = String(req.query.sig ?? '');

    if (!verifySignedDriveUrl(fileId, tenantId, exp, sig)) {
      res.status(403).json({ error: 'Invalid or expired signed Drive download URL.' });
      return;
    }

    const rows = await db
      .select()
      .from(driveFiles)
      .where(and(eq(driveFiles.id, fileId), eq(driveFiles.tenantId, tenantId)));
    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: 'Drive file not found.' });
      return;
    }

    const stored = await getTenantObject({ objectKey: row.storagePath, tenantId });
    if (!stored) {
      res.status(404).json({ error: 'Stored file missing in object storage.' });
      return;
    }

    res.setHeader('Content-Type', row.mimeType || stored.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${row.fileName.replace(/"/g, '')}"`);
    res.send(stored.buffer);
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to download Drive file.' });
  }
});

// Phase 3D: CodeLoop Coding Lab (Isolated Runner / Staff-or-Dev Mock Runner Preview)
app.get('/api/codeloop/problems', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const tenant = await getTenantById(user.tenantId);
    if (!tenant || !canAccessFeature(tenant, 'codeloop')) {
      res.status(403).json({ error: 'CodeLoop coding lab is currently turned off by your school administrator.' });
      return;
    }

    const problems = await getCodingProblemsForTenant(user.tenantId, user.role);
    const status = getCodeLoopRunnerStatus();
    res.json({
      problems,
      ...status,
      allowMockRunner: canUseMockRunner(user.role, process.env.NODE_ENV),
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load CodeLoop problems.' });
  }
});

app.post(
  '/api/codeloop/problems',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(codeLoopProblemSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const cleanCases = parsed.testCases.map((tc, idx) => ({
        id: `tc_${idx + 1}`,
        input: tc.input,
        expectedOutput: tc.expectedOutput.trim(),
        isHidden: tc.isHidden,
      }));

      const id = `code_${crypto.randomUUID().slice(0, 8)}`;
      await db.insert(codingProblems).values({
        id,
        tenantId: user.tenantId,
        title: parsed.title,
        language: parsed.language,
        difficulty: parsed.difficulty,
        classLabel: parsed.classLabel,
        prompt: parsed.prompt,
        starterCode: parsed.starterCode,
        testCasesJson: JSON.stringify(cleanCases),
        createdBy: user.name,
        createdAt: new Date().toISOString(),
      });

      res.status(201).json({
        id,
        problems: await getCodingProblemsForTenant(user.tenantId, user.role),
        ...getCodeLoopRunnerStatus(),
        allowMockRunner: canUseMockRunner(user.role, process.env.NODE_ENV),
      });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to create coding problem.' });
    }
  }
);

app.post('/api/codeloop/run', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(codeLoopRunSchema, req, res);
  if (!parsed) return;

  const user = req.authUser!;
  try {
    const tenant = await getTenantById(user.tenantId);
    if (!tenant || !canAccessFeature(tenant, 'codeloop')) {
      res.status(403).json({ error: 'CodeLoop coding lab is turned off by your school administrator.' });
      return;
    }

    const allowed = await checkAiRateLimit(`codeloop:${user.tenantId}:${user.id}`);
    if (!allowed) {
      res.status(429).json({ error: 'CodeLoop rate limit exceeded. Wait a minute before running again.' });
      return;
    }

    if (parsed.useMockRunner && !canUseMockRunner(user.role, process.env.NODE_ENV)) {
      res.status(403).json({
        error: 'Mock runner preview is restricted to school staff or development mode.',
      });
      return;
    }

    const result = await runCodeLoopSubmission({
      tenantId: user.tenantId,
      userId: user.id,
      problemId: parsed.problemId,
      language: parsed.language as CodeLanguage,
      code: parsed.code,
      useMockRunner: parsed.useMockRunner,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Code evaluation failed.' });
  }
});

// Phase 3E: Proctored Exams Add-on (Opt-in Feature Flag, Consent-First, Stateless Object Storage)
app.post('/api/proctoring/attempt', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(proctoringAttemptSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const tenant = await getTenantById(user.tenantId);
    if (!tenant || !canAccessFeature(tenant, 'proctoring')) {
      res.status(403).json({
        error: 'Proctored exams add-on is disabled by school leadership.',
        featureDisabled: true,
      });
      return;
    }

    const attemptId = `proc_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const retentionDays = tenant.proctoringRetentionDays ?? 30;
    const safeEvents: ProctorEvent[] = parsed.events.slice(0, 60).map((ev) => ({
      timestamp: ev.timestamp || now,
      type: ev.type,
      detail: (ev.detail || '').slice(0, 240),
      flagged: Boolean(ev.flagged),
    }));

    const storedSnaps: ProctoringSnapshot[] = [];
    for (let idx = 0; idx < parsed.snapshots.length; idx++) {
      const sn = parsed.snapshots[idx];
      const snapId = `snap_${attemptId}_${idx + 1}`;
      const dataUrl = sn.dataUrl || '';
      let signedUrl = '';
      if (dataUrl.startsWith('data:image/jpeg;base64,') || dataUrl.startsWith('data:image/png;base64,')) {
        const b64 = dataUrl.split(',')[1] || '';
        const buf = Buffer.from(b64, 'base64');
        if (buf.byteLength > 0 && buf.byteLength < 600_000) {
          const ext = dataUrl.includes('png') ? 'png' : 'jpg';
          const fileName = `${snapId}.${ext}`;
          const objectKey = `tenants/${user.tenantId}/proctoring/${attemptId}/${fileName}`;
          await putTenantObject({
            objectKey,
            tenantId: user.tenantId,
            mimeType: ext === 'png' ? 'image/png' : 'image/jpeg',
            buffer: buf,
            retentionDays,
          });
          signedUrl = signProctorSnapshotUrl(attemptId, fileName, user.tenantId);
        }
      }
      storedSnaps.push({
        id: snapId,
        capturedAt: sn.capturedAt || now,
        signedUrl,
        flagged: Boolean(sn.flagged),
        note: (sn.note || 'Periodic webcam frame captured with consent').slice(0, 160),
      });
    }

    const flaggedMomentsCount =
      safeEvents.filter((e) => e.flagged).length + storedSnaps.filter((s) => s.flagged).length;

    await db.insert(proctoringAttempts).values({
      id: attemptId,
      tenantId: user.tenantId,
      examId: parsed.examId,
      examTitle: parsed.examTitle,
      userId: user.id,
      studentName: user.name,
      consentGiven: true,
      retentionDays,
      flaggedMomentsCount,
      eventsJson: JSON.stringify(safeEvents),
      snapshotsJson: JSON.stringify(storedSnaps),
      reviewedStatus: flaggedMomentsCount > 0 ? 'pending' : 'cleared',
      submittedAt: now,
    });

    res.status(201).json({ id: attemptId, flaggedMomentsCount, retentionDays });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to store proctoring attempt.' });
  }
});

app.get(
  '/api/proctoring/attempts',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const [tenant, attempts] = await Promise.all([
        getTenantById(req.authUser!.tenantId),
        getProctoringAttemptsForTenant(req.authUser!.tenantId),
      ]);
      res.json({
        proctoringEnabled: Boolean(tenant?.proctoringEnabled),
        retentionDays: tenant?.proctoringRetentionDays ?? 30,
        attempts,
      });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load proctoring records.' });
    }
  }
);

app.patch(
  '/api/proctoring/attempts/:id/review',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(proctoringReviewSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const attemptId = String(req.params.id);
      const updated = await db
        .update(proctoringAttempts)
        .set({ reviewedStatus: parsed.status })
        .where(and(eq(proctoringAttempts.id, attemptId), eq(proctoringAttempts.tenantId, user.tenantId)))
        .returning({ id: proctoringAttempts.id });

      if (updated.length === 0) {
        res.status(404).json({ error: 'Proctoring record not found.' });
        return;
      }

      await logAuditEvent({
        tenantId: user.tenantId,
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'proctoring_attempt_reviewed',
        targetType: 'proctoring_attempt',
        targetId: attemptId,
        details: { reviewedStatus: parsed.status },
      });

      res.json({ attempts: await getProctoringAttemptsForTenant(user.tenantId) });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to update review status.' });
    }
  }
);

app.get('/api/proctoring/snapshot/:attemptId/:fileName', async (req: Request, res: Response) => {
  try {
    const attemptId = String(req.params.attemptId);
    const safeFile = path.basename(String(req.params.fileName));
    const queryTenantId = String(req.query.tenantId ?? '');
    const exp = Number(req.query.exp ?? 0);
    const sig = String(req.query.sig ?? '');

    let targetTenantId = '';
    if (sig && queryTenantId && verifyProctorSnapshotUrl(attemptId, safeFile, queryTenantId, exp, sig)) {
      targetTenantId = queryTenantId;
    } else {
      const resolved = await resolveSessionFromRequest(req);
      if (!resolved || !['teacher', 'principal', 'correspondent'].includes(resolved.user.role)) {
        res.status(403).json({ error: 'Valid signed snapshot URL or staff authorization required.' });
        return;
      }
      targetTenantId = resolved.user.tenantId;
    }

    const objectKey = `tenants/${targetTenantId}/proctoring/${attemptId}/${safeFile}`;
    const stored = await getTenantObject({ objectKey, tenantId: targetTenantId });
    if (!stored) {
      res.status(404).json({ error: 'Snapshot not found or expired.' });
      return;
    }

    res.setHeader('Content-Type', safeFile.endsWith('.png') ? 'image/png' : 'image/jpeg');
    res.send(stored.buffer);
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load snapshot.' });
  }
});

// Phase 2: Planners (Merged personal/school events & tasks + scheduled exams & assignments)
app.get('/api/planners', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const [customRows, tenantTests, assignmentPosts] = await Promise.all([
      db
        .select()
        .from(plannerItems)
        .where(
          and(
            eq(plannerItems.tenantId, user.tenantId),
            or(eq(plannerItems.userId, user.id), eq(plannerItems.sharedWithSchool, true))
          )
        )
        .orderBy(asc(plannerItems.scheduledDate), asc(plannerItems.startTime)),
      db.select().from(tests).where(eq(tests.tenantId, user.tenantId)),
      db
        .select()
        .from(classroomPosts)
        .where(and(eq(classroomPosts.tenantId, user.tenantId), eq(classroomPosts.kind, 'assignment'))),
    ]);

    const items: PlannerItem[] = customRows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      userId: row.userId,
      kind: row.kind === 'task' ? 'task' : 'event',
      title: row.title,
      description: row.description,
      scheduledDate: row.scheduledDate,
      startTime: row.startTime,
      endTime: row.endTime,
      sharedWithSchool: Boolean(row.sharedWithSchool),
      completed: Boolean(row.completed),
      createdAt: row.createdAt,
    }));

    for (const t of tenantTests) {
      if (user.role === 'student' && !canStudentAccessExam(t, user.classLabel)) {
        continue;
      }
      let startAt = '';
      try {
        const s = JSON.parse(t.settingsJson || '{}') as { startAt?: string };
        if (s.startAt && /^\d{4}-\d{2}-\d{2}/.test(s.startAt)) {
          startAt = s.startAt.slice(0, 10);
        }
      } catch {
        // ignore
      }
      const dateStr = startAt || (t.createdAt ? t.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10));
      items.push({
        id: `exam_${t.id}`,
        tenantId: t.tenantId,
        userId: 'school',
        kind: 'exam',
        title: `${t.title} (${t.classLabel})`,
        description: `${t.subject} · ${t.durationMinutes} min`,
        scheduledDate: dateStr,
        startTime: '10:00',
        endTime: '11:00',
        sharedWithSchool: true,
        completed: false,
        sourceRefId: t.id,
        createdAt: t.createdAt,
      });
    }

    for (const p of assignmentPosts) {
      items.push({
        id: `asg_${p.id}`,
        tenantId: p.tenantId,
        userId: 'school',
        kind: 'assignment',
        title: p.title,
        description: `${p.subject} · ${p.classLabel}`,
        scheduledDate: p.createdAt.slice(0, 10),
        startTime: '16:00',
        endTime: '17:00',
        sharedWithSchool: true,
        completed: false,
        sourceRefId: p.id,
        createdAt: p.createdAt,
      });
    }

    items.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.startTime.localeCompare(b.startTime));
    res.json({ items });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load planner items.' });
  }
});

app.post('/api/planners', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(plannerItemCreateSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const canShare = ['teacher', 'principal', 'correspondent'].includes(user.role);
    const id = `pln_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const record = {
      id,
      tenantId: user.tenantId,
      userId: user.id,
      kind: parsed.kind,
      title: parsed.title,
      description: parsed.description,
      scheduledDate: parsed.scheduledDate,
      startTime: parsed.startTime,
      endTime: parsed.endTime,
      sharedWithSchool: canShare ? Boolean(parsed.sharedWithSchool) : false,
      completed: false,
      createdAt: now,
    };
    await db.insert(plannerItems).values(record);
    res.status(201).json({ item: record });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to create planner item.' });
  }
});

app.patch('/api/planners/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(plannerItemPatchSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const itemId = String(req.params.id);
    const rows = await db
      .select()
      .from(plannerItems)
      .where(and(eq(plannerItems.id, itemId), eq(plannerItems.tenantId, user.tenantId)));
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Planner item not found.' });
      return;
    }
    const isAdmin = ['principal', 'correspondent'].includes(user.role);
    if (existing.userId !== user.id && !(isAdmin && existing.sharedWithSchool)) {
      res.status(403).json({ error: 'You can only update your own planner entries.' });
      return;
    }

    const canShare = ['teacher', 'principal', 'correspondent'].includes(user.role);
    const updated = await db
      .update(plannerItems)
      .set({
        title: parsed.title ?? existing.title,
        description: parsed.description ?? existing.description,
        scheduledDate: parsed.scheduledDate ?? existing.scheduledDate,
        startTime: parsed.startTime ?? existing.startTime,
        endTime: parsed.endTime ?? existing.endTime,
        completed: typeof parsed.completed === 'boolean' ? parsed.completed : existing.completed,
        sharedWithSchool:
          typeof parsed.sharedWithSchool === 'boolean' && canShare
            ? parsed.sharedWithSchool
            : existing.sharedWithSchool,
      })
      .where(and(eq(plannerItems.id, itemId), eq(plannerItems.tenantId, user.tenantId)))
      .returning();
    res.json({ item: updated[0] });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to update planner item.' });
  }
});

app.delete('/api/planners/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const itemId = String(req.params.id);
    const rows = await db
      .select()
      .from(plannerItems)
      .where(and(eq(plannerItems.id, itemId), eq(plannerItems.tenantId, user.tenantId)));
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Planner item not found.' });
      return;
    }
    const isAdmin = ['principal', 'correspondent'].includes(user.role);
    if (existing.userId !== user.id && !(isAdmin && existing.sharedWithSchool)) {
      res.status(403).json({ error: 'You can only delete your own planner entries.' });
      return;
    }
    await db
      .delete(plannerItems)
      .where(and(eq(plannerItems.id, itemId), eq(plannerItems.tenantId, user.tenantId)));
    res.json({ ok: true });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to delete planner item.' });
  }
});

// Phase 2: Skill Test Topic Libraries
app.get('/api/skill-topics', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.authUser!.tenantId;
    const rows = await db
      .select()
      .from(skillTopics)
      .where(eq(skillTopics.tenantId, tenantId))
      .orderBy(desc(skillTopics.createdAt));
    res.json({ topics: rows });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load skill topics.' });
  }
});

app.post(
  '/api/skill-topics',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(skillTopicCreateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const id = `sk_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      await db.insert(skillTopics).values({
        id,
        tenantId: user.tenantId,
        title: parsed.title,
        subject: parsed.subject,
        classLabel: parsed.classLabel,
        lessonsCount: parsed.lessonsCount,
        active: parsed.active,
        dailyChallengeDate: parsed.dailyChallengeDate || '',
        createdBy: user.name,
        createdAt: now,
      });
      const topics = await db
        .select()
        .from(skillTopics)
        .where(eq(skillTopics.tenantId, user.tenantId))
        .orderBy(desc(skillTopics.createdAt));
      res.status(201).json({ id, topics });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to create skill topic.' });
    }
  }
);

app.patch(
  '/api/skill-topics/:id',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(skillTopicPatchSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const topicId = String(req.params.id);
      const existingRows = await db
        .select()
        .from(skillTopics)
        .where(and(eq(skillTopics.id, topicId), eq(skillTopics.tenantId, user.tenantId)));
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ error: 'Skill topic not found.' });
        return;
      }

      await db
        .update(skillTopics)
        .set({
          title: parsed.title ?? existing.title,
          subject: parsed.subject ?? existing.subject,
          classLabel: parsed.classLabel ?? existing.classLabel,
          lessonsCount: parsed.lessonsCount ?? existing.lessonsCount,
          active: typeof parsed.active === 'boolean' ? parsed.active : existing.active,
          dailyChallengeDate:
            typeof parsed.dailyChallengeDate === 'string' ? parsed.dailyChallengeDate : existing.dailyChallengeDate,
        })
        .where(and(eq(skillTopics.id, topicId), eq(skillTopics.tenantId, user.tenantId)));

      const topics = await db
        .select()
        .from(skillTopics)
        .where(eq(skillTopics.tenantId, user.tenantId))
        .orderBy(desc(skillTopics.createdAt));
      res.json({ topics });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to update skill topic.' });
    }
  }
);

app.delete(
  '/api/skill-topics/:id',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const topicId = String(req.params.id);
      const deleted = await db
        .delete(skillTopics)
        .where(and(eq(skillTopics.id, topicId), eq(skillTopics.tenantId, user.tenantId)))
        .returning({ id: skillTopics.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Skill topic not found.' });
        return;
      }
      const topics = await db
        .select()
        .from(skillTopics)
        .where(eq(skillTopics.tenantId, user.tenantId))
        .orderBy(desc(skillTopics.createdAt));
      res.json({ ok: true, topics });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to delete skill topic.' });
    }
  }
);

// Phase 2: Profile & Settings Hub + Security Sentinel + Password Change
function parseUserPreferences(raw: string | null | undefined): UserProfilePreferences {
  const defaults: UserProfilePreferences = {
    emailNotifications: true,
    pushNotifications: false,
    language: 'English',
    showInDirectory: true,
    shareProgressWithTeachers: true,
    allowParentDigest: true,
    readNotificationIds: [],
  };
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw) as Partial<UserProfilePreferences>;
    return {
      emailNotifications: parsed.emailNotifications !== false,
      pushNotifications: Boolean(parsed.pushNotifications),
      language: typeof parsed.language === 'string' && parsed.language ? parsed.language : 'English',
      showInDirectory: parsed.showInDirectory !== false,
      shareProgressWithTeachers: parsed.shareProgressWithTeachers !== false,
      allowParentDigest: parsed.allowParentDigest !== false,
      readNotificationIds: Array.isArray(parsed.readNotificationIds)
        ? parsed.readNotificationIds.map(String).slice(-200)
        : [],
    };
  } catch {
    return defaults;
  }
}

app.get('/api/profile/settings', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const [userRows, progressRows, tenantCourses, attempts] = await Promise.all([
      db.select().from(users).where(and(eq(users.id, authUser.id), eq(users.tenantId, authUser.tenantId))),
      db
        .select()
        .from(courseProgress)
        .where(and(eq(courseProgress.tenantId, authUser.tenantId), eq(courseProgress.userId, authUser.id))),
      db.select().from(courses).where(eq(courses.tenantId, authUser.tenantId)),
      db
        .select({ id: examAttempts.id })
        .from(examAttempts)
        .where(and(eq(examAttempts.tenantId, authUser.tenantId), eq(examAttempts.userId, authUser.id))),
    ]);

    const row = userRows[0];
    if (!row) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    const courseMap = new Map(tenantCourses.map((c) => [c.id, c]));
    const certificates = progressRows
      .filter((p) => Boolean(p.certificateIssuedAt))
      .map((p) => {
        const c = courseMap.get(p.courseId);
        return {
          courseId: p.courseId,
          courseTitle: c?.title ?? 'Completed Course',
          subject: c?.subject ?? 'Academic',
          issuedAt: p.certificateIssuedAt!,
        };
      });

    const security = computeSecuritySentinelScore({
      emailVerified: Boolean(row.emailVerified),
      phoneAdded: Boolean(row.phone && row.phone.trim().length >= 6),
      strongPassword: Boolean(row.passwordHash),
    });

    res.json({
      bio: row.bio ?? '',
      location: row.location ?? '',
      designation: row.designation ?? '',
      department: row.department ?? '',
      subjectsTaught: JSON.parse(row.subjectsTaughtJson || '[]') as string[],
      assignedClasses: JSON.parse(row.assignedClassesJson || '[]') as string[],
      preferences: parseUserPreferences(row.preferencesJson),
      securityScore: security.score,
      securityChecks: security.checks,
      certificates,
      stats: {
        coursesCompleted: certificates.length,
        examsTaken: attempts.length,
        streakDays: Number(row.streakDays ?? 0),
      },
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load profile settings.' });
  }
});

app.put('/api/profile/settings', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(profileSettingsUpdateSchema, req, res);
  if (!parsed) return;

  try {
    const authUser = req.authUser!;
    const rows = await db
      .select()
      .from(users)
      .where(and(eq(users.id, authUser.id), eq(users.tenantId, authUser.tenantId)));
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    const currentPrefs = parseUserPreferences(existing.preferencesJson);
    const nextPrefs: UserProfilePreferences = {
      ...currentPrefs,
      ...(parsed.preferences ?? {}),
    };

    const updatedRows = await db
      .update(users)
      .set({
        name: parsed.name ?? existing.name,
        phone: typeof parsed.phone === 'string' ? parsed.phone : existing.phone,
        bio: typeof parsed.bio === 'string' ? parsed.bio : existing.bio,
        location: typeof parsed.location === 'string' ? parsed.location : existing.location,
        designation: typeof parsed.designation === 'string' ? parsed.designation : existing.designation,
        department: typeof parsed.department === 'string' ? parsed.department : existing.department,
        subjectsTaughtJson: parsed.subjectsTaught
          ? JSON.stringify(parsed.subjectsTaught)
          : existing.subjectsTaughtJson,
        assignedClassesJson: parsed.assignedClasses
          ? JSON.stringify(parsed.assignedClasses)
          : existing.assignedClassesJson,
        preferencesJson: JSON.stringify(nextPrefs),
      })
      .where(and(eq(users.id, authUser.id), eq(users.tenantId, authUser.tenantId)))
      .returning();

    const updated = updatedRows[0];
    res.json({
      user: mapUserRow(updated),
      bio: updated.bio,
      location: updated.location,
      designation: updated.designation,
      department: updated.department,
      subjectsTaught: JSON.parse(updated.subjectsTaughtJson || '[]') as string[],
      assignedClasses: JSON.parse(updated.assignedClassesJson || '[]') as string[],
      preferences: parseUserPreferences(updated.preferencesJson),
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to update profile settings.' });
  }
});

app.post('/api/profile/change-password', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(changePasswordSchema, req, res);
  if (!parsed) return;

  try {
    const authUser = req.authUser!;
    const rows = await db
      .select()
      .from(users)
      .where(and(eq(users.id, authUser.id), eq(users.tenantId, authUser.tenantId)));
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (!verifyPassword(parsed.currentPassword, existing.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextVersion = Number(existing.sessionVersion ?? 1) + 1;
    const updatedRows = await db
      .update(users)
      .set({
        passwordHash: hashPassword(parsed.newPassword),
        sessionVersion: nextVersion,
      })
      .where(and(eq(users.id, authUser.id), eq(users.tenantId, authUser.tenantId)))
      .returning();

    const user = mapUserRow(updatedRows[0]);
    const token = signSessionToken(user, nextVersion);
    setSessionCookie(req, res, token);

    await logAuditEvent({
      tenantId: user.tenantId,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'password_changed',
      targetType: 'user',
      targetId: user.id,
      details: { invalidatedPreviousSessions: true },
    });

    res.json({ ok: true, user, token, message: 'Password updated and previous sessions rotated.' });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

// Phase 2: Brand Studio Enquiries Inbox (Tenant isolated)
app.get(
  '/api/admin/enquiries',
  requireAuth,
  requireRole('principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tenantId = req.authUser!.tenantId;
      const rows = await db
        .select()
        .from(demoLeads)
        .where(eq(demoLeads.tenantId, tenantId))
        .orderBy(desc(demoLeads.createdAt));
      res.json({
        enquiries: rows.map((r) => ({
          id: r.id,
          tenantId: r.tenantId,
          schoolName: r.schoolName,
          contactName: r.contactName,
          phone: r.phone,
          email: r.email,
          planInterest: r.planInterest,
          notes: r.notes,
          status: r.status || 'new',
          createdAt: r.createdAt,
        })),
      });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load school enquiries.' });
    }
  }
);

app.patch(
  '/api/admin/enquiries/:id',
  requireAuth,
  requireRole('principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(enquiryStatusSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const enquiryId = String(req.params.id);
      const updatedRows = await db
        .update(demoLeads)
        .set({ status: parsed.status })
        .where(and(eq(demoLeads.id, enquiryId), eq(demoLeads.tenantId, user.tenantId)))
        .returning();

      if (updatedRows.length === 0) {
        res.status(404).json({ error: 'Enquiry not found for your school.' });
        return;
      }

      const rows = await db
        .select()
        .from(demoLeads)
        .where(eq(demoLeads.tenantId, user.tenantId))
        .orderBy(desc(demoLeads.createdAt));
      const mapLead = (r: typeof demoLeads.$inferSelect) => ({
        id: r.id,
        tenantId: r.tenantId,
        schoolName: r.schoolName,
        contactName: r.contactName,
        phone: r.phone,
        email: r.email,
        planInterest: r.planInterest,
        notes: r.notes,
        status: (r.status || 'new') as 'new' | 'contacted' | 'resolved',
        createdAt: r.createdAt,
      });
      res.json({ enquiry: mapLead(updatedRows[0]), enquiries: rows.map(mapLead) });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to update enquiry status.' });
    }
  }
);

// Phase 2: Header Notifications & Read State
app.get('/api/notifications', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const [userRows, posts, alerts, tenantTests, upcomingPlanner] = await Promise.all([
      db
        .select({ preferencesJson: users.preferencesJson })
        .from(users)
        .where(and(eq(users.id, user.id), eq(users.tenantId, user.tenantId))),
      db
        .select()
        .from(classroomPosts)
        .where(eq(classroomPosts.tenantId, user.tenantId))
        .orderBy(desc(classroomPosts.createdAt))
        .limit(10),
      ['teacher', 'principal', 'correspondent'].includes(user.role)
        ? db
            .select()
            .from(studentAlerts)
            .where(eq(studentAlerts.tenantId, user.tenantId))
            .orderBy(desc(studentAlerts.createdAt))
            .limit(6)
        : Promise.resolve([]),
      db
        .select()
        .from(tests)
        .where(and(eq(tests.tenantId, user.tenantId), eq(tests.published, true)))
        .orderBy(desc(tests.createdAt))
        .limit(5),
      db
        .select()
        .from(plannerItems)
        .where(
          and(
            eq(plannerItems.tenantId, user.tenantId),
            or(eq(plannerItems.userId, user.id), eq(plannerItems.sharedWithSchool, true))
          )
        )
        .orderBy(desc(plannerItems.createdAt))
        .limit(5),
    ]);

    const prefs = parseUserPreferences(userRows[0]?.preferencesJson);
    const readSet = new Set(prefs.readNotificationIds);

    const items: AppNotificationItem[] = [
      ...posts.map((p) => ({
        id: `notif_post_${p.id}`,
        kind: (p.kind === 'assignment' ? 'assignment' : 'announcement') as AppNotificationItem['kind'],
        title: p.title,
        body: `${p.subject} · ${p.authorName}: ${p.body.slice(0, 90)}`,
        createdAt: p.createdAt,
        read: readSet.has(`notif_post_${p.id}`),
        href: '/app/classrooms',
      })),
      ...alerts.map((a) => ({
        id: `notif_alert_${a.id}`,
        kind: 'alert' as const,
        title: `Early warning: ${a.studentName}`,
        body: `${a.chapter} · ${a.message}`,
        createdAt: a.createdAt,
        read: readSet.has(`notif_alert_${a.id}`),
        href: '/app/analytics',
      })),
      ...tenantTests
        .filter((t) => user.role !== 'student' || canStudentAccessExam(t, user.classLabel))
        .map((t) => ({
          id: `notif_test_${t.id}`,
          kind: 'exam' as const,
          title: `Exam ready: ${t.title}`,
          body: `${t.classLabel} · ${t.subject} (${t.durationMinutes} min)`,
          createdAt: t.createdAt,
          read: readSet.has(`notif_test_${t.id}`),
          href: '/app/exams',
        })),
      ...upcomingPlanner.map((pl) => ({
        id: `notif_pln_${pl.id}`,
        kind: 'planner' as const,
        title: pl.title,
        body: `Scheduled ${pl.scheduledDate} at ${pl.startTime}`,
        createdAt: pl.createdAt,
        read: readSet.has(`notif_pln_${pl.id}`),
        href: '/app/planners',
      })),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ notifications: items.slice(0, 20) });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

app.post('/api/notifications/read', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(notificationsReadSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const rows = await db
      .select({ preferencesJson: users.preferencesJson })
      .from(users)
      .where(and(eq(users.id, user.id), eq(users.tenantId, user.tenantId)));
    const prefs = parseUserPreferences(rows[0]?.preferencesJson);
    const merged = Array.from(new Set([...prefs.readNotificationIds, ...parsed.notificationIds])).slice(-200);
    prefs.readNotificationIds = merged;

    await db
      .update(users)
      .set({ preferencesJson: JSON.stringify(prefs) })
      .where(and(eq(users.id, user.id), eq(users.tenantId, user.tenantId)));

    res.json({ ok: true, readNotificationIds: merged });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to mark notifications as read.' });
  }
});

// Timetable CRUD & CSV Import
app.get('/api/timetable', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const entries = await getTimetableEntriesForUser(user.tenantId, user);
    res.json({ entries });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load timetable.' });
  }
});

app.post('/api/timetable', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(timetableEntrySchema, req, res);
  if (!parsed) return;

  const validated = validateTimetableEntryInput({
    weekday: parsed.weekday,
    periodNumber: parsed.periodNumber,
    startTime: parsed.startTime,
    endTime: parsed.endTime,
    subject: parsed.subject,
    teacherName: parsed.teacherName,
    room: parsed.room,
    classLabel: parsed.classLabel,
  });

  if (validated.valid === false) {
    res.status(400).json({ error: validated.error || 'Invalid timetable entry.' });
    return;
  }

  try {
    const user = req.authUser!;
    const id = `tt_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    await db.insert(timetableEntries).values({
      id,
      tenantId: user.tenantId,
      userId: user.id,
      classLabel: validated.entry.classLabel || user.classLabel || '',
      weekday: validated.entry.weekday,
      periodNumber: validated.entry.periodNumber,
      startTime: validated.entry.startTime,
      endTime: validated.entry.endTime,
      subject: validated.entry.subject,
      teacherName: validated.entry.teacherName,
      room: validated.entry.room,
      createdAt: now,
      updatedAt: now,
    });
    const entries = await getTimetableEntriesForUser(user.tenantId, user);
    res.status(201).json({ id, entries });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to save timetable slot.' });
  }
});

app.put('/api/timetable/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(timetableEntrySchema, req, res);
  if (!parsed) return;

  const validated = validateTimetableEntryInput({
    weekday: parsed.weekday,
    periodNumber: parsed.periodNumber,
    startTime: parsed.startTime,
    endTime: parsed.endTime,
    subject: parsed.subject,
    teacherName: parsed.teacherName,
    room: parsed.room,
    classLabel: parsed.classLabel,
  });

  if (validated.valid === false) {
    res.status(400).json({ error: validated.error || 'Invalid timetable entry.' });
    return;
  }

  try {
    const user = req.authUser!;
    const entryId = String(req.params.id);
    const rows = await db
      .select()
      .from(timetableEntries)
      .where(and(eq(timetableEntries.id, entryId), eq(timetableEntries.tenantId, user.tenantId)));
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Timetable entry not found.' });
      return;
    }

    const isStaff = ['teacher', 'principal', 'correspondent'].includes(user.role);
    if (existing.userId !== user.id && !(existing.userId === 'school' && isStaff)) {
      res.status(403).json({ error: 'You can only edit your own timetable slots.' });
      return;
    }

    await db
      .update(timetableEntries)
      .set({
        classLabel: validated.entry.classLabel || existing.classLabel,
        weekday: validated.entry.weekday,
        periodNumber: validated.entry.periodNumber,
        startTime: validated.entry.startTime,
        endTime: validated.entry.endTime,
        subject: validated.entry.subject,
        teacherName: validated.entry.teacherName,
        room: validated.entry.room,
        updatedAt: new Date().toISOString(),
      })
      .where(and(eq(timetableEntries.id, entryId), eq(timetableEntries.tenantId, user.tenantId)));

    const entries = await getTimetableEntriesForUser(user.tenantId, user);
    res.json({ entries });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to update timetable slot.' });
  }
});

app.delete('/api/timetable/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const entryId = String(req.params.id);
    const rows = await db
      .select()
      .from(timetableEntries)
      .where(and(eq(timetableEntries.id, entryId), eq(timetableEntries.tenantId, user.tenantId)));
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Timetable entry not found.' });
      return;
    }
    const isStaff = ['teacher', 'principal', 'correspondent'].includes(user.role);
    if (existing.userId !== user.id && !(existing.userId === 'school' && isStaff)) {
      res.status(403).json({ error: 'You can only delete your own timetable slots.' });
      return;
    }

    await db
      .delete(timetableEntries)
      .where(and(eq(timetableEntries.id, entryId), eq(timetableEntries.tenantId, user.tenantId)));
    const entries = await getTimetableEntriesForUser(user.tenantId, user);
    res.json({ ok: true, entries });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to delete timetable slot.' });
  }
});

app.post('/api/timetable/import', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(timetableImportSchema, req, res);
  if (!parsed) return;

  const csvResult = parseTimetableCsv(parsed.csv);
  if (csvResult.errors.length > 0 || csvResult.entries.length === 0) {
    res.status(400).json({
      error: csvResult.errors[0]?.message || 'No valid timetable rows found in CSV.',
      errors: csvResult.errors,
      validRows: csvResult.entries,
    });
    return;
  }

  try {
    const user = req.authUser!;
    const now = new Date().toISOString();

    if (parsed.replaceExisting) {
      await db
        .delete(timetableEntries)
        .where(and(eq(timetableEntries.tenantId, user.tenantId), eq(timetableEntries.userId, user.id)));
    }

    const toInsert = csvResult.entries.map((row) => ({
      id: `tt_${crypto.randomUUID().slice(0, 8)}`,
      tenantId: user.tenantId,
      userId: user.id,
      classLabel: row.classLabel || user.classLabel || '',
      weekday: row.weekday,
      periodNumber: row.periodNumber,
      startTime: row.startTime,
      endTime: row.endTime,
      subject: row.subject,
      teacherName: row.teacherName,
      room: row.room,
      createdAt: now,
      updatedAt: now,
    }));

    await db.insert(timetableEntries).values(toInsert);
    const entries = await getTimetableEntriesForUser(user.tenantId, user);
    res.status(201).json({ importedCount: toInsert.length, entries });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to import timetable CSV.' });
  }
});

// Teacher Tutoring Sessions & Remedial Study Plans
app.get(
  '/api/teacher/tutoring',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      const [sessions, students, analytics] = await Promise.all([
        getTutoringSessionsForTenant(user.tenantId),
        getStudentsForTenant(user.tenantId),
        getDeepAnalytics(user.tenantId),
      ]);
      res.json({
        sessions,
        students,
        earlyWarningStudents: analytics.earlyWarningList,
      });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to load tutoring sessions.' });
    }
  }
);

app.post(
  '/api/teacher/tutoring',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(tutoringCreateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const studentRows = await db
        .select()
        .from(users)
        .where(
          and(
            eq(users.id, parsed.studentId),
            eq(users.tenantId, user.tenantId),
            eq(users.role, 'student')
          )
        );
      const student = studentRows[0];
      if (!student) {
        res.status(404).json({ error: 'Student not found in your school.' });
        return;
      }

      let aiStudyPlan = '';
      if (parsed.generateAiStudyPlan) {
        const tenant = await getTenantById(user.tenantId);
        if (!tenant?.aiEnabled) {
          res.status(403).json({ error: 'Monk AI is turned off by your school administrator.' });
          return;
        }
        try {
          aiStudyPlan = await generateRemedialStudyPlanWithAi({
            studentName: student.name,
            classLabel: student.classLabel || 'Student',
            subject: parsed.subject,
            topic: parsed.topic,
            notes: parsed.notes,
          });
        } catch (aiErr) {
          const msg = aiErr instanceof Error ? aiErr.message : 'AI error';
          if (msg === 'GEMINI_API_KEY_MISSING') {
            res.status(503).json({
              error: 'Gemini API key is not configured on the server. Uncheck AI study plan or add GEMINI_API_KEY.',
            });
            return;
          }
          throw aiErr;
        }
      }

      const id = `tut_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      await db.insert(tutoringSessions).values({
        id,
        tenantId: user.tenantId,
        studentId: student.id,
        studentName: student.name,
        teacherId: user.id,
        teacherName: user.name,
        classLabel: student.classLabel || 'General',
        subject: parsed.subject,
        topic: parsed.topic,
        scheduledFor: parsed.scheduledFor,
        status: 'scheduled',
        notes: parsed.notes || '',
        aiStudyPlan,
        createdAt: now,
        updatedAt: now,
      });

      const sessions = await getTutoringSessionsForTenant(user.tenantId);
      res.status(201).json({ id, sessions });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to schedule tutoring session.' });
    }
  }
);

app.patch(
  '/api/teacher/tutoring/:id',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(tutoringPatchSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const sessionId = String(req.params.id);
      const rows = await db
        .select()
        .from(tutoringSessions)
        .where(and(eq(tutoringSessions.id, sessionId), eq(tutoringSessions.tenantId, user.tenantId)));
      const existing = rows[0];
      if (!existing) {
        res.status(404).json({ error: 'Tutoring session not found.' });
        return;
      }

      await db
        .update(tutoringSessions)
        .set({
          status: parsed.status ?? existing.status,
          notes: typeof parsed.notes === 'string' ? parsed.notes : existing.notes,
          aiStudyPlan: typeof parsed.aiStudyPlan === 'string' ? parsed.aiStudyPlan : existing.aiStudyPlan,
          scheduledFor: parsed.scheduledFor ?? existing.scheduledFor,
          topic: parsed.topic ?? existing.topic,
          updatedAt: new Date().toISOString(),
        })
        .where(and(eq(tutoringSessions.id, sessionId), eq(tutoringSessions.tenantId, user.tenantId)));

      const sessions = await getTutoringSessionsForTenant(user.tenantId);
      res.json({ sessions });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to update tutoring session.' });
    }
  }
);

// Global Express error handler (handles CORS rejections and unexpected errors safely)
app.use((err: Error & { status?: number }, req: Request, res: Response, _next: NextFunction) => {
  const status = err.status || 500;
  if (status >= 500) {
    reportError(err, req);
  }
  res.status(status).json({
    error: status >= 500 ? 'Internal server error.' : err.message,
  });
});

// Export SESSION_TTL_MS reference so server startup/tests know TTL
export { SESSION_TTL_MS };

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' &&
    fs.existsSync(path.join(distPath, 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Classory server listening on http://0.0.0.0:${port} (${isProd ? 'production' : 'development'})`);
  });
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js'));

if (isDirectRun && process.env.DISABLE_AUTO_LISTEN !== '1') {
  startServer().catch((err) => {
    reportError(err, undefined, { stage: 'startServer' });
    process.exit(1);
  });
}
