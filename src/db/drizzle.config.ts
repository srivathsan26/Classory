import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env.DATABASE_URL?.trim();
const parsedUrl = databaseUrl ? new URL(databaseUrl) : undefined;
const sqlHost = parsedUrl?.hostname || process.env.SQL_HOST || '127.0.0.1';
const sqlPort = Number(parsedUrl?.port || process.env.SQL_PORT) || 5432;
const sqlDbName = decodeURIComponent(parsedUrl?.pathname.replace(/^\//, '') || '') || process.env.SQL_DB_NAME || 'classory';
// Separate migration credentials remain available for production. Local setups can use
// DATABASE_URL or SQL_USER/SQL_PASSWORD directly without configuring migration-only secrets.
const user = process.env.SQL_MIGRATE_USER || process.env.SQL_ADMIN_USER ||
  (parsedUrl ? decodeURIComponent(parsedUrl.username) : '') || process.env.SQL_USER || 'postgres';
const password = process.env.SQL_MIGRATE_PASSWORD || process.env.SQL_ADMIN_PASSWORD ||
  (parsedUrl ? decodeURIComponent(parsedUrl.password) : '') || process.env.SQL_PASSWORD || 'postgres';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: sqlHost,
    port: sqlPort,
    user,
    password,
    database: sqlDbName,
    ssl: false,
  },
  verbose: true,
});
