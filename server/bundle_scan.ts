import fs from 'node:fs';
import path from 'node:path';

export interface BundleScanFinding {
  file: string;
  rule: string;
  snippet: string;
}

export interface BundleScanResult {
  distExists: boolean;
  filesScanned: number;
  findings: BundleScanFinding[];
  passed: boolean;
}

function getAllowedFirebasePublicApiKey(): string | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
    return parsed.apiKey || null;
  } catch {
    return null;
  }
}

const FORBIDDEN_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: 'Private RSA/EC Key Header', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { name: 'Server Env Secret Value', regex: /\b(GEMINI_API_KEY|SESSION_SECRET|SIGNED_URL_SECRET|SQL_PASSWORD|SQL_MIGRATE_PASSWORD|SCHEDULER_SECRET|CODELOOP_RUNNER_TOKEN)\s*[:=]\s*["'][A-Za-z0-9_./+=-]{8,}["']/g },
  { name: 'OpenAI/Stripe Secret Key', regex: /\b(sk-(proj-|live-|test-)?[A-Za-z0-9_-]{20,})\b/g },
  { name: 'GitHub Token', regex: /\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g },
  { name: 'Slack Bot Token', regex: /\bxox[baprs]-[A-Za-z0-9-]{12,}\b/g },
  { name: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/g },
];

export function scanDistBundle(distDir = path.resolve(process.cwd(), 'dist')): BundleScanResult {
  if (!fs.existsSync(distDir)) {
    return { distExists: false, filesScanned: 0, findings: [], passed: false };
  }

  const allowedFirebaseKey = getAllowedFirebasePublicApiKey();
  const runtimeSecrets = [
    process.env.GEMINI_API_KEY,
    process.env.SESSION_SECRET,
    process.env.SIGNED_URL_SECRET,
    process.env.SQL_PASSWORD,
    process.env.SQL_MIGRATE_PASSWORD,
    process.env.SCHEDULER_SECRET,
    process.env.CODELOOP_RUNNER_TOKEN,
  ].filter((v): v is string => Boolean(v && v.length >= 8));

  const findings: BundleScanFinding[] = [];
  let filesScanned = 0;

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (/\.(js|mjs|cjs|css|html|json|txt|webmanifest)$/i.test(entry.name)) {
        filesScanned++;
        const content = fs.readFileSync(fullPath, 'utf8');
        const relFile = path.relative(distDir, fullPath);

        for (const pattern of FORBIDDEN_PATTERNS) {
          const matches = content.match(pattern.regex);
          if (matches) {
            findings.push({
              file: relFile,
              rule: pattern.name,
              snippet: matches[0].slice(0, 48),
            });
          }
        }

        // Check Google API keys (only allow the public Firebase web SDK config key)
        const googleKeyMatches = content.match(/\bAIza[0-9A-Za-z_-]{35}\b/g) || [];
        for (const k of googleKeyMatches) {
          if (k !== allowedFirebaseKey) {
            findings.push({
              file: relFile,
              rule: 'Unallowlisted Google API Key (AIza...)',
              snippet: `${k.slice(0, 12)}...`,
            });
          }
        }

        // Check none of the live runtime server secrets appear verbatim in client dist
        for (const secret of runtimeSecrets) {
          if (secret !== allowedFirebaseKey && content.includes(secret)) {
            findings.push({
              file: relFile,
              rule: 'Runtime Server Secret Leaked in Client Bundle',
              snippet: `${secret.slice(0, 6)}...`,
            });
          }
        }
      }
    }
  };

  walk(distDir);
  return {
    distExists: true,
    filesScanned,
    findings,
    passed: filesScanned > 0 && findings.length === 0,
  };
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]?.endsWith('bundle_scan.ts'));

if (isDirectRun) {
  const result = scanDistBundle();
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.passed ? 0 : 1);
}
