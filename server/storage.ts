import crypto from 'node:crypto';
import { Storage } from '@google-cloud/storage';
import { and, eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { storageBlobs } from '../src/db/schema.ts';

// Dedicated secret strictly for signing Drive & Proctoring download URLs.
// Never falls back to SESSION_SECRET so session tokens and signed URLs have independent keys.
const EPHEMERAL_SIGNED_URL_SECRET = crypto.randomBytes(32).toString('hex');

function getSignedUrlSecret(): string {
  return process.env.SIGNED_URL_SECRET || EPHEMERAL_SIGNED_URL_SECRET;
}

let gcsClient: Storage | null = null;
function getGcsClient(): Storage | null {
  if (!process.env.GCS_BUCKET_NAME) return null;
  if (!gcsClient) {
    gcsClient = new Storage();
  }
  return gcsClient;
}

export function isGcsConfigured(): boolean {
  return Boolean(process.env.GCS_BUCKET_NAME);
}

export function getDriveStorageBackendLabel(): string {
  return process.env.GCS_BUCKET_NAME
    ? `Google Cloud Storage (${process.env.GCS_BUCKET_NAME})`
    : 'Cloud SQL Tenant Blob Store (Stateless Signed URLs)';
}

export async function putTenantObject(params: {
  objectKey: string;
  tenantId: string;
  mimeType: string;
  buffer: Buffer;
  retentionDays?: number;
}): Promise<'gcs_bucket' | 'local_tenant_store'> {
  const bucketName = process.env.GCS_BUCKET_NAME;
  const gcs = getGcsClient();
  if (bucketName && gcs) {
    try {
      const file = gcs.bucket(bucketName).file(params.objectKey);
      await file.save(params.buffer, {
        contentType: params.mimeType,
        resumable: false,
        metadata: {
          metadata: {
            tenantId: params.tenantId,
            retentionDays: params.retentionDays ? String(params.retentionDays) : '',
          },
        },
      });
      return 'gcs_bucket';
    } catch (error) {
      console.error('GCS upload failed:', error);
      throw new Error('Failed to store object in Cloud Storage.', { cause: error });
    }
  }

  const now = new Date().toISOString();
  const retentionExpiresAt = params.retentionDays
    ? new Date(Date.now() + params.retentionDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  try {
    await db
      .insert(storageBlobs)
      .values({
        objectKey: params.objectKey,
        tenantId: params.tenantId,
        mimeType: params.mimeType,
        dataBase64: params.buffer.toString('base64'),
        retentionExpiresAt,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: storageBlobs.objectKey,
        set: {
          mimeType: params.mimeType,
          dataBase64: params.buffer.toString('base64'),
          retentionExpiresAt,
        },
      });
    return 'local_tenant_store';
  } catch (error) {
    console.error('Failed to store tenant blob:', error);
    throw new Error('Failed to store tenant file object.', { cause: error });
  }
}

export async function getTenantObject(params: {
  objectKey: string;
  tenantId: string;
}): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const bucketName = process.env.GCS_BUCKET_NAME;
  const gcs = getGcsClient();

  if (bucketName && gcs) {
    try {
      const file = gcs.bucket(bucketName).file(params.objectKey);
      const [exists] = await file.exists();
      if (exists) {
        const [metadata] = await file.getMetadata();
        const [buffer] = await file.download();
        return {
          buffer,
          mimeType: String(metadata.contentType || 'application/octet-stream'),
        };
      }
    } catch (error) {
      console.error('GCS download failed:', error);
      throw new Error('Failed to read object from Cloud Storage.', { cause: error });
    }
  }

  try {
    const rows = await db
      .select()
      .from(storageBlobs)
      .where(and(eq(storageBlobs.objectKey, params.objectKey), eq(storageBlobs.tenantId, params.tenantId)));
    const row = rows[0];
    if (!row) return null;
    if (row.retentionExpiresAt && Date.parse(row.retentionExpiresAt) < Date.now()) {
      return null;
    }
    return {
      buffer: Buffer.from(row.dataBase64, 'base64'),
      mimeType: row.mimeType,
    };
  } catch (error) {
    console.error('Failed to read tenant blob:', error);
    throw new Error('Failed to read tenant file object.', { cause: error });
  }
}

export async function deleteTenantObject(params: { objectKey: string; tenantId: string }): Promise<void> {
  const bucketName = process.env.GCS_BUCKET_NAME;
  const gcs = getGcsClient();
  if (bucketName && gcs) {
    try {
      await gcs.bucket(bucketName).file(params.objectKey).delete({ ignoreNotFound: true });
    } catch (error) {
      console.error('GCS delete failed:', error);
    }
  }

  try {
    await db
      .delete(storageBlobs)
      .where(and(eq(storageBlobs.objectKey, params.objectKey), eq(storageBlobs.tenantId, params.tenantId)));
  } catch (error) {
    console.error('Failed to delete tenant blob:', error);
    throw new Error('Failed to delete tenant file object.', { cause: error });
  }
}

export function createSignedResourceSignature(payload: string, secret = getSignedUrlSecret()): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex').slice(0, 32);
}

export function verifySignedResourceSignature(
  payload: string,
  sig: string,
  secret = getSignedUrlSecret()
): boolean {
  if (!sig) return false;
  const expected = createSignedResourceSignature(payload, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function signDriveUrl(fileId: string, tenantId: string, ttlSeconds = 3600): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = createSignedResourceSignature(`drive:${fileId}:${tenantId}:${exp}`);
  return `/api/drive/download/${encodeURIComponent(fileId)}?tenantId=${encodeURIComponent(tenantId)}&exp=${exp}&sig=${sig}`;
}

export function verifySignedDriveUrl(fileId: string, tenantId: string, exp: number, sig: string): boolean {
  if (!exp || !sig || Date.now() / 1000 > exp) return false;
  return verifySignedResourceSignature(`drive:${fileId}:${tenantId}:${exp}`, sig);
}

export function signProctorSnapshotUrl(
  attemptId: string,
  fileName: string,
  tenantId: string,
  ttlSeconds = 3600
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = createSignedResourceSignature(`proctor:${attemptId}:${fileName}:${tenantId}:${exp}`);
  return `/api/proctoring/snapshot/${encodeURIComponent(attemptId)}/${encodeURIComponent(
    fileName
  )}?tenantId=${encodeURIComponent(tenantId)}&exp=${exp}&sig=${sig}`;
}

export function verifyProctorSnapshotUrl(
  attemptId: string,
  fileName: string,
  tenantId: string,
  exp: number,
  sig: string
): boolean {
  if (!exp || !sig || Date.now() / 1000 > exp) return false;
  return verifySignedResourceSignature(`proctor:${attemptId}:${fileName}:${tenantId}:${exp}`, sig);
}
