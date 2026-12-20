import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { authTokens, tenants, users } from '../src/db/schema.ts';
import { hashPassword } from './db.ts';
import type { UserProfile, UserRole } from '../src/shared/types.ts';

const SESSION_COOKIE_NAME = 'classory_session';
// Dedicated session signing secret — strictly separate from SIGNED_URL_SECRET.
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export const SESSION_TTL_MS = Math.max(
  60_000,
  Number(process.env.SESSION_TTL_MS) || 1000 * 60 * 60 * 24 // 24 hours default
);

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET;
}

interface TokenPayload {
  userId: string;
  tenantId: string;
  role: UserRole;
  sv: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: UserProfile;
  authSource?: 'bearer' | 'cookie';
  requestId?: string;
}

export function signSessionToken(user: UserProfile, sessionVersion = 1, ttlMs = SESSION_TTL_MS): string {
  const payload: TokenPayload = {
    userId: user.id,
    tenantId: user.tenantId,
    role: user.role,
    sv: sessionVersion,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.userId || !parsed.tenantId || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = decodeURIComponent(part.slice(eq + 1).trim());
    result[key] = val;
  }
  return result;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAge}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function toUserProfile(row: typeof users.$inferSelect): UserProfile {
  let assignedClasses: string[] = [];
  try {
    const parsed = JSON.parse(row.assignedClassesJson || '[]');
    if (Array.isArray(parsed)) {
      assignedClasses = parsed.map(String).filter(Boolean);
    }
  } catch {
    assignedClasses = [];
  }
  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role as UserRole,
    classLabel: row.classLabel,
    streakDays: row.streakDays,
    linkedStudentId: row.linkedStudentId ?? undefined,
    emailVerified: Boolean(row.emailVerified),
    assignedClasses,
  };
}

export async function resolveSessionFromRequest(
  req: Request
): Promise<{ user: UserProfile; source: 'bearer' | 'cookie'; sessionVersion: number } | null> {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let source: 'bearer' | 'cookie' = 'bearer';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
    source = 'bearer';
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      source = 'cookie';
    }
  }

  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  try {
    const rows = await db
      .select()
      .from(users)
      .where(and(eq(users.id, payload.userId), eq(users.tenantId, payload.tenantId)));
    const row = rows[0];
    if (!row) return null;

    const currentVersion = Number(row.sessionVersion ?? 1);
    const tokenVersion = typeof payload.sv === 'number' ? payload.sv : 1;
    if (tokenVersion !== currentVersion) {
      return null;
    }

    return { user: toUserProfile(row), source, sessionVersion: currentVersion };
  } catch (error) {
    console.error('Database query failed in resolveSessionFromRequest:', error);
    return null;
  }
}

export async function logoutAllSessionsForUser(userId: string, tenantId: string): Promise<number> {
  const updated = await db
    .update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(and(eq(users.id, userId), eq(users.tenantId, tenantId)))
    .returning({ sessionVersion: users.sessionVersion });
  return updated[0]?.sessionVersion ?? 1;
}

export function hashOneTimeToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createAuthToken(params: {
  userId: string;
  tenantId: string;
  kind: 'email_verify' | 'password_reset';
  ttlMs?: number;
}): Promise<{ rawToken: string; expiresAt: string }> {
  const rawToken = crypto.randomBytes(24).toString('base64url');
  const tokenHash = hashOneTimeToken(rawToken);
  const ttlMs = params.ttlMs ?? (params.kind === 'password_reset' ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  await db.insert(authTokens).values({
    id: `tok_${crypto.randomUUID().slice(0, 10)}`,
    userId: params.userId,
    tenantId: params.tenantId,
    tokenHash,
    kind: params.kind,
    expiresAt,
    usedAt: null,
    createdAt: now,
  });

  return { rawToken, expiresAt };
}

export async function consumeAuthToken(params: {
  rawToken: string;
  kind: 'email_verify' | 'password_reset';
}): Promise<{ userId: string; tenantId: string } | null> {
  const tokenHash = hashOneTimeToken(params.rawToken);
  const rows = await db
    .select()
    .from(authTokens)
    .where(and(eq(authTokens.tokenHash, tokenHash), eq(authTokens.kind, params.kind)));
  const row = rows[0];
  if (!row || row.usedAt) return null;
  if (Date.parse(row.expiresAt) < Date.now()) return null;

  await db
    .update(authTokens)
    .set({ usedAt: new Date().toISOString() })
    .where(eq(authTokens.id, row.id));

  return { userId: row.userId, tenantId: row.tenantId };
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const resolved = await resolveSessionFromRequest(req);
  if (!resolved) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  // CSRF defense on cookie-authenticated state-changing requests
  if (resolved.source === 'cookie' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          res.status(403).json({ error: 'Cross-origin mutation rejected.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid Origin header.' });
        return;
      }
    }
  }

  req.authUser = resolved.user;
  req.authSource = resolved.source;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ error: `Access denied for role: ${req.authUser.role}` });
      return;
    }
    next();
  };
}

export async function getOrCreateGoogleUser(params: {
  uid: string;
  email: string;
  name: string;
  tenantId: string;
}): Promise<{ user: UserProfile; sessionVersion: number }> {
  try {
    const byUid = await db.select().from(users).where(eq(users.uid, params.uid));
    if (byUid[0]) {
      return { user: toUserProfile(byUid[0]), sessionVersion: Number(byUid[0].sessionVersion ?? 1) };
    }

    const byEmail = await db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, params.tenantId), eq(users.email, params.email.toLowerCase())));
    if (byEmail[0]) {
      const updated = await db
        .update(users)
        .set({ uid: params.uid, name: byEmail[0].name || params.name, emailVerified: true })
        .where(eq(users.id, byEmail[0].id))
        .returning();
      const row = updated[0] ?? byEmail[0];
      return { user: toUserProfile(row), sessionVersion: Number(row.sessionVersion ?? 1) };
    }

    const tenantRows = await db.select().from(tenants).where(eq(tenants.id, params.tenantId));
    const tenant = tenantRows[0];
    if (!tenant) {
      throw new Error('TENANT_NOT_FOUND');
    }
    if (!tenant.allowSelfSignup) {
      throw new Error('SELF_SIGNUP_DISABLED');
    }

    const id = `u_sso_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const inserted = await db
      .insert(users)
      .values({
        id,
        uid: params.uid,
        tenantId: params.tenantId,
        name: params.name || params.email.split('@')[0],
        email: params.email.toLowerCase(),
        phone: '',
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        role: 'student',
        classLabel: 'Class 11',
        streakDays: 1,
        linkedStudentId: null,
        emailVerified: true,
        sessionVersion: 1,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: params.email.toLowerCase(), name: params.name || params.email.split('@')[0], emailVerified: true },
      })
      .returning();

    const row = inserted[0];
    return { user: toUserProfile(row), sessionVersion: Number(row.sessionVersion ?? 1) };
  } catch (error) {
    if (error instanceof Error && (error.message === 'TENANT_NOT_FOUND' || error.message === 'SELF_SIGNUP_DISABLED')) {
      throw error;
    }
    console.error('Database error during Google SSO upsert:', error);
    throw new Error('Database query failed during Google sign-in.', { cause: error });
  }
}
