# Classory — White-Label School Learning Ecosystem

**Tagline:** One Classroom, Millions of Stories.  
**Built by:** Incrix Techlutions LLP, Kovilpatti, Tamil Nadu · `classory.app`

## Core Application Routes
- **Campus Sign-In & Onboarding (`/login`, `/`)**: Root (`/`) routes straight into the school application (`/app` when signed in, `/login` otherwise). Supports Google SSO (`POST /api/auth/google`), email/phone sign-in, self sign-up, initial one-time school administrator bootstrap (`POST /api/auth/bootstrap-admin`), email verification, password reset, and logout-everywhere (`POST /api/auth/logout-all`). Zero default demo credentials are seeded on real schools (`DEMO_MODE=false` by default).
- **Multi-Tenant Branding & Minor Privacy (`/app/branding`)**: School logo, CSS variable theme, custom subdomain, hide-Classory toggle, AI/CodeLoop/Proctoring switches, editable Privacy Policy & Terms (`policyVersion`), Minor Consent Registry, student data export/deletion, and Admin Audit Logs.
- **Core Workspaces (`/app`)**: Principal/Correspondent overview, Teacher AI Test Generator + Question Bank + AI Grading + Printable PDF Export, Student Daily 10-Q Practice + lesson-grounded Monk AI tutor, Classrooms with teacher bulk CSV student import & parent-child linking, Parent progress & guardian consent portal, Scheduled Exams with 30s draft autosave + disconnect resume + idempotent submit, Courses & Skill Programmes, NEET & JEE Premium Library, Multi-Campus Group Library, Classory Drive, CodeLoop Lab, and Proctoring Review.

## Local Development & Verification

### Local PostgreSQL

The app and Drizzle use the same local PostgreSQL credentials by default. Start PostgreSQL 16 in a persistent Docker volume, then copy `.env.example` to `.env`:

```bash
docker compose up -d postgres
cp .env.example .env
npm run db:push
npm run db:seed
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`. The default connection is `postgresql://postgres:postgres@127.0.0.1:5432/classory`; `DATABASE_URL` takes precedence over `SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME`. Set `DATABASE_URL` to an empty value in `.env` to use those individual settings. The seed command reports existing record counts and can optionally import a legacy SQLite file; it does not create demo schools or accounts.

Convenience commands: `npm run db:push`, `npm run db:studio`, and `npm run db:seed`.

To stop PostgreSQL while preserving its data, run `docker compose stop postgres`. To remove the local database and its persistent volume, run `docker compose down -v`.

### Local Application

```bash
npm install
npm run dev
```

CI / Pre-deploy checks:
```bash
npm run lint
npm run test
npm run build
npm run scan:secrets
```

## Database Hardening: Least-Privilege Roles & Pool Sizing

Run these statements once as `postgres` (or your admin role) via `psql` over Cloud SQL Auth Proxy to isolate schema migrations from runtime traffic:

```sql
CREATE DATABASE classory;
\c classory

CREATE ROLE classory_migrator WITH LOGIN PASSWORD 'STRONG_MIGRATOR_PASSWORD';
CREATE ROLE classory_app WITH LOGIN PASSWORD 'STRONG_APP_PASSWORD';

GRANT CONNECT ON DATABASE classory TO classory_migrator, classory_app;
GRANT USAGE, CREATE ON SCHEMA public TO classory_migrator;
GRANT USAGE ON SCHEMA public TO classory_app;

-- After running drizzle-kit push as classory_migrator:
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO classory_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO classory_app;
ALTER DEFAULT PRIVILEGES FOR ROLE classory_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO classory_app;
```

**Connection Pool Sizing**: `src/db/index.ts` sets `max = Number(process.env.SQL_POOL_MAX ?? 5)`. With `--max-instances=10`, peak Cloud SQL connections are `10 × 5 = 50`, safely below the default `db-f1-micro` / `db-g1-small` limit of 100.

## Production Deployment (Google Cloud Run + Cloud SQL + GCS + Cloud Scheduler)

### 1. Project, Service Account & IAM Roles
```bash
gcloud config set project main-formula-hf6jr
gcloud services enable run.googleapis.com sqladmin.googleapis.com storage.googleapis.com secretmanager.googleapis.com cloudscheduler.googleapis.com

gcloud iam service-accounts create classory-run-sa --display-name="Classory Cloud Run Runtime"

for ROLE in roles/cloudsql.client roles/secretmanager.secretAccessor roles/logging.logWriter roles/errorreporting.writer; do
  gcloud projects add-iam-policy-binding main-formula-hf6jr \
    --member="serviceAccount:classory-run-sa@main-formula-hf6jr.iam.gserviceaccount.com" \
    --role="$ROLE"
done
```

### 2. Cloud Storage Bucket (Uniform Access + Public Access Prevention)
```bash
gcloud storage buckets create gs://classory-prod-drive \
  --location=asia-southeast1 \
  --uniform-bucket-level-access \
  --public-access-prevention

gcloud storage buckets add-iam-policy-binding gs://classory-prod-drive \
  --member="serviceAccount:classory-run-sa@main-formula-hf6jr.iam.gserviceaccount.com" \
  --role="roles/storage.objectAdmin"
```

### 3. Secret Manager Secrets
```bash
printf '%s' "$GEMINI_API_KEY" | gcloud secrets create GEMINI_API_KEY --data-file=-
openssl rand -hex 32 | gcloud secrets create CLASSORY_SESSION_SECRET --data-file=-
openssl rand -hex 32 | gcloud secrets create CLASSORY_SIGNED_URL_SECRET --data-file=-
openssl rand -hex 32 | gcloud secrets create CLASSORY_SCHEDULER_SECRET --data-file=-
printf '%s' "$SQL_APP_PASSWORD" | gcloud secrets create CLASSORY_SQL_APP_PASSWORD --data-file=-
```

### 4. CI Gate & Deploy Cloud Run Service
```bash
npm ci && npm run lint && npm run test && npm run build && npm run scan:secrets

gcloud run deploy classory \
  --source . \
  --region asia-southeast1 \
  --service-account classory-run-sa@main-formula-hf6jr.iam.gserviceaccount.com \
  --allow-unauthenticated \
  --min-instances 1 \
  --max-instances 10 \
  --concurrency 80 \
  --memory 1Gi \
  --cpu 1 \
  --add-cloudsql-instances main-formula-hf6jr:asia-southeast1:ai-studio-7f20319e \
  --set-env-vars "NODE_ENV=production,DEMO_MODE=false,SQL_HOST=/cloudsql/main-formula-hf6jr:asia-southeast1:ai-studio-7f20319e,SQL_USER=classory_app,SQL_DB_NAME=classory,SQL_POOL_MAX=5,GCS_BUCKET_NAME=classory-prod-drive,APP_URL=https://app.classory.app,CORS_ALLOWED_ORIGINS=https://app.classory.app" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest,SESSION_SECRET=CLASSORY_SESSION_SECRET:latest,SIGNED_URL_SECRET=CLASSORY_SIGNED_URL_SECRET:latest,SCHEDULER_SECRET=CLASSORY_SCHEDULER_SECRET:latest,SQL_PASSWORD=CLASSORY_SQL_APP_PASSWORD:latest"
```

### 5. Cloud Scheduler Daily Proctoring Retention Purge
```bash
gcloud scheduler jobs create http classory-proctoring-purge \
  --location=asia-southeast1 \
  --schedule="0 2 * * *" \
  --time-zone="Asia/Kolkata" \
  --uri="https://app.classory.app/api/internal/cleanup/proctoring" \
  --http-method=POST \
  --headers="X-Scheduler-Secret=$CLASSORY_SCHEDULER_SECRET"
```

### 6. Custom Domain & Wildcard School Subdomain Mapping
- Map `app.classory.app` and `*.classory.app` via Global External Application Load Balancer (Cloud Run Serverless NEG) + Google-managed wildcard certificate (`DNS-01` authorization) + wildcard DNS `A` record to the load balancer IP, or per-school CNAMEs (`learn.yourschool.in` -> `ghs.googlehosted.com`) with `gcloud beta run domain-mappings create --service classory --domain learn.yourschool.in --region asia-southeast1`.

### 7. Rollback & Cloud SQL Backup / Restore Drill
```bash
# Instant traffic rollback to previous healthy revision:
gcloud run revisions list --service classory --region asia-southeast1
gcloud run services update-traffic classory --region asia-southeast1 --to-revisions PREVIOUS_REVISION=100

# Cloud SQL automated backups + PITR:
gcloud sql instances patch ai-studio-7f20319e --backup-start-time=20:00 --enable-point-in-time-recovery

# Backup & restore drill into a verification clone:
gcloud sql backups list --instance ai-studio-7f20319e
gcloud sql backups restore BACKUP_ID --restore-instance ai-studio-restore-test --backup-instance ai-studio-7f20319e
```
