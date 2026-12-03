import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export type LogSeverity = 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR';

export interface StructuredLogPayload {
  severity: LogSeverity;
  timestamp: string;
  message: string;
  requestId?: string;
  tenantId?: string;
  userId?: string;
  method?: string;
  path?: string;
  status?: number;
  durationMs?: number;
  [key: string]: unknown;
}

export function writeStructuredLog(payload: StructuredLogPayload): void {
  // Emit single-line JSON for Google Cloud Logging ingestion
  const line = JSON.stringify(payload);
  if (payload.severity === 'ERROR') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

export function reportError(error: unknown, req?: Request, context?: Record<string, unknown>): void {
  const err = error instanceof Error ? error : new Error(String(error));
  const authUser = (req as Request & { authUser?: { id: string; tenantId: string } } | undefined)?.authUser;
  const requestId = (req as Request & { requestId?: string } | undefined)?.requestId;

  writeStructuredLog({
    severity: 'ERROR',
    timestamp: new Date().toISOString(),
    '@type': 'type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent',
    message: err.stack || err.message,
    errorName: err.name,
    errorMessage: err.message,
    requestId,
    method: req?.method,
    path: req?.originalUrl || req?.url,
    tenantId: authUser?.tenantId,
    userId: authUser?.id,
    ...context,
  });
}

export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();
  const requestId = (req.headers['x-request-id'] as string) || crypto.randomUUID().slice(0, 12);
  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    if (process.env.SUPPRESS_REQUEST_LOGS === '1') return;
    if (!req.originalUrl.startsWith('/api') && req.originalUrl !== '/healthz') return;

    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const authUser = (req as Request & { authUser?: { id: string; tenantId: string } }).authUser;
    const status = res.statusCode;

    writeStructuredLog({
      severity: status >= 500 ? 'ERROR' : status >= 400 ? 'WARNING' : 'INFO',
      timestamp: new Date().toISOString(),
      message: `${req.method} ${req.originalUrl} ${status}`,
      requestId,
      method: req.method,
      path: req.originalUrl,
      status,
      durationMs: Math.round(durationMs * 100) / 100,
      tenantId: authUser?.tenantId,
      userId: authUser?.id,
    });
  });

  next();
}
