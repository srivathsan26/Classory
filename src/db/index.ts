import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

/**
 * Connection pool sizing for Cloud Run:
 * Default SQL_POOL_MAX = 5 per container instance.
 * With Cloud Run --max-instances=10, worst-case runtime connections = 10 * 5 = 50,
 * keeping total connections well below Cloud SQL db-f1-micro/custom max_connections (100)
 * while leaving 50 connections headroom for migrations (SQL_MIGRATE_USER) and maintenance.
 */
export const SQL_POOL_MAX = Math.max(1, Math.min(20, Number(process.env.SQL_POOL_MAX) || 5));

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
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
