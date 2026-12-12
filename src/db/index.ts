import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

/** Keep the pool small enough for local PostgreSQL and multi-instance deployments. */
export const SQL_POOL_MAX = Math.max(1, Math.min(20, Number(process.env.SQL_POOL_MAX) || 5));

const isLocalHost = (host: string | undefined) =>
  host === 'localhost' || host === '127.0.0.1' || host === '::1';

const databaseUrl = process.env.DATABASE_URL?.trim();
const databaseUrlHost = databaseUrl ? new URL(databaseUrl).hostname : undefined;
const configuredHost = process.env.SQL_HOST || '127.0.0.1';
const useLocalSslSettings = isLocalHost(databaseUrlHost ?? configuredHost);

const postgresConfig = databaseUrl
  ? {
      connectionString: databaseUrl,
      ...(useLocalSslSettings ? { ssl: false as const } : {}),
    }
  : {
      host: configuredHost,
      port: Number(process.env.SQL_PORT) || 5432,
      user: process.env.SQL_USER || 'postgres',
      password: process.env.SQL_PASSWORD ?? 'postgres',
      database: process.env.SQL_DB_NAME || 'classory',
      ...(useLocalSslSettings ? { ssl: false as const } : {}),
    };

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      ...postgresConfig,
      max: SQL_POOL_MAX,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export { pool };
export const db = drizzle(pool, { schema });
