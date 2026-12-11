import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  GraduationCap,
  Link2,
  Palette,
  School,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { CsvImportSummary, UserProfile, UserRole } from '../shared/types';

type AddMode = 'staff' | 'student' | 'parent' | 'csv';
type RoleFilter = 'all' | 'staff' | 'student' | 'parent';

export const DirectoryPage: React.FC = () => {
  const { user, tenant, apiFetch } = useAuth();
  const [searchParams] = useSearchParams();
  const isWelcome = searchParams.get('welcome') === '1';

  const isAdmin = user?.role === 'principal' || user?.role === 'correspondent';

  const [members, setMembers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const [addMode, setAddMode] = useState<AddMode>(() => (isAdmin ? 'staff' : 'student'));
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedPortalUrl, setCopiedPortalUrl] = useState(false);

  // Add Staff / Teacher form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffRole, setStaffRole] = useState<'teacher' | 'principal' | 'correspondent'>('teacher');
  const [staffDept, setStaffDept] = useState('Physics · Class 11');
  const [staffPassword, setStaffPassword] = useState('');

  // Add Student form
  const [stuName, setStuName] = useState('');
  const [stuEmail, setStuEmail] = useState('');
  const [stuPhone, setStuPhone] = useState('');
  const [stuClass, setStuClass] = useState('Class 11A');
  const [stuPassword, setStuPassword] = useState('');
  const [stuParentName, setStuParentName] = useState('');
  const [stuParentEmail, setStuParentEmail] = useState('');

  // Link Parent form
  const [parentName, setParentName] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentStudentEmail, setParentStudentEmail] = useState('');
  const [parentPassword, setParentPassword] = useState('');

  // CSV Bulk Import form
  const [csvDefaultRole, setCsvDefaultRole] = useState<'student' | 'teacher' | 'parent'>('student');
  const [csvText, setCsvText] = useState(
    'name,email,phone,classLabel,roleOrParentEmail\n'
  );
  const [importSummary, setImportSummary] = useState<CsvImportSummary | null>(null);

  const loadDirectory = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ members: UserProfile[] }>('/api/admin/members');
      setMembers(res.members ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load school directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDirectory();
  }, []);

  const counts = useMemo(() => {
    let staff = 0;
    let student = 0;
    let parent = 0;
    for (const m of members) {
      if (m.role === 'student') student++;
      else if (m.role === 'parent') parent++;
      else staff++;
    }
    return { staff, student, parent, total: members.length };
  }, [members]);

  const studentMembers = useMemo(
    () => members.filter((m) => m.role === 'student'),
    [members]
  );

  useEffect(() => {
    if (studentMembers.length > 0 && !parentStudentEmail) {
      setParentStudentEmail(studentMembers[0].email);
    }
  }, [studentMembers, parentStudentEmail]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter === 'staff' && !['teacher', 'principal', 'correspondent'].includes(m.role)) {
        return false;
      }
      if (roleFilter === 'student' && m.role !== 'student') return false;
      if (roleFilter === 'parent' && m.role !== 'parent') return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.classLabel.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
      );
    });
  }, [members, roleFilter, searchQuery]);

  const schoolPortalUrl = tenant
    ? `${window.location.origin}/login?school=${encodeURIComponent(tenant.subdomain)}`
    : '';

  const copyPortalUrl = () => {
    if (!schoolPortalUrl || !navigator.clipboard) return;
    navigator.clipboard.writeText(schoolPortalUrl).then(() => {
      setCopiedPortalUrl(true);
      setTimeout(() => setCopiedPortalUrl(false), 2000);
    });
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await apiFetch<{
        member: UserProfile;
        members: UserProfile[];
        resetTokenPreview?: string;
      }>('/api/admin/members', {
        method: 'POST',
        body: JSON.stringify({
          name: staffName,
          email: staffEmail,
          phone: staffPhone,
          role: staffRole,
          classLabel: staffDept,
          password: staffPassword,
        }),
      });
      setMembers(res.members ?? []);
      setStatusMsg(
        res.resetTokenPreview
          ? `${res.member.name} (${res.member.role}) added. First-login reset token: ${res.resetTokenPreview}`
          : `${res.member.name} (${res.member.role}) added to ${tenant?.shortName ?? 'school'}.`
      );
      setStaffName('');
      setStaffEmail('');
      setStaffPhone('');
      setStaffPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add staff member.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await apiFetch<{
        member: UserProfile;
        members: UserProfile[];
        resetTokenPreview?: string;
      }>('/api/admin/members', {
        method: 'POST',
        body: JSON.stringify({
          name: stuName,
          email: stuEmail,
          phone: stuPhone,
          role: 'student',
          classLabel: stuClass,
          password: stuPassword,
          parentName: stuParentName,
          parentEmail: stuParentEmail,
        }),
      });
      setMembers(res.members ?? []);
      setStatusMsg(
        stuParentEmail
          ? `Student ${res.member.name} added and linked with parent ${stuParentEmail}.`
          : `Student ${res.member.name} enrolled in ${res.member.classLabel}.`
      );
      setStuName('');
      setStuEmail('');
      setStuPhone('');
      setStuPassword('');
      setStuParentName('');
      setStuParentEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enroll student.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddParent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await apiFetch<{ member: UserProfile; members: UserProfile[] }>('/api/admin/members', {
        method: 'POST',
        body: JSON.stringify({
          name: parentName,
          email: parentEmail,
          phone: parentPhone,
          role: 'parent',
          studentEmail: parentStudentEmail,
          password: parentPassword,
        }),
      });
      setMembers(res.members ?? []);
      setStatusMsg(`Parent ${res.member.name} added and linked.`);
      setParentName('');
      setParentEmail('');
      setParentPhone('');
      setParentPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add parent.');
    } finally {
      setBusy(false);
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await apiFetch<CsvImportSummary & { members: UserProfile[] }>('/api/admin/members/import', {
        method: 'POST',
        body: JSON.stringify({
          defaultRole: csvDefaultRole,
          csv: csvText,
        }),
      });
      setImportSummary(res);
      setMembers(res.members ?? []);
      setStatusMsg(
        `Imported ${res.importedCount} member(s), linked ${res.parentsLinkedCount} parent(s), skipped ${res.skippedCount} duplicate(s).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMember = async (memberId: string) => {
    if (confirmDeleteId !== memberId) {
      setConfirmDeleteId(memberId);
      return;
    }
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; members: UserProfile[] }>(
        `/api/admin/members/${encodeURIComponent(memberId)}`,
        { method: 'DELETE' }
      );
      setMembers(res.members ?? []);
      setConfirmDeleteId(null);
      setStatusMsg('Member removed from school directory.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove member.');
    } finally {
      setBusy(false);
    }
  };

  const roleLabel = (r: UserRole) => {
    if (r === 'correspondent') return 'Correspondent';
    if (r === 'principal') return 'Principal';
    if (r === 'teacher') return 'Teacher';
    if (r === 'parent') return 'Parent';
    return 'Student';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">
            {tenant?.name} · {tenant?.subdomain}
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">School Directory</h1>
          <p className="mt-0.5 text-sm text-[var(--grey-text)]">
            Add and manage your staff, teachers, students, and linked parent accounts in one independent portal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Link
              to="/app/branding"
              className="classory-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--grey-border)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--grey-50)] whitespace-nowrap shrink-0"
            >
              <Palette className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
              Branding &amp; Privacy
            </Link>
          )}
          <Link
            to="/app"
            className="classory-btn inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap shrink-0"
          >
            Open School Dashboard
          </Link>
        </div>
      </div>

      {isWelcome && tenant && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-[var(--teal-500)]/40 bg-[var(--teal-surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--teal-ink)] shadow-xs">
              <School className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <div className="text-sm font-bold text-[var(--teal-ink)]">
                {tenant.name} is registered and ready
              </div>
              <p className="text-xs text-[var(--ink)]">
                Add your teachers, staff, students, and parents below. Share your dedicated school sign-in link with your team:
              </p>
              <div className="text-xs font-mono-tabular text-[var(--teal-ink)] break-all">
                {schoolPortalUrl}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={copyPortalUrl}
            className="classory-btn inline-flex items-center gap-1.5 rounded-xl border border-[var(--teal-500)]/30 bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--teal-ink)] hover:bg-[var(--grey-50)] shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            {copiedPortalUrl ? 'Copied link' : 'Copy school link'}
          </button>
        </motion.div>
      )}

      {/* 3 Compact Role Counts */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="classory-card classory-card-interactive p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-[var(--grey-text)]">Staff &amp; Leadership</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[var(--ink)]">{counts.staff}</div>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
            <Users className="h-5 w-5" />
          </span>
        </div>
        <div className="classory-card classory-card-interactive p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-[var(--grey-text)]">Enrolled Students</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[var(--ink)]">{counts.student}</div>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
            <GraduationCap className="h-5 w-5" />
          </span>
        </div>
        <div className="classory-card classory-card-interactive p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-[var(--grey-text)]">Linked Parents</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[var(--ink)]">{counts.parent}</div>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--teal-surface)] text-[var(--teal-ink)]">
            <Link2 className="h-5 w-5" />
          </span>
        </div>
      </div>

      {statusMsg && (
        <div role="status" className="rounded-xl bg-[var(--teal-surface)] px-4 py-3 text-xs font-medium text-[var(--teal-ink)] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl bg-[var(--red-50)] px-4 py-3 text-xs font-medium text-[var(--red)] flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Add Members Workspace */}
      <section className="classory-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--grey-border)] pb-4">
          <div>
            <h2 className="text-base font-bold">Add people to {tenant?.shortName ?? 'your school'}</h2>
            <p className="text-xs text-[var(--grey-text)] mt-0.5">
              Every member you add is scoped strictly to {tenant?.subdomain}.
            </p>
          </div>
          <div className="flex flex-wrap gap-1 rounded-xl bg-[var(--grey-50)] p-1">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setAddMode('staff')}
                className={`classory-btn rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  addMode === 'staff' ? 'bg-[var(--surface-card)] text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)] hover:text-[var(--ink)]'
                }`}
              >
                Add staff / teacher
              </button>
            )}
            <button
              type="button"
              onClick={() => setAddMode('student')}
              className={`classory-btn rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                addMode === 'student' ? 'bg-[var(--surface-card)] text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)] hover:text-[var(--ink)]'
              }`}
            >
              Add student
            </button>
            <button
              type="button"
              onClick={() => setAddMode('parent')}
              className={`classory-btn rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                addMode === 'parent' ? 'bg-[var(--surface-card)] text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)] hover:text-[var(--ink)]'
              }`}
            >
              Add / link parent
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setAddMode('csv')}
                className={`classory-btn rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  addMode === 'csv' ? 'bg-[var(--surface-card)] text-[var(--ink)] shadow-sm' : 'text-[var(--grey-text)] hover:text-[var(--ink)]'
                }`}
              >
                Bulk CSV import
              </button>
            )}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={addMode}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
        {addMode === 'staff' && isAdmin && (
          <form onSubmit={handleAddStaff} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="dir-staff-name" className="block text-xs font-semibold mb-1">
                  Staff full name
                </label>
                <input
                  id="dir-staff-name"
                  type="text"
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Meera Sundaram"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dir-staff-email" className="block text-xs font-semibold mb-1">
                  Work email
                </label>
                <input
                  id="dir-staff-email"
                  type="email"
                  required
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="meera@school.edu"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dir-staff-phone" className="block text-xs font-semibold mb-1">
                  Phone number
                </label>
                <input
                  id="dir-staff-phone"
                  type="tel"
                  value={staffPhone}
                  onChange={(e) => setStaffPhone(e.target.value)}
                  placeholder="+91 98421 00002"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="dir-staff-role" className="block text-xs font-semibold mb-1">
                  Role
                </label>
                <select
                  id="dir-staff-role"
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value as 'teacher' | 'principal' | 'correspondent')}
                  className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-sm"
                >
                  <option value="teacher">Teacher / Faculty</option>
                  <option value="principal">Principal / Co-Admin</option>
                  <option value="correspondent">Correspondent / Trust</option>
                </select>
              </div>
              <div>
                <label htmlFor="dir-staff-dept" className="block text-xs font-semibold mb-1">
                  Subject / Department
                </label>
                <input
                  id="dir-staff-dept"
                  type="text"
                  value={staffDept}
                  onChange={(e) => setStaffDept(e.target.value)}
                  placeholder="Physics · Class 11"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dir-staff-password" className="block text-xs font-semibold mb-1">
                  Initial password (optional, min 8 chars)
                </label>
                <input
                  id="dir-staff-password"
                  type="password"
                  minLength={8}
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="Leave blank to issue invite token"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add staff member
              </button>
            </div>
          </form>
        )}

        {addMode === 'student' && (
          <form onSubmit={handleAddStudent} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="dir-stu-name" className="block text-xs font-semibold mb-1">
                  Student full name
                </label>
                <input
                  id="dir-stu-name"
                  type="text"
                  required
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="Rohan V"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dir-stu-email" className="block text-xs font-semibold mb-1">
                  Student email
                </label>
                <input
                  id="dir-stu-email"
                  type="email"
                  required
                  value={stuEmail}
                  onChange={(e) => setStuEmail(e.target.value)}
                  placeholder="rohan@school.edu"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dir-stu-class" className="block text-xs font-semibold mb-1">
                  Class &amp; Section
                </label>
                <input
                  id="dir-stu-class"
                  type="text"
                  required
                  value={stuClass}
                  onChange={(e) => setStuClass(e.target.value)}
                  placeholder="Class 11A"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label htmlFor="dir-stu-phone" className="block text-xs font-semibold mb-1">
                  Student / Family phone
                </label>
                <input
                  id="dir-stu-phone"
                  type="tel"
                  value={stuPhone}
                  onChange={(e) => setStuPhone(e.target.value)}
                  placeholder="+91 98421 00010"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dir-stu-password" className="block text-xs font-semibold mb-1">
                  Initial password (optional)
                </label>
                <input
                  id="dir-stu-password"
                  type="password"
                  minLength={8}
                  value={stuPassword}
                  onChange={(e) => setStuPassword(e.target.value)}
                  placeholder="Min 8 chars"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dir-stu-parent-name" className="block text-xs font-semibold mb-1">
                  Parent name (optional)
                </label>
                <input
                  id="dir-stu-parent-name"
                  type="text"
                  value={stuParentName}
                  onChange={(e) => setStuParentName(e.target.value)}
                  placeholder="Venu V"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dir-stu-parent-email" className="block text-xs font-semibold mb-1">
                  Parent email (auto-link)
                </label>
                <input
                  id="dir-stu-parent-email"
                  type="email"
                  value={stuParentEmail}
                  onChange={(e) => setStuParentEmail(e.target.value)}
                  placeholder="parent@example.com"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Enroll student
              </button>
            </div>
          </form>
        )}

        {addMode === 'parent' && (
          <form onSubmit={handleAddParent} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="dir-par-name" className="block text-xs font-semibold mb-1">
                  Parent / Guardian full name
                </label>
                <input
                  id="dir-par-name"
                  type="text"
                  required
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  placeholder="Lakshmi Narayanan"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dir-par-email" className="block text-xs font-semibold mb-1">
                  Parent email
                </label>
                <input
                  id="dir-par-email"
                  type="email"
                  required
                  value={parentEmail}
                  onChange={(e) => setParentEmail(e.target.value)}
                  placeholder="lakshmi@example.com"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="dir-par-student" className="block text-xs font-semibold mb-1">
                  Link to student
                </label>
                {studentMembers.length > 0 ? (
                  <select
                    id="dir-par-student"
                    value={parentStudentEmail}
                    onChange={(e) => setParentStudentEmail(e.target.value)}
                    className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-sm"
                  >
                    {studentMembers.map((s) => (
                      <option key={s.id} value={s.email}>
                        {s.name} ({s.classLabel} · {s.email})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="dir-par-student"
                    type="email"
                    required
                    value={parentStudentEmail}
                    onChange={(e) => setParentStudentEmail(e.target.value)}
                    placeholder="student@school.edu"
                    className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                  />
                )}
              </div>
              <div>
                <label htmlFor="dir-par-phone" className="block text-xs font-semibold mb-1">
                  Parent phone
                </label>
                <input
                  id="dir-par-phone"
                  type="tel"
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder="+91 98421 00020"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dir-par-password" className="block text-xs font-semibold mb-1">
                  Initial password (optional)
                </label>
                <input
                  id="dir-par-password"
                  type="password"
                  minLength={8}
                  value={parentPassword}
                  onChange={(e) => setParentPassword(e.target.value)}
                  placeholder="Min 8 chars"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5" />
                Add &amp; link parent
              </button>
            </div>
          </form>
        )}

        {addMode === 'csv' && isAdmin && (
          <form onSubmit={handleCsvImport} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold">
                  Columns: <code>name,email,phone,classLabel,roleOrParentEmail</code>
                </div>
                <p className="text-[11px] text-[var(--grey-text)] mt-0.5">
                  Use the 5th column for a role (<code>teacher</code>, <code>staff</code>, <code>parent</code>) or a parent email for student rows.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <select
                  aria-label="Default role for CSV rows"
                  value={csvDefaultRole}
                  onChange={(e) => setCsvDefaultRole(e.target.value as 'student' | 'teacher' | 'parent')}
                  className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium"
                >
                  <option value="student">Default: Students</option>
                  <option value="teacher">Default: Teachers / Staff</option>
                  <option value="parent">Default: Parents</option>
                </select>
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="text-xs" />
              </div>
            </div>

            <textarea
              rows={5}
              required
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-xl border border-[var(--grey-border)] p-3 font-mono-tabular text-xs"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setCsvText(
                    [
                      'name,email,phone,classLabel,roleOrParentEmail',
                      'Ananya R,ananya@school.edu,+91 98421 00101,Class 11A,parent.ananya@example.com',
                      'Karthik N,karthik@school.edu,+91 98421 00102,Mathematics,teacher',
                    ].join('\n')
                  )
                }
                className="text-xs font-semibold text-[var(--teal-ink)] hover:underline cursor-pointer"
              >
                Insert sample student + teacher rows
              </button>

              <button
                type="submit"
                disabled={busy}
                className="classory-btn inline-flex items-center gap-2 rounded-xl bg-[var(--teal-900)] px-5 py-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Import CSV to school directory
              </button>
            </div>

            {importSummary && importSummary.errors.length > 0 && (
              <div className="text-xs text-[var(--red)]">
                Row errors: {importSummary.errors.map((err) => `Row ${err.row}: ${err.message}`).join(' · ')}
              </div>
            )}
          </form>
        )}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Searchable Role-Filtered Directory Table */}
      <section className="classory-card overflow-hidden">
        <div className="border-b border-[var(--grey-border)] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${counts.total})` },
                { id: 'staff', label: `Staff (${counts.staff})` },
                { id: 'student', label: `Students (${counts.student})` },
                { id: 'parent', label: `Parents (${counts.parent})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`classory-btn rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
                  roleFilter === tab.id
                    ? 'bg-[var(--teal-900)] text-white'
                    : 'border border-[var(--grey-border)] bg-[var(--surface-elevated)] text-[var(--grey-text)] hover:text-[var(--ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-[var(--grey-text)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search school directory"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, class…"
              className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] pl-8 pr-3 py-1.5 text-xs focus:border-[var(--teal-900)] focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--grey-border)] bg-[var(--grey-50)] text-xs text-[var(--grey-text)]">
                <th className="px-5 py-3 font-semibold">Member</th>
                <th className="px-5 py-3 font-semibold">Role</th>
                <th className="px-5 py-3 font-semibold">Class / Department</th>
                <th className="px-5 py-3 font-semibold">Email Status</th>
                {isAdmin && <th className="px-5 py-3 font-semibold text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--grey-border)]">
              {loading && members.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 5 : 4} className="px-5 py-8 text-center text-xs text-[var(--grey-text)]">
                    Loading school directory…
                  </td>
                </tr>
              ) : filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 5 : 4} className="px-5 py-8 text-center text-xs text-[var(--grey-text)]">
                    No matching members yet. Use the form above to add staff, students, or parents.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member) => (
                  <tr key={member.id} className="hover:bg-[var(--grey-50)]/60">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[var(--ink)]">{member.name}</div>
                      <div className="text-xs text-[var(--grey-text)]">{member.email}</div>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-[var(--teal-ink)]">
                      {roleLabel(member.role)}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[var(--grey-text)]">{member.classLabel || '—'}</td>
                    <td className="px-5 py-3.5 text-xs">
                      {member.emailVerified ? (
                        <span className="font-medium text-[var(--teal-ink)]">Verified</span>
                      ) : (
                        <span className="font-medium text-[var(--grey-text)]">Pending invite</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right">
                        {member.id === user?.id ? (
                          <span className="text-[11px] text-[var(--grey-text)]">Current session</span>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteMember(member.id)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                              confirmDeleteId === member.id
                                ? 'bg-[var(--red)] text-white'
                                : 'border border-[var(--grey-border)] text-[var(--grey-text)] hover:text-[var(--red)]'
                            }`}
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>{confirmDeleteId === member.id ? 'Confirm remove' : 'Remove'}</span>
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
