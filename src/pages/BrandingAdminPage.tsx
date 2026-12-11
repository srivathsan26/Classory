import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  Inbox,
  Palette,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  AdminEnquiryItem,
  AuditLogEntry,
  ConsentRecord,
  ConsentScope,
  PlanTier,
  TenantBranding,
  UserProfile,
} from '../shared/types';

export const BrandingAdminPage: React.FC = () => {
  const { tenant, apiFetch, setTenantBranding } = useAuth();
  const location = useLocation();

  const [name, setName] = useState(tenant?.name ?? '');
  const [shortName, setShortName] = useState(tenant?.shortName ?? '');
  const [subdomain, setSubdomain] = useState(tenant?.subdomain ?? '');
  const [logoUrl, setLogoUrl] = useState(tenant?.logoUrl ?? '');
  const [primaryColor, setPrimaryColor] = useState(tenant?.primaryColor ?? '#1A6560');
  const [accentColor, setAccentColor] = useState(tenant?.accentColor ?? '#2BA89A');
  const [coralColor, setCoralColor] = useState(tenant?.coralColor ?? '#F4A582');
  const [hideClassoryBranding, setHideClassoryBranding] = useState(tenant?.hideClassoryBranding ?? false);
  const [aiEnabled, setAiEnabled] = useState(tenant?.aiEnabled ?? true);
  const [allowSelfSignup, setAllowSelfSignup] = useState(tenant?.allowSelfSignup ?? true);
  const [proctoringEnabled, setProctoringEnabled] = useState(tenant?.proctoringEnabled ?? false);
  const [proctoringRetentionDays, setProctoringRetentionDays] = useState(tenant?.proctoringRetentionDays ?? 30);
  const [codeLoopEnabled, setCodeLoopEnabled] = useState(tenant?.codeLoopEnabled ?? true);
  const [plan, setPlan] = useState<PlanTier>(tenant?.plan ?? 'enterprise_premium');
  const [privacyPolicyText, setPrivacyPolicyText] = useState(tenant?.privacyPolicyText ?? '');
  const [termsOfServiceText, setTermsOfServiceText] = useState(tenant?.termsOfServiceText ?? '');
  const [policyVersion, setPolicyVersion] = useState(tenant?.policyVersion ?? '2026.1');

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  // Minor privacy & governance states
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [enquiries, setEnquiries] = useState<AdminEnquiryItem[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditCategory, setAuditCategory] = useState<
    'all' | 'auth' | 'assessments' | 'org' | 'privacy'
  >('all');

  const [consentScope, setConsentScope] = useState<ConsentScope>('school_proctoring');
  const [consentStudentId, setConsentStudentId] = useState('');
  const [consentDetail, setConsentDetail] = useState('');

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [confirmEraseId, setConfirmEraseId] = useState('');
  const [privacyMsg, setPrivacyMsg] = useState('');

  const loadGovernance = async () => {
    try {
      const [stuRes, conRes, logRes, enqRes] = await Promise.all([
        apiFetch<{ students: UserProfile[] }>('/api/teacher/students'),
        apiFetch<{ records: ConsentRecord[] }>('/api/privacy/consents'),
        apiFetch<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs'),
        apiFetch<{ enquiries: AdminEnquiryItem[] }>('/api/admin/enquiries').catch(() => ({ enquiries: [] })),
      ]);
      const stus = stuRes.students ?? [];
      setStudents(stus);
      if (stus.length > 0 && !selectedStudentId) {
        setSelectedStudentId(stus[0].id);
        setConsentStudentId(stus[0].id);
      }
      setConsents(conRes.records ?? []);
      setAuditLogs(logRes.logs ?? []);
      setEnquiries(enqRes.enquiries ?? []);
    } catch {
      // ignore if user role or transient error
    }
  };

  useEffect(() => {
    void loadGovernance();
  }, []);

  useEffect(() => {
    const hashId = location.hash.replace(/^#/, '');
    if (!hashId) return;
    const el = document.getElementById(hashId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const res = await apiFetch<{ tenant: TenantBranding }>('/api/tenant/branding', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          shortName,
          subdomain,
          logoUrl,
          primaryColor,
          accentColor,
          coralColor,
          hideClassoryBranding,
          aiEnabled,
          allowSelfSignup,
          proctoringEnabled,
          proctoringRetentionDays,
          codeLoopEnabled,
          plan,
          privacyPolicyText,
          termsOfServiceText,
          policyVersion,
        }),
      });
      setTenantBranding(res.tenant);
      setSavedMsg('School branding, legal policies, AI switches, and add-on flags saved.');
      await loadGovernance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save branding.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrivacyMsg('');
    setError('');
    try {
      await apiFetch('/api/privacy/consent', {
        method: 'POST',
        body: JSON.stringify({
          scope: consentScope,
          studentId: consentScope === 'school_proctoring' ? 'school' : consentStudentId,
          policyVersion,
          consented: true,
          detail: consentDetail || undefined,
        }),
      });
      setConsentDetail('');
      setPrivacyMsg('Minor privacy consent recorded with policy version and timestamp.');
      await loadGovernance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record consent.');
    }
  };

  const handleExportStudent = async () => {
    if (!selectedStudentId) return;
    setPrivacyMsg('');
    setError('');
    try {
      const data = await apiFetch<Record<string, unknown>>(`/api/privacy/students/${selectedStudentId}/export`);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `classory-student-export-${selectedStudentId}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setPrivacyMsg(`Downloaded full data export for student ${selectedStudentId}.`);
      await loadGovernance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleDeleteStudent = async () => {
    if (!selectedStudentId) return;
    if (confirmEraseId !== selectedStudentId) {
      setConfirmEraseId(selectedStudentId);
      return;
    }
    setPrivacyMsg('');
    setError('');
    try {
      const res = await apiFetch<{ ok: boolean; deletedRecords: Record<string, number> }>(
        `/api/privacy/students/${selectedStudentId}`,
        { method: 'DELETE' }
      );
      const totalDeleted = Object.values(res.deletedRecords ?? {}).reduce((acc, n) => acc + Number(n || 0), 0);
      setConfirmEraseId('');
      setSelectedStudentId('');
      setPrivacyMsg(`Student records erased (${totalDeleted} related rows/blobs deleted).`);
      await loadGovernance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete student records.');
    }
  };

  const handleEnquiryStatusChange = async (id: string, status: 'new' | 'contacted' | 'resolved') => {
    setError('');
    try {
      const res = await apiFetch<{ enquiry: AdminEnquiryItem }>(`/api/admin/enquiries/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setEnquiries((prev) => prev.map((e) => (e.id === id ? res.enquiry : e)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update enquiry status.');
    }
  };

  const filteredAuditLogs = auditLogs.filter((log) => {
    const q = auditSearch.trim().toLowerCase();
    const act = log.action.toLowerCase();
    const catMatch =
      auditCategory === 'all'
        ? true
        : auditCategory === 'auth'
          ? /auth|login|password|member|user|school_register/.test(act)
          : auditCategory === 'assessments'
            ? /exam|test|proctor|question|skill/.test(act)
            : auditCategory === 'org'
              ? /brand|tenant|enquiry|course|learning_path/.test(act)
              : /privacy|consent|erase|export/.test(act);
    if (!catMatch) return false;
    if (!q) return true;
    return (
      log.actorName.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q) ||
      log.targetType.toLowerCase().includes(q) ||
      log.targetId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--teal-ink)]">Organization &amp; Brand Studio</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">School branding, domain &amp; governance</h1>
          <p className="mt-1 text-sm text-[var(--grey-text)]">
            Your name and logo, custom school domain, plans &amp; feature switches, privacy policies, and admin audit logs.
          </p>
        </div>

        <nav aria-label="Branding sections" className="flex flex-wrap items-center gap-1.5 text-xs">
          {[
            { href: '#brand-kit', label: 'Brand Kit' },
            { href: '#domain', label: 'Domain' },
            { href: '#features', label: 'Plans & Features' },
            { href: '#enquiries', label: 'Enquiries' },
            { href: '#privacy', label: 'Privacy & Consent' },
            { href: '#audit-log', label: 'Audit Log' },
          ].map((sec) => (
            <a
              key={sec.href}
              href={sec.href}
              className={`rounded-lg border px-2.5 py-1.5 font-semibold transition-colors whitespace-nowrap shrink-0 ${
                location.hash === sec.href
                  ? 'border-[var(--teal-500)]/40 bg-[var(--teal-surface)] text-[var(--teal-ink)]'
                  : 'border-[var(--grey-border)] bg-[var(--surface-card)] text-[var(--grey-text)] hover:text-[var(--ink)]'
              }`}
            >
              {sec.label}
            </a>
          ))}
        </nav>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6">
          <div id="brand-kit" className="classory-card p-6 space-y-4 scroll-mt-20">
            <div className="flex items-center gap-2 font-bold text-base">
              <Palette className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <span>Brand Kit &amp; School Identity</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="br-name" className="block text-xs font-semibold mb-1">Full school name</label>
                <input
                  id="br-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="br-short" className="block text-xs font-semibold mb-1">Short display name</label>
                <input
                  id="br-short"
                  type="text"
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div id="domain" className="grid grid-cols-1 gap-4 sm:grid-cols-2 scroll-mt-20">
              <div>
                <label htmlFor="br-sub" className="block text-xs font-semibold mb-1">Custom web address</label>
                <input
                  id="br-sub"
                  type="text"
                  value={subdomain}
                  onChange={(e) => setSubdomain(e.target.value)}
                  placeholder="learn.yourschool.in"
                  className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="br-plan" className="block text-xs font-semibold mb-1">Active plan</label>
                <select
                  id="br-plan"
                  value={plan}
                  onChange={(e) => setPlan(e.target.value as PlanTier)}
                  className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-sm"
                >
                  <option value="enterprise_premium">Enterprise Premium (Full Campus + AI &amp; Analytics)</option>
                  <option value="enterprise_basic">Enterprise Basic</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">School logo (upload image or clear)</label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoFile}
                  className="text-xs text-[var(--grey-text)]"
                />
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoUrl('')}
                    className="text-xs font-semibold text-[var(--red)] hover:underline"
                  >
                    Reset logo
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-2">
              <div>
                <label htmlFor="br-primary" className="block text-xs font-semibold mb-1">Primary colour</label>
                <div className="flex items-center gap-2">
                  <input
                    id="br-primary"
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-9 w-12 rounded-lg border border-[var(--grey-border)] cursor-pointer"
                  />
                  <span className="text-xs font-mono-tabular">{primaryColor}</span>
                </div>
              </div>
              <div>
                <label htmlFor="br-accent" className="block text-xs font-semibold mb-1">Charts / progress</label>
                <div className="flex items-center gap-2">
                  <input
                    id="br-accent"
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="h-9 w-12 rounded-lg border border-[var(--grey-border)] cursor-pointer"
                  />
                  <span className="text-xs font-mono-tabular">{accentColor}</span>
                </div>
              </div>
              <div>
                <label htmlFor="br-coral" className="block text-xs font-semibold mb-1">Highlight accent</label>
                <div className="flex items-center gap-2">
                  <input
                    id="br-coral"
                    type="color"
                    value={coralColor}
                    onChange={(e) => setCoralColor(e.target.value)}
                    className="h-9 w-12 rounded-lg border border-[var(--grey-border)] cursor-pointer"
                  />
                  <span className="text-xs font-mono-tabular">{coralColor}</span>
                </div>
              </div>
            </div>
          </div>

          <div id="privacy" className="classory-card p-6 space-y-4 scroll-mt-20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-base">
                <FileText className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
                <span>School Privacy Policy &amp; Terms (Minors)</span>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="br-policy-ver" className="text-xs font-semibold">Version</label>
                <input
                  id="br-policy-ver"
                  type="text"
                  value={policyVersion}
                  onChange={(e) => setPolicyVersion(e.target.value)}
                  className="w-24 rounded-lg border border-[var(--grey-border)] px-2.5 py-1 text-xs font-mono-tabular"
                />
              </div>
            </div>

            <div>
              <label htmlFor="br-privacy" className="block text-xs font-semibold mb-1">
                Privacy Policy (visible before sign-in &amp; consent collection)
              </label>
              <textarea
                id="br-privacy"
                rows={3}
                value={privacyPolicyText}
                onChange={(e) => setPrivacyPolicyText(e.target.value)}
                className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-xs leading-relaxed"
              />
            </div>

            <div>
              <label htmlFor="br-terms" className="block text-xs font-semibold mb-1">
                Terms of Service
              </label>
              <textarea
                id="br-terms"
                rows={3}
                value={termsOfServiceText}
                onChange={(e) => setTermsOfServiceText(e.target.value)}
                className="w-full rounded-xl border border-[var(--grey-border)] px-3.5 py-2 text-xs leading-relaxed"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div id="features" className="classory-card p-6 space-y-4 scroll-mt-20">
            <div className="flex items-center gap-2 font-bold text-base">
              <Shield className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
              <span>Plans, Features &amp; AI Governance</span>
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={hideClassoryBranding}
                onChange={(e) => setHideClassoryBranding(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[var(--teal-900)]"
              />
              <div>
                <div className="text-sm font-semibold">Hide Classory branding from students &amp; parents</div>
                <div className="text-xs text-[var(--grey-text)]">
                  Students and parents see only your school&apos;s name, crest, and web address.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={aiEnabled}
                onChange={(e) => setAiEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[var(--teal-900)]"
              />
              <div>
                <div className="text-sm font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--teal-ink)]" />
                  <span>Enable AI features (Clay AI, Test Generator, AI Grading)</span>
                </div>
                <div className="text-xs text-[var(--grey-text)]">
                  All AI features remain OFF until approved by school leadership.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={allowSelfSignup}
                onChange={(e) => setAllowSelfSignup(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[var(--teal-900)]"
              />
              <div>
                <div className="text-sm font-semibold">Allow student &amp; teacher self sign-up</div>
                <div className="text-xs text-[var(--grey-text)]">
                  Members can register themselves once your school goes live.
                </div>
              </div>
            </label>

            <div className="border-t border-[var(--grey-border)] pt-3 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--grey-text)]">
                Add-on Feature Flags
              </div>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={codeLoopEnabled}
                  onChange={(e) => setCodeLoopEnabled(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[var(--teal-900)]"
                />
                <div>
                  <div className="text-sm font-semibold">Enable CodeLoop coding lab</div>
                  <div className="text-xs text-[var(--grey-text)]">
                    In-browser Monaco coding assignments routed to isolated sandbox runner.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={proctoringEnabled}
                  onChange={(e) => setProctoringEnabled(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[var(--teal-900)]"
                />
                <div>
                  <div className="text-sm font-semibold">Enable Proctored exams add-on (OFF by default)</div>
                  <div className="text-xs text-[var(--grey-text)]">
                    Requires explicit student webcam consent and visible recording indicator. No face recognition.
                  </div>
                </div>
              </label>

              {proctoringEnabled && (
                <div className="pl-7">
                  <label htmlFor="br-retention" className="block text-xs font-semibold mb-1">
                    Snapshot retention period (days)
                  </label>
                  <select
                    id="br-retention"
                    value={proctoringRetentionDays}
                    onChange={(e) => setProctoringRetentionDays(Number(e.target.value))}
                    className="rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs"
                  >
                    <option value={7}>7 days (auto-purge)</option>
                    <option value={30}>30 days (recommended)</option>
                    <option value={90}>90 days</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-[var(--red-50)] p-3 text-xs text-[var(--red)]">
              {error}
            </div>
          )}

          {savedMsg && (
            <div role="status" className="rounded-xl bg-[var(--teal-surface)] p-3.5 text-xs font-semibold text-[var(--teal-ink)] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="classory-btn w-full rounded-xl bg-[var(--teal-900)] py-3 text-sm font-semibold text-white hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {saving ? 'Saving changes…' : 'Save school settings'}
          </button>
        </div>
      </form>

      {/* Minor Privacy Consents & Student Data Export / Deletion */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-6 classory-card p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-base">
            <ShieldCheck className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
            <span>Minor Proctoring Consent Registry</span>
          </div>

          {privacyMsg && (
            <div role="status" className="rounded-xl bg-[var(--teal-surface)] p-3 text-xs font-semibold text-[var(--teal-ink)]">
              {privacyMsg}
            </div>
          )}

          <form onSubmit={handleRecordConsent} className="space-y-3 border-b border-[var(--grey-border)] pb-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="consent-scope" className="block text-xs font-semibold mb-1">Consent scope</label>
                <select
                  id="consent-scope"
                  value={consentScope}
                  onChange={(e) => setConsentScope(e.target.value as ConsentScope)}
                  className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                >
                  <option value="school_proctoring">School-level proctoring authorization</option>
                  <option value="parent_proctoring">Parent/guardian consent on file</option>
                </select>
              </div>
              {consentScope === 'parent_proctoring' && (
                <div>
                  <label htmlFor="consent-student" className="block text-xs font-semibold mb-1">Student</label>
                  <select
                    id="consent-student"
                    value={consentStudentId}
                    onChange={(e) => setConsentStudentId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.classLabel})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <input
              type="text"
              value={consentDetail}
              onChange={(e) => setConsentDetail(e.target.value)}
              placeholder="Optional note (e.g., signed circular ref #)"
              className="w-full rounded-xl border border-[var(--grey-border)] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="classory-btn rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Record consent (Policy v{policyVersion})
            </button>
          </form>

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {consents.length === 0 ? (
              <p className="text-xs text-[var(--grey-text)]">No consent records logged yet.</p>
            ) : (
              consents.slice(0, 12).map((c) => (
                <div key={c.id} className="rounded-xl bg-[var(--grey-50)] px-3 py-2 text-xs flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">
                      {c.scope.replace('_', ' ')} · v{c.policyVersion}
                    </div>
                    <div className="text-[11px] text-[var(--grey-text)]">{c.detail}</div>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-[var(--grey-text)] shrink-0">
                    {new Date(c.consentedAt).toLocaleDateString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="lg:col-span-6 classory-card p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-base">
            <Download className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
            <span>Student Data Export &amp; Right-to-Erasure</span>
          </div>
          <p className="text-xs text-[var(--grey-text)]">
            Export a portable JSON archive or permanently erase a student&apos;s personal records, exam attempts, drafts, and proctoring snapshots.
          </p>

          <div>
            <label htmlFor="privacy-student-select" className="block text-xs font-semibold mb-1">Select student</label>
            <select
              id="privacy-student-select"
              value={selectedStudentId}
              onChange={(e) => {
                setSelectedStudentId(e.target.value);
                setConfirmEraseId('');
              }}
              className="w-full rounded-xl border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs"
            >
              {students.length === 0 && <option value="">No students enrolled yet</option>}
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.classLabel} ({s.email})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={!selectedStudentId}
              onClick={handleExportStudent}
              className="classory-btn inline-flex items-center gap-1.5 rounded-xl bg-[var(--teal-900)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export student JSON
            </button>
            <button
              type="button"
              disabled={!selectedStudentId}
              onClick={handleDeleteStudent}
              className={`classory-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer ${
                confirmEraseId === selectedStudentId
                  ? 'bg-[var(--red)] text-white'
                  : 'border border-[var(--red)]/40 bg-[var(--red-50)] text-[var(--red)]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {confirmEraseId === selectedStudentId ? 'Click again to confirm permanent deletion' : 'Erase student data'}
            </button>
          </div>
        </section>
      </div>

      {/* Brand Studio Enquiries Inbox */}
      <section id="enquiries" className="classory-card p-6 space-y-4 scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-base">
            <Inbox className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
            <span>Brand Studio Enquiries Inbox ({enquiries.length})</span>
          </div>
          <span className="text-xs text-[var(--grey-text)]">Admission &amp; website enquiries scoped to {tenant?.name}</span>
        </div>

        {enquiries.length === 0 ? (
          <p className="text-xs text-[var(--grey-text)]">No enquiries submitted for your school yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--grey-border)] text-[var(--grey-text)]">
                  <th className="py-2 pr-3 font-semibold">Contact</th>
                  <th className="py-2 pr-3 font-semibold">School</th>
                  <th className="py-2 pr-3 font-semibold">Email / Phone</th>
                  <th className="py-2 pr-3 font-semibold">Plan Interest</th>
                  <th className="py-2 pr-3 font-semibold">Notes</th>
                  <th className="py-2 pr-3 font-semibold">Created</th>
                  <th className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {enquiries.map((enq) => (
                  <tr key={enq.id} className="border-b border-[var(--grey-border)]/60">
                    <td className="py-2.5 pr-3 font-semibold text-[var(--ink)]">{enq.contactName}</td>
                    <td className="py-2.5 pr-3 text-[var(--grey-text)]">{enq.schoolName}</td>
                    <td className="py-2.5 pr-3 text-[var(--grey-text)]">
                      <div>{enq.email}</div>
                      <div className="font-mono-tabular text-[11px]">{enq.phone}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{enq.planInterest}</td>
                    <td className="py-2.5 pr-3 text-[var(--grey-text)] max-w-xs truncate">{enq.notes || '—'}</td>
                    <td className="py-2.5 pr-3 font-mono-tabular text-[var(--grey-text)] whitespace-nowrap">
                      {new Date(enq.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-2.5">
                      <select
                        aria-label={`Enquiry status for ${enq.contactName}`}
                        value={enq.status}
                        onChange={(e) =>
                          handleEnquiryStatusChange(enq.id, e.target.value as 'new' | 'contacted' | 'resolved')
                        }
                        className="rounded-lg border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-2 py-1 text-xs font-semibold"
                      >
                        <option value="new">New</option>
                        <option value="contacted">Contacted</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Admin Audit Log */}
      <section id="audit-log" className="classory-card p-6 space-y-4 scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-bold text-base">
            <ClipboardList className="h-4.5 w-4.5 text-[var(--teal-ink)]" />
            <span>Admin &amp; Governance Audit Log ({filteredAuditLogs.length})</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--grey-text)]" />
              <input
                type="search"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search actor, action…"
                aria-label="Filter audit logs"
                className="rounded-lg border border-[var(--grey-border)] bg-[var(--surface-elevated)] pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <select
              aria-label="Audit log category"
              value={auditCategory}
              onChange={(e) =>
                setAuditCategory(e.target.value as 'all' | 'auth' | 'assessments' | 'org' | 'privacy')
              }
              className="rounded-lg border border-[var(--grey-border)] bg-[var(--surface-elevated)] px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="all">All</option>
              <option value="auth">Auth &amp; Access</option>
              <option value="assessments">Assessments &amp; Proctoring</option>
              <option value="org">Organization &amp; Branding</option>
              <option value="privacy">Content &amp; Privacy</option>
            </select>
          </div>
        </div>
        {filteredAuditLogs.length === 0 ? (
          <p className="text-xs text-[var(--grey-text)]">No administrative actions match the selected filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--grey-border)] text-[var(--grey-text)]">
                  <th className="py-2 pr-3 font-semibold">Timestamp</th>
                  <th className="py-2 pr-3 font-semibold">Actor</th>
                  <th className="py-2 pr-3 font-semibold">Action</th>
                  <th className="py-2 font-semibold">Target</th>
                </tr>
              </thead>
              <tbody>
                {filteredAuditLogs.slice(0, 25).map((log) => (
                  <tr key={log.id} className="border-b border-[var(--grey-border)]/60">
                    <td className="py-2.5 pr-3 font-mono-tabular text-[var(--grey-text)] whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 font-medium">
                      {log.actorName} <span className="text-[var(--grey-text)] capitalize">({log.actorRole})</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tabular text-[var(--teal-ink)]">{log.action}</td>
                    <td className="py-2.5 text-[var(--grey-text)]">
                      {log.targetType}:{log.targetId}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
