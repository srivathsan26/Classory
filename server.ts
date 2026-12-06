import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { and, count, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db, pool } from './src/db/index.ts';
import {
  classroomPosts,
  clayMessages,
  codingProblems,
  competitiveNotes,
  competitiveQuestions,
  courseProgress,
  courses,
  demoLeads,
  driveFiles,
  driveFolders,
  examAttempts,
  examDrafts,
  gamificationStats,
  gradingSubmissions,
  groupLibraryAssets,
  lessons,
  practiceCompletions,
  proctoringAttempts,
  questions,
  studentAlerts,
  tenants,
  tests,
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
  getClayMessages,
  getCoursesForTenantUser,
  getDailyPracticeQuestions,
  getDeepAnalytics,
  getDemoUsersForTenant,
  getExamAttemptsForTenant,
  getGamificationOverview,
  getGradingReport,
  getLearningPathsForTenantUser,
  getLessonsForTenant,
  getMembersForTenant,
  getParentOverview,
  getPrincipalOverview,
  getQuestionsForTenant,
  getStudentsForTenant,
  getTenantById,
  getTestByIdForTenant,
  getTestsForTenant,
  hashPassword,
  invalidateTenantTestsCache,
  mapTenantRow,
  mapUserRow,
  verifyPassword,
} from './server/db.ts';
import {
  adoptCompetitiveTracksIntoSchool,
  canUseMockRunner,
  distributeGroupAssetToBranches,
  getCodeLoopRunnerStatus,
  getCodingProblemsForTenant,
  getCompetitiveOverview,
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
  checkAiRateLimit,
  generateTestQuestionsWithAi,
  gradeAnswerWithAi,
} from './server/gemini.ts';
import { reportError, requestLoggerMiddleware } from './server/logger.ts';
import {
  DEFAULT_PRIVACY_POLICY,
  DEFAULT_TERMS_TEXT,
  ensureSeeded,
  isDemoModeEnabled,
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
  classroomPostSchema,
  clayAskSchema,
  codeLoopProblemSchema,
  codeLoopRunSchema,
  competitiveAdoptSchema,
  competitiveNoteUpdateSchema,
  competitiveQuestionCreateSchema,
  competitiveQuestionUpdateSchema,
  consentSchema,
  courseCompleteChapterSchema,
  courseCreateSchema,
  createMemberSchema,
  csvImportSchema,
  demoSwitchSchema,
  driveFolderSchema,
  drivePatchSchema,
  driveUploadSchema,
  examCreateSchema,
  examDraftSchema,
  examSubmitSchema,
  forgotPasswordSchema,
  gamificationWinSchema,
  googleAuthSchema,
  gradingEvaluateSchema,
  groupLibraryCreateSchema,
  groupLibraryShareSchema,
  groupTransferSchema,
  leadSchema,
  lessonCreateSchema,
  linkParentSchema,
  loginSchema,
  memberCsvImportSchema,
  practiceSubmitSchema,
  proctoringAttemptSchema,
  proctoringReviewSchema,
  publishTestSchema,
  questionCreateSchema,
  questionUpdateSchema,
  registerSchoolSchema,
  resetPasswordSchema,
  reteachAlertSchema,
  signupSchema,
  testGenerateSchema,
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
import {
  canActorAssignRole,
  defaultClassLabelForRole,
  deriveShortName,
  isSafeLogoUrlOrDataUri,
  isValidSchoolSubdomain,
  normalizeSchoolSubdomain,
} from './src/shared/schoolRegistration.ts';
import type {
  CodeLanguage,
  CompetitiveTrackId,
  CourseChapter,
  CsvImportSummary,
  ExamSettings,
  ProctorEvent,
  ProctoringSnapshot,
  QuestionType,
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
    const demoMode = isDemoModeEnabled();
    const visible = all
      .filter((t) => demoMode || !t.isDemo)
      .map((t) => ({
        ...t,
        needsAdminSetup: !t.isDemo && !adminsPerTenant.has(t.id),
      }));
    res.json({ tenants: visible, demoMode });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load schools.' });
  }
});

// Single-school context resolution (no multi-school directory exposed to end users)
app.get('/api/public/school-context', async (req: Request, res: Response) => {
  try {
    const demoMode = isDemoModeEnabled();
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
      if (rows[0] && (!rows[0].isDemo || demoMode)) {
        matchedRow = rows[0];
      }
    }

    if (!matchedRow) {
      res.json({ resolved: false, school: null, demoMode });
      return;
    }

    const adminRows = await db
      .select({ total: count() })
      .from(users)
      .where(and(eq(users.tenantId, matchedRow.id), inArray(users.role, ['principal', 'correspondent'])));

    res.json({
      resolved: true,
      demoMode,
      school: {
        ...mapTenantRow(matchedRow),
        needsAdminSetup: !matchedRow.isDemo && Number(adminRows[0]?.total ?? 0) === 0,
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
    const tenantId = typeof req.query.tenantId === 'string' && req.query.tenantId ? req.query.tenantId : 'tenant_st_marys';
    const tenant = await getTenantById(tenantId);
    if (!tenant || (tenant.isDemo && !isDemoModeEnabled())) {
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

app.get('/api/public/demo-users', async (req: Request, res: Response) => {
  if (!isDemoModeEnabled()) {
    res.status(404).json({ error: 'Demo mode is disabled.' });
    return;
  }
  try {
    const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : 'tenant_demo';
    const tenant = await getTenantById(tenantId);
    if (!tenant || !tenant.isDemo) {
      res.status(404).json({ error: 'Demo profiles are only available on the isolated demo sandbox tenant.' });
      return;
    }
    const demoUsers = await getDemoUsersForTenant(tenant.id);
    res.json({ tenant, users: demoUsers });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load demo profiles.' });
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
    await db.insert(demoLeads).values({
      id,
      schoolName: parsed.schoolName,
      contactName: parsed.contactName,
      phone: parsed.phone,
      email: parsed.email.toLowerCase(),
      planInterest: parsed.planInterest,
      notes: parsed.notes,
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
    if (!tenant || (tenant.isDemo && !isDemoModeEnabled())) {
      res.status(404).json({ error: 'School tenant not found.' });
      return;
    }
    if (tenant.isDemo) {
      res.status(403).json({ error: 'Cannot bootstrap an admin on the demo sandbox tenant.' });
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
    if (!tenant || (tenant.isDemo && !isDemoModeEnabled())) {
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
      resolvedTenantId = 'tenant_st_marys';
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

app.post('/api/auth/demo-switch', async (req: Request, res: Response) => {
  if (!isDemoModeEnabled()) {
    res.status(404).json({ error: 'Demo mode is disabled.' });
    return;
  }
  const parsed = validateBody(demoSwitchSchema, req, res);
  if (!parsed) return;

  try {
    const tenant = await getTenantById(parsed.tenantId);
    if (!tenant || !tenant.isDemo) {
      res.status(403).json({ error: 'Demo switching is only allowed on the isolated demo sandbox tenant.' });
      return;
    }

    const rows = await db
      .select()
      .from(users)
      .where(and(eq(users.id, parsed.userId), eq(users.tenantId, tenant.id)));

    if (!rows[0]) {
      res.status(404).json({ error: 'Demo user not found in demo sandbox.' });
      return;
    }

    const user = mapUserRow(rows[0]);
    const token = signSessionToken(user, Number(rows[0].sessionVersion ?? 1));
    setSessionCookie(req, res, token);
    res.json({ user, tenant, token });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Could not switch demo profile.' });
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
    if (!tenant || (tenant.isDemo && !isDemoModeEnabled())) {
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

    if (parsed.role === 'student') {
      await db.insert(gamificationStats).values({
        id: `gam_${crypto.randomUUID().slice(0, 8)}`,
        tenantId: tenant.id,
        userId: id,
        xp: 0,
        gamesWon: 0,
        trophiesJson: '[]',
        updatedAt: now,
      });
    }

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
          streakDays: parsed.role === 'student' ? 1 : 0,
          linkedStudentId,
          emailVerified: Boolean(parsed.password),
          sessionVersion: 1,
          createdAt: now,
        })
        .returning();

      if (parsed.role === 'student') {
        await db.insert(gamificationStats).values({
          id: `gam_${crypto.randomUUID().slice(0, 8)}`,
          tenantId: actor.tenantId,
          userId: memberId,
          xp: 0,
          gamesWon: 0,
          trophiesJson: '[]',
          updatedAt: now,
        });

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
          await db.insert(gamificationStats).values({
            id: `gam_${crypto.randomUUID().slice(0, 8)}`,
            tenantId: actor.tenantId,
            userId: memberId,
            xp: 0,
            gamesWon: 0,
            trophiesJson: '[]',
            updatedAt: now,
          });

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

        await db.insert(gamificationStats).values({
          id: `gam_${crypto.randomUUID().slice(0, 8)}`,
          tenantId: actor.tenantId,
          userId: studentId,
          xp: 0,
          gamesWon: 0,
          trophiesJson: '[]',
          updatedAt: now,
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
    const [qs, recentCompletions, posts, gamification, tenantTests] = await Promise.all([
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
      getGamificationOverview(user.tenantId, user),
      getTestsForTenant(user.tenantId),
    ]);
    const completion = recentCompletions.find((c) => c.practiceDate === today);
    const announcements = posts
      .filter((p) => p.kind === 'announcement')
      .slice(0, 5);
    const nextExam = tenantTests.find((t) => t.published) ?? tenantTests[0];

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
      rank: gamification.rank,
      xp: gamification.xp,
      leaderboard: gamification.leaderboard.slice(0, 6),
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

// Clay AI Tutor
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
    res.status(500).json({ error: 'Failed to load Clay AI history.' });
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
    res.status(500).json({ error: 'Failed to clear Clay AI history.' });
  }
});

app.post('/api/clay/ask', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(clayAskSchema, req, res);
  if (!parsed) return;

  const user = req.authUser!;
  try {
    const tenant = await getTenantById(user.tenantId);
    if (!tenant?.aiEnabled) {
      res.status(403).json({ error: 'Clay AI is currently turned off by your school administrator.' });
      return;
    }

    const allowed = await checkAiRateLimit(`clay:${user.tenantId}:${user.id}`);
    if (!allowed) {
      res.status(429).json({ error: 'Too many requests to Clay AI. Please wait a minute and try again.' });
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
      history,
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
        role: 'clay',
        text: answer,
        sourceLesson,
        createdAt: new Date(Date.now() + 1).toISOString(),
      },
    ]);

    res.json({
      studentMessage: { id: studentMsgId, role: 'student', text: parsed.question, createdAt: now },
      clayMessage: { id: clayMsgId, role: 'clay', text: answer, sourceLesson, createdAt: now },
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
    res.status(502).json({ error: `Clay AI could not complete the request: ${msg}` });
  }
});

// Teacher Lessons (source grounding for Clay AI & imports)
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

// Question Bank CRUD (tenant isolated)
app.get('/api/teacher/questions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const qs = await getQuestionsForTenant(req.authUser!.tenantId);
    res.json({ questions: qs });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load question bank.' });
  }
});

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
app.get('/api/teacher/tests', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const allTests = await getTestsForTenant(req.authUser!.tenantId);
    res.json({ tests: allTests });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load tests.' });
  }
});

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
      const drafts = await generateTestQuestionsWithAi({
        subject: parsed.subject,
        chapter: parsed.chapter,
        classLabel: parsed.classLabel,
        sourceMaterial: parsed.sourceMaterial.slice(0, 6000),
        questionTypes: safeTypes,
        count: parsed.count,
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

// Classrooms (Announcements, Assignments, Doubt Corner)
app.get('/api/classrooms', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const [posts, tenantLessons, bankQuestions, tenantTests, tenant, completions, examAttempts] =
      await Promise.all([
        getClassroomPosts(user.tenantId),
        getLessonsForTenant(user.tenantId),
        getQuestionsForTenant(user.tenantId),
        getTestsForTenant(user.tenantId),
        getTenantById(user.tenantId),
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

    let competitiveNotes: Array<{
      id: string;
      track: string;
      subject: string;
      chapter: string;
      title: string;
      ncertMapping: string;
      summary: string;
      content: string;
    }> = [];
    let competitivePyqs: typeof safeBankPyqs = [];

    if (tenant?.plan === 'enterprise_premium') {
      const comp = await getCompetitiveOverview(tenant);
      competitiveNotes = comp.notes.map((n) => ({
        id: n.id,
        track: n.track,
        subject: n.subject,
        chapter: n.chapter,
        title: n.title,
        ncertMapping: n.ncertMapping,
        summary: n.summary,
        content: n.content,
      }));
      competitivePyqs = comp.questions.map((cq) => ({
        id: cq.id,
        subject: cq.subject,
        chapter: cq.chapter,
        difficulty: String(cq.difficulty),
        yearTag: cq.yearTag,
        type: 'mcq',
        prompt: cq.prompt,
        options: cq.options,
        correctAnswer: cq.correctAnswer,
        explanation: cq.solution,
      }));
    }

    res.json({
      posts,
      lessons: tenantLessons,
      pyqQuestions: [...safeBankPyqs, ...competitivePyqs],
      competitiveNotes,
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
        ? allTests.map((t) => ({
            ...t,
            questions: t.questions.map((q) => ({
              ...q,
              correctAnswer: '',
              explanation: '',
            })),
          }))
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
        const review = exam.questions.map((q) => {
          const given = (prevAnswers[q.id] ?? '').trim();
          return {
            questionId: q.id,
            prompt: q.prompt,
            givenAnswer: given,
            correctAnswer: q.correctAnswer,
            isCorrect: Boolean(given) && given.toLowerCase() === q.correctAnswer.trim().toLowerCase(),
            explanation: q.explanation,
          };
        });
        const attempts = await getExamAttemptsForTenant(user.tenantId, user.role === 'student' ? user.id : undefined);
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
            sectionScores: JSON.parse(prev.sectionScoresJson || '[]'),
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
    const [, , attempts] = await Promise.all([
      db
        .update(examDrafts)
        .set({ submittedAttemptId: attemptId, updatedAt: now })
        .where(and(eq(examDrafts.id, draftId), eq(examDrafts.tenantId, user.tenantId))),
      db
        .update(gamificationStats)
        .set({ xp: sql`${gamificationStats.xp} + 25`, updatedAt: now })
        .where(and(eq(gamificationStats.tenantId, user.tenantId), eq(gamificationStats.userId, user.id))),
      getExamAttemptsForTenant(user.tenantId, user.role === 'student' ? user.id : undefined),
    ]);

    const review = exam.questions.map((q) => {
      const given = (safeAnswers[q.id] ?? '').trim();
      return {
        questionId: q.id,
        prompt: q.prompt,
        givenAnswer: given,
        correctAnswer: q.correctAnswer,
        isCorrect: Boolean(given) && given.toLowerCase() === q.correctAnswer.trim().toLowerCase(),
        explanation: q.explanation,
      };
    });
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
      const opts =
        parsed.quizOptions && parsed.quizOptions.length >= 2
          ? parsed.quizOptions
          : ['Concept holds true', 'None of the above'];
      const ch: CourseChapter = {
        id: `ch_${crypto.randomUUID().slice(0, 6)}`,
        title: parsed.chapterTitle,
        kind: parsed.chapterKind,
        durationLabel: parsed.chapterKind === 'video' ? '10 min protected video' : '6 min study notes',
        summary: (parsed.description || parsed.chapterTitle).slice(0, 140),
        content: parsed.chapterContent,
        quizQuestion: {
          prompt: parsed.quizPrompt || `Key takeaway check for ${parsed.chapterTitle}?`,
          options: opts,
          correctIndex: Math.max(0, Math.min(opts.length - 1, parsed.correctIndex ?? 0)),
        },
      };

      const id = `course_${crypto.randomUUID().slice(0, 8)}`;
      await db.insert(courses).values({
        id,
        tenantId: user.tenantId,
        title: parsed.title,
        subject: parsed.subject,
        classLabel: parsed.classLabel,
        category: parsed.category,
        description: parsed.description ?? 'School-curated module with protected chapter notes and quiz.',
        chaptersJson: JSON.stringify([ch]),
        createdBy: user.name,
        createdAt: new Date().toISOString(),
      });

      const [tenantCourses, paths] = await Promise.all([
        getCoursesForTenantUser(user.tenantId, user.id),
        getLearningPathsForTenantUser(user.tenantId, user.id),
      ]);
      res.status(201).json({ courses: tenantCourses, learningPaths: paths });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to create course.' });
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

// Phase 2: Gamification & Brain Games
app.get('/api/gamification', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    res.json(await getGamificationOverview(user.tenantId, user));
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load gamification overview.' });
  }
});

app.post('/api/gamification/win', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const parsed = validateBody(gamificationWinSchema, req, res);
  if (!parsed) return;

  try {
    const user = req.authUser!;
    const game = parsed.game;
    const overviewBefore = await getGamificationOverview(user.tenantId, user);
    const rows = await db
      .select()
      .from(gamificationStats)
      .where(and(eq(gamificationStats.tenantId, user.tenantId), eq(gamificationStats.userId, user.id)));
    const row = rows[0];

    const xpReward = game === 'sudoku' ? 40 : game === 'logic' ? 35 : 30;
    const nextXp = (row?.xp ?? overviewBefore.xp) + xpReward;
    const nextWins = (row?.gamesWon ?? 0) + 1;
    const trophies = new Set(JSON.parse(row?.trophiesJson || '[]') as string[]);
    trophies.add('first_win');
    if (game === 'sudoku') trophies.add('sudoku_pro');
    if (game === 'memory') trophies.add('memory_ace');
    if (nextXp >= 500) trophies.add('xp_500');

    if (row) {
      await db
        .update(gamificationStats)
        .set({
          xp: nextXp,
          gamesWon: nextWins,
          trophiesJson: JSON.stringify(Array.from(trophies)),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(gamificationStats.id, row.id));
    }

    res.json({
      xpEarned: xpReward,
      overview: await getGamificationOverview(user.tenantId, user),
    });
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to record win.' });
  }
});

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

// Phase 3A: NEET & JEE Content Library (Premium Feature Gated)
app.get('/api/competitive', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenant = await getTenantById(req.authUser!.tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'School tenant not found.' });
      return;
    }
    if (!canAccessFeature(tenant, 'neet_jee')) {
      res.status(403).json({
        error: 'NEET & JEE Content Library is part of the Enterprise Premium plan.',
        upgradeRequired: true,
        premiumActive: false,
      });
      return;
    }
    res.json(await getCompetitiveOverview(tenant));
  } catch (err) {
    reportError(err, req);
    res.status(500).json({ error: 'Failed to load NEET & JEE library.' });
  }
});

app.post(
  '/api/competitive/adopt',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(competitiveAdoptSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const tenant = await getTenantById(user.tenantId);
      if (!tenant || !canAccessFeature(tenant, 'neet_jee')) {
        res.status(403).json({ error: 'Enterprise Premium is required to adopt NEET/JEE tracks.', upgradeRequired: true });
        return;
      }

      const outcome = await adoptCompetitiveTracksIntoSchool(tenant.id, parsed.tracks, user.name);
      res.json({
        ...outcome,
        overview: await getCompetitiveOverview(tenant),
      });
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to adopt competitive tracks.' });
    }
  }
);

app.put(
  '/api/competitive/notes/:id',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(competitiveNoteUpdateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const tenant = await getTenantById(user.tenantId);
      if (!tenant || !canAccessFeature(tenant, 'neet_jee')) {
        res.status(403).json({ error: 'Enterprise Premium is required.', upgradeRequired: true });
        return;
      }

      const noteId = String(req.params.id);
      const existingRows = await db
        .select()
        .from(competitiveNotes)
        .where(and(eq(competitiveNotes.id, noteId), eq(competitiveNotes.tenantId, tenant.id)));
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ error: 'Topic note not found.' });
        return;
      }

      await db
        .update(competitiveNotes)
        .set({
          title: parsed.title ?? existing.title,
          summary: parsed.summary ?? existing.summary,
          content: parsed.content ?? existing.content,
          updatedBy: user.name,
          updatedAt: new Date().toISOString(),
        })
        .where(and(eq(competitiveNotes.id, noteId), eq(competitiveNotes.tenantId, tenant.id)));

      res.json(await getCompetitiveOverview(tenant));
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to update note.' });
    }
  }
);

app.put(
  '/api/competitive/questions/:id',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(competitiveQuestionUpdateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const tenant = await getTenantById(user.tenantId);
      if (!tenant || !canAccessFeature(tenant, 'neet_jee')) {
        res.status(403).json({ error: 'Enterprise Premium is required.', upgradeRequired: true });
        return;
      }

      const qId = String(req.params.id);
      const existingRows = await db
        .select()
        .from(competitiveQuestions)
        .where(and(eq(competitiveQuestions.id, qId), eq(competitiveQuestions.tenantId, tenant.id)));
      const existing = existingRows[0];
      if (!existing) {
        res.status(404).json({ error: 'Competitive question not found.' });
        return;
      }

      await db
        .update(competitiveQuestions)
        .set({
          prompt: parsed.prompt ?? existing.prompt,
          optionsJson: JSON.stringify(parsed.options ?? JSON.parse(existing.optionsJson || '[]')),
          correctAnswer: parsed.correctAnswer ?? existing.correctAnswer,
          solution: parsed.solution ?? existing.solution,
          yearTag: parsed.yearTag ?? existing.yearTag,
        })
        .where(and(eq(competitiveQuestions.id, qId), eq(competitiveQuestions.tenantId, tenant.id)));

      res.json(await getCompetitiveOverview(tenant));
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to update question.' });
    }
  }
);

app.post(
  '/api/competitive/questions',
  requireAuth,
  requireRole('teacher', 'principal', 'correspondent'),
  async (req: AuthenticatedRequest, res: Response) => {
    const parsed = validateBody(competitiveQuestionCreateSchema, req, res);
    if (!parsed) return;

    try {
      const user = req.authUser!;
      const tenant = await getTenantById(user.tenantId);
      if (!tenant || !canAccessFeature(tenant, 'neet_jee')) {
        res.status(403).json({ error: 'Enterprise Premium is required.', upgradeRequired: true });
        return;
      }

      const qId = `cq_cust_${crypto.randomUUID().slice(0, 8)}`;
      await db.insert(competitiveQuestions).values({
        id: qId,
        tenantId: tenant.id,
        track: parsed.track as CompetitiveTrackId,
        subject: parsed.subject,
        chapter: parsed.chapter,
        classLabel: 'Class 11',
        difficulty: parsed.difficulty,
        yearTag: parsed.yearTag,
        prompt: parsed.prompt,
        optionsJson: JSON.stringify(parsed.options),
        correctAnswer: parsed.correctAnswer,
        solution: parsed.solution,
        isSample: false,
      });

      res.status(201).json(await getCompetitiveOverview(tenant));
    } catch (err) {
      reportError(err, req);
      res.status(500).json({ error: 'Failed to add competitive question.' });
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
    (process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE)) &&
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
