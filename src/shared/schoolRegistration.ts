import type { UserRole } from './types.ts';

export type BoardAffiliation = 'CBSE' | 'ICSE' | 'State Board' | 'IB / Cambridge' | 'Autonomous';

export const BOARD_OPTIONS: readonly BoardAffiliation[] = [
  'CBSE',
  'ICSE',
  'State Board',
  'IB / Cambridge',
  'Autonomous',
];

export function deriveShortName(fullName: string): string {
  const cleaned = fullName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (cleaned.length <= 20) return cleaned;
  const words = cleaned.split(' ').filter(Boolean);
  if (words.length >= 2) {
    const candidate = `${words[0]} ${words[1]}`;
    if (candidate.length <= 22) return candidate;
  }
  return cleaned.slice(0, 20).trim();
}

export function normalizeSchoolSubdomain(rawDomainOrName: string): string {
  const trimmed = rawDomainOrName.trim().toLowerCase();
  if (!trimmed) return '';
  // Strip protocol / path if user pasted a URL
  const withoutProtocol = trimmed.replace(/^https?:\/\//, '').split('/')[0] ?? '';
  if (withoutProtocol.includes('.')) {
    return withoutProtocol
      .replace(/[^a-z0-9.-]/g, '')
      .replace(/\.{2,}/g, '.')
      .replace(/^[.-]+|[.-]+$/g, '');
  }
  const slug = withoutProtocol
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug ? `${slug}.classory.app` : '';
}

export function isValidSchoolSubdomain(subdomain: string): boolean {
  const clean = subdomain.trim().toLowerCase();
  if (clean.length < 4 || clean.length > 120) return false;
  if (!clean.includes('.')) return false;
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(clean);
}

export function isSafeLogoUrlOrDataUri(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500_000) return false;
  if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function canActorAssignRole(actorRole: UserRole, targetRole: UserRole): boolean {
  if (actorRole === 'principal' || actorRole === 'correspondent') {
    return ['student', 'teacher', 'parent', 'principal', 'correspondent'].includes(targetRole);
  }
  if (actorRole === 'teacher') {
    return targetRole === 'student' || targetRole === 'parent';
  }
  return false;
}

export function defaultClassLabelForRole(role: UserRole, provided?: string): string {
  const clean = (provided ?? '').trim();
  if (clean) return clean;
  if (role === 'student') return 'Class 10A';
  if (role === 'teacher') return 'Faculty';
  if (role === 'parent') return 'Parent Portal';
  return 'All Classes';
}
